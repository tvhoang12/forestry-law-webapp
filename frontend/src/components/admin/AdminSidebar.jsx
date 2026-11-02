import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Icon from "../Icon";
import { signout } from "../../features/auth/api/authApi";

function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); }
  catch { return null; }
}

const menuItems = [
  { to: "/admin", label: "Tổng quan", icon: "home", end: true, adminOnly: true },
  { to: "/admin/news", label: "Quản lý bài báo", icon: "newspaper" },
  { to: "/admin/accounts", label: "Quản lý tài khoản", icon: "user", adminOnly: true },
  { to: "/admin/documents", label: "Quản lý tài liệu", icon: "document", adminOnly: true },
  { to: "/admin/api-keys", label: "Quản lý API Key", icon: "key", adminOnly: true },
];

export default function AdminSidebar() {
  const navigate = useNavigate();
  const me = getCurrentUser();
  const role = String(me?.role || me?.roleName || me?.userRole || "").toLowerCase();
  const isAdmin = role === "admin";

  const logout = async () => {
    try { await signout(); } catch { /* Clear local session even if signout API is unavailable. */ }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };

  return (
    <aside className="admin-sidebar">
      <div className="admin-side-brand">
        <span className="admin-side-mark"><Icon name="scale" size={25} /></span>
        <span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span>
      </div>

      <div className="admin-side-user admin-side-user-top">
        <span className="admin-avatar"><Icon name="user" size={21} /></span>
        <div><small>Xin chào,</small><b>{me?.username || me?.email || "Admin"}</b><em>{isAdmin ? "Quản trị viên" : "Luật sư"}</em></div>
      </div>

      <div className="admin-side-label">QUẢN LÝ</div>
      {menuItems.filter((item) => !item.adminOnly || isAdmin).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `admin-side-link${isActive ? " active" : ""}`}
        >
          <Icon name={item.icon} size={18} />
          <span>{item.label}</span>
          <Icon name="chevron" size={14} />
        </NavLink>
      ))}

      <div className="admin-sidebar-spacer" />
      <button type="button" className="admin-side-link admin-logout" onClick={logout}>
        <Icon name="logout" size={19} /><span>Đăng xuất</span>
      </button>
    </aside>
  );
}
