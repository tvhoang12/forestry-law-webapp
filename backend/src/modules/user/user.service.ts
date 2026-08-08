import { Injectable, BadRequestException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { sql, poolPromise, jwtSecret } from '../../core/database/database.provider';
import { RegisterUserDto } from './dto/register-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UserService {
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
        OUTPUT INSERTED.id, INSERTED.username, INSERTED.email, INSERTED.role, INSERTED.firstName, INSERTED.lastName, INSERTED.phoneNumber, INSERTED.createdAt
        VALUES (@username, @password, @email, @role, @firstName, @lastName, @phoneNumber, GETDATE(), GETDATE())
      `);

    return {
      message: 'Đăng ký tài khoản thành công.',
      user: result.recordset[0],
    };
  }

  async login(dto: LoginUserDto) {
    const { username, password } = dto;

    if (!username || !password) {
      throw new BadRequestException('Tên đăng nhập và mật khẩu là bắt buộc.');
    }

    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const result = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .query('SELECT * FROM Users WHERE username = @username');

    if (result.recordset.length === 0) {
      throw new BadRequestException('Người dùng không tồn tại');
    }

    const user = result.recordset[0];

    const isMatch = this.verifyPassword(password, user.password);
    if (!isMatch) {
      throw new BadRequestException('Password sai');
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      jwtSecret,
      { expiresIn: '1d' },
    );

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
      },
    };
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
        OUTPUT INSERTED.id, INSERTED.username, INSERTED.email, INSERTED.role, INSERTED.firstName, INSERTED.lastName, INSERTED.phoneNumber, INSERTED.createdAt
        VALUES (@username, @password, @email, @role, @firstName, @lastName, @phoneNumber, GETDATE(), GETDATE())
      `);

    return {
      message: 'Tạo tài khoản thành công (Admin).',
      user: result.recordset[0],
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

    const result = await pool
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
            updatedAt = GETDATE()
        OUTPUT INSERTED.id, INSERTED.username, INSERTED.email, INSERTED.role, INSERTED.firstName, INSERTED.lastName, INSERTED.phoneNumber, INSERTED.updatedAt
        WHERE id = @id
      `);

    return {
      message: 'Cập nhật thông tin người dùng thành công.',
      user: result.recordset[0],
    };
  }

  async remove(id: number) {
    const pool = await poolPromise;
    if (!pool) {
      throw new InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
    }

    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM Users OUTPUT DELETED.id WHERE id = @id');

    if (result.recordset.length === 0) {
      throw new NotFoundException('Không tìm thấy người dùng.');
    }

    return {
      message: `Xóa người dùng ID ${id} thành công.`,
    };
  }
}
