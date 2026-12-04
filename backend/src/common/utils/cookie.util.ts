import type { Response } from 'express';
import { getSessionTtlSeconds } from '../security/session-ttl.util';

/**
 * Cookie của backend, một nơi duy nhất quy định thuộc tính:
 *
 * - `fl_jwt`: phiên đăng nhập trên trình duyệt. HttpOnly (JavaScript không đọc được), SameSite=Strict
 *   (trình duyệt không gửi kèm request do trang khác khởi tạo, chống CSRF), Path=/, Secure khi
 *   NODE_ENV=production, sống bằng thời hạn JWT (mặc định 1 ngày, xem session-ttl.util.ts).
 * - `fl_oauth_state`: `state` của lượt đăng nhập OAuth. SameSite=Lax vì cookie này phải đi kèm lần
 *   Google/GitHub chuyển hướng trình duyệt về callback (điều hướng GET từ trang khác).
 */
export const AUTH_COOKIE = 'fl_jwt';

export interface AppCookieOptions {
  httpOnly: boolean;
  sameSite: 'strict' | 'lax';
  secure: boolean;
  path: string;
  /** Mili giây (quy ước của Express res.cookie). */
  maxAge?: number;
}

function isSecureCookie(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function authCookieOptions(): AppCookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: isSecureCookie(),
    path: '/',
    maxAge: getSessionTtlSeconds() * 1000,
  };
}

/** Thuộc tính cookie `state` OAuth (SameSite=Lax), sống `maxAgeMs` mili giây. */
export function oauthStateCookieOptions(maxAgeMs?: number): AppCookieOptions {
  const options: AppCookieOptions = { httpOnly: true, sameSite: 'lax', secure: isSecureCookie(), path: '/' };
  if (maxAgeMs !== undefined) options.maxAge = maxAgeMs;
  return options;
}

/** Đặt cookie phiên `fl_jwt` chứa JWT vừa cấp. */
export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE, token, authCookieOptions());
}

/** Xóa cookie phiên `fl_jwt` (cùng Path/SameSite/Secure với lúc đặt để trình duyệt nhận ra đúng cookie). */
export function clearAuthCookie(res: Response): void {
  const { maxAge: _ignored, ...options } = authCookieOptions();
  res.clearCookie(AUTH_COOKIE, options);
}

/** Tách header Cookie thành bảng tên -> giá trị (giá trị đã giải mã URL nếu hợp lệ). */
export function parseCookies(header?: string | string[]): Record<string, string> {
  const text = Array.isArray(header) ? header.join('; ') : header || '';
  return text.split(';').reduce<Record<string, string>>((cookies, part) => {
    const separator = part.indexOf('=');
    if (separator < 0) return cookies;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!key) return cookies;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      // Giá trị không phải chuỗi mã hóa URL hợp lệ: giữ nguyên văn như trình duyệt gửi.
      cookies[key] = value;
    }
    return cookies;
  }, {});
}
