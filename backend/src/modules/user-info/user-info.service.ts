import {
  Injectable,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
  UnauthorizedException,
  OnModuleInit,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { sql, poolPromise } from '../../core/database/database.provider';
import { MailService } from '../../core/mail/mail.service';
import { RedisService } from '../../core/redis/redis.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { RequestChangeEmailDto } from './dto/request-change-email.dto';
import { VerifyChangeEmailDto } from './dto/verify-change-email.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import {
  generateDefaultAvatarSvg,
  deletePhysicalAvatarFile,
  isDefaultAvatarUrl,
} from '../../common/utils/avatar-generator.util';

interface EmailOtpEntry {
  code: string;
  userId: number;
  oldEmail: string;
  newEmail: string;
  expiresAt: number;
}

@Injectable()
export class UserInfoService implements OnModuleInit {
  // In-memory fallback cache for OTP codes with 10-minute validity
  private emailOtpStore = new Map<string, EmailOtpEntry>();

  constructor(private readonly redisService: RedisService) { }

  async onModuleInit() {
    try {
      const pool = await poolPromise;
      if (!pool) return;
      const columnsToAdd = [
        { name: 'gender', type: 'VARCHAR(20) NULL' },
        { name: 'dateOfBirth', type: 'DATE NULL' },
        { name: 'address', type: 'VARCHAR(255) NULL' },
        { name: 'organization', type: 'VARCHAR(255) NULL' },
        { name: 'citizenId', type: 'VARCHAR(50) NULL' },
        { name: 'bio', type: 'TEXT NULL' },
      ];
      for (const col of columnsToAdd) {
        try {
          await pool.request().query(`
            ALTER TABLE \`Users\` ADD COLUMN IF NOT EXISTS \`${col.name}\` ${col.type};
          `);
        } catch (e: any) {
          if (!e.message?.includes('Duplicate column')) {
            try {
              const checkCol = await pool.request().query(`
                SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'users' AND COLUMN_NAME = '${col.name}'
              `);
              if (checkCol.recordset.length === 0) {
                await pool.request().query(`ALTER TABLE \`Users\` ADD COLUMN \`${col.name}\` ${col.type}`);
              }
            } catch { }
          }
        }
      }
    } catch (err: any) {
      console.warn('Notice: Migration of user-info columns:', err.message);
    }
  }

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
    return String(Math.floor(100000 + Math.random() * 900000));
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
   * Lấy thông tin cá nhân của người dùng hiện tại
   */
  async getProfile(userId: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const result = await pool
      .request()
      .input('id', sql.Int, userId)
      .query(`
        SELECT id, username, email, role, firstName, lastName, phoneNumber, avatarUrl,
               gender, dateOfBirth, address, organization, citizenId, bio,
               authProvider, createdAt, updatedAt
        FROM Users
        WHERE id = @id
      `);

    const user = result.recordset?.[0];
    if (!user) {
      throw new NotFoundException('Không tìm thấy thông tin người dùng.');
    }

    let formattedDob = '';
    if (user.dateOfBirth) {
      try {
        if (typeof user.dateOfBirth === 'string') {
          formattedDob = user.dateOfBirth.slice(0, 10);
        } else if (user.dateOfBirth instanceof Date && !isNaN(user.dateOfBirth.getTime())) {
          formattedDob = user.dateOfBirth.toISOString().slice(0, 10);
        } else {
          formattedDob = String(user.dateOfBirth).slice(0, 10);
        }
      } catch {
        formattedDob = '';
      }
    }

    // Nếu người dùng chưa có ảnh đại diện, tự động sinh avatar SVG tạm thời dựa vào 2 ký tự đầu Họ & Tên
    let effectiveAvatarUrl = user.avatarUrl || null;
    if (!effectiveAvatarUrl) {
      effectiveAvatarUrl = generateDefaultAvatarSvg(
        user.id,
        user.firstName,
        user.lastName,
        user.username,
      );
      pool
        .request()
        .input('id', sql.Int, user.id)
        .input('avatarUrl', sql.NVarChar, effectiveAvatarUrl)
        .query('UPDATE Users SET avatarUrl = @avatarUrl, updatedAt = NOW() WHERE id = @id')
        .catch(() => { });
    }

    return {
      success: true,
      statusCode: 200,
      message: 'Lấy thông tin tài khoản thành công',
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        phoneNumber: user.phoneNumber || '',
        avatarUrl: effectiveAvatarUrl,
        gender: user.gender || '',
        dateOfBirth: formattedDob,
        address: user.address || '',
        organization: user.organization || '',
        citizenId: user.citizenId || '',
        bio: user.bio || '',
        authProvider: user.authProvider || 'local',
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    };
  }

