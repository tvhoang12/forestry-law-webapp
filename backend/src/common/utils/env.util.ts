import { ServiceUnavailableException } from '@nestjs/common';

/** Đọc các biến môi trường bắt buộc cho một tính năng */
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
    throw new ServiceUnavailableException({
      statusCode: 503,
      error: 'Service Unavailable',
      code: 'CONFIG_MISSING',
      message: `${feature} chưa được cấu hình: thiếu biến môi trường ${missing.join(', ')}.`,
    });
  }
  return values;
}

/** Bỏ dấu "/" ở cuối một origin hoặc URL gốc */
export function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}
