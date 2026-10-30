import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword } from "../api/authApi";
import Icon from "../../../components/Icon";
import setPasswordVisualImg from "../../../assets/set-password-3d.jpg";

export default function SetPassword() {
  const [params] = useSearchParams();
  const nav = useNavigate();

  const queryEmail = params.get("email") || "";
  const queryToken = params.get("token") || params.get("code") || "";

  const [email] = useState(() => {
    return queryEmail || sessionStorage.getItem("auth_flow_email") || "";
  });
  const [token] = useState(() => {
    return queryToken || sessionStorage.getItem("auth_reset_token") || "";
  });

  const [form, setForm] = useState({
    password: "",
    reCheckPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!email) {
      setError("Không tìm thấy thông tin email. Vui lòng thực hiện lại từ trang Quên mật khẩu.");
      return;
    }

    if (!token) {
      setError("Mã xác thực không hợp lệ. Vui lòng xác thực lại mã OTP.");
      return;
    }

    if (!form.password || !form.reCheckPassword) {
      setError("Vui lòng nhập đầy đủ mật khẩu mới và xác nhận mật khẩu.");
      return;
    }

    if (form.password !== form.reCheckPassword) {
      setError("Mật khẩu nhập lại chưa khớp.");
      return;
    }

    const hasUppercase = /[A-Z]/.test(form.password);
    const hasLowercase = /[a-z]/.test(form.password);
    const hasNumber = /[0-9]/.test(form.password);
    const hasSpecialChar = /[^A-Za-z0-9]/.test(form.password);

    if (
      form.password.length < 8 ||
      !hasUppercase ||
      !hasLowercase ||
      !hasNumber ||
      !hasSpecialChar
    ) {
      setError(
        "Mật khẩu phải dài tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt."
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      await resetPassword({
        email,
        code: token,
        password: form.password,
        reCheckPassword: form.reCheckPassword,
      });

      try {
        sessionStorage.removeItem("auth_flow_email");
        sessionStorage.removeItem("auth_flow_type");
        sessionStorage.removeItem("auth_dev_code");
        sessionStorage.removeItem("auth_reset_token");
      } catch {}

      nav("/login?reset=1");
    } catch (err) {
      setError(err.message || "Đặt lại mật khẩu thất bại. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container">
        {/* Left Column: Set Password Form */}
        <div className="forestry-form-column">
          {/* Brand Header */}
          <div className="forestry-brand-header">
            <Link
              to="/"
              className="forestry-brand-logo"
              title="Về trang chủ Cổng Pháp Luật Lâm Nghiệp"
            >
              <span className="forestry-brand-mark">
                <Icon name="scale" size={24} />
              </span>
              <div className="forestry-brand-info">
                <span className="forestry-brand-name">LÂM LUẬT</span>
                <span className="forestry-brand-sub">FORESTRY LAW PORTAL</span>
              </div>
            </Link>
          </div>

          {/* Back to Login link */}
          <Link to="/login" className="forestry-back-link">
            <Icon name="arrow-left" size={16} />
            <span>Quay lại đăng nhập</span>
          </Link>

          <div className="forestry-title-group">
            <h1 className="forestry-page-title">Đặt lại mật khẩu (Set a password)</h1>
            <p className="forestry-page-subtitle">
              Mã xác thực hợp lệ. Vui lòng thiết lập mật khẩu mới an toàn cho tài khoản của bạn.
            </p>
          </div>

          {error && <div className="alert error forestry-alert">{error}</div>}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Input 1: Create Password */}
            <div className="forestry-field-box">
              <label htmlFor="create-password-input" className="forestry-field-tag">
                Tạo mật khẩu mới (Create Password)
              </label>
              <div className="forestry-password-wrapper">
                <input
                  id="create-password-input"
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="forestry-field-input forestry-password-input"
                />
                <button
                  type="button"
                  className="forestry-eye-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
            </div>

            {/* Input 2: Re-enter Password */}
            <div className="forestry-field-box">
              <label htmlFor="reenter-password-input" className="forestry-field-tag">
                Nhập lại mật khẩu (Re-enter Password)
              </label>
              <div className="forestry-password-wrapper">
                <input
                  id="reenter-password-input"
                  required
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••••••••••"
                  value={form.reCheckPassword}
                  onChange={(e) =>
                    setForm({ ...form, reCheckPassword: e.target.value })
                  }
                  className="forestry-field-input forestry-password-input"
                />
                <button
                  type="button"
                  className="forestry-eye-toggle"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  title={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  <Icon name={showConfirmPassword ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
            </div>

            {/* Password security requirements note */}
            <div className="forestry-password-hints">
              <span>Yêu cầu: Tối thiểu 8 ký tự, gồm ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt.</span>
            </div>

            {/* Submit Button: Exact same format as Login and Register buttons */}
            <button
              type="submit"
              className="forestry-login-btn"
              disabled={loading}
            >
              {loading ? "Đang lưu mật khẩu..." : "Đặt mật khẩu (Set password)"}
            </button>
          </form>
        </div>

        {/* Right Column: Visual Showcase Card (Static 3D Image matching format of Login/Register) */}
        <div className="forestry-showcase-column">
          <div className="forestry-showcase-card">
            <div className="forestry-showcase-visual">
              <img
                src={setPasswordVisualImg}
                alt="Thiết lập mật khẩu an toàn Cổng Pháp Luật Lâm Nghiệp"
                className="forestry-showcase-graphic"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
