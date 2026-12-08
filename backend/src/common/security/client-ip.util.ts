import { HttpStatus } from '@nestjs/common';
import { httpError } from '../utils/http-error.util';

/** Địa chỉ IP của client cho các bộ đếm chống dò mật khẩu */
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
