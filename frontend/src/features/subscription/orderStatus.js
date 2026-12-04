/**
 * Trạng thái thanh toán của đơn mua gói (cột paymentStatus của backend, subscription.service.ts):
 * - pending   : đã tạo đơn, chờ SePay báo giao dịch.
 * - completed : SePay báo đã thu tiền, gói đã kích hoạt.
 * - cancelled : giao dịch bị hủy trước khi đơn được kích hoạt (người dùng hủy hoặc SePay hủy).
 * - voided    : đơn đã kích hoạt nhưng SePay hủy chính giao dịch đã thanh toán; không còn tính là đã
 *               thu tiền, gói chưa bị thu hồi và chờ quản trị viên xử lý.
 */
export const ORDER_STATUS = {
  PENDING: "pending",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  VOIDED: "voided",
};

const LABELS = {
  pending: "CHỜ THANH TOÁN",
  completed: "THÀNH CÔNG",
  cancelled: "ĐÃ HỦY",
  voided: "GIAO DỊCH BỊ HỦY SAU THANH TOÁN",
};

export function normalizeOrderStatus(status) {
  return String(status || "").trim().toLowerCase();
}

/** Nhãn tiếng Việt; trạng thái chưa biết thì hiện nguyên giá trị máy chủ trả về. */
export function orderStatusLabel(status) {
  const key = normalizeOrderStatus(status);
  return LABELS[key] || (key ? key.toUpperCase() : "KHÔNG RÕ TRẠNG THÁI");
}

/** Đơn đã kết thúc, không còn thay đổi nên dừng hỏi lại máy chủ. */
export function isFinalOrderStatus(status) {
  const key = normalizeOrderStatus(status);
  return key === ORDER_STATUS.COMPLETED || key === ORDER_STATUS.CANCELLED || key === ORDER_STATUS.VOIDED;
}
