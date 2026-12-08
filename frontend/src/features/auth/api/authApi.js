import api, { API_BASE } from "../../../services/api";

export const signin = (payload) => api.post("/user/login", payload);

export const requestRegisterCode = (payload) => api.post("/user/register/send-code", payload);
export const verifyRegisterCode = (payload) => api.post("/user/register/verify", payload);
export const forgotPassword = (payload) => api.post("/user/forgot-password", payload);
export const verifyForgotCode = (payload) => api.post("/user/forgot-password/verify", payload);
export const resetPassword = (payload) => api.post("/user/reset-password", payload);
export const resendCode = (payload) => api.post("/user/resend-code", payload);
export const verifyChangeEmailCode = (payload) => api.post("/user-info/change-email/verify", payload);

// OAuth 2.0 Providers & Direct Auth Endpoints
export const getOAuthProviders = () => api.get("/auth/providers");
export const getGoogleAuthUrl = () => `${API_BASE}/auth/google`;
export const getGithubAuthUrl = () => `${API_BASE}/auth/github`;

