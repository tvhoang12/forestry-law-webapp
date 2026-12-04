import { HttpStatus } from '@nestjs/common';
import { httpError } from '../utils/http-error.util';

/**
 * Địa chỉ IP của client cho các bộ đếm chống dò mật khẩu.
 *
 * Lấy từ `req.ip` của Express. main.ts đặt `trust proxy` = 1 vì backend đứng sau đúng một nginx:
 * Express lấy địa chỉ cuối cùng trong X-Forwarded-For (do nginx ghi), client không tự khai IP được
 * bằng cách gửi thêm X-Forwarded-For. Dạng IPv4 nhúng trong IPv6 (::ffff:1.2.3.4) được đưa về 1.2.3.4
 * để cùng một máy luôn có cùng một khóa.
 */
export function getClientIp(req: { ip?: string }): string {
  const ip = String(req?.ip ?? '').trim();
  if (!ip) {
    throw httpError(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'CLIENT_IP_UNAVAILABLE',
      'Không xác định được địa chỉ IP của yêu cầu đăng nhập.',
    );
  }
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  return mapped ? mapped[1] : ip.toLowerCase();
}
