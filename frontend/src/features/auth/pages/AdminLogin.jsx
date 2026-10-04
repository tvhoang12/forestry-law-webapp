import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";

const DEMO_ACCOUNTS = [
  { username: "admin", password: "admin123", role: "admin", id: "demo-admin", firstName: "Quản trị", lastName: "viên" },
  { username: "lawyer", password: "lawyer123", role: "lawyer", id: "demo-lawyer", firstName: "Luật sư", lastName: "demo" },
];

export default function AdminLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const currentUser = JSON.parse(localStorage.getItem("user") || "null");

  if (localStorage.getItem("token") && ["admin", "lawyer"].includes(currentUser?.role)) {
    return <Navigate to={currentUser.role === "admin" ? "/admin" : "/admin/news"} replace />;
  }

  const submit = (e) => {
    e.preventDefault();
    setError("");
    const account = DEMO_ACCOUNTS.find(
      (x) => x.username === form.username.trim() && x.password === form.password,
    );
    if (!account) {
      setError("Tên đăng nhập hoặc mật khẩu không đúng.");
      return;
    }
    localStorage.setItem("token", `demo-${account.role}-token`);
    localStorage.setItem("user", JSON.stringify({ ...account, isDemoAdmin: true }));
    navigate(account.role === "admin" ? "/admin" : "/admin/news", { replace: true });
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
            <button className="btn btn-primary full">Đăng nhập</button>
          </form>
          <div className="admin-demo-note">
            <b>Tài khoản demo FE</b>
            <span>Admin: admin / admin123</span>
            <span>Luật sư: lawyer / lawyer123</span>
            <small>Chỉ dùng để kiểm tra giao diện và phân quyền FE. Khi BE hoàn thiện sẽ thay bằng đăng nhập thật.</small>
          </div>
        </div>
      </div>
    </div>
  );
}
