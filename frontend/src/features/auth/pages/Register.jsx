import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signup } from "../api/authApi";

export default function Register() {
  const [form, setForm] = useState({
    username: "",
    firstName: "",
    lastName: "",
    phoneNumber: "",
    email: "",
    password: "",
    reCheckPassword: "",
  });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    nav = useNavigate();
  const update = (key) => (e) =>
    setForm((v) => ({ ...v, [key]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await signup(form);
      nav("/login?registered=1");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="auth-page">
      <div className="auth-card auth-card-wide">
        <div className="auth-logo">🌲</div>
        <span className="eyebrow dark">THAM GIA LÂM LUẬT</span>
        <h1>Tạo tài khoản</h1>
        <p className="muted">
          Đăng ký tài khoản để sử dụng đầy đủ các dịch vụ của cổng thông tin.
        </p>
        {error && <div className="alert error">{error}</div>}
        <form onSubmit={submit}>
          <div className="form-grid">
            <label>
              Tên đăng nhập
              <input
                required
                value={form.username}
                onChange={update("username")}
              />
            </label>
            <label>
              Số điện thoại
              <input
                required
                value={form.phoneNumber}
                onChange={update("phoneNumber")}
                placeholder="0987654321"
              />
            </label>
            <label>
              Họ
              <input
                required
                value={form.firstName}
                onChange={update("firstName")}
              />
            </label>
            <label>
              Tên
              <input
                required
                value={form.lastName}
                onChange={update("lastName")}
              />
            </label>
          </div>
          <label>
            Email
            <input
              required
              type="email"
              value={form.email}
              onChange={update("email")}
            />
          </label>
          <label>
            Mật khẩu
            <input
              required
              type="password"
              value={form.password}
              onChange={update("password")}
              placeholder="Tối thiểu 8 ký tự, có hoa/thường/số/ký tự đặc biệt"
            />
          </label>
          <label>
            Nhập lại mật khẩu
            <input
              required
              type="password"
              value={form.reCheckPassword}
              onChange={update("reCheckPassword")}
            />
          </label>
          <button className="btn btn-primary full" disabled={loading}>
            {loading ? "Đang tạo tài khoản..." : "Đăng ký"}
          </button>
        </form>
        <p className="auth-bottom">
          Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
        </p>
      </div>
    </div>
  );
}
