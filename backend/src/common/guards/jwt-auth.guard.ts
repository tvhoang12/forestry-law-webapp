import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { poolPromise, sql } from '../../core/database/database.provider';
import { httpError } from '../utils/http-error.util';
import { AuthErrorCode, extractSessionToken, verifyActiveSessionToken } from '../security/session-token.util';

/** Yêu cầu người dùng đã đăng nhập bằng JWT, gửi qua header `Authorization: Bearer <jwt>` hoặc cookie HttpOnly `fl_jwt` */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const claims = await verifyActiveSessionToken(extractSessionToken(request.headers));

    const pool = await poolPromise;
    if (!pool) {
      throw httpError(HttpStatus.INTERNAL_SERVER_ERROR, 'DB_UNAVAILABLE', 'Không thể kết nối đến cơ sở dữ liệu.');
    }
    const result = await pool
      .request()
      .input('id', sql.Int, claims.id)
      .query('SELECT id, username, email, role, firstName, lastName, phoneNumber, avatarUrl FROM Users WHERE id = @id');
    const user = result?.recordset?.[0];
    if (!user) {
      throw httpError(
        HttpStatus.UNAUTHORIZED,
        AuthErrorCode.ACCOUNT_NOT_FOUND,
        'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.',
      );
    }
    request.user = user;
    return true;
  }
}
