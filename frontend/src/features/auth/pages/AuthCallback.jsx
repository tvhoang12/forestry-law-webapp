import { workspaceName } from "../../chatbot/workspaceBrand";
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { restoreSession } from "../../../services/session";

export default function AuthCallback() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [status, setStatus] = useState("processing");
  const [errorMessage, setErrorMessage] = useState("");
  const [errorCode, setErrorCode] = useState("");

  useEffect(() => {
    const error = params.get("error");
    if (error) {
      setStatus("error");
      setErrorMessage(error);
      setErrorCode("OAUTH_PROVIDER_ERROR");
      return;
    }

    let cancelled = false;
    let timer;
    restoreSession({ force: true }).then((session) => {
      if (cancelled) return;
      if (session.status === "authenticated" && session.user) {
        setStatus("success");
        const intended = localStorage.getItem("oauth_redirect_intended") || "/";
        localStorage.removeItem("oauth_redirect_intended");
        const target = intended.startsWith("/") && !intended.startsWith("//") ? intended : "/";
        timer = setTimeout(() => nav(target, { replace: true }), 700);
        return;
      }
      setStatus("error");
      setErrorCode(
        [session.error?.status, session.error?.code].filter(Boolean).join(" ") ||
          (session.status === "anonymous" ? "401" : ""),
      );
      setErrorMessage(
        session.error?.message ||
          (session.status === "anonymous"
            ? "Máy chủ không thấy cookie phiên sau bước đăng nhập OAuth."
            : "Không thể xác nhận phiên đăng nhập."),
      );
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [params, nav]);

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container forestry-archival-pass" style={{ maxWidth: "600px", margin: "40px auto" }}>
        <div className="forestry-form-column" style={{ width: "100%", maxWidth: "100%" }}>
          <div className="forestry-brand-header">
            <Link to="/chatbot" className="forestry-brand-logo" title={`Về ${workspaceName}`}>
              <div className="forestry-brand-info">
                <span className="forestry-brand-name">{workspaceName}</span>
                <span className="forestry-brand-sub font-mono">CỔNG TRA CỨU &amp; TƯ VẤN PHÁP LUẬT LÂM NGHIỆP</span>
              </div>
            </Link>
            <div className="forestry-doc-badge font-mono">MẪU: LL-AUTH-CALLBACK/2026</div>
          </div>

          <div className="forestry-pass-banner">
            <span className="forestry-pass-kicker font-mono">TIẾP NHẬN PHẢN HỒI ỦY QUYỀN TRUY CẬP OAUTH</span>
            <h1 className="forestry-page-title">
              {status === "processing" && "Đang đối soát phiên đăng nhập"}
              {status === "success" && "Xác thực phiên thành công"}
              {status === "error" && "Không thể xác thực phiên"}
            </h1>
            <p className="forestry-page-subtitle">
              {status === "processing" && "Hệ thống đang kiểm tra chữ ký token và nạp thông tin phân quyền thành viên."}
              {status === "success" && "Phiên đăng nhập đã được ghi nhận vào hệ thống. Đang chuyển hướng về không gian làm việc…"}
              {status === "error" && (errorMessage || "Đã xảy ra lỗi trong quá trình tiếp nhận token ủy quyền từ cổng xác thực.")}
            </p>
          </div>

          {status === "processing" && (
            <div className="forestry-alert-admin callback-processing font-mono">
              <span className="alert-code">TRẠNG THÁI: ĐANG XỬ LÝ</span>
              <span className="alert-text">Vui lòng không đóng trình duyệt trong khi hệ thống hoàn tất phiên làm việc.</span>
            </div>
          )}

          {status === "success" && (
            <div className="forestry-alert-admin success font-mono">
              <span className="alert-code">XÁC THỰC HỢP LỆ / TOKEN GHI NHẬN</span>
              <span className="alert-text">Chào mừng bạn trở lại. Chuyển hướng tự động sau ít giây…</span>
            </div>
          )}

          {status === "error" && (
            <div>
              <div className="forestry-alert-admin error font-mono">
                <span className="alert-code">MÃ LỖI: {errorCode || "KHÔNG XÁC ĐỊNH"}</span>
                <span className="alert-text">{errorMessage || "Yêu cầu xác thực bị từ chối hoặc token đã hết hạn."}</span>
              </div>
              <div style={{ marginTop: "24px" }}>
                <Link
                  to="/login"
                  className="forestry-login-btn font-mono"
                  style={{ display: "block", textAlign: "center", textDecoration: "none" }}
                >
                  QUAY LẠI TRANG ĐĂNG NHẬP
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
