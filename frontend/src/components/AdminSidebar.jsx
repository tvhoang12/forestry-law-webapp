import React from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { signout } from "../features/auth/api/authApi";

function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); }
  catch { return null; }
}

export default function AdminSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const me = getCurrentUser();
  const role = String(me?.role || me?.roleName || me?.userRole || "").toLowerCase();
  const isAdmin = role === "admin";

  const linkClass = ({ isActive }) => `admin-side-link${isActive ? " active" : ""}`;
  const logout = async () => {
    try { await signout(); } catch { /* Clear local session if API is unavailable. */ }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };

  return (
    <aside className="admin-sidebar admin-sidebar-shared">
      <div className="admin-side-brand">
        <span className="admin-side-mark"><Icon name="scale" size={25} /></span>
        <span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span>
      </div>

      <div className="admin-side-user admin-side-user-top">
        <span className="admin-avatar"><Icon name="user" size={21} /></span>
        <div><small>Xin chào,</small><b>{me?.username || me?.email || "Admin"}</b><em>{isAdmin ? "Quản trị viên" : "Luật sư"}</em></div>
      </div>

      <div className="admin-side-label">QUẢN LÝ</div>
      {isAdmin && <NavLink end to="/admin" className={linkClass}><Icon name="home" size={18} /><span>Tổng quan</span></NavLink>}
      <NavLink to="/admin/news" className={linkClass}><Icon name="newspaper" size={18} /><span>Quản lý bài báo</span></NavLink>
      <NavLink to="/admin/documents" className={linkClass}><Icon name="document" size={18} /><span>Quản lý tài liệu</span></NavLink>
      {isAdmin && <NavLink to="/admin/accounts" className={linkClass}><Icon name="user" size={18} /><span>Tài khoản</span></NavLink>}
      {isAdmin && <NavLink to="/admin/api-keys" className={linkClass}><Icon name="key" size={18} /><span>Quản lý API key</span></NavLink>}

      <div className="admin-sidebar-spacer" />
      <button type="button" className="admin-side-link admin-logout" onClick={logout}>
        <Icon name="logout" size={19} /><span>Đăng xuất</span>
      </button>
    </aside>
  );
}