  /**
   * Cập nhật thông tin cá nhân (họ tên, số điện thoại, avatar và các trường mở rộng)
   */
  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    // Check user exists
    const check = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, username, firstName, lastName, phoneNumber, avatarUrl, gender, dateOfBirth, address, organization, citizenId, bio FROM Users WHERE id = @id');

    if (check.recordset.length === 0) {
      throw new NotFoundException('Người dùng không tồn tại.');
    }

    const current = check.recordset[0];

    const sanitizeField = (val: any): string | null => {
      if (val === null || val === undefined) return null;
      const str = typeof val === 'string' ? val.trim() : String(val).trim();
      return str.length > 0 ? str : null;
    };

    const finalFirstName = dto.firstName !== undefined ? (sanitizeField(dto.firstName) || current.firstName) : current.firstName;
    const finalLastName = dto.lastName !== undefined ? (sanitizeField(dto.lastName) || current.lastName) : current.lastName;
    const finalPhoneNumber = dto.phoneNumber !== undefined ? (sanitizeField(dto.phoneNumber) || current.phoneNumber) : current.phoneNumber;
    const finalGender = dto.gender !== undefined ? sanitizeField(dto.gender) : current.gender;
    const finalDateOfBirth = dto.dateOfBirth !== undefined ? sanitizeField(dto.dateOfBirth) : current.dateOfBirth;
    const finalAddress = dto.address !== undefined ? sanitizeField(dto.address) : current.address;
    const finalOrganization = dto.organization !== undefined ? sanitizeField(dto.organization) : current.organization;
    const finalCitizenId = dto.citizenId !== undefined ? sanitizeField(dto.citizenId) : current.citizenId;
    const finalBio = dto.bio !== undefined ? sanitizeField(dto.bio) : current.bio;

    // Xử lý logic avatarUrl:
    let finalAvatarUrl: string = current.avatarUrl;
    const isAvatarExplicitlyCleared =
      dto.avatarUrl === null || (typeof dto.avatarUrl === 'string' && dto.avatarUrl.trim() === '');

    if (isAvatarExplicitlyCleared) {
      // Người dùng chủ động gỡ avatar: xóa ảnh cũ trên server và tự động sinh avatar SVG tạm từ Họ & Tên
      deletePhysicalAvatarFile(current.avatarUrl);
      finalAvatarUrl = generateDefaultAvatarSvg(userId, finalFirstName, finalLastName, current.username);
    } else if (dto.avatarUrl !== undefined && typeof dto.avatarUrl === 'string' && dto.avatarUrl.trim().length > 0) {
      const cleanAvatar = dto.avatarUrl.trim();
      if (cleanAvatar !== current.avatarUrl) {
        deletePhysicalAvatarFile(current.avatarUrl);
      }
      finalAvatarUrl = cleanAvatar;
    } else {
      // Trường avatarUrl không gửi lên: nếu người dùng đang dùng avatar tạm mà đổi họ tên, tự động cập nhật lại avatar tạm
      if (isDefaultAvatarUrl(current.avatarUrl)) {
        const nameChanged =
          (dto.firstName !== undefined && finalFirstName !== current.firstName) ||
          (dto.lastName !== undefined && finalLastName !== current.lastName);
        if (nameChanged) {
          deletePhysicalAvatarFile(current.avatarUrl);
          finalAvatarUrl = generateDefaultAvatarSvg(userId, finalFirstName, finalLastName, current.username);
        }
      }
    }

    if (!finalAvatarUrl) {
      finalAvatarUrl = generateDefaultAvatarSvg(userId, finalFirstName, finalLastName, current.username);
    }

