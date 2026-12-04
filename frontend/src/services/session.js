/**
 * Phiên đăng nhập phía trình duyệt.
 *
 * - JWT nằm trong cookie HttpOnly `fl_jwt` do backend đặt (SameSite=Strict). Frontend không đọc,
 *   không lưu và không tự gửi token; mọi request gửi kèm cookie nhờ `credentials: "include"`.
 * - Phiên còn hiệu lực hay không luôn do máy chủ trả lời qua POST /api/auth/session
 *   (200 { user } hoặc 401). Hàm restoreSession() gọi endpoint này khi tải ứng dụng, sau khi đăng
 *   nhập, ở trang /auth/callback và khi một request bất kỳ bị trả 401.
 * - Ở đây chỉ giữ thông tin hiển thị của người dùng. Bản đầy đủ nằm trong bộ nhớ; localStorage chỉ
 *   giữ vài trường hiển thị (tên, vai trò, ảnh...) để lần tải trang sau không nháy giao diện
 *   "chưa đăng nhập" trong lúc chờ máy chủ xác nhận. Các trang cần đăng nhập vẫn chờ máy chủ.
 */
import { useSyncExternalStore } from "react";
import api, { setUnauthorizedHandler } from "./api";
import clearUserData from "../utils/clearUserData";

const USER_CACHE_KEY = "user";
// Trường được phép ghi xuống localStorage: chỉ dữ liệu hiển thị, không có token hay thông tin định danh nhạy cảm.
const CACHED_USER_FIELDS = [
  "id",
  "username",
  "email",
  "firstName",
  "lastName",
  "fullName",
  "role",
  "roleName",
  "userRole",
  "avatarUrl",
];
// Khóa token do các phiên bản cũ ghi vào trình duyệt; xóa ngay khi tải ứng dụng.
const LEGACY_TOKEN_KEYS = ["token", "auth_reset_token"];

/**
 * status:
 * - "checking": chưa có câu trả lời của máy chủ cho lần kiểm tra đầu tiên.
 * - "authenticated": máy chủ xác nhận phiên, `user` là người dùng hiện tại.
 * - "anonymous": máy chủ trả 401 hoặc người dùng đã đăng xuất.
 * - "error": không kiểm tra được phiên (mạng, 5xx...); `error` giữ lỗi thật để hiển thị.
 */
let state = { status: "checking", user: readCachedUser(), error: null };
const listeners = new Set();
let inFlight = null;
// Tăng mỗi khi trạng thái phiên được đặt tường minh (đăng nhập, đăng xuất, kiểm tra mới),
// để kết quả của một lần kiểm tra cũ về muộn không ghi đè trạng thái mới hơn.
let generation = 0;

purgeLegacyTokens();
setUnauthorizedHandler(handleUnauthorized);

function purgeLegacyTokens() {
  try {
    LEGACY_TOKEN_KEYS.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  } catch {
    // Trình duyệt chặn Web Storage: không có gì để xóa.
  }
}

function readCachedUser() {
  try {
    const parsed = JSON.parse(localStorage.getItem(USER_CACHE_KEY) || "null");
    return parsed && typeof parsed === "object" ? pickDisplayFields(parsed) : null;
  } catch {
    return null;
  }
}

function pickDisplayFields(user) {
  const result = {};
  CACHED_USER_FIELDS.forEach((field) => {
    if (user[field] !== undefined && user[field] !== null) result[field] = user[field];
  });
  return result;
}

/** Bỏ mọi trường mang token nếu máy chủ lỡ trả kèm trong đối tượng người dùng. */
function stripSecrets(user) {
  if (!user || typeof user !== "object") return null;
  const {
    token: _token,
    accessToken: _accessToken,
    access_token: _accessTokenSnake,
    refreshToken: _refreshToken,
    jwt: _jwt,
    password: _password,
    ...rest
  } = user;
  return rest;
}

function writeCache(user) {
  try {
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(pickDisplayFields(user)));
    else localStorage.removeItem(USER_CACHE_KEY);
  } catch {
    // Không ghi được bộ nhớ đệm hiển thị thì giao diện vẫn chạy bằng trạng thái trong bộ nhớ.
  }
}

function setState(next) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export function subscribeSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionSnapshot() {
  return state;
}

export function getSessionUser() {
  return state.user;
}

/** Trạng thái phiên cho component React: { status, user, error }. */
export function useSession() {
  return useSyncExternalStore(subscribeSession, getSessionSnapshot);
}

export function useSessionUser() {
  return useSession().user;
}

export function getUserRole(user) {
  return String(user?.role || user?.roleName || user?.userRole || "").toLowerCase();
}

/** Ghi người dùng do máy chủ xác nhận (sau /auth/session hoặc sau khi cập nhật hồ sơ). */
export function setSessionUser(user) {
  const clean = stripSecrets(user);
  generation += 1;
  writeCache(clean);
  setState({ status: "authenticated", user: clean, error: null });
}

