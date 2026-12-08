import { HttpStatus } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { jwtSecret } from '../../core/database/database.provider';
import { httpError } from '../utils/http-error.util';
import { AUTH_COOKIE, parseCookies } from '../utils/cookie.util';
import { getSessionTtlSeconds } from './session-ttl.util';
import { isSessionRevoked, revokeSession, SESSION_JTI_PATTERN, SESSION_REVOKED_MESSAGE } from './session-revocation.util';

/** JWT phiên đăng nhập: ký, lấy ra từ request và kiểm tra */

export const AuthErrorCode = {
  REQUIRED: 'AUTH_REQUIRED',
  SESSION_INVALID: 'AUTH_SESSION_INVALID',
  ACCOUNT_NOT_FOUND: 'AUTH_ACCOUNT_NOT_FOUND',
} as const;

export interface SessionClaims {
  id: number;
  jti: string;
  username?: string;
  role?: string;
  iat?: number;
  exp?: number;
  [claim: string]: unknown;
}

type HeaderBag = Record<string, string | string[] | undefined>;

/** Ký JWT phiên cho một người dùng; hạn dùng theo JWT_EXPIRES_IN (mặc định 1 ngày), `jti` ngẫu nhiên */
export function signSessionToken(user: { id: number | string; username: string; role: string }): string {
  return jwt.sign({ id: user.id, username: user.username, role: user.role }, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: getSessionTtlSeconds(),
    jwtid: randomUUID(),
  });
}

/** JWT trong request: header Bearer nếu có, nếu không thì cookie `fl_jwt`; không có thì chuỗi rỗng */
export function extractSessionToken(headers: HeaderBag): string {
  const authorization = headers['authorization'];
  if (typeof authorization === 'string') {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }
  return parseCookies(headers['cookie'])[AUTH_COOKIE] || '';
}

/** Kiểm tra JWT phiên (chữ ký HS256, hạn dùng, id người dùng và `jti` hợp lệ), không kiểm tra đăng xuất */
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
  if (typeof claims.jti !== 'string' || !SESSION_JTI_PATTERN.test(claims.jti)) {
    throw httpError(
      HttpStatus.UNAUTHORIZED,
      AuthErrorCode.SESSION_INVALID,
      'Phiên đăng nhập không còn được hỗ trợ. Vui lòng đăng nhập lại.',
    );
  }
  return { ...claims, id, jti: claims.jti } as SessionClaims;
}

/** Như verifySessionToken, thêm điều kiện phiên chưa đăng xuất (jti không nằm trong RevokedSessions) */
export async function verifyActiveSessionToken(
  token: string,
  messages: { required?: string; invalid?: string } = {},
): Promise<SessionClaims> {
  const claims = verifySessionToken(token, messages);
  if (await isSessionRevoked(claims.jti)) {
    throw httpError(HttpStatus.UNAUTHORIZED, AuthErrorCode.SESSION_INVALID, SESSION_REVOKED_MESSAGE);
  }
  return claims;
}

/** JWT phiên có trong request, từ header Bearer và từ cookie `fl_jwt` (bỏ trùng) */
function extractAllSessionTokens(headers: HeaderBag): string[] {
  const tokens: string[] = [];
  const authorization = headers['authorization'];
  if (typeof authorization === 'string') {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) tokens.push(match[1].trim());
  }
  const cookie = parseCookies(headers['cookie'])[AUTH_COOKIE];
  if (cookie) tokens.push(cookie);
  return [...new Set(tokens.filter(Boolean))];
}

/** Đăng xuất (POST /api/user/logout và /api/auth/signout): thu hồi mọi JWT phiên hợp lệ có trong request (header Bearer và cookie fl_jwt) để token đó không dùng lại được dù chưa hết hạn */
export async function revokeRequestSessions(headers: HeaderBag): Promise<number> {
  let revoked = 0;
  for (const token of extractAllSessionTokens(headers)) {
    let claims: SessionClaims;
    try {
      claims = verifySessionToken(token);
    } catch {
      continue;
    }
    await revokeSession({ jti: claims.jti, userId: claims.id, expiresAtUnix: Number(claims.exp) });
    revoked += 1;
  }
  return revoked;
}
