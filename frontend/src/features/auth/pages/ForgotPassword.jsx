import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { forgotPassword } from "../api/authApi";
import SocialLoginButtons from "../components/SocialLoginButtons";
import Icon from "../../../components/Icon";
import forgotPasswordVisualImg from "../../../assets/forgot-password-3d.jpg";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Vui lòng nhập địa chỉ email của bạn.");
      return;
    }

    setLoading(true);
    setError("");
    setInfo("");

    try {
      const res = await forgotPassword({ email: email.trim() });
      const devCode = res?.devCode;
      
      // Save email for verify-code page
      try {
        sessionStorage.setItem("auth_flow_email", email.trim());
        sessionStorage.setItem("auth_flow_type", "forgot");
        if (devCode) sessionStorage.setItem("auth_dev_code", devCode);
      } catch {}

      // Navigate to verify code page
      nav(`/verify-code?email=${encodeURIComponent(email.trim())}&flow=forgot`);
    } catch (err) {
      setError(err.message || "Không thể gửi mã xác thực. Vui lòng kiểm tra lại email.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container">
        {/* Left Column: Forgot Password Form */}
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
            <h1 className="forestry-page-title">Quên mật khẩu?</h1>
            <p className="forestry-page-subtitle">
              Đừng lo lắng, hãy nhập địa chỉ email tài khoản của bạn bên dưới để nhận mã xác thực khôi phục mật khẩu.
            </p>
          </div>

          {error && <div className="alert error forestry-alert">{error}</div>}
          {info && <div className="alert success forestry-alert">{info}</div>}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Outline box with floating label for Email */}
            <div className="forestry-field-box">
              <label htmlFor="forgot-email" className="forestry-field-tag">
                Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                placeholder="john.doe@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="forestry-field-input"
              />
            </div>

            {/* Main Submit Button: Keeps exact same format and styling as Login/Register */}
            <button
              type="submit"
              className="forestry-login-btn"
              disabled={loading}
            >
              {loading ? "Đang gửi mã..." : "Gửi mã xác thực"}
            </button>
          </form>

          {/* Social OAuth Buttons: Google & GitHub only, exactly matching Login/Register format */}
          <SocialLoginButtons
            actionText="Đăng nhập"
            disabled={loading}
            variant="forestry"
          />
        </div>

        {/* Right Column: Visual Showcase Card (Static 3D Image matching format of Login/Register) */}
        <div className="forestry-showcase-column">
          <div className="forestry-showcase-card">
            <div className="forestry-showcase-visual">
              <img
                src={forgotPasswordVisualImg}
                alt="Khôi phục mật khẩu an toàn - Cổng Pháp Luật Lâm Nghiệp"
                className="forestry-showcase-graphic"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
