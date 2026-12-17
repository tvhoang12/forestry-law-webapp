import { workspaceName } from "../../chatbot/workspaceBrand";
import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useWorkspaceAuthRoute, workspaceAfterAuth } from "../workspaceAuthRoute";
import { verifyRegisterCode, verifyForgotCode, resendCode, verifyChangeEmailCode } from "../api/authApi";
import { resendChangeEmailCode } from "../../account/api/userInfoApi";
import { confirmLoginSession, updateSessionUser } from "../../../services/session";
import { apiErrorLabel, cooldownSecondsOf, formatWait } from "../../../utils/apiErrors";

const FLOW_STORAGE_KEYS = [
  "auth_flow_email",
  "auth_flow_new_email",
  "auth_flow_type",
  "auth_dev_code",
];

function clearFlowStorage() {
  try {
    FLOW_STORAGE_KEYS.forEach((key) => sessionStorage.removeItem(key));
  } catch {}
}

const HALLMARK_FOREST_PHOTO_4 = "https://upload.wikimedia.org/wikipedia/commons/3/3e/Herbert_Lake_beim_Icefields_Parkway.jpg";

export default function VerifyCode() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { state } = useLocation();
  const authRoute = useWorkspaceAuthRoute();

  const queryEmail = params.get("email") || "";
  const queryNewEmail = params.get("newEmail") || "";
  const queryFlow = params.get("flow") || "";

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
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState("");
  const [countdown, setCountdown] = useState(60);
  const [showCode, setShowCode] = useState(true);
  const [locked, setLocked] = useState(false);

  /** Máy chủ trả 429 OTP_ATTEMPTS_EXCEEDED khi nhập sai mã lần thứ 10 và đã hủy mã đó */
  const lockAndRestart = () => {
    setLocked(true);
    clearFlowStorage();
    const target = flow === "change-email" ? "/user-info?otpLocked=1" : "/login?otpLocked=1";
    nav(authRoute(target), { replace: true, state });
  };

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
    if (countdown > 0 || resending || locked) return;
    if (flow !== "change-email" && !email) return;
    setResending(true);
    setError(null);
    setSuccessMsg("");

    try {
      const res =
        flow === "change-email"
          ? await resendChangeEmailCode({})
          : await resendCode({ email, type: flow });
      setSuccessMsg(res?.message || "Mã xác thực mới đã được gửi lại vào email của bạn.");
      const nextDevCode = res?.devCode || res?.data?.devCode;
      if (nextDevCode) {
        setDevCode(nextDevCode);
        sessionStorage.setItem("auth_dev_code", nextDevCode);
      }
      setCountdown(60);
    } catch (err) {
      const wait = cooldownSecondsOf(err);
      if (wait) setCountdown(wait);
      setError(err instanceof Error ? err : new Error("Gửi lại mã thất bại. Vui lòng thử lại sau."));
    } finally {
      setResending(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (locked) return;
    const cleanCode = code.trim();
    if (!cleanCode) {
      setError(new Error("Vui lòng nhập mã xác thực OTP."));
      return;
    }

    setLoading(true);
    setError(null);
    setSuccessMsg("");

    try {
      if (flow === "register") {
        const verified = await verifyRegisterCode({ email, code: cleanCode });
        clearFlowStorage();
        if (verified?.sessionStarted && verified.user?.id) {
          try {
            const user = await confirmLoginSession();
            if (String(user.id) === String(verified.user.id)) {
              const destination = workspaceAfterAuth(state);
              nav(destination.to, { replace: true, state: destination.state });
              return;
            }
          } catch {
            // Activation has succeeded. Continue through sign-in if the cookie is unavailable.
          }
        }
        nav("/login?next=chatbot&registered=1", { replace: true, state: { ...state, loginIdentity: email } });
      } else if (flow === "change-email") {
        const res = await verifyChangeEmailCode({
          code: cleanCode,
          email,
          newEmail,
        });
        updateSessionUser({ ...(res?.data || {}), email: newEmail });
        try {
          sessionStorage.removeItem("auth_flow_email");
          sessionStorage.removeItem("auth_flow_new_email");
          sessionStorage.removeItem("auth_flow_type");
          sessionStorage.removeItem("auth_dev_code");
        } catch {}
        nav("/user-info?emailChanged=1");
      } else {
        const res = await verifyForgotCode({ email, code: cleanCode });
        const resetCode = res?.token || cleanCode;
        nav(authRoute(`/set-password?email=${encodeURIComponent(email)}`), { state: { ...state, resetCode } });
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Mã xác thực không hợp lệ hoặc đã hết hạn."));
      if (err.code === "OTP_ATTEMPTS_EXCEEDED") {
        lockAndRestart();
        return;
      }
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
            <div className="forestry-doc-badge font-mono">MẪU: LL-OTP/2026</div>
          </div>

          <Link to={flow === "change-email" ? "/user-info" : authRoute("/login")} state={state} className="forestry-back-link font-mono">
            <span>TRỞ LẠI: {flow === "change-email" ? "THÔNG TIN CÁ NHÂN" : "ĐĂNG NHẬP"}</span>
          </Link>

          <div className="forestry-pass-banner">
            <h1 className="forestry-page-title">
              {flow === "change-email" ? "Xác nhận đổi email" : "Xác minh email"}
            </h1>
            <p className="forestry-page-subtitle">
              {flow === "change-email" ? (
                <>
                  Mã xác thực đã được gửi về email cũ:{" "}
                  <strong>{email}</strong> để xác nhận chuyển sang email mới:{" "}
                  <strong>{newEmail}</strong>.
                </>
              ) : flow === "forgot" ? (
                <>
                  Nếu địa chỉ <strong>{email || "này"}</strong> đã đăng ký tài khoản, mã xác thực một lần
                  đã được gửi tới hộp thư đó.
                </>
              ) : devCode ? (
                <>Xác minh tài khoản <strong>{email}</strong> bằng mã thử nghiệm bên dưới.</>
              ) : (
                <>
                  Mã xác thực một lần đã phát hành đến địa chỉ:{" "}
                  <strong>{email || "hộp thư của bạn"}</strong>
                </>
              )}
            </p>
          </div>

          {error && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">
                {locked
                  ? "ĐÃ KHÓA: NHẬP SAI QUÁ 10 LẦN, ĐANG CHUYỂN TRANG"
                  : apiErrorLabel(error, "MÃ XÁC THỰC SAI HOẶC QUÁ HẠN")}
              </span>
              <span className="alert-text">{error.message}</span>
            </div>
          )}
          {successMsg && (
            <div className="forestry-alert-admin success font-mono">
              <span className="alert-code">PHÁT HÀNH THÀNH CÔNG</span>
              <span className="alert-text">{successMsg}</span>
            </div>
          )}

          {devCode && (
            <div className="forestry-devcode-box font-mono">
              <span>
                Mã xác minh thử nghiệm <strong>{devCode}</strong>
              </span>
              <button
                type="button"
                onClick={() => setCode(devCode)}
                className="forestry-btn-text-toggle font-mono"
              >
                Điền mã
              </button>
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            <div className="forestry-field-box">
              <div className="forestry-field-label-row">
                <label htmlFor="verify-code-input" className="forestry-field-tag font-mono">
                  Mã xác thực 6 chữ số
                </label>
                <button
                  type="button"
                  className="forestry-btn-text-toggle font-mono"
                  onClick={() => setShowCode(!showCode)}
                  aria-label={showCode ? "Ẩn mã" : "Hiện mã"}
                >
                  {showCode ? "ẨN" : "HIỆN"}
                </button>
              </div>
              <div className="forestry-password-wrapper">
                <input
                  id="verify-code-input"
                  type={showCode ? "text" : "password"}
                  required
                  autoComplete="one-time-code"
                  maxLength={6}
                  inputMode="numeric"
                  placeholder="Nhập 6 chữ số"
                  value={code}
                  disabled={locked}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className="forestry-field-input forestry-password-input font-mono"
                  style={{ letterSpacing: "4px", fontWeight: "700", fontSize: "17px" }}
                />
              </div>
            </div>

            <div className="forestry-resend-row font-mono">
              <span>Chưa nhận được mã?</span>
              <button
                type="button"
                className="forestry-resend-btn font-mono"
                disabled={countdown > 0 || resending || locked}
                onClick={handleResend}
              >
                {resending
                  ? "ĐANG GỬI..."
                  : countdown > 0
                  ? `Gửi lại sau ${formatWait(countdown)}`
                  : "Gửi lại mã"}
              </button>
            </div>

            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || locked}
            >
              {loading ? "Đang xác minh…" : flow === "register" ? "Xác minh và vào Lâm Việt AI" : "Xác minh mã"}
            </button>
          </form>
        </div>

        <div className="forestry-showcase-column">
          <div className="forestry-archival-card">
            <div className="forestry-archival-header font-mono">
              <span className="archival-stamp">TƯ LIỆU THỰC ĐỊA: RỪNG THÔNG VÙNG ĐỆM</span>
              <span className="archival-ref">REF-ID: HL-VN-FOR-04</span>
            </div>
            <div className="forestry-archival-visual">
              <img
                src={HALLMARK_FOREST_PHOTO_4}
                alt="Rừng thông vùng đệm bảo tồn Herbert - Tư liệu thực địa Hallmark"
                className="forestry-showcase-graphic"
              />
            </div>
            <div className="forestry-archival-caption font-mono">
              <div className="caption-title">TƯ LIỆU HÌNH ẢNH: VÙNG ĐỆM RỪNG THÔNG BẢO TỒN HERBERT</div>
              <div className="caption-sub">
                ĐỐI SOÁT CHỈ TIÊU BẢO VỆ NGUỒN TÀI NGUYÊN VÀ MÔI TRƯỜNG SINH THÁI
              </div>
              <div className="caption-meta">
                <div>BẢN QUYỀN: FLORIAN FUCHS</div>
                <div>GIẤY PHÉP: CC BY 3.0 / KHO LƯU TRỮ HALLMARK</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
