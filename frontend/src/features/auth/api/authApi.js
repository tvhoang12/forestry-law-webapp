import api, { API_BASE } from "../../../services/api";

// The Swagger lists both /api/user/* and /api/auth/* auth routes.
// Existing public forms keep using /user/* to remain compatible with V24.
export const signin = (payload) => api.post("/user/login", payload);
export const signup = (payload) => api.post("/user/register", payload);
export const signout = () => api.post("/user/logout", {});
export const authSignin = (payload) => api.post("/auth/signin", payload);
export const authSignup = (payload) => api.post("/auth/signup", payload);
export const authSignout = () => api.post("/auth/signout", {});

// OTP Verification & Forgot Password Endpoints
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
// Sau OAuth, backend chỉ đặt cookie HttpOnly; trang /auth/callback đổi cookie đó lấy { token, user }.
export const exchangeOAuthSession = () => api.post("/auth/session");

