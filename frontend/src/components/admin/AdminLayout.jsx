import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import ChatIcon from "../../features/chatbot/components/ChatIcon";
import AdminSidebar, { AdminBrand } from "./AdminSidebar";
import "./Admin.css";

export default function AdminLayout({ icon, title, description, actions, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => { setDrawerOpen(false); }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setDrawerOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  return (
    <div className={`lva${drawerOpen ? " is-drawer-open" : ""}`}>
      <div className="lva-mobile-bar">
        <button type="button" className="lva-icon-btn" aria-label="Mở menu quản trị" aria-expanded={drawerOpen}
          aria-controls="lva-sidebar" onClick={() => setDrawerOpen(true)}>
          <ChatIcon name="panel" size={20} />
        </button>
        <AdminBrand />
      </div>
      <button type="button" className="lva-backdrop" aria-label="Đóng menu" tabIndex={-1} onClick={() => setDrawerOpen(false)} />
      <AdminSidebar id="lva-sidebar" />

      <main className="lva-main">
        <div className="lva-container">
          <header className="lva-header">
            <div>
              {icon && <span className="lva-header-icon"><ChatIcon name={icon} size={24} /></span>}
              <h1>{title}</h1>
              {description && <p>{description}</p>}
            </div>
            {actions && <div className="lva-header-actions">{actions}</div>}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}

export function AdminAlert({ tone = "error", children }) {
  if (!children) return null;
  return (
    <div className={`lva-alert lva-alert-${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}
