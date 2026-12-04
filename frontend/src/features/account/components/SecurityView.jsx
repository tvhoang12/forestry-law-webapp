import React, { useState } from "react";
import { changeUserPassword } from "../api/userInfoApi";
import { logout as endSession } from "../../../services/session";

export default function SecurityView({ user }) {
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setNotice("");
    setError("");

    if (!passwordForm.currentPassword) {
      setError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setError("Mật khẩu mới phải có tối thiểu 8 ký tự.");
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError("Mật khẩu xác nhận chưa khớp với mật khẩu mới.");
      return;
    }

    setBusy(true);
    try {
      const res = await changeUserPassword(passwordForm);
      setNotice(res?.message || "Đổi mật khẩu tài khoản thành công!");
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      setError(
        err.message || "Đổi mật khẩu không thành công. Vui lòng kiểm tra lại mật khẩu hiện tại."
      );
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setError("");
    try {
      await endSession();
    } catch (err) {
      setError(`Đăng xuất không thành công: ${err.message}`);
      return;
    }
    window.location.href = "/";
  };

  return (
    <div className="template-view security-template-view">
      <div className="template-header">
        <div>
          <h3>Bảo mật tài khoản</h3>
          <p>Quản lý mật khẩu và các tiêu chuẩn an toàn cho tài khoản Lâm Luật của bạn.</p>
        </div>
      </div>

      <div className="security-status-card">
        <span className="security-status-indicator" />
        <div className="security-status-content">
          <h4>Phiên làm việc an toàn</h4>
          <p>
            Phiên đăng nhập dùng JSON Web Token (JWT) trong cookie HttpOnly và mật khẩu được băm PBKDF2
            chuẩn công nghiệp.
          </p>
        </div>
        <button type="button" className="btn btn-outline-danger font-mono" onClick={logout}>
          ĐĂNG XUẤT PHIÊN
        </button>
      </div>

      {notice && <div className="alert success">{notice}</div>}
      {error && <div className="alert error">{error}</div>}

      <div className="security-section">
        <div className="security-section-header">
          <h4>Đổi mật khẩu</h4>
          <p>
            Mật khẩu mới yêu cầu tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ in hoa, 1 chữ thường, 1 số
            và 1 ký tự đặc biệt (!@#$%…).
          </p>
        </div>

        <form className="security-form" onSubmit={changePassword}>
          <div className="form-group">
            <label htmlFor="sec-current-password">Mật khẩu hiện tại</label>
            <input
              id="sec-current-password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              placeholder="Nhập mật khẩu đang sử dụng"
              value={passwordForm.currentPassword}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="sec-new-password">Mật khẩu mới</label>
            <input
              id="sec-new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Nhập mật khẩu mới (tối thiểu 8 ký tự)"
              value={passwordForm.newPassword}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="sec-confirm-password">Xác nhận mật khẩu mới</label>
            <input
              id="sec-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Nhập lại mật khẩu mới"
              value={passwordForm.confirmPassword}
              onChange={handleChange}
              required
            />
          </div>

          <div className="security-actions">
            <button className="btn btn-primary font-mono" type="submit" disabled={busy}>
              {busy ? "ĐANG XỬ LÝ…" : "CẬP NHẬT MẬT KHẨU MỚI"}
            </button>
          </div>
        </form>
      </div>

      <div className="security-readonly-info">
        <div>
          <span>Phương thức xác thực đăng nhập:</span>
          <b>{user.authProvider ? user.authProvider.toUpperCase() : "MẬT KHẨU TÀI KHOẢN (LOCAL)"}</b>
        </div>
        <small>Thông tin được đồng bộ an toàn từ máy chủ xác thực.</small>
      </div>
    </div>
  );
}

