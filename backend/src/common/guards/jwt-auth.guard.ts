import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { jwtSecret, poolPromise, sql } from '../../core/database/database.provider';

const AUTH_COOKIE = 'fl_jwt';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const bearer = request.headers.authorization;
    let bearerToken = '';
    if (typeof bearer === 'string') {
      const match = bearer.match(/^Bearer\s+(.+)$/i);
      if (match) {
        bearerToken = match[1].trim();
      }
    }

    const cookies = this.parseCookies(request.headers.cookie);
    const token = bearerToken || cookies[AUTH_COOKIE] || '';

    if (!token) {
      throw new UnauthorizedException('Yêu cầu đăng nhập trước khi thực hiện hành động này.');
    }

    let decoded: any;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }

    if (!decoded || !decoded.id) {
      throw new UnauthorizedException('Thông tin phiên đăng nhập không hợp lệ.');
    }

    const pool = await poolPromise;
    if (pool) {
      const result = await pool
        .request()
        .input('id', sql.Int, decoded.id)
        .query('SELECT id, username, email, role, firstName, lastName, phoneNumber, avatarUrl FROM Users WHERE id = @id');
      const user = result?.recordset?.[0];
      if (!user) {
        throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.');
      }
      request.user = user;
    } else {
      request.user = decoded;
    }

    return true;
  }

  private parseCookies(header?: string): Record<string, string> {
    return (header || '').split(';').reduce<Record<string, string>>((cookies, part) => {
      const separator = part.indexOf('=');
      if (separator < 0) return cookies;
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
      return cookies;
    }, {});
  }
}
