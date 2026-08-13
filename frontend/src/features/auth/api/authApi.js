import api from "../../../services/api";
export const signin = (payload) => api.post("/user/login", payload);
export const signup = (payload) => api.post("/user/register", payload);
export const signout = () => api.post("/user/logout", {});
