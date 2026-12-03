/** Tách header Cookie thành bảng tên -> giá trị (giá trị đã giải mã URL nếu hợp lệ). */
export function parseCookies(header?: string): Record<string, string> {
  return (header || '').split(';').reduce<Record<string, string>>((cookies, part) => {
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
