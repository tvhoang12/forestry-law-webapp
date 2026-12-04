import { HttpStatus } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { jwtSecret } from '../../core/database/database.provider';
import { httpError } from '../utils/http-error.util';
import { AUTH_COOKIE, parseCookies } from '../utils/cookie.util';
import { getSessionTtlSeconds } from './session-ttl.util';

/**
 * JWT phiên đăng nhập: ký, lấy ra từ request và kiểm tra. Mọi guard và endpoint phiên dùng chung
 * các hàm này.
 *
 * Request mang JWT theo một trong hai cách:
 *   1. header `Authorization: Bearer <jwt>` (client gọi API trực tiếp);
 *   2. cookie HttpOnly `fl_jwt` (trình duyệt, do /api/user/login, /api/auth/signin hoặc callback OAuth đặt).
 * Có header Bearer thì dùng header (kể cả khi token trong header sai: trả 401, không chuyển sang cookie).
 */

export const AuthErrorCode = {
  REQUIRED: 'AUTH_REQUIRED',
  SESSION_INVALID: 'AUTH_SESSION_INVALID',
  ACCOUNT_NOT_FOUND: 'AUTH_ACCOUNT_NOT_FOUND',
} as const;

export interface SessionClaims {
  id: number;
  username?: string;
  role?: string;
  iat?: number;
  exp?: number;
  [claim: string]: unknown;
}

type HeaderBag = Record<string, string | string[] | undefined>;

/** Ký JWT phiên cho một người dùng; hạn dùng theo JWT_EXPIRES_IN (mặc định 1 ngày). */
export function signSessionToken(user: { id: number | string; username: string; role: string }): string {
  return jwt.sign({ id: user.id, username: user.username, role: user.role }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: getSessionTtlSeconds(),
  });
}

/** JWT trong request: header Bearer nếu có, nếu không thì cookie `fl_jwt`; không có thì chuỗi rỗng. */
export function extractSessionToken(headers: HeaderBag): string {
  const authorization = headers['authorization'];
  if (typeof authorization === 'string') {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }
  return parseCookies(headers['cookie'])[AUTH_COOKIE] || '';
}

/**
 * Kiểm tra JWT phiên (chữ ký HS256, hạn dùng, id người dùng hợp lệ).
 * Thiếu token: 401 AUTH_REQUIRED. Token sai hoặc hết hạn: 401 AUTH_SESSION_INVALID.
 */
export function verifySessionToken(
  token: string,
  messages: { required?: string; invalid?: string } = {},
): SessionClaims {
  if (!token) {
    throw httpError(
      HttpStatus.UNAUTHORIZED,
      AuthErrorCode.REQUIRED,
      messages.required || 'Yêu cầu đăng nhập trước khi thực hiện hành động này.',
    );
  }
  let decoded: unknown;
  try {
    decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw httpError(
      HttpStatus.UNAUTHORIZED,
      AuthErrorCode.SESSION_INVALID,
      messages.invalid || 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
    );
  }
  const claims = (decoded && typeof decoded === 'object' ? decoded : {}) as Record<string, unknown>;
  const id = Number(claims.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw httpError(HttpStatus.UNAUTHORIZED, AuthErrorCode.SESSION_INVALID, 'Thông tin phiên đăng nhập không hợp lệ.');
  }
  return { ...claims, id } as SessionClaims;
}
