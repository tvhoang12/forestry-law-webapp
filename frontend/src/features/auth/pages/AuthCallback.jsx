import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";

export default function AuthCallback() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [status, setStatus] = useState("processing");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const error = params.get("error");
    const token = params.get("token");
    const rawUser = params.get("user");

    if (error) {
      setStatus("error");
      setErrorMessage(error);
      return;
    }

    if (token) {
      try {
        localStorage.setItem("token", token);
        if (rawUser) {
          try {
            const parsed = typeof rawUser === "string" ? JSON.parse(rawUser) : rawUser;
            localStorage.setItem("user", JSON.stringify(parsed));
          } catch {
            localStorage.setItem("user", rawUser);
          }
        }

        setStatus("success");

        const target = localStorage.getItem("oauth_redirect_intended") || "/";
        localStorage.removeItem("oauth_redirect_intended");

        const timer = setTimeout(() => {
          nav(target, { replace: true });
        }, 700);

        return () => clearTimeout(timer);
      } catch (err) {
        setStatus("error");
        setErrorMessage(err.message || "Không thể lưu thông tin phiên đăng nhập.");
      }
    } else {
      setStatus("error");
      setErrorMessage("Không nhận được token xác thực từ máy chủ.");
    }
  }, [params, nav]);

  return (
    <div className="forestry-auth-page">
      <div className="forestry-auth-container forestry-archival-pass" style={{ maxWidth: "600px", margin: "40px auto" }}>
        <div className="forestry-form-column" style={{ width: "100%", maxWidth: "100%" }}>
          {/* Header Brand */}
          <div className="forestry-brand-header">
            <Link to="/" className="forestry-brand-logo" title="Về trang chủ Cổng Pháp Luật Lâm Nghiệp">
              <div className="forestry-brand-info">
                <span className="forestry-brand-name">LÂM LUẬT</span>
                <span className="forestry-brand-sub font-mono">CỔNG TRA CỨU &amp; TƯ VẤN PHÁP LUẬT LÂM NGHIỆP</span>
              </div>
            </Link>
            <div className="forestry-doc-badge font-mono">MẪU: LL-AUTH-CALLBACK/2026</div>
          </div>

          {/* Banner Status */}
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

          {/* Administrative Status Box */}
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
                <span className="alert-code">MÃ LỖI: 401 UNAUTHORIZED</span>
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
