/**
 * Các key localStorage trước đây giữ dữ liệu cá nhân dùng chung cho mọi tài khoản trên cùng trình duyệt.
 * Nay dữ liệu này luôn đọc từ database theo tài khoản nên mọi bản cũ (kể cả bản có hậu tố _<userId>) bị xóa.
 */
const LEGACY_USER_CACHE_KEYS = [
  "lam-luat-ai-chats-v2",
  "lamluat_saved_news",
  "lamluat_news_history",
  "lam-luat-saved-docs",
  "lam-luat-document-history",
  "lamluat_appointment_history",
];

export function purgeLegacyUserCache() {
  try {
    Object.keys(localStorage)
      .filter((key) =>
        LEGACY_USER_CACHE_KEYS.some((base) => key === base || key.startsWith(`${base}_`)),
      )
      .forEach((key) => localStorage.removeItem(key));
  } catch {
  }
}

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
  purgeLegacyUserCache();
}
