import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { useWorkspaceAuthRoute, workspaceAfterAuth } from "../workspaceAuthRoute";
import { workspaceLogo, workspaceName } from "../../chatbot/workspaceBrand";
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
  const [cooldown, startCooldown] = useCooldown();
  const [forgotModal, setForgotModal] = useState(false);
  const [params] = useSearchParams();
  const location = useLocation();
  const workspace = useOutletContext();
  const nav = useNavigate();
  const authRoute = useWorkspaceAuthRoute();
  const returnToChat = params.get("next") === "chatbot";
  const destination = workspaceAfterAuth(location.state, workspace?.chatPath, returnToChat);
  const loginIdentity = location.state?.loginIdentity;

  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("remembered_username");
      const username = loginIdentity || savedUser;
      if (username) setForm((prev) => ({ ...prev, username }));
      setRememberMe(Boolean(savedUser && (!loginIdentity || loginIdentity === savedUser)));
    } catch {
      if (loginIdentity) setForm((prev) => ({ ...prev, username: loginIdentity }));
    }
  }, [loginIdentity]);

  const submit = async (e) => {
    e.preventDefault();
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      await signin(form);
      await confirmLoginSession();

      try {
        if (rememberMe) localStorage.setItem("remembered_username", form.username);
        else localStorage.removeItem("remembered_username");
      } catch {}

      nav(destination.to, { replace: returnToChat, state: destination.state });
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
        <div className="forestry-form-column">
          <div className="forestry-brand-header">
            <Link
              to="/chatbot"
              className="forestry-brand-logo"
              title={`Về ${workspaceName}`}
            >
              <div className="forestry-brand-info">
                <span className="forestry-brand-name">{workspaceName}</span>
                <span className="forestry-brand-sub font-mono">CỔNG TRA CỨU &amp; TƯ VẤN PHÁP LUẬT LÂM NGHIỆP</span>
              </div>
            </Link>
            <div className="forestry-doc-badge font-mono">MẪU: LL-AUTH/2026</div>
          </div>

          <div className="forestry-pass-banner">
            <span className="forestry-pass-kicker font-mono">THẺ CẤP QUYỀN TRUY CẬP HỆ THỐNG LƯU TRỮ PHÁP LÝ</span>
            <h1 className="forestry-page-title">
              {workspace && <img className="moc-auth-logo" src={workspaceLogo} width="40" height="40" alt="" />}
              Đăng nhập {workspaceName}
            </h1>
            <p className="forestry-page-subtitle">
              Tiếp tục hỏi đáp và xem lại cuộc trò chuyện, văn bản đã lưu.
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
            <div className="forestry-field-box">
              <label htmlFor="login-identity" className="forestry-field-tag font-mono">
                Tên đăng nhập hoặc email
              </label>
              <input
                id="login-identity"
                required
                autoComplete="username"
                placeholder="Nhập tên đăng nhập hoặc email"
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value })
                }
                className="forestry-field-input"
              />
            </div>

            <div className="forestry-field-box">
              <label htmlFor="login-password" className="forestry-field-tag font-mono">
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
                  className="forestry-btn-text-toggle font-mono"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPassword ? "ẨN" : "HIỆN"}
                </button>
              </div>
            </div>

            <div className="forestry-meta-row font-mono">
              <label className="forestry-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="forestry-checkbox-input"
                />
                <span>Ghi nhớ tên đăng nhập</span>
              </label>
              <Link
                to={authRoute("/forgot-password")}
                state={location.state}
                className="forestry-forgot-password-link"
                title="Khôi phục mật khẩu tài khoản"
              >
                Quên mật khẩu?
              </Link>
            </div>

            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || cooldown > 0}
            >
              {loading
                ? "ĐANG XÁC THỰC PHIÊN..."
                : cooldown > 0
                  ? `TẠM KHÓA · THỬ LẠI SAU ${formatWait(cooldown).toUpperCase()}`
                  : "Đăng nhập"}
            </button>
          </form>

          <div className="forestry-signup-row font-mono">
            <span>Chưa có tài khoản?</span>{" "}
            <Link to={authRoute("/register")} state={location.state} className="forestry-signup-link">
              Đăng ký
            </Link>
          </div>

          <SocialLoginButtons
            actionText="Đăng nhập"
            disabled={loading}
            variant="forestry"
            returnTo={destination.to}
          />
        </div>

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
