import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { signout } from "../../features/auth/api/authApi";

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

const menuItems = [
  { to: "/admin", label: "Tổng quan", end: true, adminOnly: true },
  { to: "/admin/news", label: "Quản lý bài báo" },
  { to: "/admin/accounts", label: "Quản lý tài khoản", adminOnly: true },
  { to: "/admin/documents", label: "Quản lý tài liệu", adminOnly: true },
  { to: "/admin/api-keys", label: "Quản lý API Key", adminOnly: true },
];

export default function AdminSidebar() {
  const navigate = useNavigate();
  const me = getCurrentUser();
  const role = String(me?.role || me?.roleName || me?.userRole || "").toLowerCase();
  const isAdmin = role === "admin";

  const logout = async () => {
    try {
      await signout();
    } catch { }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };

  return (
    <aside className="admin-sidebar">
      <div className="admin-side-brand">
        <span>
          <b>LÂM LUẬT</b>
          <small>HỆ THỐNG QUẢN TRỊ</small>
        </span>
      </div>

      <div className="admin-side-user admin-side-user-top">
        <span className="admin-avatar">
          {(me?.username || "A").slice(0, 2).toUpperCase()}
        </span>
        <div>
          <small>Tài khoản</small>
          <b>{me?.username || me?.email || "Admin"}</b>
          <em>{isAdmin ? "Quản trị viên" : "Luật sư"}</em>
        </div>
      </div>

      <div className="admin-side-label">QUẢN LÝ</div>
      {menuItems
        .filter((item) => !item.adminOnly || isAdmin)
        .map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `admin-side-link${isActive ? " active" : ""}`
            }
          >
            <span>{item.label}</span>
          </NavLink>
        ))}

      <div className="admin-sidebar-spacer" />
      <button
        type="button"
        className="admin-side-link admin-logout"
        onClick={logout}
      >
        <span>Đăng xuất hệ thống →</span>
      </button>
    </aside>
  );
}
