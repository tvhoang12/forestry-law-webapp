const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);

// Thời gian chờ mặc định phía trình duyệt, bằng proxy_read_timeout 30s của location /api trong
// nginx-common.conf. Route chờ lâu hơn (chatbot) truyền `timeout` riêng.
const DEFAULT_TIMEOUT_MS = 30000;

// Tải tệp lên (ảnh đại diện, ảnh tin tức, tin tức kèm PDF/ảnh, tối đa 25 MB): thời gian chờ của trình
// duyệt tính cả lúc gửi tệp, còn proxy_read_timeout 30s của nginx chỉ bắt đầu sau khi nginx nhận xong
// tệp, nên cho 120 giây để đường truyền lên chậm vẫn gửi xong.
export const UPLOAD_TIMEOUT_MS = 120000;

// Xác thực bằng cookie HttpOnly `fl_jwt` do backend đặt: frontend không đọc, không lưu token và
// không tự gắn header Authorization. Mọi request gửi kèm cookie (credentials: "include").
// Với các route này, 401 là kết quả của chính thao tác đăng nhập/kiểm tra phiên, không phải dấu
// hiệu phiên vừa hết hạn, nên không kích hoạt bộ xử lý 401 chung.
const SESSION_PROBE_PATHS = ["/user/login", "/auth/signin", "/auth/session", "/user/logout"];

let unauthorizedHandler = null;

/** services/session.js đăng ký hàm xử lý khi một request trả 401 (phiên có thể đã kết thúc). */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function parseBody(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

function readRetryAfter(response, data) {
  const fromBody = Number(data && typeof data === "object" ? data.retryAfterSeconds : NaN);
  if (Number.isFinite(fromBody) && fromBody > 0) return Math.ceil(fromBody);
  const fromHeader = Number(response.headers.get("Retry-After"));
  return Number.isFinite(fromHeader) && fromHeader > 0 ? Math.ceil(fromHeader) : undefined;
}

function buildApiError(response, data) {
  const nested =
    data?.error?.message ||
    data?.message ||
    data?.error ||
    `Máy chủ trả lỗi HTTP ${response.status}.`;
  const message = Array.isArray(nested) ? nested.join(", ") : nested;
  // Giữ mã HTTP và mã lỗi nghiệp vụ (vd. OTP_ATTEMPTS_EXCEEDED, LOGIN_RATE_LIMITED) để trang gọi xử lý theo từng trường hợp.
  const error = new Error(typeof message === "string" ? message : JSON.stringify(message));
  error.status = response.status;
  error.code = data && typeof data === "object" ? data.code : undefined;
  error.retryAfterSeconds = readRetryAfter(response, data);
  error.data = data;
  return error;
}

async function request(path, options = {}) {
  const { timeout, signal, headers: rawHeaders, ...fetchOptions } = options;
  // [v1.1] Khóa API chưa phát hành: không gửi X-API-Key từ biến VITE_CHATBOT_API_KEY.
  // const apiKey = import.meta.env.VITE_CHATBOT_API_KEY;
  const headers = new Headers(rawHeaders || {});
  if (fetchOptions.body && !(fetchOptions.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  // if (apiKey && path.startsWith("/chatbot/")) headers.set("X-API-Key", apiKey);

  const timeoutMs = timeout || DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
      credentials: "include",
      signal: signal || controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    if (err?.name === "AbortError" && !signal) {
      const timeoutError = new Error(
        `Máy chủ không phản hồi trong ${Math.round(timeoutMs / 1000)} giây. Vui lòng thử lại.`,
      );
      timeoutError.code = "CLIENT_TIMEOUT";
      throw timeoutError;
    }
    throw err;
  }
  clearTimeout(timeoutId);
  const data = parseBody(await response.text());

  if (!response.ok) {
    const pathOnly = path.split("?")[0];
    if (response.status === 401 && unauthorizedHandler && !SESSION_PROBE_PATHS.includes(pathOnly)) {
      unauthorizedHandler();
    }
    throw buildApiError(response, data);
  }
  return data;
}

const api = {
  get: (path, options = {}) => request(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) =>
    request(path, { ...options, method: "POST", body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }),
  put: (path, body, options = {}) =>
    request(path, { ...options, method: "PUT", body: body instanceof FormData ? body : JSON.stringify(body) }),
  patch: (path, body, options = {}) =>
    request(path, { ...options, method: "PATCH", body: body instanceof FormData ? body : JSON.stringify(body) }),
  delete: (path, options = {}) =>
    request(path, { ...options, method: "DELETE" }),
  // Health is documented at /health (outside the /api prefix).
  getRoot: async (path, options = {}) => {
    const { headers: rawHeaders, ...fetchOptions } = options;
    const response = await fetch(path, {
      ...fetchOptions,
      method: "GET",
      headers: new Headers(rawHeaders || {}),
      credentials: "include",
    });
    const data = parseBody(await response.text());
    if (!response.ok) throw buildApiError(response, data);
    return data;
  },
};

export default api;
export { API_BASE };
