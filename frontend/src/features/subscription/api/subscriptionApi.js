import api from "../../../services/api";

export const getPlans = () => api.get("/subscription/plans");
export const getMyPlan = () => api.get("/subscription/my-plan");
export const getMyOrders = () => api.get("/subscription/orders");
/** Tạo đơn chờ thanh toán và lấy mã VietQR SePay để quét ngay trên trang */
export const createSepayCheckout = (planCode) => api.post("/payment/checkout", { planCode });

/** Lấy thông tin hóa đơn / chi tiết đơn hàng (Bill) */
export const getOrderDetails = (orderCode) =>
  api.get(`/payment/order/${encodeURIComponent(orderCode)}`);

export const getAdminOrders = () => api.get("/subscription/admin/orders");
