import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { signout } from "../features/auth/api/authApi";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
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

  const tools = [
    ["/library", "Tủ pháp luật", "Văn bản đã lưu & lịch sử tra cứu"],
    ["/guide", "Tôi đang gặp vấn đề?", "Định hướng giải quyết vụ việc pháp lý"],
    ["/quiz", "Quiz pháp luật", "7 câu trắc nghiệm kiến thức thực tiễn"],
  ];

  const closeMenus = () => {
    setOpen(false);
    setToolsOpen(false);
  };

  return (
    <header className="site-header">
      <div className="container nav-inner">
        <Link to="/" className="brand" onClick={closeMenus}>
          <span className="brand-text">
            <b>LÂM LUẬT</b>
            <small>CỔNG PHÁP LUẬT LÂM NGHIỆP</small>
          </span>
        </Link>

        <button
          className="mobile-toggle"
          onClick={() => {
            setOpen(!open);
            setToolsOpen(false);
          }}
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
              onClick={closeMenus}
              className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}
            >
              <span>{label}</span>
            </NavLink>
          ))}

          <div className={toolsOpen ? "nav-dropdown open" : "nav-dropdown"}>
            <button
              className="nav-dropdown-trigger"
              onClick={() => setToolsOpen(!toolsOpen)}
              aria-expanded={toolsOpen}
            >
              <span>Tiện ích</span>
              <span className={`dropdown-arrow ${toolsOpen ? "arrow-up" : ""}`} aria-hidden="true">▾</span>
            </button>
            <div className="nav-dropdown-menu">
              {tools.map(([to, label, desc]) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={closeMenus}
                  className={({ isActive }) => (isActive ? "dropdown-item active" : "dropdown-item")}
                >
                  <span className="dropdown-label">{label}</span>
                  <span className="dropdown-desc">{desc}</span>
                </NavLink>
              ))}
            </div>
          </div>

          {user ? (
            <div className="user-menu">
              <Link to="/user-info" className="user-profile-link" onClick={closeMenus}>
                Thông tin cá nhân
              </Link>
              <button className="user-logout-btn" onClick={logout}>
                Đăng xuất
              </button>
            </div>
          ) : (
            <Link className="login-btn" to="/login" onClick={closeMenus}>
              Đăng nhập
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
