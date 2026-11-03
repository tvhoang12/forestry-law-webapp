import React from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { signout } from "../features/auth/api/authApi";

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export default function AdminSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const me = getCurrentUser();
  const role = String(me?.role || me?.roleName || me?.userRole || "").toLowerCase();
  const isAdmin = role === "admin";

  const linkClass = ({ isActive }) => `admin-side-link${isActive ? " active" : ""}`;
  const logout = async () => {
    try {
      await signout();
    } catch { }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };

  return (
    <aside className="admin-sidebar admin-sidebar-shared">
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
          <em>{isAdmin ? "Quản trị viên" : "Luật sư biên tập"}</em>
        </div>
      </div>

      <div className="admin-side-label">DANH MỤC QUẢN TRỊ</div>
      {isAdmin && (
        <NavLink end to="/admin" className={linkClass}>
          <span>Tổng quan hệ thống</span>
        </NavLink>
      )}
      <NavLink to="/admin/news" className={linkClass}>
        <span>Quản lý bài báo</span>
      </NavLink>
      <NavLink to="/admin/documents" className={linkClass}>
        <span>Quản lý tài liệu pháp quy</span>
      </NavLink>
      {isAdmin && (
        <NavLink to="/admin/accounts" className={linkClass}>
          <span>Quản lý tài khoản</span>
        </NavLink>
      )}
      {isAdmin && (
        <NavLink to="/admin/api-keys" className={linkClass}>
          <span>Quản lý API Key</span>
        </NavLink>
      )}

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
