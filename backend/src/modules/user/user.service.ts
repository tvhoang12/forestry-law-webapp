import { Injectable, BadRequestException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { sql, poolPromise, jwtSecret, IDbPool } from '../../core/database/database.provider';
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

/** Các cột của bảng Users được phép trả về client. Không bao giờ chứa `password`. */
const PUBLIC_USER_COLUMNS =
  'id, username, email, role, firstName, lastName, phoneNumber, avatarUrl, authProvider, createdAt, updatedAt';

interface OtpEntry {
  code: string;
  expiresAt: number;
  data?: any;
  verified?: boolean;
}

@Injectable()
export class UserService {
  // Resilient memory cache for OTP codes with 10-minute validity
  private otpStore = new Map<string, OtpEntry>();

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
  }

  private verifyPassword(password: string, storedPassword: string): boolean {
    if (!storedPassword || !storedPassword.includes(':')) {
      return false;
    }
    const [salt, originalHash] = storedPassword.split(':');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return hash === originalHash;
  }

  private generateOtp(): string {
    // 6-digit numeric OTP code
    return String(Math.floor(100000 + Math.random() * 900000));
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

    const code = this.generateOtp();
    const key = `reg:${cleanEmail}`;
    this.otpStore.set(key, {
      code,
      expiresAt: Date.now() + 10 * 60 * 1000,
      data: { ...dto, email: cleanEmail, username: cleanUsername },
    });

    await MailService.getInstance().sendVerificationCode({
      to: cleanEmail,
      subject: 'Mã xác thực đăng ký tài khoản - Cổng Pháp Luật Lâm Nghiệp',
      code,
      type: 'register',
      userName: `${firstName} ${lastName}`.trim(),
    });

    return {
      message: 'Mã xác thực đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư.',
      email: cleanEmail,
      devCode: process.env.NODE_ENV !== 'production' ? code : undefined,
    };
  }

  /**
   * Bước 2 của luồng Đăng Ký: Xác thực mã OTP và chính thức kích hoạt tài khoản
   */
  async verifyRegisterCode(dto: VerifyCodeDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanCode = dto.code.trim();
    const key = `reg:${cleanEmail}`;
    const entry = this.otpStore.get(key);

    if (!entry) {
      throw new BadRequestException('Mã xác thực không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu gửi lại.');
    }

    if (Date.now() > entry.expiresAt) {
      this.otpStore.delete(key);
      throw new BadRequestException('Mã xác thực đã hết hạn. Vui lòng yêu cầu gửi mã mới.');
    }

    if (entry.code !== cleanCode) {
      throw new BadRequestException('Mã xác thực không chính xác. Vui lòng kiểm tra lại email.');
    }

    const regData: RegisterUserDto = entry.data;
    if (!regData) {
      throw new BadRequestException('Dữ liệu đăng ký không hợp lệ.');
    }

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
      this.otpStore.delete(key);
      throw new BadRequestException('Tài khoản với tên đăng nhập hoặc email này đã tồn tại.');
    }

    const hashedPassword = this.hashPassword(regData.password);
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

    // Clear OTP entry once successfully verified
    this.otpStore.delete(key);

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

    if (check.recordset.length === 0) {
      throw new BadRequestException('Không tìm thấy tài khoản nào gắn với địa chỉ email này.');
    }

    const user = check.recordset[0];
    const code = this.generateOtp();
    const key = `forgot:${cleanEmail}`;

    this.otpStore.set(key, {
      code,
      expiresAt: Date.now() + 10 * 60 * 1000,
      data: { userId: user.id, email: cleanEmail },
      verified: false,
    });

    await MailService.getInstance().sendVerificationCode({
      to: cleanEmail,
      subject: 'Mã xác nhận khôi phục mật khẩu - Cổng Pháp Luật Lâm Nghiệp',
      code,
      type: 'forgot',
      userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username,
    });

    return {
      message: 'Mã xác thực khôi phục mật khẩu đã được gửi đến email của bạn.',
      email: cleanEmail,
      devCode: process.env.NODE_ENV !== 'production' ? code : undefined,
    };
  }

  /**
   * Bước 2 của Quên Mật Khẩu: Xác minh mã xác thực OTP trước khi cho phép đặt mật khẩu
   */
  async verifyForgotCode(dto: VerifyCodeDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const cleanCode = dto.code.trim();
    const key = `forgot:${cleanEmail}`;
    const entry = this.otpStore.get(key);

    if (!entry) {
      throw new BadRequestException('Mã xác thực không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu lại.');
    }

    if (Date.now() > entry.expiresAt) {
      this.otpStore.delete(key);
      throw new BadRequestException('Mã xác thực đã hết hiệu lực (quá 10 phút). Vui lòng yêu cầu mã mới.');
    }

    if (entry.code !== cleanCode) {
      throw new BadRequestException('Mã xác thực không chính xác.');
    }

    // Mark as verified for next reset-password step (extend validity 15 mins)
    entry.verified = true;
    entry.expiresAt = Date.now() + 15 * 60 * 1000;
    this.otpStore.set(key, entry);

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

    const key = `forgot:${cleanEmail}`;
    const entry = this.otpStore.get(key);

    if (!entry || !entry.verified || entry.code !== cleanCode) {
      throw new BadRequestException('Yêu cầu đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    if (Date.now() > entry.expiresAt) {
      this.otpStore.delete(key);
      throw new BadRequestException('Phiên đặt lại mật khẩu đã hết hạn. Vui lòng thực hiện lại từ đầu.');
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const hashedPassword = this.hashPassword(password);
    const updateResult = await pool
      .request()
      .input('email', sql.NVarChar, cleanEmail)
      .input('password', sql.NVarChar, hashedPassword)
      .query(`
        UPDATE Users
        SET password = @password, updatedAt = NOW()
        WHERE email = @email
      `);

    if (updateResult.rowsAffected[0] === 0) {
      throw new BadRequestException('Không thể cập nhật mật khẩu. Tài khoản không tồn tại.');
    }

    // Clean up OTP state
    this.otpStore.delete(key);

    return {
      message: 'Mật khẩu đã được đặt lại thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
      email: cleanEmail,
    };
  }

  /**
   * Gửi lại mã xác thực cho đăng ký hoặc quên mật khẩu
   */
  async resendCode(dto: ResendCodeDto) {
    const cleanEmail = dto.email.trim().toLowerCase();
    const type = dto.type;
    const key =
      type === 'register'
        ? `reg:${cleanEmail}`
        : type === 'change-email'
          ? `change-email:${cleanEmail}`
          : `forgot:${cleanEmail}`;
    const existing = this.otpStore.get(key);

    const code = this.generateOtp();
    this.otpStore.set(key, {
      code,
      expiresAt: Date.now() + 10 * 60 * 1000,
      data: existing?.data,
      verified: false,
    });

    const subject =
      type === 'register'
        ? 'Mã xác thực đăng ký tài khoản (Gửi lại) - Cổng Pháp Luật Lâm Nghiệp'
        : type === 'change-email'
          ? 'Mã xác thực thay đổi email (Gửi lại) - Cổng Pháp Luật Lâm Nghiệp'
          : 'Mã xác thực khôi phục mật khẩu (Gửi lại) - Cổng Pháp Luật Lâm Nghiệp';

    await MailService.getInstance().sendVerificationCode({
      to: cleanEmail,
      subject,
      code,
      type,
      newEmail: dto.newEmail,
    });

    return {
      message: 'Mã xác thực mới đã được gửi lại vào email của bạn.',
      email: cleanEmail,
      devCode: process.env.NODE_ENV !== 'production' ? code : undefined,
    };
  }

  async register(dto: RegisterUserDto) {
    const { username, firstName, lastName, phoneNumber, email, password, reCheckPassword } = dto;

    if (!username || !firstName || !lastName || !phoneNumber || !email || !password || !reCheckPassword) {
      throw new BadRequestException('Tất cả các trường thông tin đều là bắt buộc.');
    }

    if (password !== reCheckPassword) {
      throw new BadRequestException('Mật khẩu và xác nhận mật khẩu không khớp.');
    }

    const hasUppercase = /[A-Z]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecialChar = /[^A-Za-z0-9]/.test(password);

    if (password.length < 8 || !hasUppercase || !hasLowercase || !hasNumber || !hasSpecialChar) {
      throw new BadRequestException(
        'Mật khẩu phải dài tối thiểu 8 ký tự, bao gồm ít nhất 1 ký tự in hoa, ít nhất 1 ký tự viết thường, ít nhất 1 ký tự số và ít nhất 1 ký tự đặc biệt.',
      );
    }

    let isPhoneValid = false;
    if (phoneNumber.startsWith('0')) {
      isPhoneValid = phoneNumber.length === 10 && /^\d+$/.test(phoneNumber);
    } else if (phoneNumber.startsWith('+84')) {
      isPhoneValid = phoneNumber.length === 12 && /^\+\d+$/.test(phoneNumber);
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

    const dupCheck = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .input('email', sql.NVarChar, email)
      .query('SELECT username, email FROM Users WHERE username = @username OR email = @email');

    if (dupCheck.recordset.length > 0) {
      const existing = dupCheck.recordset[0];
      if (existing.username === username) {
        throw new BadRequestException('Tên đăng nhập đã tồn tại.');
      }
      if (existing.email === email) {
        throw new BadRequestException('Email đã tồn tại.');
      }
    }

    const hashedPassword = this.hashPassword(password);
    const customerRole = 'customer';

    const result = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .input('password', sql.NVarChar, hashedPassword)
      .input('email', sql.NVarChar, email)
      .input('role', sql.NVarChar, customerRole)
      .input('firstName', sql.NVarChar, firstName)
      .input('lastName', sql.NVarChar, lastName)
      .input('phoneNumber', sql.NVarChar, phoneNumber)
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
      message: 'Đăng ký tài khoản thành công.',
      user: createdUser,
    };
  }

  async login(dto: LoginUserDto) {
    const { username, password } = dto;

    if (!username || !password) {
      throw new BadRequestException('Tên đăng nhập (hoặc email/số điện thoại) và mật khẩu là bắt buộc.');
    }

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

    if (result.recordset.length === 0) {
      throw new BadRequestException('Tài khoản không tồn tại. Vui lòng kiểm tra lại tên đăng nhập, email hoặc số điện thoại.');
    }

    const user = result.recordset[0];

    if (!user.password) {
      throw new BadRequestException(
        'Tài khoản này được đăng ký qua Google hoặc GitHub. Vui lòng chọn đăng nhập bằng Google hoặc GitHub.',
      );
    }

    const isMatch = this.verifyPassword(password, user.password);
    if (!isMatch) {
      throw new BadRequestException('Mật khẩu không chính xác.');
    }

    const token = this.generateUserToken(user);

    return {
      message: 'Đăng nhập thành công.',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        phoneNumber: user.phoneNumber,
        avatarUrl: user.avatarUrl || null,
        gender: user.gender || '',
        dateOfBirth: user.dateOfBirth ? (typeof user.dateOfBirth === 'string' ? user.dateOfBirth.slice(0, 10) : user.dateOfBirth.toISOString?.().slice(0, 10) || String(user.dateOfBirth).slice(0, 10)) : '',
        address: user.address || '',
        organization: user.organization || '',
        citizenId: user.citizenId || '',
        bio: user.bio || '',
        authProvider: user.authProvider || 'local',
      },
    };
  }

  generateUserToken(user: any): string {
    return jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      jwtSecret,
      { expiresIn: '1d' },
    );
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

  async logout() {
    return {
      message: 'Đăng xuất thành công. Hãy xóa token ở client.',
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

    const hashedPassword = this.hashPassword(password);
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
    const finalPassword = password ? this.hashPassword(password) : current.password;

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
