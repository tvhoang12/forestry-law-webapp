import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { poolPromise, sql } from '../../core/database/database.provider';

import { getAdminUserId } from '../utils/admin.util';
import { httpError } from '../utils/http-error.util';
import { extractSessionToken, verifyActiveSessionToken } from '../security/session-token.util';

/**
 * Chỉ cho quản trị viên (id = ADMIN_USER_ID và role 'admin', kiểm tra cả trong JWT lẫn bảng Users).
 * JWT gửi qua header `Authorization: Bearer <jwt>` hoặc cookie HttpOnly `fl_jwt`. Khóa API không bao
 * giờ mang quyền quản trị.
 *
 * Lỗi (đều 401 trừ khi ghi khác): ADMIN_NOT_CONFIGURED, AUTH_REQUIRED, AUTH_SESSION_INVALID (kể cả
 * phiên đã đăng xuất),
 * 403 ADMIN_REQUIRED (phiên hợp lệ nhưng không phải quản trị viên: không xóa phiên của người dùng),
 * ADMIN_ACCOUNT_INVALID (tài khoản quản trị không còn hợp lệ), 500 DB_UNAVAILABLE.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const ADMIN_USER_ID = getAdminUserId();
    if (ADMIN_USER_ID === null) {
      throw httpError(HttpStatus.UNAUTHORIZED, 'ADMIN_NOT_CONFIGURED', 'Tài khoản quản trị chưa được cấu hình.');
    }

    const request = context.switchToHttp().getRequest();
    const claims = await verifyActiveSessionToken(extractSessionToken(request.headers), {
      required: 'Yêu cầu đăng nhập quản trị.',
      invalid: 'Phiên quản trị không hợp lệ hoặc đã hết hạn.',
    });

    if (claims.id !== ADMIN_USER_ID || claims.role !== 'admin') {
      throw httpError(HttpStatus.FORBIDDEN, 'ADMIN_REQUIRED', 'Tài khoản không có quyền quản trị.');
    }

    const pool = await poolPromise;
    if (!pool) {
      throw httpError(HttpStatus.INTERNAL_SERVER_ERROR, 'DB_UNAVAILABLE', 'Không thể kết nối đến cơ sở dữ liệu.');
    }
    const result = await pool
      .request()
      .input('id', sql.Int, ADMIN_USER_ID)
      .query('SELECT id, username, role FROM Users WHERE id = @id');
    const user = result?.recordset?.[0];

    if (!user || Number(user.id) !== ADMIN_USER_ID || user.role !== 'admin') {
      throw httpError(
        HttpStatus.UNAUTHORIZED,
        'ADMIN_ACCOUNT_INVALID',
        'Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa.',
      );
    }

    request.user = user;
    return true;
  }
}
