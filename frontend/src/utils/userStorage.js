/** Quản lý lưu trữ dữ liệu người dùng trên trình duyệt (localStorage) */

export const STORAGE_KEYS = {
  SAVED_NEWS: "lamluat_saved_news",
  NEWS_HISTORY: "lamluat_news_history",
  APPOINTMENTS: "lamluat_appointment_history",
  AI_CHATS: "lam-luat-ai-chats-v2",
  AVATAR: "lamluat_user_avatar",
  SAVED_DOCS: "lam-luat-saved-docs",
  DOC_HISTORY: "lam-luat-document-history",
};

/** Lấy User ID của tài khoản đang đăng nhập từ localStorage */
export function getCurrentUserId() {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "guest";
    const user = JSON.parse(raw);
    const id = user?.id ?? user?._id;
    return id !== undefined && id !== null && String(id).trim() !== ""
      ? String(id).trim()
      : "guest";
  } catch {
    return "guest";
  }
}

/** Tạo key lưu trữ gắn với User ID cụ thể */
export function getUserStorageKey(baseKey, userId) {
  const effectiveUserId =
    userId !== undefined && userId !== null && String(userId).trim() !== ""
      ? String(userId).trim()
      : getCurrentUserId();
  return `${baseKey}_${effectiveUserId}`;
}

/** Đọc dữ liệu từ localStorage theo User ID */
export function getUserItem(baseKey, userId, defaultValue = []) {
  try {
    const effectiveUserId =
      userId !== undefined && userId !== null && String(userId).trim() !== ""
        ? String(userId).trim()
        : getCurrentUserId();

    const userKey = `${baseKey}_${effectiveUserId}`;
    const stored = localStorage.getItem(userKey);

    if (stored !== null) {
      try {
        const parsed = JSON.parse(stored);
        return parsed !== null && parsed !== undefined ? parsed : defaultValue;
      } catch {
        return stored || defaultValue;
      }
    }

    const legacyStored = localStorage.getItem(baseKey);
    if (legacyStored !== null && effectiveUserId !== "guest") {
      try {
        const parsed = JSON.parse(legacyStored);
        localStorage.setItem(userKey, legacyStored);
        localStorage.removeItem(baseKey);
        return parsed !== null && parsed !== undefined ? parsed : defaultValue;
      } catch {
        localStorage.setItem(userKey, legacyStored);
        localStorage.removeItem(baseKey);
        return legacyStored || defaultValue;
      }
    }

    return defaultValue;
  } catch {
    return defaultValue;
  }
}

/** Ghi dữ liệu vào localStorage theo User ID */
export function setUserItem(baseKey, value, userId) {
  try {
    const effectiveUserId =
      userId !== undefined && userId !== null && String(userId).trim() !== ""
        ? String(userId).trim()
        : getCurrentUserId();

    const userKey = `${baseKey}_${effectiveUserId}`;
    const stringValue = typeof value === "string" ? value : JSON.stringify(value);
    localStorage.setItem(userKey, stringValue);
  } catch (e) {
    console.warn(`[userStorage] Không thể ghi dữ liệu cho key ${baseKey}:`, e);
  }
}

/** Xóa dữ liệu của key theo User ID */
export function removeUserItem(baseKey, userId) {
  try {
    const effectiveUserId =
      userId !== undefined && userId !== null && String(userId).trim() !== ""
        ? String(userId).trim()
        : getCurrentUserId();

    const userKey = `${baseKey}_${effectiveUserId}`;
    localStorage.removeItem(userKey);
  } catch (e) {
    console.warn(`[userStorage] Không thể xóa dữ liệu cho key ${baseKey}:`, e);
  }
}

