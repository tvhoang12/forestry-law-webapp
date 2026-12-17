import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import ChatIcon from "../../chatbot/components/ChatIcon";
import { AdminBrand } from "../../../components/admin/AdminSidebar";
import { AdminAlert } from "../../../components/admin/AdminLayout";
import "../../../components/admin/Admin.css";
import { signin } from "../api/authApi";
import { confirmLoginSession, getUserRole, logout, useSession } from "../../../services/session";
import { apiErrorLabel, cooldownSecondsOf, formatWait, useCooldown } from "../../../utils/apiErrors";

const ADMIN_AREA_ROLES = ["admin", "lawyer"];

export default function AdminLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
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
      await signin({ username: form.username.trim(), password: form.password });
      const user = await confirmLoginSession();
      const role = getUserRole(user);
      if (!ADMIN_AREA_ROLES.includes(role)) {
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
    <div className="lva">
      <div className="lva-login">
        <div className="lva-login-card">
          <AdminBrand to="/admin/login" />
          <h1>Đăng nhập quản trị</h1>
          <p>Dành cho quản trị viên và luật sư cố vấn của hệ thống.</p>

          {error && (
            <AdminAlert>
              <b>{apiErrorLabel(error, "Truy cập bị giới hạn")}</b> · {error.message}
              {cooldown > 0 && <> Có thể đăng nhập lại sau {formatWait(cooldown)}.</>}
            </AdminAlert>
          )}

          <form onSubmit={submit} className="lva-form">
            <label className="lva-field">
              Tên đăng nhập
              <input id="admin-username" autoFocus required autoComplete="username" value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </label>
            <label className="lva-field">
              Mật khẩu
              <input id="admin-password" required type="password" autoComplete="current-password" value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </label>
            <button type="submit" className="lva-btn" disabled={loading || cooldown > 0}>
              {loading ? "Đang xác thực…" : cooldown > 0 ? `Thử lại sau ${formatWait(cooldown)}` : "Đăng nhập"}
            </button>
          </form>

          <Link className="lva-login-back" to="/chatbot"><ChatIcon name="arrowLeft" size={16} /> Về trang tra cứu</Link>
        </div>
      </div>
    </div>
  );
}
