"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const common_1 = require("@nestjs/common");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const database_provider_1 = require("../../core/database/database.provider");
let UserService = class UserService {
    hashPassword(password) {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
        return `${salt}:${hash}`;
    }
    verifyPassword(password, storedPassword) {
        if (!storedPassword || !storedPassword.includes(':')) {
            return false;
        }
        const [salt, originalHash] = storedPassword.split(':');
        const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
        return hash === originalHash;
    }
    async register(dto) {
        const { username, firstName, lastName, phoneNumber, email, password, reCheckPassword } = dto;
        if (!username || !firstName || !lastName || !phoneNumber || !email || !password || !reCheckPassword) {
            throw new common_1.BadRequestException('Tất cả các trường thông tin đều là bắt buộc.');
        }
        if (password !== reCheckPassword) {
            throw new common_1.BadRequestException('Mật khẩu và xác nhận mật khẩu không khớp.');
        }
        const hasUppercase = /[A-Z]/.test(password);
        const hasLowercase = /[a-z]/.test(password);
        const hasNumber = /[0-9]/.test(password);
        const hasSpecialChar = /[^A-Za-z0-9]/.test(password);
        if (password.length < 8 || !hasUppercase || !hasLowercase || !hasNumber || !hasSpecialChar) {
            throw new common_1.BadRequestException('Mật khẩu phải dài tối thiểu 8 ký tự, bao gồm ít nhất 1 ký tự in hoa, ít nhất 1 ký tự viết thường, ít nhất 1 ký tự số và ít nhất 1 ký tự đặc biệt.');
        }
        let isPhoneValid = false;
        if (phoneNumber.startsWith('0')) {
            isPhoneValid = phoneNumber.length === 10 && /^\d+$/.test(phoneNumber);
        }
        else if (phoneNumber.startsWith('+84')) {
            isPhoneValid = phoneNumber.length === 12 && /^\+\d+$/.test(phoneNumber);
        }
        if (!isPhoneValid) {
            throw new common_1.BadRequestException('Số điện thoại không đúng định dạng chuẩn (10 chữ số bắt đầu bằng 0, hoặc 12 ký tự bắt đầu bằng +84).');
        }
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
        }
        const dupCheck = await pool
            .request()
            .input('username', database_provider_1.sql.NVarChar, username)
            .input('email', database_provider_1.sql.NVarChar, email)
            .query('SELECT username, email FROM Users WHERE username = @username OR email = @email');
        if (dupCheck.recordset.length > 0) {
            const existing = dupCheck.recordset[0];
            if (existing.username === username) {
                throw new common_1.BadRequestException('Tên đăng nhập đã tồn tại.');
            }
            if (existing.email === email) {
                throw new common_1.BadRequestException('Email đã tồn tại.');
            }
        }
        const hashedPassword = this.hashPassword(password);
        const customerRole = 'customer';
        const result = await pool
            .request()
            .input('username', database_provider_1.sql.NVarChar, username)
            .input('password', database_provider_1.sql.NVarChar, hashedPassword)
            .input('email', database_provider_1.sql.NVarChar, email)
            .input('role', database_provider_1.sql.NVarChar, customerRole)
            .input('firstName', database_provider_1.sql.NVarChar, firstName)
            .input('lastName', database_provider_1.sql.NVarChar, lastName)
            .input('phoneNumber', database_provider_1.sql.NVarChar, phoneNumber)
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
    async login(dto) {
        const { username, password } = dto;
        if (!username || !password) {
            throw new common_1.BadRequestException('Tên đăng nhập và mật khẩu là bắt buộc.');
        }
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
        }
        const result = await pool
            .request()
            .input('username', database_provider_1.sql.NVarChar, username)
            .query('SELECT * FROM Users WHERE username = @username');
        if (result.recordset.length === 0) {
            throw new common_1.BadRequestException('Người dùng không tồn tại');
        }
        const user = result.recordset[0];
        const isMatch = this.verifyPassword(password, user.password);
        if (!isMatch) {
            throw new common_1.BadRequestException('Password sai');
        }
        const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, database_provider_1.jwtSecret, { expiresIn: '1d' });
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
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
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
    async findOne(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
        }
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .query(`
        SELECT id, username, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt 
        FROM Users 
        WHERE id = @id
      `);
        if (result.recordset.length === 0) {
            throw new common_1.NotFoundException('Không tìm thấy người dùng.');
        }
        return {
            message: 'Thông tin người dùng',
            data: result.recordset[0],
        };
    }
    async create(dto) {
        const { username, email, password, role, firstName, lastName, phoneNumber } = dto;
        if (!username || !email || !password || !role) {
            throw new common_1.BadRequestException('Username, email, password, and role are required.');
        }
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
        }
        const dupCheck = await pool
            .request()
            .input('username', database_provider_1.sql.NVarChar, username)
            .query('SELECT id FROM Users WHERE username = @username');
        if (dupCheck.recordset.length > 0) {
            throw new common_1.BadRequestException('Tên đăng nhập đã tồn tại.');
        }
        const hashedPassword = this.hashPassword(password);
        const result = await pool
            .request()
            .input('username', database_provider_1.sql.NVarChar, username)
            .input('password', database_provider_1.sql.NVarChar, hashedPassword)
            .input('email', database_provider_1.sql.NVarChar, email)
            .input('role', database_provider_1.sql.NVarChar, role)
            .input('firstName', database_provider_1.sql.NVarChar, firstName || null)
            .input('lastName', database_provider_1.sql.NVarChar, lastName || null)
            .input('phoneNumber', database_provider_1.sql.NVarChar, phoneNumber || null)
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
    async update(id, dto) {
        const { email, role, firstName, lastName, phoneNumber, password } = dto;
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
        }
        const checkResult = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .query('SELECT * FROM Users WHERE id = @id');
        if (checkResult.recordset.length === 0) {
            throw new common_1.NotFoundException('Không tìm thấy người dùng.');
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
            .input('id', database_provider_1.sql.Int, id)
            .input('email', database_provider_1.sql.NVarChar, finalEmail)
            .input('role', database_provider_1.sql.NVarChar, finalRole)
            .input('firstName', database_provider_1.sql.NVarChar, finalFirstName)
            .input('lastName', database_provider_1.sql.NVarChar, finalLastName)
            .input('phoneNumber', database_provider_1.sql.NVarChar, finalPhoneNumber)
            .input('password', database_provider_1.sql.NVarChar, finalPassword)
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
    async remove(id) {
        const pool = await database_provider_1.poolPromise;
        if (!pool) {
            throw new common_1.InternalServerErrorException('Không thể kết nối đến cơ sở dữ liệu.');
        }
        const result = await pool
            .request()
            .input('id', database_provider_1.sql.Int, id)
            .query('DELETE FROM Users OUTPUT DELETED.id WHERE id = @id');
        if (result.recordset.length === 0) {
            throw new common_1.NotFoundException('Không tìm thấy người dùng.');
        }
        return {
            message: `Xóa người dùng ID ${id} thành công.`,
        };
    }
};
exports.UserService = UserService;
exports.UserService = UserService = __decorate([
    (0, common_1.Injectable)()
], UserService);
//# sourceMappingURL=user.service.js.map