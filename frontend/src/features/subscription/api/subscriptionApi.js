import api from "../../../services/api";
export const getPlans = () => api.get("/subscription/plans");
export const getMyPlan = () => api.get("/subscription/my-plan");
export const upgradePlan = (plan) => api.post("/subscription/upgrade", typeof plan === "object" && plan !== null ? plan : { plan });
