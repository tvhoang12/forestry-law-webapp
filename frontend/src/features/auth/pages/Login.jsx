import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { signin } from "../api/authApi";
export default function Login() {
  const [form, setForm] = useState({ username: "", password: "" }),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const [params] = useSearchParams();
  const nav = useNavigate();
  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await signin(form);
      const r = response?.data || response;
      const token = r?.token || r?.access_token || r?.accessToken || r?.data?.token || r?.data?.access_token;
      const user = r?.user || r?.profile || r?.data?.user || r?.data?.profile || {};
      if (!token) throw new Error("API đăng nhập không trả về token. Kiểm tra response của endpoint /api/user/login.");
      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      nav("/");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">🌲</div>
        <span className="eyebrow dark">CHÀO MỪNG TRỞ LẠI</span>
        <h1>Đăng nhập</h1>
        <p className="muted">
          Đăng nhập để sử dụng đầy đủ các tính năng của Lâm Luật.
        </p>
        {params.get("registered") && (
          <div className="alert success">
            Đăng ký thành công. Hãy đăng nhập bằng tài khoản vừa tạo.
          </div>
        )}
        {error && <div className="alert error">{error}</div>}
        <form onSubmit={submit}>
          <label>
            Tên đăng nhập
            <input
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          </label>
          <label>
            Mật khẩu
            <input
              required
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>
          <button className="btn btn-primary full" disabled={loading}>
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
        <p className="auth-bottom">
          Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link>
        </p>
      </div>
    </div>
  );
}
