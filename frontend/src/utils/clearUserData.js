/**
 * Xóa thông tin phiên xác thực (token, user session) khỏi localStorage khi đăng xuất.
 *
 * LƯU Ý QUAN TRỌNG:
 * Dữ liệu người dùng (tin tức đã lưu, lịch sử xem, lịch hẹn, cuộc trò chuyện AI)
 * được lưu theo User ID thông qua userStorage (`key_${userId}`).
 * Vì vậy, hàm này KHÔNG xóa dữ liệu cá nhân của các user để khi người dùng
 * đăng nhập lại tài khoản của họ thì dữ liệu vẫn được bảo toàn nguyên vẹn.
 */
export default function clearUserData() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("lamluat_user_avatar");
    localStorage.removeItem("lam-luat-ai-chat-owner");

    // Xóa context tạm của flow xác thực trong session nếu có
    sessionStorage.removeItem("auth_flow_email");
    sessionStorage.removeItem("auth_flow_new_email");
    sessionStorage.removeItem("auth_flow_type");
    sessionStorage.removeItem("auth_dev_code");
  } catch {
    // Bỏ qua lỗi nếu localStorage/sessionStorage không khả dụng
  }
}
