import { Injectable, BadRequestException, NotFoundException, InternalServerErrorException, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { sql, poolPromise, IDbPool } from '../../core/database/database.provider';
import { MailService } from '../../core/mail/mail.service';
import { RegisterUserDto } from './dto/register-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { VerifyCodeDto } from './dto/verify-code.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResendCodeDto } from './dto/resend-code.dto';
import { generateDefaultAvatarSvg } from '../../common/utils/avatar-generator.util';
import { hashPassword, verifyPassword } from '../../common/security/password-hash.util';
import { verificationCodes, devCodeForResponse } from '../../common/security/verification-code.store';
import { loginRateLimiter, normalizeLoginAccount } from '../../common/security/login-rate-limiter';
import { signSessionToken } from '../../common/security/session-token.util';
import { httpError } from '../../common/utils/http-error.util';

/**
 * Đăng nhập sai vì bất kỳ lý do nào (không có tài khoản, sai mật khẩu, tài khoản chỉ dùng Google/GitHub)
 * đều trả cùng một mã và câu thông báo, để không ai dò được email/tên đăng nhập nào đã có tài khoản.
 */
const LOGIN_INVALID_CREDENTIALS = 'LOGIN_INVALID_CREDENTIALS';
const LOGIN_INVALID_MESSAGE =
  'Tên đăng nhập hoặc mật khẩu không đúng. Nếu bạn đã đăng ký bằng Google hoặc GitHub, hãy đăng nhập bằng nút tương ứng.';

/** Câu trả lời chung của bước quên mật khẩu, giống nhau dù email có tài khoản hay không. */
const FORGOT_PASSWORD_MESSAGE =
  'Nếu email này đã đăng ký tài khoản, mã xác thực khôi phục mật khẩu đã được gửi tới hộp thư. Vui lòng kiểm tra email.';

/**
 * Chuỗi băm dùng để chạy PBKDF2 khi không có mật khẩu để so (không có tài khoản, tài khoản OAuth), để thời
 * gian trả lời của mọi lần đăng nhập sai như nhau. Tạo một lần khi cần.
 */
/** Dữ liệu của lượt quên mật khẩu; userId null là lượt của email không có tài khoản. */
interface ForgotCodeData {
  userId: number | null;
}

let dummyPasswordHash: Promise<string> | null = null;
function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= hashPassword(crypto.randomBytes(32).toString('hex'));
  return dummyPasswordHash;
}

/** Các cột của bảng Users được phép trả về client. Không bao giờ chứa `password`. */
const PUBLIC_USER_COLUMNS =
  'id, username, email, role, firstName, lastName, phoneNumber, avatarUrl, authProvider, createdAt, updatedAt';

/** Dữ liệu đăng ký chờ xác minh email. Chỉ giữ băm mật khẩu, không giữ mật khẩu gốc. */
interface PendingRegistration {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  passwordHash: string;
}

/** Sau khi nhập đúng mã quên mật khẩu, người dùng có 15 phút để đặt mật khẩu mới. */
const RESET_PASSWORD_WINDOW_MS = 15 * 60 * 1000;

/** Ngày sinh dạng YYYY-MM-DD (cột DATE có thể về dạng Date hoặc chuỗi); không có thì chuỗi rỗng. */
function formatDateOnly(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Date && !isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

/**
 * Thông tin người dùng trả cho client sau đăng nhập và ở POST /api/auth/session.
 * Nhận một dòng của bảng Users (có thể từ SELECT *) và chỉ chép các trường được phép: không bao giờ có
 * `password`, `providerId` hay token.
 */
export function toSessionUser(row: any) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    firstName: row.firstName,
    lastName: row.lastName,
    phoneNumber: row.phoneNumber,
    avatarUrl: row.avatarUrl || null,
    gender: row.gender || '',
    dateOfBirth: formatDateOnly(row.dateOfBirth),
    address: row.address || '',
    organization: row.organization || '',
    citizenId: row.citizenId || '',
    bio: row.bio || '',
    authProvider: row.authProvider || 'local',
  };
}

