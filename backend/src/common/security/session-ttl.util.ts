import { HttpStatus } from '@nestjs/common';
import { httpError } from '../utils/http-error.util';

/**
 * Thời hạn phiên đăng nhập: dùng chung cho hạn của JWT và Max-Age của cookie fl_jwt, để cookie
 * không sống lâu hơn token bên trong.
 *
 * Đọc từ JWT_EXPIRES_IN lúc dùng. Không đặt biến này thì phiên sống 1 ngày. Đặt mà sai định dạng
 * thì báo lỗi (main.ts gọi hàm này lúc khởi động để backend dừng ngay nếu cấu hình sai).
 * Định dạng: <số><đơn vị>, đơn vị s (giây), m (phút), h (giờ), d (ngày); chỉ có số thì tính là giây.
 * Giới hạn từ 60 giây đến 30 ngày.
 */
export const DEFAULT_SESSION_TTL_SECONDS = 24 * 60 * 60;
export const MIN_SESSION_TTL_SECONDS = 60;
export const MAX_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const UNIT_SECONDS: Record<string, number> = { s: 1, m: 60, h: 60 * 60, d: 24 * 60 * 60 };

export function getSessionTtlSeconds(): number {
  const raw = process.env.JWT_EXPIRES_IN?.trim();
  if (!raw) return DEFAULT_SESSION_TTL_SECONDS;
  const match = /^(\d{1,7})([smhd]?)$/.exec(raw);
  const seconds = match ? Number(match[1]) * UNIT_SECONDS[match[2] || 's'] : NaN;
  if (!Number.isSafeInteger(seconds) || seconds < MIN_SESSION_TTL_SECONDS || seconds > MAX_SESSION_TTL_SECONDS) {
    throw httpError(
      HttpStatus.SERVICE_UNAVAILABLE,
      'JWT_EXPIRES_IN_INVALID',
      'Cấu hình phiên đăng nhập không hợp lệ: JWT_EXPIRES_IN phải có dạng <số><s|m|h|d> (ví dụ 12h, 1d), trong khoảng 60 giây đến 30 ngày.',
    );
  }
  return seconds;
}
