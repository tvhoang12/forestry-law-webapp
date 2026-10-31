import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  getUserProfile,
  updateUserProfile,
  requestChangeEmail,
  changeUserPassword,
  uploadAvatar as uploadAvatarApi,
  getSavedNews as getSavedNewsApi,
  unsaveNews as unsaveNewsApi,
  getNewsHistory as getNewsHistoryApi,
  clearNewsHistory as clearNewsHistoryApi,
  getUserAppointments as getUserAppointmentsApi,
} from "../api/userInfoApi";
import { signout } from "../../auth/api/authApi";
import { getNews } from "../../news/api/newsApi";
import Icon from "../../../components/Icon";
import clearUserData from "../../../utils/clearUserData";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  removeUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";
import "./UserInfo.css";

const AVATAR_KEY = STORAGE_KEYS.AVATAR;
const SAVED_NEWS_KEY = STORAGE_KEYS.SAVED_NEWS;
const NEWS_HISTORY_KEY = STORAGE_KEYS.NEWS_HISTORY;
const APPOINTMENT_HISTORY_KEY = STORAGE_KEYS.APPOINTMENTS;
const AI_CHATS_KEY = STORAGE_KEYS.AI_CHATS;

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};
const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};
const unwrap = (r) => {
  const d = r?.data ?? r;
  return Array.isArray(d) ? d : d?.items || d?.results || d?.news || [];
};
const newsTitle = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const newsId = (x) => String(x?.id ?? x?._id ?? "");
const dateLabel = (value) => {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleDateString("vi-VN");
};

