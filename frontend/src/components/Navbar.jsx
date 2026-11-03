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
    } catch { }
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

  const closeMenu = () => {
    setOpen(false);
  };

  return (
    <header className="site-header">
      <div className="container nav-inner">
        <Link to="/" className="brand" onClick={closeMenu}>
          <span className="brand-text">
            <b>LÂM LUẬT</b>
            <small>CỔNG PHÁP LUẬT LÂM NGHIỆP</small>
          </span>
        </Link>

        <button
          className="mobile-toggle"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Đóng menu" : "Mở menu"}
        >
          <span className={`hamburger-bar ${open ? "open" : ""}`} />
        </button>

        <nav className={open ? "nav-links open" : "nav-links"}>
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={closeMenu}
              className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}
            >
              <span>{label}</span>
            </NavLink>
          ))}

          {user ? (
            <div className="user-menu">
              <Link to="/user-info" className="user-profile-link" onClick={closeMenu}>
                Thông tin cá nhân
              </Link>
              <button className="user-logout-btn" onClick={logout}>
                Đăng xuất
              </button>
            </div>
          ) : (
            <Link className="login-btn" to="/login" onClick={closeMenu}>
              Đăng nhập
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
