import api from "../../../services/api";
export const getPlans = () => api.get("/subscription/plans");
export const getMyPlan = () => api.get("/subscription/my-plan");
export const upgradePlan = (plan) => api.post("/subscription/upgrade", typeof plan === "object" && plan !== null ? plan : { plan });
export const getMyOrders = () => api.get("/subscription/orders");
export const createCheckout = (planCode) => api.post("/payment/checkout", { planCode });
export const getOrderDetails = (orderCode) => api.get(`/payment/order/${orderCode}`);
export const simulatePaymentSuccess = (orderCode) => api.post(`/payment/simulate-success/${orderCode}`);


