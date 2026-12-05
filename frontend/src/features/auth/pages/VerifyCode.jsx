import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { verifyRegisterCode, verifyForgotCode, resendCode, verifyChangeEmailCode } from "../api/authApi";
import { resendChangeEmailCode } from "../../account/api/userInfoApi";
import { updateSessionUser } from "../../../services/session";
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
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState("");
  const [countdown, setCountdown] = useState(60);
  const [showCode, setShowCode] = useState(true);
  // Sai mã 10 lần: máy chủ đã hủy mã, khóa ô nhập trong lúc chuyển trang.
  const [locked, setLocked] = useState(false);

  /**
   * Máy chủ trả 429 OTP_ATTEMPTS_EXCEEDED khi nhập sai mã lần thứ 10 và đã hủy mã đó.
   * Xóa trạng thái của lượt xác minh rồi tải lại trang bắt đầu luồng (đăng nhập, hoặc thông tin cá
   * nhân với luồng đổi email); lượt mới sẽ nhận mã mới.
   */
  const lockAndRestart = () => {
    setLocked(true);
    clearFlowStorage();
    const target = flow === "change-email" ? "/user-info?otpLocked=1" : "/login?otpLocked=1";
    window.location.replace(target);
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
      // Mã đổi email gắn với tài khoản đang đăng nhập nên gửi lại qua route riêng của user-info.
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
      // 429 OTP_RESEND_TOO_SOON hoặc OTP_DAILY_LIMIT: khóa nút gửi lại theo retryAfterSeconds của máy chủ.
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
        updateSessionUser({ ...(res?.data || {}), email: newEmail });
        try {
          sessionStorage.removeItem("auth_flow_email");
          sessionStorage.removeItem("auth_flow_new_email");
          sessionStorage.removeItem("auth_flow_type");
          sessionStorage.removeItem("auth_dev_code");
        } catch {}
        nav("/user-info?emailChanged=1");
      } else {
        // Verify code for forgot password flow
        const res = await verifyForgotCode({ email, code: cleanCode });
        const resetCode = res?.token || cleanCode;
        // Mã đặt lại mật khẩu chỉ đi qua state của router (bộ nhớ lịch sử của tab), không lên URL
        // (tránh lọt vào nhật ký truy cập nginx) và không ghi vào localStorage/sessionStorage.
        nav(`/set-password?email=${encodeURIComponent(email)}`, { state: { resetCode } });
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
        {/* Left Column: Verification Form */}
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
            <div className="forestry-doc-badge font-mono">MẪU: LL-OTP/2026</div>
          </div>

          {/* Back link */}
          <Link to={flow === "change-email" ? "/user-info" : "/login"} className="forestry-back-link font-mono">
            <span>TRỞ LẠI: {flow === "change-email" ? "THÔNG TIN CÁ NHÂN" : "ĐĂNG NHẬP"}</span>
          </Link>

          <div className="forestry-pass-banner">
            <h1 className="forestry-page-title">
              {flow === "change-email" ? "Xác nhận đổi email" : "Xác thực mã bảo mật"}
            </h1>
            <p className="forestry-page-subtitle">
              {flow === "change-email" ? (
                <>
                  Mã xác thực đã được gửi về email cũ:{" "}
                  <strong>{email}</strong> để xác nhận chuyển sang email mới:{" "}
                  <strong>{newEmail}</strong>.
                </>
              ) : flow === "forgot" ? (
                // Máy chủ trả cùng câu trả lời dù email có tài khoản hay không (chống dò tài khoản),
                // nên trang không khẳng định đã gửi mã.
                <>
                  Nếu địa chỉ <strong>{email || "này"}</strong> đã đăng ký tài khoản, mã xác thực một lần
                  đã được gửi tới hộp thư đó.
                </>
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

          {/* Developer quick helper if devCode exists */}
          {devCode && (
            <div className="forestry-devcode-box font-mono">
              <span>
                MÃ KIỂM TRA MÔI TRƯỜNG DEV/HỘP THƯ: <strong>{devCode}</strong>
              </span>
              <button
                type="button"
                onClick={() => setCode(devCode)}
                className="forestry-btn-text-toggle font-mono"
              >
                TỰ ĐỘNG ĐIỀN
              </button>
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            {/* Outline Box for OTP Code */}
            <div className="forestry-field-box">
              <div className="forestry-field-label-row">
                <label htmlFor="verify-code-input" className="forestry-field-tag font-mono">
                  NHẬP MÃ XÁC THỰC 6 KÝ TỰ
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
                  autoFocus
                  autoComplete="one-time-code"
                  maxLength={12}
                  placeholder="778966"
                  value={code}
                  disabled={locked}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="forestry-field-input forestry-password-input font-mono"
                  style={{ letterSpacing: "4px", fontWeight: "700", fontSize: "17px" }}
                />
              </div>
            </div>

            {/* Resend Code row */}
            <div className="forestry-resend-row font-mono">
              <span>CHƯA NHẬN ĐƯỢC MÃ BẢO MẬT?</span>
              <button
                type="button"
                className="forestry-resend-btn font-mono"
                disabled={countdown > 0 || resending || locked}
                onClick={handleResend}
              >
                {resending
                  ? "ĐANG GỬI..."
                  : countdown > 0
                  ? `GỬI LẠI SAU ${formatWait(countdown).toUpperCase()}`
                  : "GỬI LẠI MÃ MỚI"}
              </button>
            </div>

            {/* Verify Button */}
            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || locked}
            >
              {loading ? "ĐANG ĐỐI SOÁT MÃ..." : "XÁC NHẬN MÃ VÀ KÍCH HOẠT"}
            </button>
          </form>
        </div>

        {/* Right Column: Hallmark Real Forestry Photography Showcase */}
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
