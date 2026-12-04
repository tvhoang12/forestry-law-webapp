/**
 * Xóa dữ liệu phiên phía trình duyệt khi đăng xuất hoặc khi máy chủ báo phiên đã kết thúc.
 *
 * JWT nằm trong cookie HttpOnly `fl_jwt`, frontend không đọc và không xóa được; cookie do
 * POST /api/user/logout xóa. Ở đây chỉ xóa bộ nhớ đệm hiển thị của người dùng, các khóa token
 * mà phiên bản cũ từng ghi vào trình duyệt, và context tạm của các luồng xác thực.
 *
 * LƯU Ý QUAN TRỌNG:
 * Dữ liệu người dùng (tin tức đã lưu, lịch sử xem, lịch hẹn, cuộc trò chuyện AI)
 * được lưu theo User ID thông qua userStorage (`key_${userId}`).
 * Vì vậy, hàm này KHÔNG xóa dữ liệu cá nhân của các user để khi người dùng
 * đăng nhập lại tài khoản của họ thì dữ liệu vẫn được bảo toàn nguyên vẹn.
 */
export default function clearUserData() {
  try {
    localStorage.removeItem("user");
    localStorage.removeItem("lamluat_user_avatar");
    localStorage.removeItem("lam-luat-ai-chat-owner");
    // Khóa token của phiên bản cũ (trước khi chuyển sang cookie HttpOnly)
    localStorage.removeItem("token");

    // Xóa context tạm của flow xác thực trong session nếu có
    sessionStorage.removeItem("auth_flow_email");
    sessionStorage.removeItem("auth_flow_new_email");
    sessionStorage.removeItem("auth_flow_type");
    sessionStorage.removeItem("auth_dev_code");
    sessionStorage.removeItem("auth_reset_token");
  } catch {
    // Bỏ qua lỗi nếu localStorage/sessionStorage không khả dụng
  }
}
