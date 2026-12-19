const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);

const DEFAULT_TIMEOUT_MS = 30000;

export const UPLOAD_TIMEOUT_MS = 120000;

const SESSION_PROBE_PATHS = ["/user/login", "/auth/signin", "/auth/session", "/user/logout"];

let unauthorizedHandler = null;

/** services/session.js đăng ký hàm xử lý khi một request trả 401 (phiên có thể đã kết thúc) */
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
  const error = new Error(typeof message === "string" ? message : JSON.stringify(message));
  error.status = response.status;
  error.code = data && typeof data === "object" ? data.code : undefined;
  error.retryAfterSeconds = readRetryAfter(response, data);
  error.data = data;
  return error;
}

async function request(path, options = {}) {
  const { timeout, signal, headers: rawHeaders, ...fetchOptions } = options;
  const headers = new Headers(rawHeaders || {});
  if (fetchOptions.body && !(fetchOptions.body instanceof FormData))
    headers.set("Content-Type", "application/json");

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

async function stream(path, body, { onEvent, signal } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
    credentials: "include",
    signal,
  });
  if (!response.ok || !response.body) {
    const data = parseBody(await response.text());
    if (response.status === 401 && unauthorizedHandler) unauthorizedHandler();
    throw buildApiError(response, data);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const dispatch = (block) => {
    let event = "message";
    const data = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    if (data.length) onEvent?.(event, parseBody(data.join("\n")));
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    let idx;
    while ((idx = buffer.indexOf("\n\n")) >= 0) {
      dispatch(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 2);
    }
  }
  if (buffer.trim()) dispatch(buffer);
}

const api = {
  stream,
  get: (path, options = {}) => request(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) =>
    request(path, { ...options, method: "POST", body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }),
  put: (path, body, options = {}) =>
    request(path, { ...options, method: "PUT", body: body instanceof FormData ? body : JSON.stringify(body) }),
  patch: (path, body, options = {}) =>
    request(path, { ...options, method: "PATCH", body: body instanceof FormData ? body : JSON.stringify(body) }),
  delete: (path, options = {}) =>
    request(path, { ...options, method: "DELETE" }),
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
