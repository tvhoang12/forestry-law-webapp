import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { requestRegisterCode } from "../api/authApi";
import SocialLoginButtons from "../components/SocialLoginButtons";
import { apiErrorLabel, cooldownSecondsOf, formatWait, useCooldown } from "../../../utils/apiErrors";

const HALLMARK_FOREST_PHOTO_2 = "https://upload.wikimedia.org/wikipedia/commons/4/4e/Beech_Forest_%28AU%29%2C_Great_Otway_National_Park%2C_Beauchamp_Falls_--_2019_--_1271.jpg";

export default function Register() {
  const [form, setForm] = useState({
    username: "",
    firstName: "",
    lastName: "",
    phoneNumber: "",
    email: "",
    password: "",
    reCheckPassword: "",
  });
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [termsAgreed, setTermsAgreed] = useState(true);
  const [termsModal, setTermsModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  // 429 OTP_DAILY_LIMIT / OTP_RESEND_TOO_SOON kèm retryAfterSeconds: khóa nút gửi mã tới hết thời gian chờ.
  const [cooldown, startCooldown] = useCooldown();
  const nav = useNavigate();

  const update = (key) => (e) =>
    setForm((v) => ({ ...v, [key]: e.target.value }));

  const onEmailChange = (e) => {
    const val = e.target.value;
    setForm((prev) => {
      const next = { ...prev, email: val };
      if (!usernameEdited) {
        // Automatically suggest username from email prefix
        const prefix = val.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "");
        if (prefix) next.username = prefix;
      }
      return next;
    });
  };

  const onUsernameChange = (e) => {
    setUsernameEdited(true);
    setForm((prev) => ({ ...prev, username: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      if (!termsAgreed) {
        throw new Error("Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật để tiếp tục.");
      }

      if (form.password !== form.reCheckPassword) {
        throw new Error("Mật khẩu nhập lại chưa khớp.");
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
        throw new Error(
          "Mật khẩu phải dài tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt."
        );
      }

      const phone = form.phoneNumber.trim();
      const isPhoneValid =
        (phone.startsWith("0") && phone.length === 10 && /^\d+$/.test(phone)) ||
        (phone.startsWith("+84") && phone.length === 12 && /^\+\d+$/.test(phone));
      if (!isPhoneValid) {
        throw new Error(
          "Số điện thoại không đúng định dạng (10 chữ số bắt đầu bằng 0, hoặc +84...)."
        );
      }

      const finalUsername =
        form.username.trim() ||
        form.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "") ||
        phone;

      const regPayload = {
        ...form,
        username: finalUsername,
        email: form.email.trim(),
        phoneNumber: phone,
      };

      const res = await requestRegisterCode(regPayload);
      try {
        sessionStorage.setItem("auth_flow_email", form.email.trim());
        sessionStorage.setItem("auth_flow_type", "register");
        if (res?.devCode) sessionStorage.setItem("auth_dev_code", res.devCode);
      } catch {}

      nav(`/verify-code?email=${encodeURIComponent(form.email.trim())}&flow=register`);
    } catch (e) {
      setError(e);
      startCooldown(cooldownSecondsOf(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container forestry-signup-container forestry-archival-pass">
        {/* Left Column: Register Form */}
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
            <div className="forestry-doc-badge font-mono">MẪU: LL-REG/2026</div>
          </div>

          <div className="forestry-pass-banner">
            <span className="forestry-pass-kicker font-mono">HỒ SƠ ĐĂNG KÝ HỘI VIÊN TRA CỨU PHÁP LUẬT</span>
            <h1 className="forestry-page-title">Đăng ký hồ sơ</h1>
            <p className="forestry-page-subtitle">
              Định danh thành viên cá nhân hoặc đại diện doanh nghiệp lâm nghiệp để mở khóa toàn bộ quyền tra cứu chuyên sâu.
            </p>
          </div>

          {error && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">{apiErrorLabel(error, "HỒ SƠ KHÔNG HỢP LỆ")}</span>
              <span className="alert-text">{error.message}</span>
              {cooldown > 0 && (
                <span className="alert-text">Có thể yêu cầu mã mới sau {formatWait(cooldown)}.</span>
              )}
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form forestry-signup-form">
            {/* Row 1: First Name & Last Name */}
            <div className="forestry-field-row">
              <div className="forestry-field-box">
                <label htmlFor="reg-firstName" className="forestry-field-tag font-mono">
                  HỌ VÀ TÊN ĐỆM
                </label>
                <input
                  id="reg-firstName"
                  required
                  placeholder="Nguyễn"
                  value={form.firstName}
                  onChange={update("firstName")}
                  className="forestry-field-input"
                />
              </div>
              <div className="forestry-field-box">
                <label htmlFor="reg-lastName" className="forestry-field-tag font-mono">
                  TÊN GỌI
                </label>
                <input
                  id="reg-lastName"
                  required
                  placeholder="Văn An"
                  value={form.lastName}
                  onChange={update("lastName")}
                  className="forestry-field-input"
                />
              </div>
            </div>

            {/* Row 2: Email & Phone Number */}
            <div className="forestry-field-row">
              <div className="forestry-field-box">
                <label htmlFor="reg-email" className="forestry-field-tag font-mono">
                  ĐỊA CHỈ HỘP THƯ EMAIL
                </label>
                <input
                  id="reg-email"
                  required
                  type="email"
                  placeholder="vanan@gmail.com"
                  value={form.email}
                  onChange={onEmailChange}
                  className="forestry-field-input"
                />
              </div>
              <div className="forestry-field-box">
                <label htmlFor="reg-phone" className="forestry-field-tag font-mono">
                  SỐ ĐIỆN THOẠI LIÊN HỆ
                </label>
                <input
                  id="reg-phone"
                  required
                  placeholder="0912345678"
                  value={form.phoneNumber}
                  onChange={update("phoneNumber")}
                  className="forestry-field-input"
                />
              </div>
            </div>

            {/* Row 3: Username */}
            <div className="forestry-field-box">
              <label htmlFor="reg-username" className="forestry-field-tag font-mono">
                TÊN ĐỊNH DANH HỒ SƠ (USERNAME)
              </label>
              <input
                id="reg-username"
                required
                placeholder="vanan123"
                value={form.username}
                onChange={onUsernameChange}
                className="forestry-field-input"
              />
            </div>

            {/* Row 4: Password with Text Toggle */}
            <div className="forestry-field-box">
              <label htmlFor="reg-password" className="forestry-field-tag font-mono">
                MẬT MÃ TRUY CẬP
              </label>
              <div className="forestry-password-wrapper">
                <input
                  id="reg-password"
                  required
                  type={showPassword ? "text" : "password"}
                  placeholder="Tối thiểu 8 ký tự (hoa, thường, số, ký tự đặc biệt)"
                  value={form.password}
                  onChange={update("password")}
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

            {/* Row 5: Confirm Password with Text Toggle */}
            <div className="forestry-field-box">
              <label htmlFor="reg-confirmPassword" className="forestry-field-tag font-mono">
                XÁC NHẬN MẬT MÃ TRUY CẬP
              </label>
              <div className="forestry-password-wrapper">
                <input
                  id="reg-confirmPassword"
                  required
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Nhập lại mật khẩu vừa đặt"
                  value={form.reCheckPassword}
                  onChange={update("reCheckPassword")}
                  className="forestry-field-input forestry-password-input"
                />
                <button
                  type="button"
                  className="forestry-btn-text-toggle font-mono"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showConfirmPassword ? "ẨN" : "HIỆN"}
                </button>
              </div>
            </div>

            {/* Row 6: Agreement Checkbox */}
            <div className="forestry-terms-row font-mono">
              <label className="forestry-checkbox-label">
                <input
                  type="checkbox"
                  checked={termsAgreed}
                  onChange={(e) => setTermsAgreed(e.target.checked)}
                  className="forestry-checkbox-input"
                />
                <span className="forestry-terms-text">
                  TÔI ĐÃ ĐỌC VÀ CHẤP THUẬN{" "}
                  <button
                    type="button"
                    className="forestry-terms-link font-mono"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsModal(true);
                    }}
                  >
                    ĐIỀU KHOẢN DỊCH VỤ
                  </button>{" "}
                  VÀ{" "}
                  <button
                    type="button"
                    className="forestry-terms-link font-mono"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsModal(true);
                    }}
                  >
                    QUY CHẾ BẢO MẬT
                  </button>
                </span>
              </label>
            </div>

            {/* Submit Register Button */}
            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || cooldown > 0}
            >
              {loading
                ? "ĐANG XỬ LÝ HỒ SƠ..."
                : cooldown > 0
                  ? `CHỜ ${formatWait(cooldown).toUpperCase()} ĐỂ GỬI MÃ MỚI`
                  : "ĐĂNG KÝ HỒ SƠ THÀNH VIÊN"}
            </button>
          </form>

          {/* Under Button: Already have an account? Login */}
          <div className="forestry-signup-row font-mono">
            <span>ĐÃ CÓ HỒ SƠ XÁC THỰC?</span>{" "}
            <Link to="/login" className="forestry-signup-link">
              ĐĂNG NHẬP HỆ THỐNG
            </Link>
          </div>

          {/* OAuth Buttons */}
          <SocialLoginButtons
            actionText="Đăng ký"
            disabled={loading}
            variant="forestry"
          />
        </div>

        {/* Right Column: Hallmark Real Forestry Photography Showcase */}
        <div className="forestry-showcase-column">
          <div className="forestry-archival-card">
            <div className="forestry-archival-header font-mono">
              <span className="archival-stamp">TƯ LIỆU THỰC ĐỊA: RỪNG SỒI NGUYÊN SINH</span>
              <span className="archival-ref">REF-ID: HL-VN-FOR-02</span>
            </div>
            <div className="forestry-archival-visual">
              <img
                src={HALLMARK_FOREST_PHOTO_2}
                alt="Rừng sồi nguyên sinh Great Otway - Tư liệu thực địa Hallmark"
                className="forestry-showcase-graphic"
              />
            </div>
            <div className="forestry-archival-caption font-mono">
              <div className="caption-title">TƯ LIỆU HÌNH ẢNH: RỪNG SỒI VÀ THẢM DƯƠNG XỈ GREAT OTWAY</div>
              <div className="caption-sub">
                HỆ SINH THÁI RỪNG NGUYÊN SINH VÀ NGUỒN NƯỚC ĐẦU NGUỒN KHU VỰC BẢO TỒN
              </div>
              <div className="caption-meta">
                <div>BẢN QUYỀN: DIETMAR RABICH</div>
                <div>GIẤY PHÉP: CC BY-SA 4.0 / KHO LƯU TRỮ HALLMARK</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Terms and Privacy Modal Dialog */}
      {termsModal && (
        <div
          className="forestry-modal-overlay"
          onClick={() => setTermsModal(false)}
        >
          <div
            className="forestry-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="forestry-modal-header">
              <h3>Điều khoản &amp; Chính sách bảo mật</h3>
            </div>
            <div className="forestry-modal-scroll-content">
              <h4>1. Quyền và nghĩa vụ người dùng</h4>
              <p>
                Người dùng cam kết cung cấp thông tin chính xác, trung thực khi đăng ký tài khoản. Tài khoản được bảo vệ bằng thông tin xác thực an toàn.
              </p>
              <h4>2. Bảo vệ dữ liệu cá nhân</h4>
              <p>
                Cổng thông tin pháp luật lâm nghiệp cam kết bảo mật mọi thông tin cá nhân, lịch sử tra cứu và không tiết lộ cho bên thứ ba.
              </p>
              <h4>3. Sử dụng dịch vụ</h4>
              <p>
                Tài khoản cho phép lưu trữ văn bản pháp luật yêu thích, tham gia bài kiểm tra pháp luật và đặt lịch tư vấn cùng chuyên gia.
              </p>
            </div>
            <button
              type="button"
              className="forestry-modal-close-btn font-mono"
              onClick={() => setTermsModal(false)}
            >
              ĐÓNG HỘP THOẠI
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
