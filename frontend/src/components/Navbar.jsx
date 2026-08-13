import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { signout } from "../features/auth/api/authApi";
export default function Navbar() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const logout = async () => {
    try {
      await signout();
    } catch {}
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/");
    setOpen(false);
  };
  const links = [
    ["/", "Trang chủ"],
    ["/documents", "Văn bản pháp luật"],
    ["/news", "Tin tức"],
    ["/chatbot", "Trợ lý AI"],
    ["/appointments", "Đặt lịch tư vấn"],
  ];
  return (
    <header className="site-header">
      <div className="topline">
        <div className="container top-inner">
          <span>⚖ Cổng thông tin pháp luật lâm nghiệp</span>
          <span>Tra cứu · AI · Tư vấn chuyên gia</span>
        </div>
      </div>
      <div className="container nav-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <span className="brand-mark">🌲</span>
          <span>
            <b>LÂM LUẬT</b>
            <small>FORESTRY LAW PORTAL</small>
          </span>
        </Link>
        <button
          className="mobile-toggle"
          onClick={() => setOpen(!open)}
          aria-label="Mở menu"
        >
          ☰
        </button>
        <nav className={open ? "nav-links open" : "nav-links"}>
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              {label}
            </NavLink>
          ))}
          {user ? (
            <div className="user-menu">
              <Link to="/account" onClick={() => setOpen(false)}>
                👤 {user.username || "Tài khoản"}
              </Link>
              {user.role === "admin" && (
                <Link to="/admin" onClick={() => setOpen(false)}>
                  Quản trị
                </Link>
              )}
              <button onClick={logout}>Đăng xuất</button>
            </div>
          ) : (
            <Link
              className="login-btn"
              to="/login"
              onClick={() => setOpen(false)}
            >
              Đăng nhập
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