    if (finalPhoneNumber) {
      let isPhoneValid = false;
      if (finalPhoneNumber.startsWith('0')) {
        isPhoneValid = finalPhoneNumber.length === 10 && /^\d+$/.test(finalPhoneNumber);
      } else if (finalPhoneNumber.startsWith('+84')) {
        isPhoneValid = finalPhoneNumber.length === 12 && /^\+\d+$/.test(finalPhoneNumber);
      }
      if (!isPhoneValid) {
        throw new BadRequestException(
          'Số điện thoại không đúng định dạng chuẩn (10 chữ số bắt đầu bằng 0, hoặc 12 ký tự bắt đầu bằng +84).',
        );
      }
    }

    await pool
      .request()
      .input('id', sql.Int, userId)
      .input('firstName', sql.NVarChar, finalFirstName || null)
      .input('lastName', sql.NVarChar, finalLastName || null)
      .input('phoneNumber', sql.NVarChar, finalPhoneNumber || null)
      .input('avatarUrl', sql.NVarChar, finalAvatarUrl || null)
      .input('gender', sql.NVarChar, finalGender || null)
      .input('dateOfBirth', sql.NVarChar, finalDateOfBirth || null)
      .input('address', sql.NVarChar, finalAddress || null)
      .input('organization', sql.NVarChar, finalOrganization || null)
      .input('citizenId', sql.NVarChar, finalCitizenId || null)
      .input('bio', sql.NVarChar, finalBio || null)
      .query(`
        UPDATE Users
        SET firstName = @firstName,
            lastName = @lastName,
            phoneNumber = @phoneNumber,
            avatarUrl = @avatarUrl,
            gender = @gender,
            dateOfBirth = @dateOfBirth,
            address = @address,
            organization = @organization,
            citizenId = @citizenId,
            bio = @bio,
            updatedAt = NOW()
        WHERE id = @id
      `);

