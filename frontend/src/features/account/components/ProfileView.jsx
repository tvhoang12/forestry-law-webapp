import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  requestChangeEmail,
  updateUserProfile,
  uploadAvatar as uploadAvatarApi,
  deleteAvatar as deleteAvatarApi,
} from "../api/userInfoApi";
import { updateSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";

const AVATAR_KEY = "lamluat_user_avatar";

export default function ProfileView({ user, setUser }) {
  const nav = useNavigate();
  const [params] = useSearchParams();

  const [form, setForm] = useState({
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    email: user?.email || "",
    phoneNumber: user?.phoneNumber || user?.phone || "",
    gender: user?.gender || "",
    dateOfBirth: user?.dateOfBirth || "",
    address: user?.address || "",
    organization: user?.organization || "",
    citizenId: user?.citizenId || "",
    bio: user?.bio || "",
  });

  const [avatar, setAvatar] = useState(() => user?.avatarUrl || localStorage.getItem(AVATAR_KEY) || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Change Email State
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  // Quay về từ trang nhập mã sau 10 lần nhập sai: mã đổi email cũ đã bị hủy.
  const otpLocked = Boolean(params.get("otpLocked"));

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
    .toUpperCase() || "U";
  const role = user?.roleName || user?.role || user?.userRole || "Thành viên";

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const save = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");

    // Validate Required Fields
    if (!form.firstName.trim()) {
      setError("Vui lòng nhập Họ của bạn.");
      return;
    }
    if (!form.lastName.trim()) {
      setError("Vui lòng nhập Tên của bạn.");
      return;
    }
    if (!form.phoneNumber.trim()) {
      setError("Vui lòng nhập Số điện thoại liên hệ.");
      return;
    }
    if (!form.gender) {
      setError("Vui lòng chọn Giới tính.");
      return;
    }
    if (!form.dateOfBirth) {
      setError("Vui lòng chọn Ngày sinh.");
      return;
    }
    if (!form.address.trim()) {
      setError("Vui lòng nhập Địa chỉ cư trú.");
      return;
    }

    setBusy(true);
    try {
      const response = await updateUserProfile({
        firstName: form.firstName,
        lastName: form.lastName,
        phoneNumber: form.phoneNumber,
        avatarUrl: avatar || null,
        gender: form.gender,
        dateOfBirth: form.dateOfBirth,
        address: form.address,
        organization: form.organization,
        citizenId: form.citizenId,
        bio: form.bio,
      });

      const updated = response?.data || response?.user || response;
      const next = { ...user, ...form, ...updated };
      if (updated?.avatarUrl) {
        setAvatar(updated.avatarUrl);
        localStorage.setItem(AVATAR_KEY, updated.avatarUrl);
      }
      setUser(next);
      updateSessionUser(next);
      setMessage("Hồ sơ cá nhân đã được lưu cập nhật thành công.");
    } catch (e) {
      setError(e.message || "Không thể cập nhật hồ sơ. Vui lòng thử lại.");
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

      try {
        sessionStorage.setItem("auth_flow_email", currentEmail);
        sessionStorage.setItem("auth_flow_new_email", cleanNewEmail);
        sessionStorage.setItem("auth_flow_type", "change-email");
        if (res?.data?.devCode || res?.devCode) {
          sessionStorage.setItem("auth_dev_code", res.data?.devCode || res.devCode);
        }
      } catch { }

      nav(
        `/verify-code?email=${encodeURIComponent(currentEmail)}&newEmail=${encodeURIComponent(
          cleanNewEmail
        )}&flow=change-email`
      );
    } catch (err) {
      // 429 OTP_DAILY_LIMIT / OTP_RESEND_TOO_SOON: hiện mã lỗi và thời gian phải chờ do máy chủ báo.
      setEmailError(apiErrorText(err, "Không thể gửi mã xác thực. Vui lòng thử lại."));
    } finally {
      setEmailBusy(false);
    }
  };

  const uploadAvatar = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp ảnh hợp lệ (JPG, PNG, GIF, WEBP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Ảnh đại diện tối đa 10 MB.");
      return;
    }

    setBusy(true);
    setMessage("");
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadAvatarApi(formData);
      const savedUrl = res?.data?.avatarUrl || res?.avatarUrl;
      if (!savedUrl) {
        throw new Error("Không nhận được đường dẫn ảnh từ máy chủ.");
      }
      setAvatar(savedUrl);
      localStorage.setItem(AVATAR_KEY, savedUrl);
      const next = { ...user, avatarUrl: savedUrl };
      setUser(next);
      updateSessionUser({ avatarUrl: savedUrl });
      setMessage("Đã tải lên và cập nhật ảnh đại diện thành công.");
    } catch (err) {
      setError(apiErrorText(err, "Không thể tải lên ảnh đại diện lên máy chủ. Vui lòng thử lại."));
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  };

  const removeAvatar = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const res = await deleteAvatarApi();
      const defaultAvatarUrl = res?.data?.avatarUrl || res?.avatarUrl || "";
      setAvatar(defaultAvatarUrl);
      if (defaultAvatarUrl) {
        localStorage.setItem(AVATAR_KEY, defaultAvatarUrl);
      } else {
        localStorage.removeItem(AVATAR_KEY);
      }
      const next = { ...user, avatarUrl: defaultAvatarUrl };
      setUser(next);
      updateSessionUser({ avatarUrl: defaultAvatarUrl });
      setMessage("Đã gỡ ảnh đại diện và tự động áp dụng avatar mặc định theo họ và tên.");
    } catch (err) {
      setError(apiErrorText(err, "Không thể gỡ ảnh đại diện. Vui lòng thử lại."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="template-view profile-template-view">
      <div className="template-header">
        <div>
          <h3>Hồ sơ người dùng</h3>
          <p>Quản lý các thông tin định danh, liên hệ và đơn vị công tác của bạn.</p>
        </div>
      </div>

      {otpLocked && (
        <div className="alert error">
          Bạn đã nhập sai mã xác thực đổi email 10 lần. Mã cũ đã bị hủy; hãy gửi lại yêu cầu đổi email để nhận mã mới.
        </div>
      )}
      {message && <div className="alert success">{message}</div>}
      {error && <div className="alert error">{error}</div>}

      <div className="profile-avatar-card">
        <div className="profile-avatar-preview">
          {avatar ? <img src={avatar} alt="Ảnh đại diện" /> : initials}
        </div>
        <div className="profile-avatar-details">
          <h4>Ảnh đại diện</h4>
          <p>Tải lên ảnh chân dung rõ nét để nhận diện tài khoản của bạn.</p>
          <div className="profile-avatar-actions">
            <label className="btn-avatar-upload">
              Chọn ảnh mới
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={uploadAvatar} hidden />
            </label>
            {avatar && !avatar.includes("avatar-default-") && (
              <button type="button" className="btn-avatar-remove" onClick={removeAvatar}>
                Gỡ ảnh
              </button>
            )}
            <small className="font-mono">JPG, PNG hoặc WEBP / tối đa 10 MB</small>
          </div>
        </div>
      </div>

      <form onSubmit={save} className="profile-form">
        <div className="profile-form-grid">
          {/* Nhóm 1: Thông tin cơ bản (Bắt buộc) */}
          <div className="form-group">
            <label htmlFor="input-firstName">
              Họ <span className="field-required">*</span>
            </label>
            <input
              id="input-firstName"
              name="firstName"
              value={form.firstName}
              onChange={handleChange}
              placeholder="Ví dụ: Nguyễn"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="input-lastName">
              Tên <span className="field-required">*</span>
            </label>
            <input
              id="input-lastName"
              name="lastName"
              value={form.lastName}
              onChange={handleChange}
              placeholder="Ví dụ: Văn An"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="input-gender">
              Giới tính <span className="field-required">*</span>
            </label>
            <select
              id="input-gender"
              name="gender"
              value={form.gender}
              onChange={handleChange}
              required
            >
              <option value="">-- Chọn giới tính --</option>
              <option value="Nam">Nam</option>
              <option value="Nữ">Nữ</option>
              <option value="Khác">Khác</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="input-dateOfBirth">
              Ngày sinh <span className="field-required">*</span>
            </label>
            <input
              id="input-dateOfBirth"
              name="dateOfBirth"
              type="date"
              value={form.dateOfBirth}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="input-phone">
              Số điện thoại <span className="field-required">*</span>
            </label>
            <input
              id="input-phone"
              name="phoneNumber"
              type="tel"
              value={form.phoneNumber}
              onChange={handleChange}
              placeholder="0912345678 hoặc +84912345678"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="input-address">
              Địa chỉ cư trú <span className="field-required">*</span>
            </label>
            <input
              id="input-address"
              name="address"
              value={form.address}
              onChange={handleChange}
              placeholder="Số nhà, đường, quận/huyện, tỉnh/thành phố"
              required
            />
          </div>

          {/* Nhóm 2: Thông tin mở rộng (Tùy chọn) */}
          <div className="form-group">
            <label htmlFor="input-organization">
              Đơn vị công tác / Nghề nghiệp <span className="field-optional">(Không bắt buộc)</span>
            </label>
            <input
              id="input-organization"
              name="organization"
              value={form.organization}
              onChange={handleChange}
              placeholder="Ví dụ: Chi cục Kiểm lâm, Luật sư, Doanh nghiệp gỗ..."
            />
          </div>

          <div className="form-group">
            <label htmlFor="input-citizenId">
              Số CCCD / Mã định danh <span className="field-optional">(Không bắt buộc)</span>
            </label>
            <input
              id="input-citizenId"
              name="citizenId"
              value={form.citizenId}
              onChange={handleChange}
              placeholder="12 chữ số trên thẻ CCCD gắn chip"
              maxLength={20}
            />
          </div>

          <div className="form-group full-width">
            <label htmlFor="input-bio">
              Giới thiệu bản thân / Ghi chú <span className="field-optional">(Không bắt buộc)</span>
            </label>
            <textarea
              id="input-bio"
              name="bio"
              rows={3}
              value={form.bio}
              onChange={handleChange}
              placeholder="Mô tả ngắn gọn về chuyên môn, lĩnh vực quan tâm trong ngành lâm nghiệp..."
            />
          </div>

          {/* Email row with verification status */}
          <div className="form-group full-width user-email-container">
            <div className="user-email-header">
              <label htmlFor="profile-email-readonly">Địa chỉ Email</label>
              <span className="user-email-badge">Đã xác thực</span>
            </div>
            <input
              id="profile-email-readonly"
              type="email"
              value={user.email || form.email}
              readOnly
              disabled
              className="input-disabled"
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
                {showChangeEmail ? "Đóng form đổi email" : "Yêu cầu thay đổi địa chỉ email"}
              </button>
            </div>
          </div>
        </div>

        {/* Change email sub-card */}
        {showChangeEmail && (
          <div className="change-email-card">
            <div className="change-email-card-header">
              <h4>Biểu mẫu thay đổi địa chỉ email</h4>
              <p>
                Mã xác thực OTP (6 chữ số) sẽ được gửi đến email hiện tại của tài khoản:{" "}
                <strong>{user.email}</strong> để xác nhận quyền sở hữu trước khi chuyển sang email mới.
              </p>
            </div>

            {emailError && <div className="alert error">{emailError}</div>}

            <div className="change-email-field">
              <label htmlFor="new-email-input">Địa chỉ email mới</label>
              <input
                id="new-email-input"
                type="email"
                placeholder="ví_dụ_email_mới@gmail.com"
                value={newEmailInput}
                onChange={(e) => setNewEmailInput(e.target.value)}
              />
            </div>

            <div className="change-email-actions">
              <button
                type="button"
                className="btn btn-secondary font-mono"
                onClick={() => setShowChangeEmail(false)}
              >
                HỦY
              </button>
              <button
                type="button"
                className="btn btn-primary font-mono"
                disabled={emailBusy}
                onClick={handleRequestChangeEmail}
              >
                {emailBusy ? "ĐANG GỬI MÃ…" : "GỬI MÃ VỀ EMAIL CŨ & TIẾP TỤC"}
              </button>
            </div>
          </div>
        )}

        <div className="profile-readonly-summary font-mono">
          <div>
            <span>Tên đăng nhập:</span> <b>{user.username || "—"}</b>
          </div>
          <div>
            <span>Vai trò hệ thống:</span> <b>{String(role)}</b>
          </div>
          <div>
            <span>Trạng thái:</span> <b>{user.isActive === false ? "Không hoạt động" : "Đang hoạt động"}</b>
          </div>
        </div>

        <div className="profile-form-footer">
          <button className="btn btn-primary font-mono" type="submit" disabled={busy}>
            {busy ? "ĐANG LƯU THAY ĐỔI…" : "LƯU THÔNG TIN HỒ SƠ"}
          </button>
        </div>
      </form>
    </div>
  );
}