/**
 * Mã xác minh (đăng ký, quên mật khẩu) dùng kho chung verificationCodes: tối đa 10 lần nhập sai mỗi
 * lượt, quá thì mã bị hủy và trả 429 OTP_ATTEMPTS_EXCEEDED; mỗi email nhận tối đa 5 mã mỗi luồng trong
 * 24 giờ (429 OTP_DAILY_LIMIT). Mật khẩu băm bằng password-hash.util.
 *
 * Tài khoản công khai chỉ được tạo qua OTP: POST /api/user/register/send-code rồi
 * POST /api/user/register/verify. Ngoài ra chỉ có đăng nhập OAuth (email đã được nhà cung cấp xác minh)
 * và POST /api/user (chỉ quản trị viên, AdminAuthGuard).
 */
@Injectable()
export class UserService {

  /** Gửi mail chứa mã vừa phát; gửi lỗi thì hủy mã đó (không tính vào giới hạn trong ngày) rồi ném lại lỗi. */
  private async sendCodeOrDiscard(
    purpose: 'register' | 'forgot',
    email: string,
    mail: Parameters<MailService['sendVerificationCode']>[0],
  ): Promise<void> {
    try {
      await MailService.getInstance().sendVerificationCode(mail);
    } catch (err) {
      verificationCodes.discard(purpose, email);
      throw err;
    }
  }

