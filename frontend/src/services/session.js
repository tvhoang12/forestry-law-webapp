/** Phiên đăng nhập phía trình duyệt */
import { useSyncExternalStore } from "react";
import api, { setUnauthorizedHandler } from "./api";
import clearUserData, { purgeLegacyUserCache } from "../utils/clearUserData";

const USER_CACHE_KEY = "user";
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
const LEGACY_TOKEN_KEYS = ["token", "auth_reset_token"];

/** status: */
let state = { status: "checking", user: readCachedUser(), error: null };
const listeners = new Set();
let inFlight = null;
let generation = 0;

purgeLegacyTokens();
purgeLegacyUserCache();
setUnauthorizedHandler(handleUnauthorized);

function purgeLegacyTokens() {
  try {
    LEGACY_TOKEN_KEYS.forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  } catch {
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

/** Bỏ mọi trường mang token nếu máy chủ lỡ trả kèm trong đối tượng người dùng */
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

/** Trạng thái phiên cho component React: { status, user, error } */
export function useSession() {
  return useSyncExternalStore(subscribeSession, getSessionSnapshot);
}

export function useSessionUser() {
  return useSession().user;
}

export function getUserRole(user) {
  return String(user?.role || user?.roleName || user?.userRole || "").toLowerCase();
}

/** Ghi người dùng do máy chủ xác nhận (sau /auth/session hoặc sau khi cập nhật hồ sơ) */
export function setSessionUser(user) {
  const clean = stripSecrets(user);
  generation += 1;
  writeCache(clean);
  setState({ status: "authenticated", user: clean, error: null });
}

/** Cập nhật vài trường hiển thị của người dùng đang đăng nhập (họ tên, ảnh đại diện, email...) */
export function updateSessionUser(patch) {
  if (!state.user) return;
  const next = stripSecrets({ ...state.user, ...patch });
  writeCache(next);
  setState({ user: next });
}

/** Xóa dữ liệu phiên phía trình duyệt */
export function clearSession(error = null) {
  const hadUser = Boolean(state.user) || state.status === "authenticated";
  generation += 1;
  if (hadUser) clearUserData();
  else writeCache(null);
  setState({ status: "anonymous", user: null, error });
}

/** Hỏi máy chủ phiên hiện tại qua POST /api/auth/session */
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

/** Gọi ngay sau khi POST /api/user/login thành công: hỏi lại máy chủ để chắc trình duyệt đã nhận và gửi lại cookie phiên */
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

/** Đăng xuất: POST /api/user/logout để máy chủ xóa cookie, rồi xóa dữ liệu phía trình duyệt */
export async function logout() {
  try {
    await api.post("/user/logout", {});
  } catch (error) {
    if (error?.status !== 401) throw error;
  }
  clearSession();
}

/** Một request trả 401: hỏi lại máy chủ xem phiên còn không */
function handleUnauthorized() {
  if (!state.user && state.status !== "authenticated") return;
  restoreSession();
}
