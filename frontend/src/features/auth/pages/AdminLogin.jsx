import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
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
              <span className="alert-code">MÃ LỖI: 403 FORBIDDEN · TRUY CẬP GIỚI HẠN</span>
              <span className="alert-text">{error}</span>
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
              disabled={loading}
            >
              {loading ? "ĐANG XÁC THỰC QUYỀN HẠN..." : "XÁC THỰC ĐĂNG NHẬP NỘI BỘ"}
            </button>
          </form>

          {demoEnabled && (
            <div className="admin-demo-box font-mono">
              <div className="demo-header">CHẾ ĐỘ MÔ PHỎNG KIỂM THỬ FE ĐANG BẬT</div>
              <div className="demo-rows">
                <span>Quản trị viên: admin / admin123</span>
                <span>Luật sư tư vấn: lawyer / lawyer123</span>
              </div>
              <small>Chế độ demo chỉ phục vụ kiểm tra giao diện, tắt trước khi triển khai môi trường sản xuất.</small>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
