const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const token = localStorage.getItem("token");
  const user = getStoredUser();
  const apiKey = import.meta.env.VITE_CHATBOT_API_KEY;
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (apiKey && path.startsWith("/chatbot/")) headers.set("X-API-Key", apiKey);
  if (token && token !== "mock_jwt_token_123" && !token.startsWith("demo-"))
    headers.set("Authorization", `Bearer ${token}`);
  if (user?.id) headers.set("x-user-id", String(user.id));

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== "/user/login" &&
      path !== "/auth/signin"
    ) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    }
    const nested =
      data?.error?.message ||
      data?.message ||
      data?.error ||
      "Có lỗi xảy ra khi gọi API.";
    const message = Array.isArray(nested) ? nested.join(", ") : nested;
    throw new Error(message);
  }
  return data;
}

const api = {
  get: (path, options = {}) => request(path, { ...options, method: "GET" }),
  post: (path, body, options = {}) =>
    request(path, { ...options, method: "POST", body: JSON.stringify(body) }),
  put: (path, body, options = {}) =>
    request(path, { ...options, method: "PUT", body: JSON.stringify(body) }),
  delete: (path, options = {}) =>
    request(path, { ...options, method: "DELETE" }),
};

export default api;
export { API_BASE };
