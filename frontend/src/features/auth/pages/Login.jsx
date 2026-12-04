import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { signin } from "../api/authApi";
import SocialLoginButtons from "../components/SocialLoginButtons";
import { confirmLoginSession } from "../../../services/session";
import { apiErrorLabel, cooldownSecondsOf, formatWait, useCooldown } from "../../../utils/apiErrors";

const HALLMARK_FOREST_PHOTO = "https://upload.wikimedia.org/wikipedia/commons/5/56/Wooden_staircase_steps_in_the_forest_of_Hallasan_Park_Eorimok_Trail_at_dusk_on_Jeju_Island_in_South_Korea.jpg";

export default function Login() {
  const [form, setForm] = useState({ username: "", password: "" });
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // Máy chủ trả 429 LOGIN_RATE_LIMITED kèm retryAfterSeconds: khóa nút đăng nhập tới hết thời gian chờ.
  const [cooldown, startCooldown] = useCooldown();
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
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      // Máy chủ đặt cookie HttpOnly fl_jwt; token trong body (nếu có) bị bỏ qua, không lưu ở trình duyệt.
      await signin(form);
      await confirmLoginSession();

      if (rememberMe) {
        localStorage.setItem("remembered_username", form.username);
      } else {
        localStorage.removeItem("remembered_username");
      }

      nav("/");
    } catch (e) {
      setError(e);
      startCooldown(cooldownSecondsOf(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container forestry-archival-pass">
        {/* Left Column: Passcard & Form */}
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
            <div className="forestry-doc-badge font-mono">MẪU: LL-AUTH/2026</div>
          </div>

          <div className="forestry-pass-banner">
            <span className="forestry-pass-kicker font-mono">THẺ CẤP QUYỀN TRUY CẬP HỆ THỐNG LƯU TRỮ PHÁP LÝ</span>
            <h1 className="forestry-page-title">Xác thực đăng nhập</h1>
            <p className="forestry-page-subtitle">
              Định danh thành viên để truy cập hồ sơ pháp luật, văn bản quy phạm và không gian trợ lý AI.
            </p>
          </div>

          {params.get("registered") && (
            <div className="forestry-alert-admin success font-mono">
              <span className="alert-code">XÁC MINH THÀNH CÔNG</span>
              <span className="alert-text">Tài khoản đã được đăng ký và kích hoạt. Bạn có thể đăng nhập ngay bây giờ.</span>
            </div>
          )}

          {params.get("otpLocked") && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">MÃ XÁC THỰC ĐÃ BỊ HỦY</span>
              <span className="alert-text">
                Bạn đã nhập sai mã xác thực 10 lần. Mã cũ không còn dùng được; vui lòng đăng ký hoặc yêu cầu khôi phục
                mật khẩu lại từ đầu để nhận mã mới.
              </span>
            </div>
          )}

          {params.get("reset") && (
            <div className="forestry-alert-admin success font-mono">
              <span className="alert-code">CẬP NHẬT THÀNH CÔNG</span>
              <span className="alert-text">Mật mã truy cập đã được đặt lại. Vui lòng đăng nhập bằng mật mã mới.</span>
            </div>
          )}

          {error && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">{apiErrorLabel(error, "TỪ CHỐI TRUY CẬP")}</span>
              <span className="alert-text">{error.message}</span>
              {cooldown > 0 && (
                <span className="alert-text">Có thể đăng nhập lại sau {formatWait(cooldown)}.</span>
              )}
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Input 1: Identity */}
            <div className="forestry-field-box">
              <label htmlFor="login-identity" className="forestry-field-tag font-mono">
                TÊN ĐĂNG NHẬP HOẶC EMAIL
              </label>
              <input
                id="login-identity"
                required
                autoComplete="username"
                placeholder="forestrylawadmin hoặc email cán bộ..."
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value })
                }
                className="forestry-field-input"
              />
            </div>

            {/* Input 2: Password with Text Toggle */}
            <div className="forestry-field-box">
              <label htmlFor="login-password" className="forestry-field-tag font-mono">
                MẬT MÃ TRUY CẬP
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
                  className="forestry-btn-text-toggle font-mono"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPassword ? "ẨN" : "HIỆN"}
                </button>
              </div>
            </div>

            {/* Row: Remember me + Forgot Password */}
            <div className="forestry-meta-row font-mono">
              <label className="forestry-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="forestry-checkbox-input"
                />
                <span>GHI NHỚ PHIÊN ĐĂNG NHẬP</span>
              </label>
              <Link
                to="/forgot-password"
                className="forestry-forgot-password-link"
                title="Khôi phục mật khẩu tài khoản"
              >
                QUÊN MẬT MÃ?
              </Link>
            </div>

            {/* Main Submit Button */}
            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || cooldown > 0}
            >
              {loading
                ? "ĐANG XÁC THỰC PHIÊN..."
                : cooldown > 0
                  ? `TẠM KHÓA · THỬ LẠI SAU ${formatWait(cooldown).toUpperCase()}`
                  : "XÁC THỰC VÀ TRUY CẬP CỔNG"}
            </button>
          </form>

          {/* Under Button: Sign up Link */}
          <div className="forestry-signup-row font-mono">
            <span>CHƯA CÓ HỒ SƠ ĐỊNH DANH?</span>{" "}
            <Link to="/register" className="forestry-signup-link">
              ĐĂNG KÝ HỒ SƠ MỚI
            </Link>
          </div>

          {/* OAuth Buttons */}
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
              <span className="archival-stamp">TƯ LIỆU THỰC ĐỊA: RỪNG NGUYÊN SINH</span>
              <span className="archival-ref">REF-ID: HL-VN-FOR-01</span>
            </div>
            <div className="forestry-archival-visual">
              <img
                src={HALLMARK_FOREST_PHOTO}
                alt="Đường mòn kiểm lâm Vườn quốc gia Hallasan - Tư liệu thực địa Hallmark"
                className="forestry-showcase-graphic"
              />
            </div>
            <div className="forestry-archival-caption font-mono">
              <div className="caption-title">TƯ LIỆU HÌNH ẢNH: ĐƯỜNG MÒN KIỂM LÂM HALLASAN</div>
              <div className="caption-sub">
                HỆ SINH THÁI RỪNG ĐẶC DỤNG VÀ HÀNH LANG BẢO TỒN NGUỒN GEN TỰ NHIÊN
              </div>
              <div className="caption-meta">
                <div>BẢN QUYỀN: BASILE MORIN</div>
                <div>GIẤY PHÉP: CC BY-SA 4.0 / KHO LƯU TRỮ HALLMARK</div>
              </div>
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
              <h3>Khôi phục mật mã tài khoản</h3>
            </div>
            <p className="forestry-modal-desc">
              Để bảo đảm an toàn dữ liệu và quyền riêng tư, vui lòng gửi yêu cầu
              cấp lại mật khẩu tới Ban Quản Trị Cổng Pháp Luật Lâm Nghiệp:
            </p>
            <div className="forestry-modal-box font-mono">
              <span className="forestry-modal-contact-label">HỘP THƯ HỖ TRỢ PHÁP LÝ</span>
              <span className="forestry-modal-email">support@luatlamnghiep.vn</span>
            </div>
            <p className="forestry-modal-note">
              Quản trị viên sẽ kiểm tra tên đăng nhập/email và hỗ trợ khôi phục
              trong thời gian sớm nhất.
            </p>
            <button
              type="button"
              className="forestry-modal-close-btn font-mono"
              onClick={() => setForgotModal(false)}
            >
              ĐÓNG HỘP THOẠI
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
