import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import ChatIcon from "../../features/chatbot/components/ChatIcon";
import { workspaceLogo, workspaceName } from "../../features/chatbot/workspaceBrand";
import { getUserRole, logout as endSession, useSessionUser } from "../../services/session";

const menuItems = [
  { to: "/admin", label: "Tổng quan", icon: "layers", end: true, adminOnly: true },
  { to: "/admin/news", label: "Bài báo", icon: "news" },
  { to: "/admin/accounts", label: "Tài khoản nội bộ", icon: "user", adminOnly: true },
  { to: "/admin/documents", label: "Tài liệu", icon: "file", adminOnly: true },
  { to: "/admin/orders", label: "Đơn hàng", icon: "card", adminOnly: true },
];

export function AdminBrand({ to = "/admin" }) {
  return (
    <Link className="lva-brand" to={to}>
      <span className="lva-brand-mark"><img src={workspaceLogo} width="34" height="34" alt="" /></span>
      <span className="lva-brand-text"><strong>{workspaceName}</strong><span>Quản trị hệ thống</span></span>
    </Link>
  );
}

export default function AdminSidebar({ id }) {
  const navigate = useNavigate();
  const me = useSessionUser();
  const isAdmin = getUserRole(me) === "admin";
  const name = me?.username || me?.email || "Admin";

  const logout = async () => {
    try {
      await endSession();
    } catch (error) {
      window.alert(`Đăng xuất không thành công: ${error.message}`);
      return;
    }
    navigate("/admin/login", { replace: true });
  };

  return (
    <aside className="lva-sidebar" id={id}>
      <AdminBrand to={isAdmin ? "/admin" : "/admin/news"} />

      <div className="lva-nav-label">Quản lý</div>
      <nav className="lva-nav" aria-label="Quản trị">
        {menuItems
          .filter((item) => !item.adminOnly || isAdmin)
          .map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}
              className={({ isActive }) => `lva-nav-link${isActive ? " active" : ""}`}>
              <ChatIcon name={item.icon} size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
      </nav>

      <div className="lva-sidebar-spacer" />

      <div className="lva-sidebar-footer">
        <Link className="lva-nav-link" to="/chatbot">
          <ChatIcon name="message" size={20} />
          <span>Mở trang tra cứu</span>
        </Link>
        <div className="lva-account">
          <span className="lva-avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
          <div>
            <strong>{name}</strong>
            <small>{isAdmin ? "Quản trị viên" : "Luật sư"}</small>
          </div>
        </div>
        <button type="button" className="lva-nav-link lva-logout" onClick={logout}>
          <ChatIcon name="arrowLeft" size={20} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}
