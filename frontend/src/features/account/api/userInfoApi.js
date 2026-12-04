import api, { UPLOAD_TIMEOUT_MS } from "../../../services/api";

/**
 * Lấy thông tin tài khoản người dùng hiện tại
 */
export const getUserProfile = () => api.get("/user-info/profile");

/**
 * Cập nhật thông tin cá nhân (họ tên, số điện thoại, avatar)
 */
export const updateUserProfile = (payload) => api.put("/user-info/profile", payload);

/**
 * Gửi yêu cầu đổi email - Hệ thống gửi OTP về email cũ
 */
export const requestChangeEmail = (payload) => api.post("/user-info/change-email/request", payload);

/**
 * Xác thực mã OTP nhận từ email cũ để cập nhật sang email mới
 */
export const verifyChangeEmail = (payload) => api.post("/user-info/change-email/verify", payload);

/**
 * Gửi lại mã xác thực đổi email về email cũ
 */
export const resendChangeEmailCode = (payload) => api.post("/user-info/change-email/resend", payload);

/**
 * Đổi mật khẩu tài khoản cho người dùng đã đăng nhập
 */
export const changeUserPassword = (payload) => api.post("/user-info/change-password", payload);

/**
 * Tải lên ảnh đại diện (file tối đa 10MB)
 */
export const uploadAvatar = (formData) => api.post("/user-info/avatar", formData, { timeout: UPLOAD_TIMEOUT_MS });

/**
 * Gỡ ảnh đại diện và tự động tạo avatar tạm thời theo 2 ký tự đầu Họ và Tên
 */
export const deleteAvatar = () => api.delete("/user-info/avatar");

