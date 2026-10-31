import api from "../../../services/api";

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
export const uploadAvatar = (formData) => api.post("/user-info/avatar", formData);

// ============================================================
// BÀI VIẾT ĐÃ LƯU & LỊCH SỬ XEM BÀI VIẾT (DATABASE APIs)
// ============================================================

export const getSavedNews = () => api.get("/user-info/saved-news");
export const saveNews = (newsId) => api.post(`/user-info/saved-news/${encodeURIComponent(newsId)}`);
export const unsaveNews = (newsId) => api.delete(`/user-info/saved-news/${encodeURIComponent(newsId)}`);

export const getNewsHistory = () => api.get("/user-info/news-history");
export const recordNewsHistory = (newsId) => api.post(`/user-info/news-history/${encodeURIComponent(newsId)}`);
export const clearNewsHistory = () => api.delete("/user-info/news-history");

// ============================================================
// VĂN BẢN ĐÃ LƯU & LỊCH SỬ XEM VĂN BẢN (DATABASE APIs)
// ============================================================

export const getSavedDocuments = () => api.get("/user-info/saved-documents");
export const saveDocument = (documentId) => api.post(`/user-info/saved-documents/${encodeURIComponent(documentId)}`);
export const unsaveDocument = (documentId) => api.delete(`/user-info/saved-documents/${encodeURIComponent(documentId)}`);

export const getDocumentHistory = () => api.get("/user-info/document-history");
export const recordDocumentHistory = (documentId) => api.post(`/user-info/document-history/${encodeURIComponent(documentId)}`);
export const clearDocumentHistory = () => api.delete("/user-info/document-history");

// ============================================================
// LỊCH HẸN TƯ VẤN CỦA TÀI KHOẢN (DATABASE APIs)
// ============================================================

export const getUserAppointments = () => api.get("/user-info/appointments");
export const cancelUserAppointment = (id) => api.delete(`/user-info/appointments/${encodeURIComponent(id)}`);
