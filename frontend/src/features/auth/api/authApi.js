import api from "../../../services/api";

// The Swagger lists both /api/user/* and /api/auth/* auth routes.
// Existing public forms keep using /user/* to remain compatible with V24.
export const signin = (payload) => api.post("/user/login", payload);
export const signup = (payload) => api.post("/user/register", payload);
export const signout = () => api.post("/user/logout", {});
export const authSignin = (payload) => api.post("/auth/signin", payload);
export const authSignup = (payload) => api.post("/auth/signup", payload);
export const authSignout = () => api.post("/auth/signout", {});
