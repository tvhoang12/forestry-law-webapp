import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { verifyRegisterCode, verifyForgotCode, resendCode, verifyChangeEmailCode } from "../api/authApi";
import Icon from "../../../components/Icon";
import verifyCodeVisualImg from "../../../assets/verify-code-3d.jpg";

export default function VerifyCode() {
  const [params] = useSearchParams();
  const nav = useNavigate();

  const queryEmail = params.get("email") || "";
  const queryNewEmail = params.get("newEmail") || "";
  const queryFlow = params.get("flow") || "forgot"; // 'register' | 'forgot' | 'change-email'

  const [email, setEmail] = useState(() => {
    return queryEmail || sessionStorage.getItem("auth_flow_email") || "";
  });
  const [newEmail, setNewEmail] = useState(() => {
    return queryNewEmail || sessionStorage.getItem("auth_flow_new_email") || "";
  });
  const [flow, setFlow] = useState(() => {
    return queryFlow || sessionStorage.getItem("auth_flow_type") || "forgot";
  });
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState(() => {
    return sessionStorage.getItem("auth_dev_code") || "";
  });
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [countdown, setCountdown] = useState(60);
  const [showCode, setShowCode] = useState(true);

  // Countdown timer for resend button
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (queryEmail && queryEmail !== email) {
      setEmail(queryEmail);
    }
    if (queryNewEmail && queryNewEmail !== newEmail) {
      setNewEmail(queryNewEmail);
    }
    if (queryFlow && queryFlow !== flow) {
      setFlow(queryFlow);
    }
  }, [queryEmail, queryNewEmail, queryFlow]);

  const handleResend = async () => {
    if (countdown > 0 || resending || !email) return;
    setResending(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await resendCode({ email, type: flow, newEmail });
      setSuccessMsg(res?.message || "Mã xác thực mới đã được gửi lại vào email của bạn.");
      if (res?.devCode) {
        setDevCode(res.devCode);
        sessionStorage.setItem("auth_dev_code", res.devCode);
      }
      setCountdown(60);
    } catch (err) {
      setError(err.message || "Gửi lại mã thất bại. Vui lòng thử lại sau.");
    } finally {
      setResending(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const cleanCode = code.trim();
    if (!cleanCode) {
      setError("Vui lòng nhập mã xác thực OTP.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccessMsg("");

    try {
      if (flow === "register") {
        // Complete registration flow
        await verifyRegisterCode({ email, code: cleanCode });
        try {
          sessionStorage.removeItem("auth_flow_email");
          sessionStorage.removeItem("auth_flow_type");
          sessionStorage.removeItem("auth_dev_code");
        } catch {}
        nav("/login?registered=1");
      } else if (flow === "change-email") {
        // Complete change-email flow
        const res = await verifyChangeEmailCode({
          code: cleanCode,
          email,
          newEmail,
        });
        try {
          const stored = JSON.parse(localStorage.getItem("user") || "{}");
          const nextUser = { ...stored, ...(res?.data || {}), email: newEmail };
          localStorage.setItem("user", JSON.stringify(nextUser));
          sessionStorage.removeItem("auth_flow_email");
          sessionStorage.removeItem("auth_flow_new_email");
          sessionStorage.removeItem("auth_flow_type");
          sessionStorage.removeItem("auth_dev_code");
        } catch {}
        nav("/user-info?emailChanged=1");
      } else {
        // Verify code for forgot password flow
        const res = await verifyForgotCode({ email, code: cleanCode });
        const token = res?.token || cleanCode;
        try {
          sessionStorage.setItem("auth_reset_token", token);
        } catch {}
        nav(`/set-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`);
      }
    } catch (err) {
      setError(err.message || "Mã xác thực không hợp lệ hoặc đã hết hạn.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container">
        {/* Left Column: Verification Form */}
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

          {/* Back link */}
          <Link to={flow === "change-email" ? "/user-info" : "/login"} className="forestry-back-link">
            <Icon name="arrow-left" size={16} />
            <span>{flow === "change-email" ? "Quay lại Thông tin cá nhân" : "Quay lại đăng nhập"}</span>
          </Link>

          <div className="forestry-title-group">
            <h1 className="forestry-page-title">
              {flow === "change-email" ? "Xác nhận đổi email" : "Xác thực mã (Verify code)"}
            </h1>
            <p className="forestry-page-subtitle">
              {flow === "change-email" ? (
                <>
                  Mã xác thực 6 số đã gửi về email cũ:{" "}
                  <strong style={{ color: "#111827" }}>{email}</strong> để xác nhận chuyển sang email mới:{" "}
                  <strong style={{ color: "#176847" }}>{newEmail}</strong>.
                </>
              ) : (
                <>
                  Mã xác thực đã được gửi đến địa chỉ email:{" "}
                  <strong style={{ color: "#111827" }}>{email || "email của bạn"}</strong>
                </>
              )}
            </p>
          </div>

          {error && <div className="alert error forestry-alert">{error}</div>}
          {successMsg && <div className="alert success forestry-alert">{successMsg}</div>}

          {/* Developer quick helper if devCode exists */}
          {devCode && (
            <div
              style={{
                background: "#f0fdf4",
                border: "1px dashed #86efac",
                borderRadius: "8px",
                padding: "10px 14px",
                marginBottom: "16px",
                fontSize: "12.5px",
                color: "#166534",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span>
                💡 <strong>Mã xác thực (Hộp thư/Log):</strong>{" "}
                <code style={{ fontSize: "14px", fontWeight: "bold", letterSpacing: "2px" }}>
                  {devCode}
                </code>
              </span>
              <button
                type="button"
                onClick={() => setCode(devCode)}
                style={{
                  background: "#245c43",
                  color: "#fff",
                  border: "none",
                  borderRadius: "4px",
                  padding: "4px 8px",
                  fontSize: "11px",
                  cursor: "pointer",
                }}
              >
                Tự động điền
              </button>
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Outline Box with Cutout Label for OTP Code */}
            <div className="forestry-field-box">
              <label htmlFor="verify-code-input" className="forestry-field-tag">
                Nhập mã xác thực (Enter Code)
              </label>
              <div className="forestry-password-wrapper">
                <input
                  id="verify-code-input"
                  type={showCode ? "text" : "password"}
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  maxLength={12}
                  placeholder="verify code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="forestry-field-input forestry-password-input"
                  style={{ letterSpacing: "3px", fontWeight: "600", fontSize: "16px" }}
                />
                <button
                  type="button"
                  className="forestry-eye-toggle"
                  onClick={() => setShowCode(!showCode)}
                  aria-label={showCode ? "Ẩn mã" : "Hiện mã"}
                  title={showCode ? "Ẩn mã" : "Hiện mã"}
                >
                  <Icon name={showCode ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
            </div>

            {/* Resend Code row */}
            <div className="forestry-resend-row">
              <span>Bạn chưa nhận được mã?</span>
              <button
                type="button"
                className="forestry-resend-btn"
                disabled={countdown > 0 || resending}
                onClick={handleResend}
              >
                {resending
                  ? "Đang gửi..."
                  : countdown > 0
                  ? `Gửi lại sau (${countdown}s)`
                  : "Gửi lại mã"}
              </button>
            </div>

            {/* Verify Button: Exactly matching format of Login/Register buttons */}
            <button
              type="submit"
              className="forestry-login-btn"
              disabled={loading}
            >
              {loading ? "Đang xác thực..." : "Xác nhận (Verify)"}
            </button>
          </form>
        </div>

        {/* Right Column: Visual Showcase Card (Static 3D Image matching format of Login/Register) */}
        <div className="forestry-showcase-column">
          <div className="forestry-showcase-card">
            <div className="forestry-showcase-visual">
              <img
                src={verifyCodeVisualImg}
                alt="Xác thực an toàn Cổng Pháp Luật Lâm Nghiệp"
                className="forestry-showcase-graphic"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
