import { ServiceUnavailableException } from '@nestjs/common';

/**
 * Đọc các biến môi trường bắt buộc cho một tính năng.
 *
 * Không có giá trị mặc định: thiếu (hoặc rỗng) biến nào thì ném lỗi nêu rõ tên biến,
 * để request trả về thông báo lỗi thay vì chạy tiếp với giá trị dự phòng viết cứng.
 */
export function readRequiredEnv<const T extends readonly string[]>(
  names: T,
  feature: string,
): Record<T[number], string> {
  const values = {} as Record<T[number], string>;
  const missing: string[] = [];
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (!value) missing.push(name);
    else values[name as T[number]] = value;
  }
  if (missing.length > 0) {
    // Body có `code` để client phân biệt lỗi cấu hình máy chủ với lỗi khác cùng mã 503.
    throw new ServiceUnavailableException({
      statusCode: 503,
      error: 'Service Unavailable',
      code: 'CONFIG_MISSING',
      message: `${feature} chưa được cấu hình: thiếu biến môi trường ${missing.join(', ')}.`,
    });
  }
  return values;
}

/** Bỏ dấu "/" ở cuối một origin hoặc URL gốc. */
export function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}
