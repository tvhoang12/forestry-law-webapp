import api, { API_BASE } from "../../../services/api";

// Đăng nhập: máy chủ đặt cookie HttpOnly fl_jwt; frontend không lưu token trả về trong body.
// Kiểm tra phiên và đăng xuất nằm ở services/session.js (restoreSession, logout).
export const signin = (payload) => api.post("/user/login", payload);

// Tạo tài khoản chỉ qua mã OTP gửi email: send-code rồi verify
// (POST /api/user/register và /api/auth/signup đã bị gỡ, trả 404).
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
// Sau OAuth, backend chỉ đặt cookie HttpOnly; trang /auth/callback gọi restoreSession()
// (POST /api/auth/session → { user }) trong services/session.js.

