import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword } from "../api/authApi";

const HALLMARK_FOREST_PHOTO_5 = "https://upload.wikimedia.org/wikipedia/commons/9/91/Slezsk%C3%A9_Beskydy_-_Ryt%C3%AD%C5%99sk%C3%A1_stezka_%28cesta_N%C3%BDdek_-_Velk%C3%A1_%C4%8Cantoryje%29.JPG";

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
      <div className="forestry-auth-container forestry-archival-pass">
        {/* Left Column: Set Password Form */}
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
            <div className="forestry-doc-badge font-mono">MẪU: LL-PWD-SET/2026</div>
          </div>

          {/* Back to Login link */}
          <Link to="/login" className="forestry-back-link font-mono">
            <span>TRỞ LẠI: QUAY LẠI ĐĂNG NHẬP</span>
          </Link>

          <div className="forestry-pass-banner">
            <span className="forestry-pass-kicker font-mono">PHIẾU THIẾT LẬP MẬT MÃ TRUY CẬP MỚI</span>
            <h1 className="forestry-page-title">Thiết lập mật mã mới</h1>
            <p className="forestry-page-subtitle">
              Mã xác thực bảo mật đã hợp lệ. Vui lòng tạo mật mã mới theo đúng chuẩn định danh hệ thống.
            </p>
          </div>

          {error && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">MÃ LỖI: 422 UNPROCESSABLE ENTITY / MẬT MÃ CHƯA ĐẠT CHUẨN</span>
              <span className="alert-text">{error}</span>
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Input 1: Create Password */}
            <div className="forestry-field-box">
              <div className="forestry-field-label-row">
                <label htmlFor="create-password-input" className="forestry-field-tag font-mono">
                  MẬT MÃ MỚI
                </label>
                <button
                  type="button"
                  className="forestry-btn-text-toggle font-mono"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPassword ? "ẨN" : "HIỆN"}
                </button>
              </div>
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
              </div>
            </div>

            {/* Input 2: Re-enter Password */}
            <div className="forestry-field-box">
              <div className="forestry-field-label-row">
                <label htmlFor="reenter-password-input" className="forestry-field-tag font-mono">
                  XÁC NHẬN MẬT MÃ MỚI
                </label>
                <button
                  type="button"
                  className="forestry-btn-text-toggle font-mono"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showConfirmPassword ? "ẨN" : "HIỆN"}
                </button>
              </div>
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
              </div>
            </div>

            {/* Password security requirements note */}
            <div className="forestry-password-hints font-mono">
              <span>TIÊU CHUẨN: TỐI THIỂU 8 KÝ TỰ (BAO GỒM CHỮ HOA, CHỮ THƯỜNG, CHỮ SỐ VÀ KÝ TỰ ĐẶC BIỆT).</span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading}
            >
              {loading ? "ĐANG LƯU MẬT MÃ MỚI..." : "LƯU VÀ HOÀN TẤT ĐẶT LẠI MẬT MÃ"}
            </button>
          </form>
        </div>

        {/* Right Column: Hallmark Real Forestry Photography Showcase */}
        <div className="forestry-showcase-column">
          <div className="forestry-archival-card">
            <div className="forestry-archival-header font-mono">
              <span className="archival-stamp">TƯ LIỆU THỰC ĐỊA: RỪNG DẺ GAI RYTIRSKA</span>
              <span className="archival-ref">REF-ID: HL-VN-FOR-05</span>
            </div>
            <div className="forestry-archival-visual">
              <img
                src={HALLMARK_FOREST_PHOTO_5}
                alt="Rừng dẻ gai Rytirska Beskydy - Tư liệu thực địa Hallmark"
                className="forestry-showcase-graphic"
              />
            </div>
            <div className="forestry-archival-caption font-mono">
              <div className="caption-title">TƯ LIỆU HÌNH ẢNH: QUẦN THỂ RỪNG TỰ NHIÊN RYTIRSKA</div>
              <div className="caption-sub">
                ĐỐI CHỨNG HỆ THỐNG PHÂN LOẠI CÁC LOÀI THỰC VẬT RỪNG NGUY CẤP, QUÝ, HIẾM
              </div>
              <div className="caption-meta">
                <div>BẢN QUYỀN: PUDELEK</div>
                <div>GIẤY PHÉP: CC BY-SA 4.0 / KHO LƯU TRỮ HALLMARK</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
