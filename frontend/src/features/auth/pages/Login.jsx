import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { signin } from "../api/authApi";
import clearUserData from "../../../utils/clearUserData";
import SocialLoginButtons from "../components/SocialLoginButtons";
import Icon from "../../../components/Icon";
import loginSecurityImg from "../../../assets/login-security-3d.jpg";

export default function Login() {
  const [form, setForm] = useState({ username: "", password: "" });
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forgotModal, setForgotModal] = useState(false);
  const [params] = useSearchParams();
  const nav = useNavigate();

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("remembered_username");
      if (savedUser) {
        setForm((prev) => ({ ...prev, username: savedUser }));
        setRememberMe(true);
      }
    } catch { }
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await signin(form);
      const r = response?.data || response;
      const token =
        r?.token ||
        r?.access_token ||
        r?.accessToken ||
        r?.data?.token ||
        r?.data?.access_token;
      const user =
        r?.user || r?.profile || r?.data?.user || r?.data?.profile || {};
      if (!token)
        throw new Error(
          "API đăng nhập không trả về token. Kiểm tra response của endpoint /api/user/login."
        );

      // Xóa dữ liệu của phiên đăng nhập cũ trước khi lưu phiên mới
      clearUserData();

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));

      if (rememberMe) {
        localStorage.setItem("remembered_username", form.username);
      } else {
        localStorage.removeItem("remembered_username");
      }

      nav("/");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container">
        {/* Left Column: Login Form */}
        <div className="forestry-form-column">
          {/* Top Left: Website Logo (replacing 'Your Logo') */}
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

          <div className="forestry-title-group">
            <h1 className="forestry-page-title">Đăng nhập</h1>
            <p className="forestry-page-subtitle">
              Đăng nhập để truy cập tài khoản Cổng Pháp Luật Lâm Nghiệp của bạn
            </p>
          </div>

          {params.get("registered") && (
            <div className="alert success forestry-alert">
              Đăng ký và xác thực tài khoản thành công! Bạn có thể đăng nhập ngay bây giờ.
            </div>
          )}

          {params.get("reset") && (
            <div className="alert success forestry-alert">
              Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới vừa tạo.
            </div>
          )}

          {error && <div className="alert error forestry-alert">{error}</div>}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Input 1: Cutout outline label for Username / Email */}
            <div className="forestry-field-box">
              <label htmlFor="login-identity" className="forestry-field-tag">
                Email hoặc Tên đăng nhập
              </label>
              <input
                id="login-identity"
                required
                autoComplete="username"
                placeholder="forestrylawadmin hoặc email..."
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value })
                }
                className="forestry-field-input"
              />
            </div>

            {/* Input 2: Cutout outline label for Password with Eye Toggle */}
            <div className="forestry-field-box">
              <label htmlFor="login-password" className="forestry-field-tag">
                Mật khẩu
              </label>
              <div className="forestry-password-wrapper">
                <input
                  id="login-password"
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••••••••••"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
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

            {/* Row: Remember me + Forgot Password */}
            <div className="forestry-meta-row">
              <label className="forestry-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="forestry-checkbox-input"
                />
                <span>Ghi nhớ đăng nhập</span>
              </label>
              <Link
                to="/forgot-password"
                className="forestry-forgot-password-link"
                title="Khôi phục mật khẩu tài khoản"
              >
                Quên mật khẩu?
              </Link>
            </div>

            {/* Main Login Button: Keeps the current deep forest green color */}
            <button
              type="submit"
              className="forestry-login-btn"
              disabled={loading}
            >
              {loading ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </form>

          {/* Under Button: Sign up Link */}
          <div className="forestry-signup-row">
            <span>Chưa có tài khoản?</span>{" "}
            <Link to="/register" className="forestry-signup-link">
              Đăng ký ngay
            </Link>
          </div>

          {/* Divider & Social OAuth Buttons: Google & GitHub replacing Facebook, Google, Apple */}
          <SocialLoginButtons
            actionText="Đăng nhập"
            disabled={loading}
            variant="forestry"
          />
        </div>

        {/* Right Column: Visual Showcase Card (Static Image) */}
        <div className="forestry-showcase-column">
          <div className="forestry-showcase-card">
            <div className="forestry-showcase-visual">
              <img
                src={loginSecurityImg}
                alt="Bảo mật Cổng Pháp Luật Lâm Nghiệp"
                className="forestry-showcase-graphic"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal Dialog */}
      {forgotModal && (
        <div
          className="forestry-modal-overlay"
          onClick={() => setForgotModal(false)}
        >
          <div
            className="forestry-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="forestry-modal-header">
              <div className="forestry-modal-badge">
                <Icon name="shield" size={24} />
              </div>
              <h3>Khôi phục mật khẩu tài khoản</h3>
            </div>
            <p className="forestry-modal-desc">
              Để bảo đảm an toàn dữ liệu và quyền riêng tư, vui lòng gửi yêu cầu
              cấp lại mật khẩu tới Ban Quản Trị Cổng Pháp Luật Lâm Nghiệp:
            </p>
            <div className="forestry-modal-box">
              <span className="forestry-modal-contact-label">Email hỗ trợ:</span>
              <span className="forestry-modal-email">support@luatlamnghiep.vn</span>
            </div>
            <p className="forestry-modal-note">
              Quản trị viên sẽ kiểm tra tên đăng nhập/email và hỗ trợ khôi phục
              trong thời gian sớm nhất.
            </p>
            <button
              type="button"
              className="forestry-modal-close-btn"
              onClick={() => setForgotModal(false)}
            >
              Đã hiểu và Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