export default function UserInfo() {
  const nav = useNavigate();
  const [params] = useSearchParams();

  const [user, setUser] = useState(readUser);
  const currentUserId = user?.id ?? user?._id;
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phoneNumber: "" });
  const [avatar, setAvatar] = useState(() => user?.avatarUrl || getUserItem(AVATAR_KEY, currentUserId, "") || "");
  const [tab, setTab] = useState("profile");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(() => {
    return params.get("emailChanged") === "1"
      ? "Địa chỉ email của bạn đã được thay đổi thành công!"
      : "";
  });
  const [error, setError] = useState("");

  // Change Email State
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");

  // Saved articles, history, activities được đọc theo ID người dùng
  const [savedNews, setSavedNews] = useState(() => getUserItem(SAVED_NEWS_KEY, currentUserId, []));
  const [newsHistory, setNewsHistory] = useState(() => getUserItem(NEWS_HISTORY_KEY, currentUserId, []));
  const [appointments, setAppointments] = useState(() => getUserItem(APPOINTMENT_HISTORY_KEY, currentUserId, []));
  const [aiChats, setAiChats] = useState(() => getUserItem(AI_CHATS_KEY, currentUserId, []));
  const [newsItems, setNewsItems] = useState([]);
  const [newsError, setNewsError] = useState("");

  // Change Password State
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    getUserProfile()
      .then((response) => {
        const profile = response?.data || response?.user || response;
        if (!profile || typeof profile !== "object") return;
        const profileId = profile.id ?? profile._id;
        setUser(profile);
        setForm({
          firstName: profile.firstName || "",
          lastName: profile.lastName || "",
          email: profile.email || "",
          phoneNumber: profile.phoneNumber || profile.phone || "",
        });

        // Đọc avatar theo ID của user hiện tại, không giữ avatar cũ của user khác
        const userAvatar =
          profile.avatarUrl || getUserItem(AVATAR_KEY, profileId, "") || "";
        setAvatar(userAvatar);

        // 1. Tải danh sách bài viết đã lưu từ Database (kết hợp cache theo User ID)
        getSavedNewsApi()
          .then((res) => {
            const list = res?.data || res || [];
            if (Array.isArray(list)) {
              setSavedNews(list);
              setUserItem(SAVED_NEWS_KEY, list, profileId);
            }
          })
          .catch(() => {
            setSavedNews(getUserItem(SAVED_NEWS_KEY, profileId, []));
          });

        // 2. Tải lịch sử xem bài viết từ Database
        getNewsHistoryApi()
          .then((res) => {
            const list = res?.data || res || [];
            if (Array.isArray(list)) {
              setNewsHistory(list);
              setUserItem(NEWS_HISTORY_KEY, list, profileId);
            }
          })
          .catch(() => {
            setNewsHistory(getUserItem(NEWS_HISTORY_KEY, profileId, []));
          });

        // 3. Tải danh sách lịch hẹn tư vấn của tài khoản từ Database
        getUserAppointmentsApi()
          .then((res) => {
            const list = res?.data || res || [];
            if (Array.isArray(list)) {
              setAppointments(list);
              setUserItem(APPOINTMENT_HISTORY_KEY, list, profileId);
            }
          })
          .catch(() => {
            setAppointments(getUserItem(APPOINTMENT_HISTORY_KEY, profileId, []));
          });

        // 4. Lịch sử cuộc trò chuyện AI theo User ID
        setAiChats(getUserItem(AI_CHATS_KEY, profileId, []));

        localStorage.setItem("user", JSON.stringify(profile));
      })
      .catch(() => {
        if (user) {
          setForm({
            firstName: user.firstName || "",
            lastName: user.lastName || "",
            email: user.email || "",
            phoneNumber: user.phoneNumber || user.phone || "",
          });
          const fallbackAvatar = user.avatarUrl || getUserItem(AVATAR_KEY, currentUserId, "") || "";
          setAvatar(fallbackAvatar);
        }
      });
  }, []);

  useEffect(() => {
    let alive = true;
    getNews()
      .then((response) => {
        if (alive) setNewsItems(unwrap(response));
      })
      .catch((e) => {
        if (alive) setNewsError(e?.message || "Chưa tải được tin tức để đối chiếu.");
      });
    return () => {
      alive = false;
    };
  }, []);

  const displayName =
    [form.firstName, form.lastName].filter(Boolean).join(" ") ||
    user?.fullName ||
    user?.username ||
    "Người dùng";
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const role = user?.roleName || user?.role || user?.userRole || "Thành viên";
  const joined = user?.createdAt || user?.created_at || user?.createdDate;

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await updateUserProfile({
        firstName: form.firstName,
        lastName: form.lastName,
        phoneNumber: form.phoneNumber,
        avatarUrl: avatar || null,
      });
      const updated = response?.data || response?.user || response;
      const next = { ...user, ...form, ...updated };
      setUser(next);
      localStorage.setItem("user", JSON.stringify(next));
      setMessage("Thông tin cá nhân đã được cập nhật thành công.");
    } catch (e) {
      setError(e.message || "Không thể cập nhật thông tin. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestChangeEmail = async (e) => {
    e.preventDefault();
    const cleanNewEmail = newEmailInput.trim().toLowerCase();
    setEmailError("");

    if (!cleanNewEmail) {
      setEmailError("Vui lòng nhập địa chỉ email mới.");
      return;
    }
    if (cleanNewEmail === (user?.email || "").toLowerCase()) {
      setEmailError("Email mới phải khác với địa chỉ email hiện tại của tài khoản.");
      return;
    }

    setEmailBusy(true);
    try {
      const res = await requestChangeEmail({ newEmail: cleanNewEmail });
      const currentEmail = user?.email || "";

      // Store flow context in sessionStorage
      try {
        sessionStorage.setItem("auth_flow_email", currentEmail);
        sessionStorage.setItem("auth_flow_new_email", cleanNewEmail);
        sessionStorage.setItem("auth_flow_type", "change-email");
        if (res?.data?.devCode || res?.devCode) {
          sessionStorage.setItem("auth_dev_code", res.data?.devCode || res.devCode);
        }
      } catch { }

      // Chuyển hướng sang trang verify code đã tạo theo yêu cầu
      nav(
        `/verify-code?email=${encodeURIComponent(currentEmail)}&newEmail=${encodeURIComponent(
          cleanNewEmail
        )}&flow=change-email`
      );
    } catch (err) {
      setEmailError(err.message || "Không thể gửi mã xác thực. Vui lòng thử lại.");
    } finally {
      setEmailBusy(false);
    }
  };

  const uploadAvatar = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp ảnh.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Ảnh đại diện tối đa 10 MB.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatar(previewUrl);
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadAvatarApi(formData);
      const savedUrl = res?.data?.avatarUrl || res?.avatarUrl || previewUrl;
      setAvatar(savedUrl);
      setUserItem(AVATAR_KEY, savedUrl, user?.id);
      setMessage("Đã cập nhật ảnh đại diện thành công.");
    } catch (err) {
      if (file.size <= 2 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = async () => {
          const value = String(reader.result || "");
          setAvatar(value);
          setUserItem(AVATAR_KEY, value, user?.id);
          try {
            await updateUserProfile({ avatarUrl: value });
          } catch { }
          setMessage("Đã cập nhật ảnh đại diện.");
        };
        reader.readAsDataURL(file);
      } else {
        setError(err.message || "Không thể tải lên ảnh đại diện. Vui lòng thử lại.");
      }
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  };

  const removeAvatar = async () => {
    setAvatar("");
    removeUserItem(AVATAR_KEY, user?.id);
    try {
      await updateUserProfile({ avatarUrl: null });
    } catch { }
    setMessage("Đã gỡ ảnh đại diện.");
  };

  const removeSavedNews = async (id) => {
    const next = savedNews.filter((item) => newsId(item) !== String(id));
    setSavedNews(next);
    setUserItem(SAVED_NEWS_KEY, next, user?.id);
    try {
      await unsaveNewsApi(id);
    } catch { }
  };

  const savedWithLinks = useMemo(
    () =>
      savedNews.map((saved) => {
        const found = newsItems.find((item) => newsId(item) === newsId(saved));
        return found ? { ...saved, ...found } : saved;
      }),
    [savedNews, newsItems]
  );

  const clearNewsHistory = async () => {
    setNewsHistory([]);
    removeUserItem(NEWS_HISTORY_KEY, user?.id);
    try {
      await clearNewsHistoryApi();
    } catch { }
  };
  const clearAppointments = () => {
    setAppointments([]);
    removeUserItem(APPOINTMENT_HISTORY_KEY, user?.id);
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setPasswordNotice("");
    setPasswordError("");

    if (!passwordForm.currentPassword) {
      setPasswordError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setPasswordError("Mật khẩu mới phải có tối thiểu 8 ký tự.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("Mật khẩu xác nhận chưa khớp.");
      return;
    }

    setPasswordBusy(true);
    try {
      const res = await changeUserPassword(passwordForm);
      setPasswordNotice(res?.message || "Đổi mật khẩu thành công!");
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      setPasswordError(err.message || "Đổi mật khẩu không thành công. Vui lòng kiểm tra lại mật khẩu hiện tại.");
    } finally {
      setPasswordBusy(false);
    }
  };

  const logout = async () => {
    try {
      await signout();
    } catch { }
    clearUserData();
    window.location.href = "/";
  };

  if (!user) {
    return (
      <div className="page">
        <div className="container">
          <div className="empty">Vui lòng đăng nhập để xem thông tin cá nhân.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page user-info-page">
      <div className="container">
        <div className="user-info-hero">
          <span className="eyebrow dark">KHÔNG GIAN CÁ NHÂN</span>
          <h1>Thông tin cá nhân</h1>
          <p>Quản lý hồ sơ, bảo mật và hoạt động của bạn trên cổng thông tin Lâm Luật.</p>
        </div>

        <div className="user-info-card">
          <div className="user-info-profile">
            <div className="user-info-avatar">
              {avatar ? <img src={avatar} alt="Ảnh đại diện" /> : initials || <Icon name="user" size={30} />}
            </div>
            <div className="user-info-identity">
              <h2>{displayName}</h2>
              <p>
                <Icon name="user" size={15} /> @{user.username || "user"}
              </p>
              <small>Thành viên từ {dateLabel(joined)}</small>
            </div>
            <span className="user-info-badge">
              <Icon name="shield" size={14} /> {String(role)}
            </span>
          </div>

          <div className="user-info-tabs" role="tablist" aria-label="Các mục tài khoản">
            {[
              ["profile", "user", "Hồ sơ"],
              ["security", "shield", "Bảo mật"],
              ["saved", "bookmark", "Bài viết đã lưu"],
              ["activity", "clock", "Lịch sử hoạt động"],
            ].map(([key, icon, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={tab === key ? "active" : ""}
                onClick={() => {
                  setTab(key);
                  setMessage("");
                  setError("");
                }}
              >
                <Icon name={icon} size={16} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="user-info-panel">
            {tab === "profile" && (
              <>
                <div className="user-info-section-title">
                  <Icon name="user" size={18} />
                  <div>
                    <h3>Hồ sơ cá nhân</h3>
                    <p>Chỉnh sửa thông tin liên hệ và ảnh đại diện.</p>
                  </div>
                </div>

                {message && <div className="alert success">{message}</div>}
                {error && <div className="alert error">{error}</div>}

                <div className="user-info-avatar-tools">
                  <label className="user-avatar-upload">
                    <Icon name="image" size={16} /> Tải ảnh đại diện
                    <input type="file" accept="image/*" onChange={uploadAvatar} hidden />
                  </label>
                  {avatar && (
                    <button type="button" className="user-avatar-remove" onClick={removeAvatar}>
                      Gỡ ảnh
                    </button>
                  )}
                  <small>JPG, PNG hoặc WEBP · tối đa 10 MB · tự động đồng bộ tài khoản</small>
                </div>

                <form onSubmit={save} className="user-info-form-inner">
                  <div className="user-info-fields">
                    <label>
                      Họ
                      <input
                        name="firstName"
                        value={form.firstName}
                        onChange={(e) => setForm((o) => ({ ...o, firstName: e.target.value }))}
                        placeholder="Nhập họ"
                      />
                    </label>
                    <label>
                      Tên
                      <input
                        name="lastName"
                        value={form.lastName}
                        onChange={(e) => setForm((o) => ({ ...o, lastName: e.target.value }))}
                        placeholder="Nhập tên"
                      />
                    </label>

                    <div className="user-email-wrap">
                      <div className="user-email-row">
                        <label style={{ margin: 0 }}>Địa chỉ Email</label>
                        <span className="user-email-badge">
                          <Icon name="check" size={12} /> Đã xác thực
                        </span>
                      </div>
                      <input
                        name="email"
                        type="email"
                        value={user.email || form.email}
                        readOnly
                        disabled
                        style={{ background: "#f3f6f4", color: "#44554b", cursor: "not-allowed" }}
                      />
                      <div>
                        <button
                          type="button"
                          className="btn-change-email-toggle"
                          onClick={() => {
                            setShowChangeEmail(!showChangeEmail);
                            setEmailError("");
                          }}
                        >
                          <Icon name="edit" size={13} /> {showChangeEmail ? "Đóng form đổi email" : "Thay đổi địa chỉ email"}
                        </button>
                      </div>
                    </div>

                    <label>
                      Số điện thoại
                      <input
                        name="phoneNumber"
                        type="tel"
                        value={form.phoneNumber}
                        onChange={(e) => setForm((o) => ({ ...o, phoneNumber: e.target.value }))}
                        placeholder="0912345678 hoặc +84912345678"
                      />
                    </label>
                  </div>

                  <div className="user-info-readonly">
                    <span>Tên đăng nhập</span>
                    <b>{user.username || "—"}</b>
                    <small>Tên đăng nhập là định danh cố định không thể thay đổi.</small>
                    <span>Trạng thái tài khoản</span>
                    <b>{user.isActive === false || user.status === "inactive" ? "Không hoạt động" : "Đang hoạt động"}</b>
                    <small>Tài khoản có quyền {String(role)} trong hệ thống.</small>
                  </div>

                  <div className="user-info-actions">
                    <button className="btn btn-primary" type="submit" disabled={busy}>
                      {busy ? "Đang lưu…" : <><Icon name="check" size={17} /> Lưu thay đổi</>}
                    </button>
                  </div>
                </form>

                {/* FORM THAY ĐỔI EMAIL VỚI MÃ XÁC THỰC GỬI VỀ EMAIL CŨ */}
                {showChangeEmail && (
                  <div className="change-email-card">
                    <div className="change-email-card-header">
                      <Icon name="mail" size={20} />
                      <div>
                        <h4>Biểu mẫu thay đổi địa chỉ email</h4>
                        <p>
                          Vì lý do an toàn, khi gửi yêu cầu đổi sang email mới, mã xác thực OTP (6 chữ số) sẽ được gửi đến email hiện tại của tài khoản:{" "}
                          <strong>{user.email}</strong>. Bạn sẽ nhập mã OTP này tại trang xác thực để hoàn tất.
                        </p>
                      </div>
                    </div>

                    {emailError && <div className="alert error">{emailError}</div>}

                    <form onSubmit={handleRequestChangeEmail}>
                      <div className="change-email-field">
                        <label htmlFor="new-email-input">Địa chỉ email mới</label>
                        <input
                          id="new-email-input"
                          type="email"
                          placeholder="ví_dụ_email_mới@gmail.com"
                          value={newEmailInput}
                          onChange={(e) => setNewEmailInput(e.target.value)}
                          required
                        />
                      </div>

                      <div className="change-email-notice" style={{ marginTop: "12px" }}>
                        🔒 <strong>Cơ chế bảo vệ tài khoản:</strong> Sau khi nhấn "Gửi mã xác thực về email cũ", bạn sẽ được chuyển đến trang <strong>Xác thực mã (Verify code)</strong> để nhập mã 6 số được gửi về <strong>{user.email}</strong>.
                      </div>

                      <div className="change-email-actions">
                        <button
                          type="button"
                          className="btn"
                          style={{ background: "#e2e9e4", color: "#33443a" }}
                          onClick={() => setShowChangeEmail(false)}
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={emailBusy}
                        >
                          {emailBusy ? "Đang gửi mã…" : <><Icon name="arrow-right" size={16} /> Gửi mã về email cũ & Xác thực</>}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </>
            )}

            {tab === "security" && (
              <>
                <div className="user-info-section-title">
                  <Icon name="shield" size={18} />
                  <div>
                    <h3>Bảo mật tài khoản</h3>
                    <p>Quản lý mật khẩu và phiên đăng nhập hiện tại.</p>
                  </div>
                </div>

                <div className="security-status">
                  <span className="security-status-dot" />
                  <div>
                    <b>Đang đăng nhập an toàn</b>
                    <p>Phiên đăng nhập hiện tại được bảo vệ bằng JSON Web Token (JWT).</p>
                  </div>
                  <button type="button" className="user-avatar-remove" onClick={logout}>
                    Đăng xuất
                  </button>
                </div>

                {passwordNotice && <div className="alert success">{passwordNotice}</div>}
                {passwordError && <div className="alert error">{passwordError}</div>}

                <form className="password-form" onSubmit={changePassword}>
                  <h4>Đổi mật khẩu tài khoản</h4>
                  <p>Mật khẩu mới phải dài tối thiểu 8 ký tự, bao gồm chữ in hoa, chữ thường, số và ký tự đặc biệt.</p>
                  <label>
                    Mật khẩu hiện tại
                    <input
                      type="password"
                      autoComplete="current-password"
                      placeholder="Nhập mật khẩu hiện tại"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm((o) => ({ ...o, currentPassword: e.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    Mật khẩu mới
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Nhập mật khẩu mới (tối thiểu 8 ký tự)"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm((o) => ({ ...o, newPassword: e.target.value }))}
                      required
                    />
                  </label>
                  <label>
                    Xác nhận mật khẩu mới
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Nhập lại mật khẩu mới"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm((o) => ({ ...o, confirmPassword: e.target.value }))}
                      required
                    />
                  </label>
                  <button className="btn btn-primary" type="submit" disabled={passwordBusy}>
                    {passwordBusy ? "Đang xử lý…" : "Cập nhật mật khẩu"}
                  </button>
                </form>

                <div className="user-info-readonly">
                  <span>Phương thức đăng nhập</span>
                  <b>{user.authProvider ? user.authProvider.toUpperCase() : "MẬT KHẨU TÀI KHOẢN (LOCAL)"}</b>
                  <small>Thông tin được đồng bộ trực tiếp từ máy chủ xác thực.</small>
                </div>
              </>
            )}

            {tab === "saved" && (
              <>
                <div className="user-info-section-title">
                  <Icon name="bookmark" size={18} />
                  <div>
                    <h3>Bài viết đã lưu</h3>
                    <p>Danh sách tin tức và tài liệu bạn đã đánh dấu để đọc lại.</p>
                  </div>
                </div>
                <div className="user-info-list-head">
                  <b>{savedWithLinks.length} bài viết</b>
                  <Link to="/news">
                    Khám phá tin tức <Icon name="arrow" size={14} />
                  </Link>
                </div>
                {savedWithLinks.length ? (
                  <div className="user-info-activity-list">
                    {savedWithLinks.map((item, i) => (
                      <article key={newsId(item) || i}>
                        <span className="activity-icon">
                          <Icon name="newspaper" size={18} />
                        </span>
                        <div className="activity-main">
                          <b>{newsTitle(item)}</b>
                          <small>
                            {item.categoryName || item.category || "Tin tức lâm nghiệp"} ·{" "}
                            {dateLabel(item.publishedAt || item.createdAt)}
                          </small>
                          <div className="activity-actions">
                            {newsId(item) && <Link to={`/news/${newsId(item)}`}>Đọc bài viết</Link>}
                            <button type="button" onClick={() => removeSavedNews(newsId(item))}>
                              Bỏ lưu
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="user-info-empty">
                    <Icon name="bookmark" size={25} />
                    <b>Bạn chưa lưu bài viết nào</b>
                    <p>Mở trang tin tức và chọn “Lưu bài viết” để xem lại tại đây.</p>
                    <Link className="btn btn-primary" to="/news">
                      Xem tin tức
                    </Link>
                  </div>
                )}
              </>
            )}

            {tab === "activity" && (
              <>
                <div className="user-info-section-title">
                  <Icon name="clock" size={18} />
                  <div>
                    <h3>Lịch sử hoạt động</h3>
                    <p>Tổng hợp các hoạt động tra cứu, hỏi đáp pháp luật và đặt lịch tư vấn.</p>
                  </div>
                </div>
                <div className="activity-summary">
                  <div>
                    <Icon name="newspaper" size={18} />
                    <b>{newsHistory.length}</b>
                    <small>Bài báo đã xem</small>
                  </div>
                  <div>
                    <Icon name="spark" size={18} />
                    <b>{aiChats.length}</b>
                    <small>Cuộc trò chuyện AI</small>
                  </div>
                  <div>
                    <Icon name="calendar" size={18} />
                    <b>{appointments.length}</b>
                    <small>Lịch hẹn tư vấn</small>
                  </div>
                </div>

                <div className="user-info-subsection">
                  <div className="user-info-list-head">
                    <h4>Tin tức đã xem gần đây</h4>
                    <button type="button" onClick={clearNewsHistory} disabled={!newsHistory.length}>
                      Xóa lịch sử
                    </button>
                  </div>
                  {newsHistory.length ? (
                    <div className="user-info-activity-list">
                      {newsHistory.slice(0, 8).map((item, i) => (
                        <article key={newsId(item) || i}>
                          <span className="activity-icon">
                            <Icon name="newspaper" size={18} />
                          </span>
                          <div className="activity-main">
                            <b>{newsTitle(item)}</b>
                            <small>Đã xem {dateLabel(item.viewedAt)}</small>
                            {newsId(item) && <Link to={`/news/${newsId(item)}`}>Đọc lại</Link>}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="user-info-muted">Chưa có lịch sử tin tức trên trình duyệt này.</p>
                  )}
                </div>

                <div className="user-info-subsection">
                  <div className="user-info-list-head">
                    <h4>Cuộc trò chuyện AI gần đây</h4>
                    <Link to="/chatbot">Mở trợ lý AI</Link>
                  </div>
                  {aiChats.length ? (
                    <div className="user-info-activity-list">
                      {aiChats.slice(0, 6).map((chat, i) => (
                        <article key={chat.id || i}>
                          <span className="activity-icon">
                            <Icon name="spark" size={18} />
                          </span>
                          <div className="activity-main">
                            <b>{chat.title || "Cuộc trò chuyện AI"}</b>
                            <small>
                              {(chat.messages || []).length} tin nhắn · {dateLabel(chat.updatedAt)}
                            </small>
                            <Link to="/chatbot">Mở trợ lý AI</Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="user-info-muted">Chưa có cuộc trò chuyện AI được lưu trên trình duyệt này.</p>
                  )}
                </div>

                <div className="user-info-subsection">
                  <div className="user-info-list-head">
                    <h4>Lịch hẹn tư vấn của bạn</h4>
                    <Link to="/appointments">Đặt lịch tư vấn</Link>
                    <button type="button" onClick={clearAppointments} disabled={!appointments.length}>
                      Xóa
                    </button>
                  </div>
                  {appointments.length ? (
                    <div className="user-info-activity-list">
                      {appointments.map((item, i) => (
                        <article key={item.id || i}>
                          <span className="activity-icon">
                            <Icon name="calendar" size={18} />
                          </span>
                          <div className="activity-main">
                            <b>{item.clientName || item.fullName || "Yêu cầu tư vấn"}</b>
                            <small>
                              {item.appointmentDate ? dateLabel(item.appointmentDate) : item.date || "Chưa rõ ngày"} {item.time ? `· ${item.time}` : ""} · Trạng thái: {item.status || item.requestCode || "Đang chờ duyệt"}
                            </small>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="user-info-muted">
                      Chưa có lịch hẹn nào được ghi nhận cho tài khoản của bạn.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
