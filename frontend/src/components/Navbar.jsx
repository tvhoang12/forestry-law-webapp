import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { logout as endSession, useSessionUser } from "../services/session";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Thông tin hiển thị của người dùng; phiên hợp lệ hay không do máy chủ xác nhận (services/session.js).
  const user = useSessionUser();

  const avatar = user?.avatarUrl || localStorage.getItem("lamluat_user_avatar") || "";
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "Người dùng";
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "U";
  const roleName = user?.roleName || user?.role || "Thành viên";

  // Đóng dropdown desktop khi click ra ngoài
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [dropdownOpen]);

  // Phím Escape để đóng cả dropdown lẫn sidebar
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setDropdownOpen(false);
        setOpen(false);
      }
    };
    if (dropdownOpen || open) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dropdownOpen, open]);

  // Khoá cuộn body khi sidebar mobile đang mở
  useEffect(() => {
    if (open) {
      document.body.classList.add("mobile-nav-lock");
    } else {
      document.body.classList.remove("mobile-nav-lock");
    }
    return () => {
      document.body.classList.remove("mobile-nav-lock");
    };
  }, [open]);

  // Đóng menu và dropdown khi đường dẫn chuyển đổi
  useEffect(() => {
    setOpen(false);
    setDropdownOpen(false);
  }, [location.pathname, location.search]);

  const logout = async () => {
    try {
      await endSession();
    } catch (error) {
      window.alert(`Đăng xuất không thành công: ${error.message}`);
      return;
    }
    setDropdownOpen(false);
    setOpen(false);
    navigate("/");
  };

  const links = [
    ["/", "Trang chủ"],
    ["/documents", "Văn bản pháp luật"],
    ["/news", "Tin tức"],
    ["/chatbot", "Trợ lý AI"],
    ["/pricing", "Gói cước AI"],
    // ["/appointments", "Đặt lịch tư vấn"], // tính năng đang phát triển, chưa chính thức
  ];

  const profileMenuItems = [
    { to: "/user-info?tab=profile", label: "Hồ sơ cá nhân", desc: "Xem & chỉnh sửa thông tin" },
    { to: "/user-info?tab=security", label: "Bảo mật tài khoản", desc: "Mật khẩu & phiên đăng nhập" },
    { to: "/user-info?tab=saved", label: "Văn bản đã lưu", desc: "Tin tức & văn bản đã lưu" },
    { to: "/user-info?tab=activity", label: "Lịch sử hoạt động", desc: "Tin tức, chat AI & lịch hẹn" },
  ];

  const closeMenu = () => {
    setOpen(false);
    setDropdownOpen(false);
  };

  return (
    <>
      <header className="site-header">
        <div className="container nav-inner">
          <Link to="/" className="brand" onClick={closeMenu}>
            <span className="brand-text">
              <b>LÂM LUẬT</b>
              <small className="font-mono">CỔNG PHÁP LUẬT LÂM NGHIỆP VIỆT NAM</small>
            </span>
          </Link>

          {/* Desktop Navigation (chỉ hiển thị trên màn hình lớn > 900px) */}
          <nav
            className="nav-links desktop-nav"
            role="navigation"
            aria-label="Điều hướng chính"
          >
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}
              >
                <span>{label}</span>
              </NavLink>
            ))}

            {/* Desktop User Avatar Dropdown */}
            {user ? (
              <div className="nav-user-dropdown-wrap desktop-only-user" ref={dropdownRef}>
                <button
                  type="button"
                  className={`nav-avatar-trigger ${dropdownOpen ? "active" : ""}`}
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  aria-haspopup="true"
                  aria-expanded={dropdownOpen}
                  aria-label="Menu cá nhân"
                >
                  <div className="nav-avatar-circle">
                    {avatar ? (
                      <img src={avatar} alt={displayName} />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <svg
                    className={`nav-avatar-chevron ${dropdownOpen ? "open" : ""}`}
                    width="14"
                    height="14"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {dropdownOpen && (
                  <div className="nav-user-dropdown-menu" role="menu">
                    <div className="nav-user-dropdown-header">
                      <div className="dropdown-user-avatar">
                        {avatar ? (
                          <img src={avatar} alt={displayName} />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>
                      <div className="dropdown-user-info">
                        <strong className="dropdown-user-name">{displayName}</strong>
                        <span className="dropdown-user-role">{roleName}</span>
                        {user.email && (
                          <span className="dropdown-user-email">{user.email}</span>
                        )}
                      </div>
                    </div>

                    <div className="nav-user-dropdown-divider" />

                    <div className="nav-user-dropdown-items">
                      {profileMenuItems.map((item) => {
                        const isCurrent =
                          location.pathname === "/user-info" &&
                          new URLSearchParams(location.search).get("tab") ===
                          item.to.split("tab=")[1];

                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            className={`nav-user-dropdown-item ${isCurrent ? "current" : ""}`}
                            onClick={closeMenu}
                            role="menuitem"
                          >
                            <div className="dropdown-item-text">
                              <span className="dropdown-item-title">{item.label}</span>
                              <span className="dropdown-item-desc">{item.desc}</span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>

                    <div className="nav-user-dropdown-divider" />

                    <button
                      type="button"
                      className="nav-user-dropdown-logout"
                      onClick={logout}
                      role="menuitem"
                    >
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="nav-auth-group desktop-only-auth">
                <Link className="login-btn desktop-only-login" to="/login">
                  Đăng nhập
                </Link>
                <Link className="register-btn desktop-only-register" to="/register">
                  Đăng ký
                </Link>
              </div>
            )}
          </nav>

          {/* Nút Hamburger bật Sidebar trên Mobile */}
          <button
            type="button"
            className="mobile-toggle font-mono"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={open ? "Đóng menu" : "Mở menu"}
            aria-expanded={open}
          >
            <span className={`hamburger-bar ${open ? "open" : ""}`} />
          </button>
        </div>
      </header>

      {/* Render Mobile Sidebar Drawer & Backdrop qua Portal ra document.body */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {/* Lớp phủ Backdrop làm mờ & tối màn hình nền khi mở Sidebar trên Mobile */}
            <div
              className={`mobile-sidebar-backdrop ${open ? "active" : ""}`}
              onClick={closeMenu}
              aria-hidden="true"
            />

            {/* Sidebar Drawer thò ra thụt vào trên Mobile */}
            <aside
              className={`mobile-sidebar-drawer ${open ? "open" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-label="Menu điều hướng di động"
            >
              {/* Header chỉ hiển thị trong Sidebar Mobile */}
              <div className="mobile-drawer-header">
                <div className="mobile-drawer-brand">
                  <b>LÂM LUẬT</b>
                  <small className="font-mono">CỔNG PHÁP LUẬT LÂM NGHIỆP</small>
                </div>
                <button
                  type="button"
                  className="mobile-drawer-close-btn"
                  onClick={closeMenu}
                  aria-label="Đóng menu"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* Danh sách liên kết điều hướng */}
              <div className="mobile-drawer-links">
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
              </div>

              {/* Mobile User Section (Tích hợp dạng danh sách native trong Sidebar Drawer) */}
              <div className="mobile-drawer-user-section">
                <div className="mobile-drawer-divider" />
                {user ? (
                  <div className="mobile-user-profile-box">
                    <div className="mobile-user-card">
                      <div className="dropdown-user-avatar">
                        {avatar ? (
                          <img src={avatar} alt={displayName} />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>
                      <div className="mobile-user-meta">
                        <strong className="mobile-user-name">{displayName}</strong>
                        <span className="mobile-user-role">{roleName}</span>
                        {user.email && (
                          <small className="mobile-user-email">{user.email}</small>
                        )}
                      </div>
                    </div>

                    <div className="mobile-user-links">
                      {profileMenuItems.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          className="mobile-user-link-item"
                          onClick={closeMenu}
                        >
                          <span className="mobile-link-title">{item.label}</span>
                          <span className="mobile-link-desc">{item.desc}</span>
                        </Link>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="mobile-drawer-logout-btn"
                      onClick={logout}
                    >
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                ) : (
                  <div className="mobile-login-box">
                    <Link
                      to="/register"
                      className="mobile-register-action-btn"
                      onClick={closeMenu}
                    >
                      Đăng ký tài khoản
                    </Link>
                    <Link
                      to="/login"
                      className="mobile-login-action-btn"
                      onClick={closeMenu}
                    >
                      Đăng nhập tài khoản
                    </Link>
                    <p className="mobile-login-hint">
                      Đăng nhập hoặc đăng ký để lưu văn bản, dùng Trợ lý AI và đặt lịch tư vấn.
                    </p>
                  </div>
                )}
              </div>

              {/* Mobile Footer trong Sidebar */}
              <div className="mobile-drawer-footer">
                <span className="font-mono">TƯ VẤN PHÁP LUẬT: 1900 6868</span>
                <small>© 2026 LÂM LUẬT. MỌI QUYỀN ĐƯỢC BẢO LƯU.</small>
              </div>
            </aside>
          </>,
          document.body
        )}
    </>
  );
}