/** Cập nhật vài trường hiển thị của người dùng đang đăng nhập (họ tên, ảnh đại diện, email...). */
export function updateSessionUser(patch) {
  if (!state.user) return;
  const next = stripSecrets({ ...state.user, ...patch });
  writeCache(next);
  setState({ user: next });
}

/**
 * Xóa dữ liệu phiên phía trình duyệt. Không gọi máy chủ; dùng logout() để xóa cookie.
 * Chỉ xóa context luồng xác thực (đăng ký, quên mật khẩu...) khi trước đó có người dùng đăng nhập,
 * để lần kiểm tra phiên lúc tải trang của khách (401) không làm mất luồng đăng ký đang dở.
 */
export function clearSession(error = null) {
  const hadUser = Boolean(state.user) || state.status === "authenticated";
  generation += 1;
  if (hadUser) clearUserData();
  else writeCache(null);
  setState({ status: "anonymous", user: null, error });
}

/**
 * Hỏi máy chủ phiên hiện tại qua POST /api/auth/session.
 * Luôn trả về trạng thái phiên sau khi có câu trả lời (không ném lỗi):
 * - 200 { user }  → "authenticated"
 * - 401           → "anonymous" (error giữ thông báo 401 của máy chủ)
 * - lỗi khác      → "error"
 *
 * @param {{ markChecking?: boolean, force?: boolean }} options
 *   markChecking: chuyển sang "checking" trong lúc chờ (nút thử lại);
 *   force: bỏ qua lần kiểm tra đang chạy và hỏi lại (sau khi đăng nhập).
 */
export function restoreSession({ markChecking = false, force = false } = {}) {
  if (inFlight && !force) return inFlight;
  generation += 1;
  const myGeneration = generation;
  if (markChecking) setState({ status: "checking", error: null });

  const promise = api
    .post("/auth/session")
    .then((response) => {
      const user = response?.user || response?.data?.user;
      if (myGeneration !== generation) return state;
      if (!user || typeof user !== "object") {
        const error = new Error("Máy chủ không trả về thông tin người dùng của phiên đăng nhập.");
        setState({ status: "error", error });
        return state;
      }
      setSessionUser(user);
      return state;
    })
    .catch((error) => {
      if (myGeneration !== generation) return state;
      if (error?.status === 401) {
        clearSession(error);
      } else {
        setState({ status: "error", error });
      }
      return state;
    })
    .finally(() => {
      if (inFlight === promise) inFlight = null;
    });

  inFlight = promise;
  return promise;
}

/**
 * Gọi ngay sau khi POST /api/user/login thành công: hỏi lại máy chủ để chắc trình duyệt đã nhận và
 * gửi lại cookie phiên. Trả về người dùng do máy chủ xác nhận; không có phiên thì ném lỗi thật.
 */
export async function confirmLoginSession() {
  const snapshot = await restoreSession({ force: true });
  if (snapshot.status === "authenticated" && snapshot.user) return snapshot.user;
  if (snapshot.status === "anonymous") {
    const error = new Error(
      "Máy chủ đã chấp nhận đăng nhập nhưng trình duyệt không gửi lại cookie phiên (fl_jwt)" +
        (snapshot.error?.message ? `: ${snapshot.error.message}` : ".") +
        " Kiểm tra trang có được mở đúng địa chỉ (và HTTPS nếu cookie đặt cờ Secure) rồi thử lại.",
    );
    error.status = snapshot.error?.status;
    error.code = snapshot.error?.code;
    throw error;
  }
  throw snapshot.error || new Error("Không kiểm tra được phiên đăng nhập.");
}

/**
 * Đăng xuất: POST /api/user/logout để máy chủ xóa cookie, rồi xóa dữ liệu phía trình duyệt.
 * Máy chủ trả 401 nghĩa là phiên đã kết thúc từ trước, coi như đã đăng xuất.
 * Lỗi khác (mạng, 5xx) được ném ra để giao diện báo; cookie khi đó vẫn còn nên không giả vờ đã đăng xuất.
 */
export async function logout() {
  try {
    await api.post("/user/logout", {});
  } catch (error) {
    if (error?.status !== 401) throw error;
  }
  clearSession();
}

/**
 * Một request trả 401: hỏi lại máy chủ xem phiên còn không. Phiên hết hạn thì restoreSession()
 * xóa dữ liệu người dùng, các trang có SessionGate tự chuyển về trang đăng nhập. Nếu phiên vẫn
 * còn (401 do thiếu quyền, ví dụ tài khoản thường gọi API quản trị) thì giữ nguyên đăng nhập.
 */
function handleUnauthorized() {
  if (!state.user && state.status !== "authenticated") return;
  restoreSession();
}
