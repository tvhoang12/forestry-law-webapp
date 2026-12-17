/** Trạng thái thanh toán của đơn mua gói (cột paymentStatus của backend, subscription.service.ts): */
export const ORDER_STATUS = {
  PENDING: "pending",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  VOIDED: "voided",
};

const LABELS = {
  pending: "Chờ thanh toán",
  completed: "Thành công",
  cancelled: "Đã hủy",
  voided: "Bị hủy sau thanh toán",
};

export function normalizeOrderStatus(status) {
  return String(status || "").trim().toLowerCase();
}

/** Nhãn tiếng Việt; trạng thái chưa biết thì hiện nguyên giá trị máy chủ trả về */
export function orderStatusLabel(status) {
  const key = normalizeOrderStatus(status);
  return LABELS[key] || (key || "Không rõ trạng thái");
}

/** Đơn đã kết thúc, không còn thay đổi nên dừng hỏi lại máy chủ */
export function isFinalOrderStatus(status) {
  const key = normalizeOrderStatus(status);
  return key === ORDER_STATUS.COMPLETED || key === ORDER_STATUS.CANCELLED || key === ORDER_STATUS.VOIDED;
}
