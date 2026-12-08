/** Xóa dữ liệu phiên phía trình duyệt khi đăng xuất hoặc khi máy chủ báo phiên đã kết thúc */
export default function clearUserData() {
  try {
    localStorage.removeItem("user");
    localStorage.removeItem("lamluat_user_avatar");
    localStorage.removeItem("lam-luat-ai-chat-owner");
    localStorage.removeItem("token");

    sessionStorage.removeItem("auth_flow_email");
    sessionStorage.removeItem("auth_flow_new_email");
    sessionStorage.removeItem("auth_flow_type");
    sessionStorage.removeItem("auth_dev_code");
    sessionStorage.removeItem("auth_reset_token");
  } catch {
  }
}
