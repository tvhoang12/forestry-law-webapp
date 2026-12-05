/**
 * Hiển thị lỗi API theo mã lỗi nghiệp vụ mà backend trả về trong body ({ code, message, ... }).
 * Nội dung chính luôn là `message` thật của máy chủ; phần nhãn chỉ nói rõ loại lỗi.
 */
import { useCallback, useEffect, useState } from "react";

const CODE_LABELS = {
  LOGIN_INVALID_CREDENTIALS: "TÀI KHOẢN HOẶC MẬT KHẨU KHÔNG ĐÚNG",
  LOGIN_RATE_LIMITED: "TẠM KHÓA ĐĂNG NHẬP DO THỬ SAI QUÁ NHIỀU LẦN",
  OTP_DAILY_LIMIT: "ĐÃ HẾT SỐ LẦN GỬI MÃ XÁC THỰC TRONG NGÀY",
  OTP_RESEND_TOO_SOON: "YÊU CẦU MÃ MỚI QUÁ SỚM",
  OTP_ATTEMPTS_EXCEEDED: "NHẬP SAI QUÁ 10 LẦN · MÃ ĐÃ BỊ HỦY",
  OTP_EXPIRED: "MÃ XÁC THỰC ĐÃ HẾT HẠN",
  OTP_NOT_FOUND: "KHÔNG TÌM THẤY MÃ XÁC THỰC",
  CLIENT_TIMEOUT: "MÁY CHỦ KHÔNG PHẢN HỒI",
  // Phiên đăng nhập và quyền (JwtAuthGuard, AdminAuthGuard)
  AUTH_REQUIRED: "CHƯA ĐĂNG NHẬP",
  AUTH_SESSION_INVALID: "PHIÊN ĐĂNG NHẬP KHÔNG HỢP LỆ HOẶC ĐÃ HẾT HẠN",
  AUTH_ACCOUNT_NOT_FOUND: "TÀI KHOẢN KHÔNG CÒN TỒN TẠI",
  ADMIN_REQUIRED: "TÀI KHOẢN KHÔNG CÓ QUYỀN QUẢN TRỊ",
  ADMIN_NOT_CONFIGURED: "MÁY CHỦ CHƯA CẤU HÌNH TÀI KHOẢN QUẢN TRỊ",
  ADMIN_ACCOUNT_INVALID: "TÀI KHOẢN QUẢN TRỊ KHÔNG CÒN HỢP LỆ",
  // Lỗi hạ tầng của máy chủ: luôn hiện kèm thông báo thật của máy chủ
  CONFIG_MISSING: "MÁY CHỦ THIẾU CẤU HÌNH",
  DB_UNAVAILABLE: "KHÔNG KẾT NỐI ĐƯỢC CƠ SỞ DỮ LIỆU",
  // Trợ lý AI: lưu và đọc lịch sử trò chuyện
  CHAT_STORAGE_UNAVAILABLE: "KHÔNG ĐỌC/GHI ĐƯỢC LỊCH SỬ TRÒ CHUYỆN",
  CHAT_PERSIST_FAILED: "KHÔNG LƯU ĐƯỢC LƯỢT HỎI ĐÁP",
  CHAT_DATA_INVALID: "DỮ LIỆU TRÒ CHUYỆN ĐÃ LƯU BỊ HỎNG",
  // Gói cước và tệp tải lên
  SUBSCRIPTION_ALREADY_ACTIVE: "ĐANG DÙNG GÓI NÀY",
  UPLOAD_TYPE_NOT_ALLOWED: "CHỈ NHẬN ẢNH JPG, PNG, GIF, WEBP",
  UPLOAD_INVALID_IMAGE: "NỘI DUNG TỆP KHÔNG PHẢI ẢNH HỢP LỆ",
  UPLOAD_INVALID_VIDEO: "NỘI DUNG KHÔNG PHẢI VIDEO HỢP LỆ",
  UPLOAD_WRITE_FAILED: "MÁY CHỦ KHÔNG LƯU ĐƯỢC TỆP",
};

/** Các mã lỗi kèm `retryAfterSeconds`: phải chờ hết thời gian này mới gửi lại được. */
export const COOLDOWN_CODES = ["LOGIN_RATE_LIMITED", "OTP_DAILY_LIMIT", "OTP_RESEND_TOO_SOON"];

/** Đổi số giây thành chuỗi dễ đọc: "45 giây", "3 phút 05 giây", "2 giờ 10 phút". */
export function formatWait(totalSeconds) {
  const seconds = Math.max(0, Math.ceil(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) return `${hours} giờ ${String(minutes).padStart(2, "0")} phút`;
  if (minutes > 0) return `${minutes} phút ${String(rest).padStart(2, "0")} giây`;
  return `${rest} giây`;
}

/**
 * Nhãn của khung báo lỗi, ví dụ "MÃ LỖI: 429 LOGIN_RATE_LIMITED · TẠM KHÓA ĐĂNG NHẬP ...".
 * @param {Error & { status?: number, code?: string, data?: any }} error
 * @param {string} defaultLabel nhãn khi lỗi không có mã nghiệp vụ (lỗi kiểm tra dữ liệu ở trình duyệt...)
 */
export function apiErrorLabel(error, defaultLabel) {
  if (!error) return defaultLabel;
  const code = error.code;
  if (code === "OTP_INVALID") {
    const remaining = error.data?.remainingAttempts;
    return Number.isFinite(Number(remaining)) && remaining !== null && remaining !== undefined
      ? `MÃ XÁC THỰC SAI · CÒN ${remaining} LẦN THỬ`
      : "MÃ XÁC THỰC SAI";
  }
  const parts = [];
  if (error.status) parts.push(String(error.status));
  if (code) parts.push(code);
  if (!parts.length) return defaultLabel;
  const label = CODE_LABELS[code];
  return `MÃ LỖI: ${parts.join(" ")}${label ? ` · ${label}` : ""}`;
}

/** Số giây phải chờ nếu lỗi thuộc loại giới hạn tần suất, ngược lại 0. */
export function cooldownSecondsOf(error) {
  if (!error || !COOLDOWN_CODES.includes(error.code)) return 0;
  const seconds = Number(error.retryAfterSeconds ?? error.data?.retryAfterSeconds);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 0;
}

/**
 * Một dòng thông báo lỗi cho chỗ chỉ hiển thị được chuỗi: "[MÃ_LỖI] thông báo của máy chủ.
 * Có thể thử lại sau ...". `fallback` chỉ dùng khi lỗi không có thông báo nào.
 */
export function apiErrorText(error, fallback) {
  const message = error?.message || fallback;
  const prefix = error?.code ? `[${error.code}] ` : "";
  const wait = cooldownSecondsOf(error);
  if (!wait) return `${prefix}${message}`;
  const separator = /[.!?]$/.test(String(message).trim()) ? " " : ". ";
  return `${prefix}${String(message).trim()}${separator}Có thể thử lại sau ${formatWait(wait)}.`;
}

/**
 * Đếm ngược thời gian chờ do máy chủ báo (retryAfterSeconds).
 * Trả về [số giây còn lại, hàm bắt đầu đếm(seconds)].
 */
export function useCooldown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until <= Date.now()) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);

  const start = useCallback((seconds) => {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value <= 0) return;
    const current = Date.now();
    setNow(current);
    setUntil(current + Math.ceil(value) * 1000);
  }, []);

  const remaining = until > now ? Math.ceil((until - now) / 1000) : 0;
  return [remaining, start];
}
