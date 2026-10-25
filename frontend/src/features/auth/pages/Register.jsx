import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signup } from "../api/authApi";
import Icon from "../../../components/Icon";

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
      if (form.password !== form.reCheckPassword) {
        throw new Error("Mật khẩu nhập lại chưa khớp.");
      }

      const hasUppercase = /[A-Z]/.test(form.password);
      const hasLowercase = /[a-z]/.test(form.password);
      const hasNumber = /[0-9]/.test(form.password);
      const hasSpecialChar = /[^A-Za-z0-9]/.test(form.password);

      if (form.password.length < 8 || !hasUppercase || !hasLowercase || !hasNumber || !hasSpecialChar) {
        throw new Error(
          "Mật khẩu phải dài tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ hoa, 1 chữ thường, 1 số và 1 ký tự đặc biệt."
        );
      }

      const phone = form.phoneNumber.trim();
      const isPhoneValid =
        (phone.startsWith("0") && phone.length === 10 && /^\d+$/.test(phone)) ||
        (phone.startsWith("+84") && phone.length === 12 && /^\+\d+$/.test(phone));
      if (!isPhoneValid) {
        throw new Error("Số điện thoại không đúng định dạng (10 chữ số bắt đầu bằng 0, hoặc +84...).");
      }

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
        <div className="auth-logo auth-logo-mark"><Icon name="scale" size={26} /></div>
        <span className="eyebrow dark">THAM GIA LÂM LUẬT</span>
        <h1>Tạo tài khoản</h1>
        <p className="muted auth-intro">
          Tạo tài khoản để lưu văn bản, theo dõi yêu cầu và sử dụng các dịch vụ dành cho khách hàng. Tài khoản tự đăng ký chỉ có quyền xem và sử dụng các chức năng dành cho người dùng.
        </p>
        {error && <div className="alert error">{error}</div>}
        <form onSubmit={submit} className="register-form">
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
          <label className="register-wide">
            Email
            <input
              required
              type="email"
              value={form.email}
              onChange={update("email")}
            />
          </label>
          <label className="register-wide">
            Mật khẩu
            <input
              required
              type="password"
              value={form.password}
              onChange={update("password")}
              placeholder="Tối thiểu 8 ký tự, có hoa/thường/số/ký tự đặc biệt"
            />
          </label>
          <label className="register-wide">
            Nhập lại mật khẩu
            <input
              required
              type="password"
              value={form.reCheckPassword}
              onChange={update("reCheckPassword")}
            />
          </label>
          <button className="btn btn-primary full register-submit" disabled={loading}>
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
