import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import clearUserData from "../../../utils/clearUserData";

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
        // Xóa dữ liệu của phiên đăng nhập cũ trước khi lưu phiên mới (OAuth)
        clearUserData();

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
    <div className="auth-page">
      <div className="auth-card auth-callback-card">
        {status === "processing" && (
          <div className="callback-state">
            <div className="callback-spinner-ring">
              <span className="callback-leaf">🌲</span>
            </div>
            <h2>Đang xác thực thông tin...</h2>
            <p className="muted">Vui lòng chờ trong giây lát trong khi chúng tôi hoàn tất phiên đăng nhập.</p>
          </div>
        )}

        {status === "success" && (
          <div className="callback-state success">
            <div className="callback-icon-badge success">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2>Đăng nhập thành công!</h2>
            <p className="muted">Chào mừng bạn trở lại với Lâm Luật. Đang chuyển hướng về trang chủ...</p>
          </div>
        )}

        {status === "error" && (
          <div className="callback-state error">
            <div className="callback-icon-badge error">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <h2>Đăng nhập chưa thành công</h2>
            <div className="alert error">{errorMessage}</div>
            <p className="muted">Bạn có thể thử đăng nhập lại bằng phương thức khác hoặc liên hệ hỗ trợ.</p>
            <div style={{ marginTop: "20px" }}>
              <Link to="/login" className="btn btn-primary full">
                Quay lại trang Đăng nhập
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