    return this.getProfile(userId);
  }

  /**
   * Gỡ ảnh đại diện và tự động sinh avatar tạm thời dựa vào 2 ký tự đầu Họ và Tên
   */
  async deleteAvatar(userId: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const check = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, username, firstName, lastName, avatarUrl FROM Users WHERE id = @id');

    const user = check.recordset?.[0];
    if (!user) {
      throw new NotFoundException('Người dùng không tồn tại.');
    }

    // 1. Dọn dẹp file ảnh vật lý cũ trên server nếu có
    deletePhysicalAvatarFile(user.avatarUrl);

    // 2. Tự động sinh avatar SVG tạm mới dựa vào 2 ký tự đầu Họ & Tên
    const newAvatarUrl = generateDefaultAvatarSvg(
      userId,
      user.firstName,
      user.lastName,
      user.username,
    );

    // 3. Cập nhật URL ảnh mới vào CSDL
    await pool
      .request()
      .input('id', sql.Int, userId)
      .input('avatarUrl', sql.NVarChar, newAvatarUrl)
      .query('UPDATE Users SET avatarUrl = @avatarUrl, updatedAt = NOW() WHERE id = @id');

    return {
      success: true,
      statusCode: 200,
      message: 'Đã gỡ ảnh đại diện và tạo avatar mặc định từ họ tên thành công.',
      data: {
        avatarUrl: newAvatarUrl,
      },
    };
  }

  /**
   * Bước 1 Thay Đổi Email: Kiểm tra email mới và gửi mã xác thực về EMAIL CŨ (email hiện tại trong tài khoản)
   */
  async requestChangeEmail(userId: number, dto: RequestChangeEmailDto) {
    const cleanNewEmail = dto.newEmail.trim().toLowerCase();

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const userResult = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, username, email, firstName, lastName FROM Users WHERE id = @id');

    const user = userResult.recordset?.[0];
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng.');
    }

    const oldEmail = user.email.trim().toLowerCase();

    if (oldEmail === cleanNewEmail) {
      throw new BadRequestException('Email mới phải khác với địa chỉ email hiện tại của tài khoản.');
    }

    // Check if new email is already occupied by another account
    const dupCheck = await pool
      .request()
      .input('newEmail', sql.NVarChar, cleanNewEmail)
      .input('userId', sql.Int, userId)
      .query('SELECT id FROM Users WHERE email = @newEmail AND id <> @userId');

    if (dupCheck.recordset.length > 0) {
      throw new BadRequestException('Địa chỉ email mới này đã được sử dụng bởi một tài khoản khác.');
    }

    const code = this.generateOtp();
    const entry: EmailOtpEntry = {
      code,
      userId: user.id,
      oldEmail,
      newEmail: cleanNewEmail,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };

    // Store in Redis with TTL 600 seconds, and fallback to in-memory store
    const redisKey = `otp:change-email:${oldEmail}`;
    const redisUserKey = `otp:change-email:user:${userId}`;
    await this.redisService.set(redisKey, entry, 600);
    await this.redisService.set(redisUserKey, entry, 600);

    this.emailOtpStore.set(`change-email:${oldEmail}`, entry);
    this.emailOtpStore.set(`change-email:user:${userId}`, entry);

    // Gửi mã xác thực về EMAIL CŨ của tài khoản
    await MailService.getInstance().sendVerificationCode({
      to: oldEmail,
      subject: 'Mã xác thực thay đổi địa chỉ email - Cổng Pháp Luật Lâm Nghiệp',
      code,
      type: 'change-email',
      userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.username,
      newEmail: cleanNewEmail,
    });

    return {
      success: true,
      statusCode: 200,
      message: `Mã xác thực đã được gửi về email hiện tại của bạn (${oldEmail}). Vui lòng kiểm tra hộp thư để xác nhận chuyển sang email mới.`,
      data: {
        oldEmail,
        newEmail: cleanNewEmail,
        devCode: process.env.NODE_ENV !== 'production' ? code : undefined,
      },
    };
  }

  /**
   * Bước 2 Thay Đổi Email: Xác thực mã OTP nhận từ email cũ và cập nhật sang email mới
   */
  async verifyChangeEmail(currentUserId: number | null, dto: VerifyChangeEmailDto) {
    const cleanCode = dto.code.trim();
    const cleanNewEmail = dto.newEmail.trim().toLowerCase();
    const cleanOldEmail = dto.email ? dto.email.trim().toLowerCase() : '';

    // Retrieve OTP entry
    let entry: EmailOtpEntry | null = null;

    if (cleanOldEmail) {
      entry = await this.redisService.get<EmailOtpEntry>(`otp:change-email:${cleanOldEmail}`);
      if (!entry) {
        entry = this.emailOtpStore.get(`change-email:${cleanOldEmail}`) || null;
      }
    }

    if (!entry && currentUserId) {
      entry = await this.redisService.get<EmailOtpEntry>(`otp:change-email:user:${currentUserId}`);
      if (!entry) {
        entry = this.emailOtpStore.get(`change-email:user:${currentUserId}`) || null;
      }
    }

    // Fallback: search in memory by newEmail if needed
    if (!entry) {
      for (const val of this.emailOtpStore.values()) {
        if (val.newEmail.toLowerCase() === cleanNewEmail) {
          entry = val;
          break;
        }
      }
    }

    if (!entry) {
      throw new BadRequestException('Mã xác thực không tồn tại hoặc đã hết hạn (quá 10 phút). Vui lòng yêu cầu gửi lại.');
    }

    if (Date.now() > entry.expiresAt) {
      this.clearOtp(entry);
      throw new BadRequestException('Mã xác thực đã hết hạn. Vui lòng gửi lại yêu cầu đổi email mới.');
    }

    if (entry.code !== cleanCode) {
      throw new BadRequestException('Mã xác thực không chính xác. Vui lòng kiểm tra lại email cũ của bạn.');
    }

    if (entry.newEmail.toLowerCase() !== cleanNewEmail) {
      throw new BadRequestException('Địa chỉ email mới không khớp với yêu cầu thay đổi.');
    }

    if (currentUserId && Number(entry.userId) !== Number(currentUserId)) {
      throw new BadRequestException('Mã xác thực không thuộc về tài khoản hiện tại.');
    }

    const targetUserId = currentUserId || entry.userId;

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    // Final check for duplicates before applying update
    const dupCheck = await pool
      .request()
      .input('newEmail', sql.NVarChar, cleanNewEmail)
      .input('userId', sql.Int, targetUserId)
      .query('SELECT id FROM Users WHERE email = @newEmail AND id <> @userId');

    if (dupCheck.recordset.length > 0) {
      this.clearOtp(entry);
      throw new BadRequestException('Địa chỉ email này đã được sử dụng bởi một tài khoản khác.');
    }

    // Cập nhật sang email mới
    await pool
      .request()
      .input('userId', sql.Int, targetUserId)
      .input('newEmail', sql.NVarChar, cleanNewEmail)
      .query(`
        UPDATE Users
        SET email = @newEmail,
            updatedAt = NOW()
        WHERE id = @userId
      `);

    // Clean up OTP state
    this.clearOtp(entry);

    const updatedProfile = await this.getProfile(targetUserId);

    return {
      success: true,
      statusCode: 200,
      message: 'Địa chỉ email đã được thay đổi thành công!',
      data: updatedProfile.data,
    };
  }

  /**
   * Gửi lại mã xác thực đổi email về email cũ
   */
  async resendChangeEmailCode(userId: number, newEmail: string) {
    if (!newEmail) {
      throw new BadRequestException('Email mới là bắt buộc.');
    }
    return this.requestChangeEmail(userId, { newEmail });
  }

  /**
   * Đổi mật khẩu tài khoản cho người dùng đã đăng nhập
   */
  async changePassword(userId: number, dto: ChangePasswordDto) {
    const { currentPassword, newPassword, confirmPassword } = dto;

    if (!currentPassword || !newPassword || !confirmPassword) {
      throw new BadRequestException('Tất cả các trường mật khẩu đều là bắt buộc.');
    }

    if (newPassword !== confirmPassword) {
      throw new BadRequestException('Mật khẩu mới và xác nhận mật khẩu không khớp.');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác với mật khẩu hiện tại.');
    }

    this.validatePasswordStrength(newPassword);

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const check = await pool
      .request()
      .input('id', sql.Int, userId)
      .query('SELECT id, password, authProvider FROM Users WHERE id = @id');

    const user = check.recordset?.[0];
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng.');
    }

    if (!user.password) {
      throw new BadRequestException(
        'Tài khoản này được đăng ký thông qua mạng xã hội (Google / GitHub) và chưa thiết lập mật khẩu.',
      );
    }

    const isMatch = this.verifyPassword(currentPassword, user.password);
    if (!isMatch) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
    }

    const hashedNewPassword = this.hashPassword(newPassword);

    await pool
      .request()
      .input('id', sql.Int, userId)
      .input('password', sql.NVarChar, hashedNewPassword)
      .query(`
        UPDATE Users
        SET password = @password,
            updatedAt = NOW()
        WHERE id = @id
      `);

    return {
      success: true,
      statusCode: 200,
      message: 'Đổi mật khẩu thành công! Hãy ghi nhớ mật khẩu mới của bạn.',
    };
  }

  // ============================================================
  // USER SAVED NEWS & NEWS HISTORY (DATABASE PERSISTENCE)
  // ============================================================

  async getSavedNews(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT COALESCE(n.id, sn.newsId) AS id, n.title, n.content, n.mediaUrl, n.mediaType, n.categoryName, n.createdAt, sn.createdAt AS savedAt
        FROM UserSavedNews sn
        LEFT JOIN News n ON sn.newsId = n.id
        WHERE sn.userId = @userId
        ORDER BY sn.createdAt DESC
      `);
    return {
      success: true,
      data: result.recordset || [],
    };
  }

  async saveNews(userId: number, newsId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('newsId', sql.Int, newsId)
      .query(`
        INSERT IGNORE INTO UserSavedNews (userId, newsId, createdAt)
        VALUES (@userId, @newsId, NOW())
      `);
    return { success: true, message: 'Đã lưu bài viết vào tài khoản thành công.' };
  }

  async unsaveNews(userId: number, newsId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('newsId', sql.Int, newsId)
      .query('DELETE FROM UserSavedNews WHERE userId = @userId AND newsId = @newsId');
    return { success: true, message: 'Đã bỏ lưu bài viết.' };
  }

  async getNewsHistory(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT COALESCE(n.id, nh.newsId) AS id, n.title, n.content, n.mediaUrl, n.mediaType, n.categoryName, n.createdAt, nh.viewedAt
        FROM UserNewsHistory nh
        LEFT JOIN News n ON nh.newsId = n.id
        WHERE nh.userId = @userId
        ORDER BY nh.viewedAt DESC
        LIMIT 30
      `);
    return {
      success: true,
      data: result.recordset || [],
    };
  }

  async recordNewsHistory(userId: number, newsId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('newsId', sql.Int, newsId)
      .query(`
        INSERT INTO UserNewsHistory (userId, newsId, viewedAt)
        VALUES (@userId, @newsId, NOW())
        ON DUPLICATE KEY UPDATE viewedAt = NOW()
      `);
    return { success: true };
  }

  async clearNewsHistory(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .query('DELETE FROM UserNewsHistory WHERE userId = @userId');
    return { success: true, message: 'Đã xóa toàn bộ lịch sử xem bài viết.' };
  }

  // ============================================================
  // USER SAVED DOCUMENTS & DOCUMENT HISTORY (DATABASE PERSISTENCE)
  // ============================================================

  async getSavedDocuments(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT COALESCE(d.id, sd.documentId) AS id, d.title, d.description, d.documentNumber, d.issueDate, d.fileUrl, d.fileType, d.createdAt, sd.createdAt AS savedAt
        FROM UserSavedDocuments sd
        LEFT JOIN LegalDocuments d ON sd.documentId = d.id
        WHERE sd.userId = @userId
        ORDER BY sd.createdAt DESC
      `);
    return {
      success: true,
      data: result.recordset || [],
    };
  }

  async saveDocument(userId: number, documentId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('documentId', sql.Int, documentId)
      .query(`
        INSERT IGNORE INTO UserSavedDocuments (userId, documentId, createdAt)
        VALUES (@userId, @documentId, NOW())
      `);
    return { success: true, message: 'Đã lưu văn bản vào hồ sơ thành công.' };
  }

  async unsaveDocument(userId: number, documentId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('documentId', sql.Int, documentId)
      .query('DELETE FROM UserSavedDocuments WHERE userId = @userId AND documentId = @documentId');
    return { success: true, message: 'Đã bỏ lưu văn bản.' };
  }

  async getDocumentHistory(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT COALESCE(d.id, dh.documentId) AS id, d.title, d.description, d.documentNumber, d.issueDate, d.fileUrl, d.fileType, d.createdAt, dh.viewedAt
        FROM UserDocumentHistory dh
        LEFT JOIN LegalDocuments d ON dh.documentId = d.id
        WHERE dh.userId = @userId
        ORDER BY dh.viewedAt DESC
        LIMIT 30
      `);
    return {
      success: true,
      data: result.recordset || [],
    };
  }

  async recordDocumentHistory(userId: number, documentId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('documentId', sql.Int, documentId)
      .query(`
        INSERT INTO UserDocumentHistory (userId, documentId, viewedAt)
        VALUES (@userId, @documentId, NOW())
        ON DUPLICATE KEY UPDATE viewedAt = NOW()
      `);
    return { success: true };
  }

  async clearDocumentHistory(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .query('DELETE FROM UserDocumentHistory WHERE userId = @userId');
    return { success: true, message: 'Đã xóa toàn bộ lịch sử xem văn bản.' };
  }

  // ============================================================
  // USER APPOINTMENTS (DATABASE PERSISTENCE)
  // ============================================================

  async getUserAppointments(userId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    const result = await pool
      .request()
      .input('userId', sql.Int, userId)
      .query(`
        SELECT id, userId, clientName, clientEmail, clientPhone, lawyerId, appointmentDate, description, status, createdAt, updatedAt
        FROM Appointments
        WHERE userId = @userId
        ORDER BY appointmentDate DESC, createdAt DESC
      `);
    return {
      success: true,
      data: result.recordset || [],
    };
  }

  async cancelUserAppointment(userId: number, appointmentId: number) {
    const pool = await poolPromise;
    if (!pool) throw new InternalServerErrorException('Không thể kết nối cơ sở dữ liệu.');
    await pool
      .request()
      .input('userId', sql.Int, userId)
      .input('id', sql.Int, appointmentId)
      .query("UPDATE Appointments SET status = 'Cancelled', updatedAt = NOW() WHERE id = @id AND userId = @userId");
    return { success: true, message: 'Đã hủy lịch hẹn tư vấn.' };
  }

  private async clearOtp(entry: EmailOtpEntry) {
    const oldEmailKey = `otp:change-email:${entry.oldEmail}`;
    const userKey = `otp:change-email:user:${entry.userId}`;
    await this.redisService.del(oldEmailKey);
    await this.redisService.del(userKey);
    this.emailOtpStore.delete(`change-email:${entry.oldEmail}`);
    this.emailOtpStore.delete(`change-email:user:${entry.userId}`);
  }
}
