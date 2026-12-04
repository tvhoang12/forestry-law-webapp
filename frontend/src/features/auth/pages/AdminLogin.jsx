import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { signin } from "../api/authApi";
import { confirmLoginSession, getUserRole, logout, useSession } from "../../../services/session";
import { apiErrorLabel, cooldownSecondsOf, formatWait, useCooldown } from "../../../utils/apiErrors";

const ADMIN_AREA_ROLES = ["admin", "lawyer"];

export default function AdminLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  // Máy chủ trả 429 LOGIN_RATE_LIMITED kèm retryAfterSeconds: khóa nút đăng nhập tới hết thời gian chờ.
  const [cooldown, startCooldown] = useCooldown();
  const { status, user: currentUser } = useSession();

  const currentRole = getUserRole(currentUser);
  if (status === "authenticated" && ADMIN_AREA_ROLES.includes(currentRole)) {
    return <Navigate to={currentRole === "admin" ? "/admin" : "/admin/news"} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    if (cooldown > 0) return;
    setError(null);
    setLoading(true);
    try {
      // Máy chủ đặt cookie HttpOnly fl_jwt; token trong body (nếu có) bị bỏ qua, không lưu ở trình duyệt.
      await signin({ username: form.username.trim(), password: form.password });
      const user = await confirmLoginSession();
      const role = getUserRole(user);
      if (!ADMIN_AREA_ROLES.includes(role)) {
        // Tài khoản thường vừa nhận cookie phiên: đăng xuất ngay để không giữ phiên trên cổng quản trị.
        let message = "Tài khoản này không có quyền truy cập khu vực quản trị.";
        try {
          await logout();
        } catch (logoutError) {
          message += ` Đăng xuất phiên vừa tạo không thành công: ${logoutError.message}`;
        }
        const roleError = new Error(message);
        roleError.status = 403;
        throw roleError;
      }
      navigate(role === "admin" ? "/admin" : "/admin/news", { replace: true });
    } catch (apiError) {
      setError(apiError instanceof Error ? apiError : new Error(String(apiError)));
      startCooldown(cooldownSecondsOf(apiError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page">
      <div className="admin-login-shell">
        <div className="admin-login-card forestry-archival-pass">
          <div className="admin-login-card-head font-mono">
            <span className="doc-type">CỔNG ĐIỀU HÀNH NỘI BỘ</span>
            <span className="doc-id">MẪU: LL-ADM-AUTH/2026</span>
          </div>

          <h1 className="admin-login-title">Đăng nhập quản trị</h1>
          <p className="admin-login-desc">
            Phân hệ dành riêng cho cán bộ quản trị hệ thống và luật sư cố vấn Cổng Pháp Luật Lâm Nghiệp.
          </p>

          {error && (
            <div className="forestry-alert-admin error font-mono">
              <span className="alert-code">{apiErrorLabel(error, "TRUY CẬP GIỚI HẠN")}</span>
              <span className="alert-text">{error.message}</span>
              {cooldown > 0 && (
                <span className="alert-text">Có thể đăng nhập lại sau {formatWait(cooldown)}.</span>
              )}
            </div>
          )}

          <form onSubmit={submit} className="forestry-login-form">
            <div className="forestry-field-box">
              <label htmlFor="admin-username" className="forestry-field-tag font-mono">
                TÊN ĐĂNG NHẬP NỘI BỘ
              </label>
              <input
                id="admin-username"
                autoFocus
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="Nhập tên đăng nhập quản trị..."
                className="forestry-field-input"
              />
            </div>

            <div className="forestry-field-box">
              <label htmlFor="admin-password" className="forestry-field-tag font-mono">
                MẬT MÃ TRUY CẬP
              </label>
              <input
                id="admin-password"
                required
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Nhập mật khẩu..."
                className="forestry-field-input"
              />
            </div>

            <button
              type="submit"
              className="forestry-login-btn font-mono"
              disabled={loading || cooldown > 0}
            >
              {loading
                ? "ĐANG XÁC THỰC QUYỀN HẠN..."
                : cooldown > 0
                  ? `TẠM KHÓA · THỬ LẠI SAU ${formatWait(cooldown).toUpperCase()}`
                  : "XÁC THỰC ĐĂNG NHẬP NỘI BỘ"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
