import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { forgotPassword } from "../api/authApi";
import SocialLoginButtons from "../components/SocialLoginButtons";
import { apiErrorLabel, cooldownSecondsOf, formatWait, useCooldown } from "../../../utils/apiErrors";

const HALLMARK_FOREST_PHOTO_3 = "https://upload.wikimedia.org/wikipedia/commons/2/2b/Fanal_%28Madeira%2C_Portugal%29%2C_Lorbeerwald_--_2025_--_1546.jpg";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [info, setInfo] = useState("");
  // 429 OTP_DAILY_LIMIT / OTP_RESEND_TOO_SOON kèm retryAfterSeconds: khóa nút gửi mã tới hết thời gian chờ.
  const [cooldown, startCooldown] = useCooldown();
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    if (cooldown > 0) return;
    if (!email.trim()) {
      setError(new Error("Vui lòng nhập địa chỉ email của bạn."));
      return;
    }

    setLoading(true);
    setError(null);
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
      setError(err instanceof Error ? err : new Error("Không thể gửi mã xác thực. Vui lòng kiểm tra lại email."));
      startCooldown(cooldownSecondsOf(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container forestry-archival-pass">
        {/* Left Column: Forgot Password Form */}
        <div className="forestry-form-column">
          {/* Administrative Form Header */}
          <div className="forestry-brand-header">
            <Link
              to="/"
              className="forestry-brand-logo"
              title="Về trang chủ Cổng Pháp Luật Lâm Nghiệp"
            >
              <div className="forestry-brand-info">
                <span className="forestry-brand-name">LÂM LUẬT</span>
                <span className="forestry-brand-sub font-mono">CỔNG TRA CỨU &amp; TƯ VẤN PHÁP LUẬT LÂM NGHIỆP</span>
              </div>
            </Link>
            <div className="forestry-doc-badge font-mono">MẪU: LL-PWD-REC/2026</div>
          </div>

          {/* Back to Login link */}
          <Link to="/login" className="forestry-back-link font-mono">
            <span>TRỞ LẠI: QUAY LẠI ĐĂNG NHẬP</span>
          </Link>

          <div className="forestry-pass-banner">
            <span className="forestry-pass-kicker font-mono">PHIẾU YÊU CẦU KHÔI PHỤC MÃ TRUY CẬP</span>
            <h1 className="forestry-page-title">Quên mật mã?</h1>
            <p className="forestry-page-subtitle">
              Nhập địa chỉ hộp thư điện tử đã đăng ký để nhận mã số bảo mật xác thực (OTP) đặt lại mật mã.
            </p>
          </div>

          {error && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">{apiErrorLabel(error, "THIẾU THÔNG TIN")}</span>
              <span className="alert-text">{error.message}</span>
              {cooldown > 0 && (
                <span className="alert-text">Có thể yêu cầu mã mới sau {formatWait(cooldown)}.</span>
              )}
            </div>
          )}
          {info && (
            <div className="forestry-alert-admin success font-mono">
              <span className="alert-code">GỬI THÀNH CÔNG</span>
              <span className="alert-text">{info}</span>
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Outline box with label for Email */}
            <div className="forestry-field-box">
              <label htmlFor="forgot-email" className="forestry-field-tag font-mono">
                ĐỊA CHỈ HỘP THƯ EMAIL ĐĂNG KÝ
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                placeholder="canbo.kiemlam@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="forestry-field-input"
              />
            </div>

            {/* Main Submit Button */}
            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || cooldown > 0}
            >
              {loading
                ? "ĐANG PHÁT HÀNH MÃ XÁC THỰC..."
                : cooldown > 0
                  ? `CHỜ ${formatWait(cooldown).toUpperCase()} ĐỂ GỬI MÃ MỚI`
                  : "GỬI MÃ XÁC THỰC OTP"}
            </button>
          </form>

          {/* Social OAuth Buttons */}
          <SocialLoginButtons
            actionText="Đăng nhập"
            disabled={loading}
            variant="forestry"
          />
        </div>

        {/* Right Column: Hallmark Real Forestry Photography Showcase */}
        <div className="forestry-showcase-column">
          <div className="forestry-archival-card">
            <div className="forestry-archival-header font-mono">
              <span className="archival-stamp">TƯ LIỆU THỰC ĐỊA: RỪNG NGUYỆT QUẾ CỔ</span>
              <span className="archival-ref">REF-ID: HL-VN-FOR-03</span>
            </div>
            <div className="forestry-archival-visual">
              <img
                src={HALLMARK_FOREST_PHOTO_3}
                alt="Rừng nguyệt quế cổ Fanal trong sương mù - Tư liệu thực địa Hallmark"
                className="forestry-showcase-graphic"
              />
            </div>
            <div className="forestry-archival-caption font-mono">
              <div className="caption-title">TƯ LIỆU HÌNH ẢNH: QUẦN THỂ CÂY CỔ THỤ VÙNG CAO FANAL</div>
              <div className="caption-sub">
                ĐẶC TRƯNG HỆ THỰC VẬT RỪNG TỰ NHIÊN ĐƯỢC BẢO TỒN NGHIÊM NGẶT
              </div>
              <div className="caption-meta">
                <div>BẢN QUYỀN: DIETMAR RABICH</div>
                <div>GIẤY PHÉP: CC BY-SA 4.0 / KHO LƯU TRỮ HALLMARK</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
