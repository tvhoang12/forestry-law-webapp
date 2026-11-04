import api from "../../../services/api";

export const getPlans = () => api.get("/subscription/plans");
export const getMyPlan = () => api.get("/subscription/my-plan");
export const getMyOrders = () => api.get("/subscription/orders");
export const upgradePlan = (plan) =>
  api.post("/subscription/upgrade", typeof plan === "object" && plan !== null ? plan : { plan });

/**
 * Tạo phiên thanh toán SePay PG (Chuyển khoản / Quét mã VietQR)
 */
export const createSepayCheckout = (planCode, clientOrigin) =>
  api.post("/payment/checkout", {
    planCode,
    clientOrigin: clientOrigin || window.location.origin,
  });

/**
 * Lấy thông tin hóa đơn / chi tiết đơn hàng (Bill)
 */
export const getOrderDetails = (orderCode) =>
  api.get(`/payment/order/${encodeURIComponent(orderCode)}`);

/**
 * Mô phỏng thanh toán thành công (Sandbox/Test Mode)
 */
export const simulatePaymentSuccess = (orderCode) =>
  api.post("/payment/simulate", { orderCode });
