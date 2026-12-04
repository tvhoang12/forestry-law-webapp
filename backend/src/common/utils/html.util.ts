const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Thoát ký tự đặc biệt HTML trong một giá trị trước khi chèn vào nội dung hoặc thuộc tính HTML
 * (đặt trong dấu nháy kép hoặc nháy đơn). null/undefined thành chuỗi rỗng.
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}
