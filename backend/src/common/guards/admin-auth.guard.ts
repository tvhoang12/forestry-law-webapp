import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { jwtSecret, poolPromise, sql } from '../../core/database/database.provider';

const ADMIN_USER_ID = Number(process.env.ADMIN_USER_ID);
const AUTH_COOKIE = 'fl_jwt';

@Injectable()
export class AdminAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!Number.isInteger(ADMIN_USER_ID) || ADMIN_USER_ID <= 0) {
      throw new UnauthorizedException('Tài khoản quản trị chưa được cấu hình.');
    }

    const request = context.switchToHttp().getRequest();
    const cookies = this.parseCookies(request.headers.cookie);
    const bearer = request.headers.authorization;
    const token = cookies[AUTH_COOKIE] || (typeof bearer === 'string' && bearer.startsWith('Bearer ') ? bearer.slice(7) : '');

    if (!token) throw new UnauthorizedException('Yêu cầu đăng nhập quản trị.');

    let decoded: any;
    try {
      decoded = jwt.verify(token, jwtSecret);
    } catch {
      throw new UnauthorizedException('Phiên quản trị không hợp lệ hoặc đã hết hạn.');
    }

    if (Number(decoded?.id) !== ADMIN_USER_ID || decoded?.role !== 'admin') {
      throw new UnauthorizedException('Tài khoản không có quyền quản trị.');
    }

    const pool = await poolPromise;
    const result = await pool?.request()
      .input('id', sql.Int, ADMIN_USER_ID)
      .query('SELECT id, username, role FROM Users WHERE id = @id');
    const user = result?.recordset?.[0];

    if (!user || Number(user.id) !== ADMIN_USER_ID || user.role !== 'admin') {
      throw new UnauthorizedException('Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa.');
    }

    request.user = user;
    return true;
  }

  private parseCookies(header?: string): Record<string, string> {
    return (header || '').split(';').reduce<Record<string, string>>((cookies, part) => {
      const separator = part.indexOf('=');
      if (separator < 0) return cookies;
      const key = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
  }
}