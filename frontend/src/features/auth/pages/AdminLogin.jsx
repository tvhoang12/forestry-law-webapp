import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";
import { signin, signout } from "../api/authApi";

const DEMO_ACCOUNTS = [
  { username: "admin", password: "admin123", role: "admin", id: "demo-admin", firstName: "Quản trị", lastName: "viên" },
  { username: "lawyer", password: "lawyer123", role: "lawyer", id: "demo-lawyer", firstName: "Luật sư", lastName: "demo" },
];

export default function AdminLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const demoEnabled = import.meta.env.VITE_ENABLE_ADMIN_DEMO === "true";
  let currentUser = null;
  try { currentUser = JSON.parse(localStorage.getItem("user") || "null"); } catch { currentUser = null; }

  const currentRole = String(currentUser?.role || currentUser?.roleName || currentUser?.userRole || "").toLowerCase();
  if (localStorage.getItem("token") && ["admin", "lawyer"].includes(currentRole)) {
    return <Navigate to={currentRole === "admin" ? "/admin" : "/admin/news"} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await signin({ username: form.username.trim(), password: form.password });
      const result = response?.data || response;
      const token = result?.token || result?.access_token || result?.accessToken || result?.data?.token || result?.data?.access_token;
      const user = result?.user || result?.profile || result?.data?.user || result?.data?.profile || result?.data || {};
      const role = String(user.role || user.roleName || user.userRole || "").toLowerCase();
      if (!token) throw new Error("API đăng nhập không trả về token hợp lệ.");
      if (!["admin", "lawyer"].includes(role)) throw new Error("Tài khoản này không có quyền truy cập khu vực quản trị.");
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      navigate(role === "admin" ? "/admin" : "/admin/news", { replace: true });
    } catch (apiError) {
      const account = demoEnabled ? DEMO_ACCOUNTS.find((x) => x.username === form.username.trim() && x.password === form.password) : null;
      if (account) {
        localStorage.setItem("token", `demo-${account.role}-token`);
        localStorage.setItem("user", JSON.stringify({ ...account, isDemoAdmin: true }));
        navigate(account.role === "admin" ? "/admin" : "/admin/news", { replace: true });
      } else {
        setError(demoEnabled ? (apiError?.message || "Không thể đăng nhập.") : `${apiError?.message || "Không thể đăng nhập."} Nếu cần dùng tài khoản demo để trình diễn giao diện, hãy bật VITE_ENABLE_ADMIN_DEMO=true trong frontend/.env.`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-page">
      <div className="admin-login-shell">
        <div className="admin-login-card">
          <div className="admin-login-mark"><Icon name="scale" size={30} /></div>
          <span className="eyebrow dark">ADMINISTRATION</span>
          <h1>Đăng nhập quản trị</h1>
          <p className="muted">Khu vực riêng cho tài khoản nội bộ của Lâm Luật.</p>
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <label>Tên đăng nhập
              <input autoFocus required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="Nhập tên đăng nhập" />
            </label>
            <label>Mật khẩu
              <input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Nhập mật khẩu" />
            </label>
            <button className="btn btn-primary full" disabled={loading}>{loading ? "Đang xác thực..." : "Đăng nhập"}</button>
          </form>
          {demoEnabled && <div className="admin-demo-note">
            <b>ĐANG BẬT CHẾ ĐỘ DEMO FE</b>
            <span>Admin: admin / admin123</span>
            <span>Luật sư: lawyer / lawyer123</span>
            <small>Tài khoản demo chỉ kiểm tra giao diện, không phải xác thực bảo mật. Tắt chế độ này trước khi triển khai thật.</small>
          </div>}
        </div>
      </div>
    </div>
  );
}
