import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signup, requestRegisterCode } from "../api/authApi";
import Icon from "../../../components/Icon";
import SocialLoginButtons from "../components/SocialLoginButtons";
import signupVisualImg from "../../../assets/signup-hands-3d.jpg";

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
  const [error, setError] = useState("");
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
    setLoading(true);
    setError("");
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
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container forestry-signup-container">
        {/* Left Column: Register Form */}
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
            <h1 className="forestry-page-title">Đăng ký</h1>
            <p className="forestry-page-subtitle">
              Tạo tài khoản để truy cập đầy đủ các tính năng của Cổng Pháp Luật Lâm Nghiệp
            </p>
          </div>

          {error && <div className="alert error forestry-alert">{error}</div>}

          <form onSubmit={submit} className="forestry-login-form forestry-signup-form">
            {/* Row 1: First Name & Last Name */}
            <div className="forestry-field-row">
              <div className="forestry-field-box">
                <label htmlFor="reg-firstName" className="forestry-field-tag">
                  Họ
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
                <label htmlFor="reg-lastName" className="forestry-field-tag">
                  Tên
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
                <label htmlFor="reg-email" className="forestry-field-tag">
                  Email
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
                <label htmlFor="reg-phone" className="forestry-field-tag">
                  Số điện thoại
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
              <label htmlFor="reg-username" className="forestry-field-tag">
                Tên đăng nhập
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

            {/* Row 4: Password with Eye Toggle */}
            <div className="forestry-field-box">
              <label htmlFor="reg-password" className="forestry-field-tag">
                Mật khẩu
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
                  className="forestry-eye-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
            </div>

            {/* Row 5: Confirm Password with Eye Toggle */}
            <div className="forestry-field-box">
              <label htmlFor="reg-confirmPassword" className="forestry-field-tag">
                Xác nhận mật khẩu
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
                  className="forestry-eye-toggle"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  title={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  <Icon name={showConfirmPassword ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
            </div>

            {/* Row 6: Agreement Checkbox */}
            <div className="forestry-terms-row">
              <label className="forestry-checkbox-label">
                <input
                  type="checkbox"
                  checked={termsAgreed}
                  onChange={(e) => setTermsAgreed(e.target.checked)}
                  className="forestry-checkbox-input"
                />
                <span className="forestry-terms-text">
                  Tôi đồng ý với{" "}
                  <button
                    type="button"
                    className="forestry-terms-link"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsModal(true);
                    }}
                  >
                    Điều khoản
                  </button>{" "}
                  và{" "}
                  <button
                    type="button"
                    className="forestry-terms-link"
                    onClick={(e) => {
                      e.preventDefault();
                      setTermsModal(true);
                    }}
                  >
                    Chính sách bảo mật
                  </button>
                </span>
              </label>
            </div>

            {/* Submit Register Button: Keeps the current deep green color */}
            <button
              type="submit"
              className="forestry-login-btn"
              disabled={loading}
            >
              {loading ? "Đang tạo tài khoản..." : "Đăng ký"}
            </button>
          </form>

          {/* Under Button: Already have an account? Login */}
          <div className="forestry-signup-row">
            <span>Đã có tài khoản?</span>{" "}
            <Link to="/login" className="forestry-signup-link">
              Đăng nhập
            </Link>
          </div>

          {/* Divider & Social OAuth Buttons: Google & GitHub replacing Facebook, Google, Apple */}
          <SocialLoginButtons
            actionText="Đăng ký"
            disabled={loading}
            variant="forestry"
          />
        </div>

        {/* Right Column: Visual Showcase Card (Static Image) */}
        <div className="forestry-showcase-column">
          <div className="forestry-showcase-card">
            <div className="forestry-showcase-visual">
              <img
                src={signupVisualImg}
                alt="Đăng ký tài khoản Cổng Pháp Luật Lâm Nghiệp"
                className="forestry-showcase-graphic"
              />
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
              <div className="forestry-modal-badge">
                <Icon name="shield" size={24} />
              </div>
              <h3>Điều khoản & Chính sách bảo mật</h3>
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
              className="forestry-modal-close-btn"
              onClick={() => setTermsModal(false)}
            >
              Đã hiểu và Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