  /**
   * Đọc lại một người dùng theo id, chỉ lấy các cột được phép trả cho client (không có `password`).
   */
  private async fetchPublicUser(pool: IDbPool, id: number) {
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`
        SELECT ${PUBLIC_USER_COLUMNS}
        FROM Users
        WHERE id = @id
      `);
    return result.recordset[0] || null;
  }

  /** Người dùng theo id, chỉ gồm các cột được phép trả cho client; không có thì trả null. */
  async getPublicUserById(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }
    return this.fetchPublicUser(pool, id);
  }

  /**
   * Thông tin phiên của người dùng theo id (cùng dạng `user` mà đăng nhập trả về); không có thì null.
   * Đọc SELECT * vì các cột hồ sơ mở rộng (gender, bio...) được UserInfoService thêm lúc khởi động.
   */
  async getSessionUser(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }
    const result = await pool.request().input('id', sql.Int, id).query('SELECT * FROM Users WHERE id = @id');
    const row = result.recordset[0];
    return row ? toSessionUser(row) : null;
  }

  private validatePasswordStrength(password: string) {
    const hasUppercase = /[A-Z]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecialChar = /[^A-Za-z0-9]/.test(password);

    if (password.length < 8 || !hasUppercase || !hasLowercase || !hasNumber || !hasSpecialChar) {
      throw new BadRequestException(
        'Mật khẩu phải dài tối thiểu 8 ký tự, bao gồm ít nhất 1 ký tự in hoa, ít nhất 1 ký tự viết thường, ít nhất 1 ký tự số và ít nhất 1 ký tự đặc biệt.',
      );
    }
  }

  /**
   * Bước 1 của luồng Đăng Ký: Kiểm tra thông tin, gửi mã xác thực OTP về Email
   */
  async requestRegisterCode(dto: RegisterUserDto) {
    const { username, firstName, lastName, phoneNumber, email, password, reCheckPassword } = dto;

    if (!username || !firstName || !lastName || !phoneNumber || !email || !password || !reCheckPassword) {
      throw new BadRequestException('Tất cả các trường thông tin đều là bắt buộc.');
    }

    if (password !== reCheckPassword) {
      throw new BadRequestException('Mật khẩu và xác nhận mật khẩu không khớp.');
    }

    this.validatePasswordStrength(password);

    let isPhoneValid = false;
    const phone = phoneNumber.trim();
    if (phone.startsWith('0')) {
      isPhoneValid = phone.length === 10 && /^\d+$/.test(phone);
    } else if (phone.startsWith('+84')) {
      isPhoneValid = phone.length === 12 && /^\+\d+$/.test(phone);
    }

    if (!isPhoneValid) {
      throw new BadRequestException(
        'Số điện thoại không đúng định dạng chuẩn (10 chữ số bắt đầu bằng 0, hoặc 12 ký tự bắt đầu bằng +84).',
      );
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    const dupCheck = await pool
      .request()
      .input('username', sql.NVarChar, cleanUsername)
      .input('email', sql.NVarChar, cleanEmail)
      .query('SELECT username, email FROM Users WHERE username = @username OR email = @email');

    if (dupCheck.recordset.length > 0) {
      const existing = dupCheck.recordset[0];
      if (existing.username.toLowerCase() === cleanUsername.toLowerCase()) {
        throw new BadRequestException('Tên đăng nhập đã tồn tại trên hệ thống.');
      }
      if (existing.email.toLowerCase() === cleanEmail) {
        throw new BadRequestException('Email đã được sử dụng bởi một tài khoản khác.');
      }
    }

    const pending: PendingRegistration = {
      username: cleanUsername,
      email: cleanEmail,
      firstName,
      lastName,
      phoneNumber,
      passwordHash: await hashPassword(password),
    };
    const code = verificationCodes.issue('register', cleanEmail, pending);

    // Gửi không được thì hủy mã vừa phát (người dùng chưa nhận được) và trả lỗi gửi mail.
    await this.sendCodeOrDiscard('register', cleanEmail, {
      to: cleanEmail,
      subject: 'Mã xác thực đăng ký tài khoản - Cổng Pháp Luật Lâm Nghiệp',
      code,
      type: 'register',
      userName: `${firstName} ${lastName}`.trim(),
    });

    return {
      message: 'Mã xác thực đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư.',
      email: cleanEmail,
      devCode: devCodeForResponse(code),
    };
  }

  /**
   * Bước 2 của luồng Đăng Ký: Xác thực mã OTP và chính thức kích hoạt tài khoản
   */
  async verifyRegisterCode(dto: VerifyCodeDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanCode = dto.code.trim();

    // Sai thì tăng bộ đếm (quá 10 lần: hủy mã, 429). Đúng thì mã chỉ dùng được một lần.
    const regData = verificationCodes.verify<PendingRegistration>('register', cleanEmail, cleanCode);
    verificationCodes.consume('register', cleanEmail);

    // Execute standard registration logic into DB
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    // Double check duplicate before insert
    const dupCheck = await pool
      .request()
      .input('username', sql.NVarChar, regData.username)
      .input('email', sql.NVarChar, cleanEmail)
      .query('SELECT username, email FROM Users WHERE username = @username OR email = @email');

    if (dupCheck.recordset.length > 0) {
      throw new BadRequestException('Tài khoản với tên đăng nhập hoặc email này đã tồn tại.');
    }

    const hashedPassword = regData.passwordHash;
    const customerRole = 'customer';

    const result = await pool
      .request()
      .input('username', sql.NVarChar, regData.username)
      .input('password', sql.NVarChar, hashedPassword)
      .input('email', sql.NVarChar, cleanEmail)
      .input('role', sql.NVarChar, customerRole)
      .input('firstName', sql.NVarChar, regData.firstName)
      .input('lastName', sql.NVarChar, regData.lastName)
      .input('phoneNumber', sql.NVarChar, regData.phoneNumber)
      .query(`
        INSERT INTO Users (username, password, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt)
        VALUES (@username, @password, @email, @role, @firstName, @lastName, @phoneNumber, NOW(), NOW())
      `);

    const newUser = await this.fetchPublicUser(pool, result.insertId);
    if (newUser?.id) {
      const defaultAvatar = generateDefaultAvatarSvg(
        newUser.id,
        newUser.firstName,
        newUser.lastName,
        newUser.username,
      );
      await pool
        .request()
        .input('id', sql.Int, newUser.id)
        .input('avatarUrl', sql.NVarChar, defaultAvatar)
        .query('UPDATE Users SET avatarUrl = @avatarUrl WHERE id = @id');
      newUser.avatarUrl = defaultAvatar;
    }

    return {
      message: 'Kích hoạt tài khoản thành công! Bạn có thể đăng nhập ngay.',
      user: newUser,
    };
  }

  /**
   * Bước 1 của Quên Mật Khẩu: Kiểm tra email người dùng và gửi mã xác thực
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const cleanEmail = dto.email.trim().toLowerCase();

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const check = await pool
      .request()
      .input('email', sql.NVarChar, cleanEmail)
      .query('SELECT id, username, email, firstName, lastName FROM Users WHERE email = @email');

    // Email không có tài khoản: vẫn tạo một lượt xác minh (mã không gửi đi đâu) để mọi phản hồi về sau
    // (câu trả lời, chờ 60 giây, giới hạn 5 mã/ngày, gửi lại mã) giống hệt email có tài khoản.
    if (check.recordset.length === 0) {
      const decoyCode = verificationCodes.issue<ForgotCodeData>('forgot', cleanEmail, { userId: null });
      return { message: FORGOT_PASSWORD_MESSAGE, email: cleanEmail, devCode: devCodeForResponse(decoyCode) };
    }

    const user = check.recordset[0];
    const code = verificationCodes.issue<ForgotCodeData>('forgot', cleanEmail, { userId: Number(user.id) });

    await this.sendCodeOrDiscard('forgot', cleanEmail, {
      to: cleanEmail,
      subject: 'Mã xác nhận khôi phục mật khẩu - Cổng Pháp Luật Lâm Nghiệp',
      code,
      type: 'forgot',
      userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username,
    });

    return { message: FORGOT_PASSWORD_MESSAGE, email: cleanEmail, devCode: devCodeForResponse(code) };
  }

  /**
   * Bước 2 của Quên Mật Khẩu: Xác minh mã xác thực OTP trước khi cho phép đặt mật khẩu
   */
  async verifyForgotCode(dto: VerifyCodeDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanCode = dto.code.trim();

    // Sai thì tăng bộ đếm (quá 10 lần: hủy mã, 429). Đúng thì mở 15 phút cho bước đặt mật khẩu mới.
    verificationCodes.verify('forgot', cleanEmail, cleanCode);
    verificationCodes.markVerified('forgot', cleanEmail, RESET_PASSWORD_WINDOW_MS);

    return {
      message: 'Mã xác thực hợp lệ. Bạn có thể tiến hành thiết lập mật khẩu mới.',
      email: cleanEmail,
      token: cleanCode,
    };
  }

  /**
   * Bước 3 của Quên Mật Khẩu: Đặt lại mật khẩu mới cho tài khoản
   */
  async resetPassword(dto: ResetPasswordDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanCode = dto.code.trim();
    const { password, reCheckPassword } = dto;

    if (!password || !reCheckPassword) {
      throw new BadRequestException('Mật khẩu mới và xác nhận mật khẩu là bắt buộc.');
    }

    if (password !== reCheckPassword) {
      throw new BadRequestException('Mật khẩu và xác nhận mật khẩu không khớp.');
    }

    this.validatePasswordStrength(password);

    // Cần lượt quên mật khẩu đã xác minh mã và đúng mã đó; mã dùng một lần.
    const { userId } = verificationCodes.verify<ForgotCodeData>('forgot', cleanEmail, cleanCode, {
      requireVerified: true,
    });
    verificationCodes.consume('forgot', cleanEmail);
    if (userId === null) {
      // Lượt của email không có tài khoản (mã không được gửi cho ai).
      throw new BadRequestException('Không thể cập nhật mật khẩu. Tài khoản không tồn tại hoặc email đã thay đổi.');
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const hashedPassword = await hashPassword(password);
    const updateResult = await pool
      .request()
      .input('id', sql.Int, userId)
      .input('email', sql.NVarChar, cleanEmail)
      .input('password', sql.NVarChar, hashedPassword)
      .query(`
        UPDATE Users
        SET password = @password, updatedAt = NOW()
        WHERE id = @id AND email = @email
      `);

    if (updateResult.rowsAffected[0] === 0) {
      throw new BadRequestException('Không thể cập nhật mật khẩu. Tài khoản không tồn tại hoặc email đã thay đổi.');
    }

    return {
      message: 'Mật khẩu đã được đặt lại thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
      email: cleanEmail,
    };
  }

  /**
   * Gửi lại mã xác thực trong lượt đăng ký hoặc quên mật khẩu đang chờ.
   * Mã mới thay mã cũ nhưng bộ đếm số lần nhập sai được giữ nguyên; lượt đã bị hủy (sai quá
   * 10 lần) thì không gửi lại được, người dùng phải bắt đầu lại. Mã đổi email gửi lại qua
   * POST /api/user-info/change-email/resend (cần đăng nhập).
   */
  async resendCode(dto: ResendCodeDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const type = dto.type;
    const { code, data } = verificationCodes.reissue<{ userId?: number | null }>(type, cleanEmail);

    // Lượt quên mật khẩu của email không có tài khoản: không gửi thư, trả lời giống hệt.
    if (type === 'forgot' && data?.userId === null) {
      return { message: 'Mã xác thực mới đã được gửi lại vào email của bạn.', email: cleanEmail, devCode: devCodeForResponse(code) };
    }

    const subject =
      type === 'register'
        ? 'Mã xác thực đăng ký tài khoản (Gửi lại) - Cổng Pháp Luật Lâm Nghiệp'
        : 'Mã xác thực khôi phục mật khẩu (Gửi lại) - Cổng Pháp Luật Lâm Nghiệp';

    try {
      await MailService.getInstance().sendVerificationCode({
        to: cleanEmail,
        subject,
        code,
        type,
      });
    } catch (err) {
      // Mã chưa tới tay người dùng: không tính vào giới hạn 5 mã mỗi ngày.
      verificationCodes.refundLastDelivery(type, cleanEmail);
      throw err;
    }

    return {
      message: 'Mã xác thực mới đã được gửi lại vào email của bạn.',
      email: cleanEmail,
      devCode: devCodeForResponse(code),
    };
  }

  /**
   * Đăng nhập bằng tên đăng nhập, email hoặc số điện thoại và mật khẩu.
   *
   * Chống dò mật khẩu (login-rate-limiter.ts): tối đa 5 lần sai cho mỗi (tài khoản, IP) và 20 lần sai cho
   * mỗi IP trong 15 phút. Vượt thì ném 429 LOGIN_RATE_LIMITED trước khi kiểm tra mật khẩu. Đăng nhập đúng
   * xóa bộ đếm (tài khoản, IP).
   *
   * Lỗi 400 LOGIN_INVALID_CREDENTIALS, cùng một câu thông báo cho cả ba trường hợp: không có tài khoản, tài
   * khoản chỉ đăng nhập bằng Google/GitHub, sai mật khẩu (đều chạy PBKDF2 nên thời gian trả lời như nhau).
   * Cả ba đều tính là một lần sai.
   */
  async login(dto: LoginUserDto, clientIp: string) {
    const { username, password } = dto;

    if (!username || !password) {
      throw new BadRequestException('Tên đăng nhập (hoặc email/số điện thoại) và mật khẩu là bắt buộc.');
    }

    // Giữ chỗ trong bộ đếm của IP ngay từ đầu; finally trả chỗ nếu lượt dừng vì lỗi khác (ví dụ CSDL).
    const attempt = loginRateLimiter.begin(clientIp);
    try {
      const pool = await poolPromise;
      if (!pool) {
        throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
      }

      const identifier = username.trim();
      let altPhone = identifier;
      if (identifier.startsWith('0') && identifier.length === 10) {
        altPhone = '+84' + identifier.slice(1);
      } else if (identifier.startsWith('+84') && identifier.length === 12) {
        altPhone = '0' + identifier.slice(3);
      }

      const result = await pool
        .request()
        .input('identifier', sql.NVarChar, identifier)
        .input('altPhone', sql.NVarChar, altPhone)
        .query(`
          SELECT * FROM Users
          WHERE username = @identifier
             OR email = @identifier
             OR phoneNumber = @identifier
             OR phoneNumber = @altPhone
        `);

      const user = result.recordset[0];

      // Bộ đếm theo email của tài khoản tìm thấy (đăng nhập bằng username/email/SĐT đều chung một bộ đếm);
      // không có tài khoản thì theo chuỗi đã nhập. Đã sai quá 5 lần thì 429, kể cả khi mật khẩu đúng.
      attempt.bindAccount(normalizeLoginAccount(user?.email || identifier));

      if (!user || !user.password) {
        // Không có tài khoản hoặc tài khoản chỉ dùng OAuth: vẫn chạy PBKDF2 để thời gian trả lời không lộ.
        await verifyPassword(password, await getDummyPasswordHash());
        attempt.fail();
        throw httpError(HttpStatus.BAD_REQUEST, LOGIN_INVALID_CREDENTIALS, LOGIN_INVALID_MESSAGE);
      }

      const passwordCheck = await verifyPassword(password, user.password);
      if (!passwordCheck.valid) {
        attempt.fail();
        throw httpError(HttpStatus.BAD_REQUEST, LOGIN_INVALID_CREDENTIALS, LOGIN_INVALID_MESSAGE);
      }
      attempt.succeed();

      // Băm lại mật khẩu đang lưu theo định dạng cũ (1.000 vòng) sang số vòng hiện hành.
      if (passwordCheck.needsRehash) {
        await pool
          .request()
          .input('id', sql.Int, user.id)
          .input('password', sql.NVarChar, await hashPassword(password))
          .query('UPDATE Users SET password = @password WHERE id = @id');
      }

      return {
        message: 'Đăng nhập thành công.',
        token: this.generateUserToken(user),
        user: toSessionUser(user),
      };
    } finally {
      attempt.release();
    }
  }

  /** JWT phiên cho người dùng; hạn dùng theo JWT_EXPIRES_IN (mặc định 1 ngày), bằng Max-Age của cookie fl_jwt. */
  generateUserToken(user: any): string {
    return signSessionToken(user);
  }

  async findOrCreateOAuthUser(params: {
    provider: 'google' | 'github';
    providerId: string;
    email: string;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
  }) {
    const { provider, providerId, email, firstName, lastName, avatarUrl } = params;
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    // 1. Check if user with this provider & providerId already exists
    const existingProviderUser = await pool
      .request()
      .input('provider', sql.NVarChar, provider)
      .input('providerId', sql.NVarChar, String(providerId))
      .query(`SELECT ${PUBLIC_USER_COLUMNS} FROM Users WHERE authProvider = @provider AND providerId = @providerId`);

    if (existingProviderUser.recordset.length > 0) {
      const user = existingProviderUser.recordset[0];
      if (avatarUrl && avatarUrl !== user.avatarUrl) {
        await pool
          .request()
          .input('id', sql.Int, user.id)
          .input('avatarUrl', sql.NVarChar, avatarUrl)
          .query('UPDATE Users SET avatarUrl = @avatarUrl, updatedAt = NOW() WHERE id = @id');
        user.avatarUrl = avatarUrl;
      }
      return user;
    }

    // 2. Check if user with same verified email already exists -> Auto link account
    if (email) {
      const existingEmailUser = await pool
        .request()
        .input('email', sql.NVarChar, email)
        .query(`SELECT ${PUBLIC_USER_COLUMNS} FROM Users WHERE email = @email`);

      if (existingEmailUser.recordset.length > 0) {
        const user = existingEmailUser.recordset[0];
        await pool
          .request()
          .input('id', sql.Int, user.id)
          .input('provider', sql.NVarChar, provider)
          .input('providerId', sql.NVarChar, String(providerId))
          .input('avatarUrl', sql.NVarChar, avatarUrl || user.avatarUrl || '')
          .query(`
            UPDATE Users 
            SET authProvider = @provider, 
                providerId = @providerId, 
                avatarUrl = COALESCE(NULLIF(@avatarUrl, ''), avatarUrl), 
                updatedAt = NOW() 
            WHERE id = @id
          `);
        user.authProvider = provider;
        user.providerId = String(providerId);
        if (avatarUrl) user.avatarUrl = avatarUrl;
        return user;
      }
    }

    // 3. Create new OAuth user
    let baseUsername = (email ? email.split('@')[0] : `${provider}_user`)
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');
    if (!baseUsername || baseUsername.length < 3) baseUsername = `${provider}_user`;
    let uniqueUsername = baseUsername;
    let counter = 1;

    while (true) {
      const check = await pool
        .request()
        .input('u', sql.NVarChar, uniqueUsername)
        .query('SELECT id FROM Users WHERE username = @u');
      if (check.recordset.length === 0) break;
      uniqueUsername = `${baseUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
      counter++;
      if (counter > 10) break;
    }

    const customerRole = 'customer';
    const insertResult = await pool
      .request()
      .input('username', sql.NVarChar, uniqueUsername)
      .input('email', sql.NVarChar, email || `${uniqueUsername}@${provider}.oauth`)
      .input('provider', sql.NVarChar, provider)
      .input('providerId', sql.NVarChar, String(providerId))
      .input('role', sql.NVarChar, customerRole)
      .input('firstName', sql.NVarChar, firstName || '')
      .input('lastName', sql.NVarChar, lastName || '')
      .input('avatarUrl', sql.NVarChar, avatarUrl || '')
      .query(`
        INSERT INTO Users (username, password, email, authProvider, providerId, role, firstName, lastName, phoneNumber, avatarUrl, createdAt, updatedAt)
        VALUES (@username, NULL, @email, @provider, @providerId, @role, @firstName, @lastName, NULL, @avatarUrl, NOW(), NOW())
      `);

    const newUser = await this.fetchPublicUser(pool, insertResult.insertId);
    if (newUser?.id && !newUser.avatarUrl) {
      const defaultAvatar = generateDefaultAvatarSvg(
        newUser.id,
        newUser.firstName,
        newUser.lastName,
        newUser.username,
      );
      await pool
        .request()
        .input('id', sql.Int, newUser.id)
        .input('avatarUrl', sql.NVarChar, defaultAvatar)
        .query('UPDATE Users SET avatarUrl = @avatarUrl WHERE id = @id');
      newUser.avatarUrl = defaultAvatar;
    }

    return newUser;
  }

  /** Cookie fl_jwt do controller xóa; client tự lưu token (gọi API bằng Bearer) thì tự bỏ token đó. */
  async logout() {
    return {
      message: 'Đăng xuất thành công.',
    };
  }

  async findAll() {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }
    const result = await pool.request().query(`
      SELECT id, username, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt 
      FROM Users 
      ORDER BY id DESC
    `);
    return {
      message: 'Danh sách người dùng',
      data: result.recordset,
    };
  }

  async findOne(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`
        SELECT id, username, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt 
        FROM Users 
        WHERE id = @id
      `);

    if (result.recordset.length === 0) {
      throw new NotFoundException('Không tìm thấy người dùng.');
    }

    return {
      message: 'Thông tin người dùng',
      data: result.recordset[0],
    };
  }

  async create(dto: CreateUserDto) {
    const { username, email, password, role, firstName, lastName, phoneNumber } = dto;

    if (!username || !email || !password || !role) {
      throw new BadRequestException('Username, email, password, and role are required.');
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const dupCheck = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .query('SELECT id FROM Users WHERE username = @username');

    if (dupCheck.recordset.length > 0) {
      throw new BadRequestException('Tên đăng nhập đã tồn tại.');
    }

    const hashedPassword = await hashPassword(password);
    const result = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .input('password', sql.NVarChar, hashedPassword)
      .input('email', sql.NVarChar, email)
      .input('role', sql.NVarChar, role)
      .input('firstName', sql.NVarChar, firstName || null)
      .input('lastName', sql.NVarChar, lastName || null)
      .input('phoneNumber', sql.NVarChar, phoneNumber || null)
      .query(`
        INSERT INTO Users (username, password, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt)
        VALUES (@username, @password, @email, @role, @firstName, @lastName, @phoneNumber, NOW(), NOW())
      `);

    const createdUser = await this.fetchPublicUser(pool, result.insertId);
    if (createdUser?.id) {
      const defaultAvatar = generateDefaultAvatarSvg(
        createdUser.id,
        createdUser.firstName,
        createdUser.lastName,
        createdUser.username,
      );
      await pool
        .request()
        .input('id', sql.Int, createdUser.id)
        .input('avatarUrl', sql.NVarChar, defaultAvatar)
        .query('UPDATE Users SET avatarUrl = @avatarUrl WHERE id = @id');
      createdUser.avatarUrl = defaultAvatar;
    }

    return {
      message: 'Tạo tài khoản thành công (Admin).',
      user: createdUser,
    };
  }

  async update(id: number, dto: UpdateUserDto) {
    const { email, role, firstName, lastName, phoneNumber, password } = dto;

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const checkResult = await pool
      .request()
      .input('id', sql.Int, id)
      .query('SELECT * FROM Users WHERE id = @id');

    if (checkResult.recordset.length === 0) {
      throw new NotFoundException('Không tìm thấy người dùng.');
    }

    const current = checkResult.recordset[0];

    const finalEmail = email !== undefined ? email : current.email;
    const finalRole = role !== undefined ? role : current.role;
    const finalFirstName = firstName !== undefined ? firstName : current.firstName;
    const finalLastName = lastName !== undefined ? lastName : current.lastName;
    const finalPhoneNumber = phoneNumber !== undefined ? phoneNumber : current.phoneNumber;
    const finalPassword = password ? await hashPassword(password) : current.password;

    await pool
      .request()
      .input('id', sql.Int, id)
      .input('email', sql.NVarChar, finalEmail)
      .input('role', sql.NVarChar, finalRole)
      .input('firstName', sql.NVarChar, finalFirstName)
      .input('lastName', sql.NVarChar, finalLastName)
      .input('phoneNumber', sql.NVarChar, finalPhoneNumber)
      .input('password', sql.NVarChar, finalPassword)
      .query(`
        UPDATE Users
        SET email = @email,
            role = @role,
            firstName = @firstName,
            lastName = @lastName,
            phoneNumber = @phoneNumber,
            password = @password,
            updatedAt = NOW()
        WHERE id = @id
      `);

    return {
      message: 'Cập nhật thông tin người dùng thành công.',
      user: await this.fetchPublicUser(pool, id),
    };
  }

  async remove(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    if (id === Number(process.env.ADMIN_USER_ID)) {
      throw new BadRequestException('Không thể xóa tài khoản quản trị viên.');
    }

    // Chỉ xóa đúng một dòng theo id; rowsAffected cho biết có dòng nào bị xóa hay không.
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM Users WHERE id = @id LIMIT 1');

    if (result.rowsAffected[0] === 0) {
      throw new NotFoundException('Không tìm thấy người dùng.');
    }

    return {
      message: `Xóa người dùng ID ${id} thành công.`,
    };
  }
}
