import React, { useEffect, useState } from "react";
import { getUser, updateUser } from "../../user/api/userApi";
import Icon from "../../../components/Icon";
import "./UserInfo.css";

const readUser = () => {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
};

export default function UserInfo() {
  const [user, setUser] = useState(readUser);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phoneNumber: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user?.id) return;
    getUser(user.id).then((response) => {
      const profile = response?.data || response?.user || response;
      setUser(profile);
      setForm({
        firstName: profile.firstName || "",
        lastName: profile.lastName || "",
        email: profile.email || "",
        phoneNumber: profile.phoneNumber || "",
      });
      localStorage.setItem("user", JSON.stringify(profile));
    }).catch(() => {
      setForm({
        firstName: user.firstName || "",
        lastName: user.lastName || "",
        email: user.email || "",
        phoneNumber: user.phoneNumber || "",
      });
    });
  }, []);

  const change = (event) => setForm((old) => ({ ...old, [event.target.name]: event.target.value }));

  const save = async (event) => {
    event.preventDefault();
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await updateUser(user.id, form);
      const updated = response?.user || response?.data || response;
      const next = { ...user, ...form, ...updated };
      setUser(next);
      localStorage.setItem("user", JSON.stringify(next));
      setMessage("Thông tin cá nhân đã được cập nhật.");
    } catch (e) {
      setError(e.message || "Không thể cập nhật thông tin. Vui lòng thử lại.");
    } finally { setBusy(false); }
  };

  if (!user) return <div className="page"><div className="container"><div className="empty">Vui lòng đăng nhập để xem thông tin cá nhân.</div></div></div>;

  const displayName = [form.firstName, form.lastName].filter(Boolean).join(" ") || user.username || "Người dùng";
  const initials = displayName.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toUpperCase();

  return (
    <div className="page user-info-page">
      <div className="container">
        <div className="user-info-hero">
          <span className="eyebrow dark">TÀI KHOẢN CỦA TÔI</span>
          <h1>Thông tin cá nhân</h1>
          <p>Quản lý những thông tin cơ bản của bạn trên cổng thông tin Lâm Luật.</p>
        </div>
        <div className="user-info-card">
          <div className="user-info-profile">
            <div className="user-info-avatar">{initials || <Icon name="user" size={30} />}</div>
            <div className="user-info-identity">
              <h2>{displayName}</h2>
              <p><Icon name="user" size={15} /> @{user.username || "user"}</p>
            </div>
            <span className="user-info-badge"><Icon name="shield" size={14} /> Tài khoản</span>
          </div>
          <form onSubmit={save} className="user-info-form">
            <div className="user-info-section-title"><Icon name="user" size={18} /><div><h3>Thông tin cơ bản</h3><p>Cập nhật thông tin liên hệ của bạn.</p></div></div>
            {message && <div className="alert success">{message}</div>}
            {error && <div className="alert error">{error}</div>}
            <div className="user-info-fields">
              <label>Họ<input name="firstName" value={form.firstName} onChange={change} placeholder="Nhập họ" /></label>
              <label>Tên<input name="lastName" value={form.lastName} onChange={change} placeholder="Nhập tên" /></label>
              <label>Email<input name="email" type="email" value={form.email} onChange={change} placeholder="email@example.com" /></label>
              <label>Số điện thoại<input name="phoneNumber" type="tel" value={form.phoneNumber} onChange={change} placeholder="Nhập số điện thoại" /></label>
            </div>
            <div className="user-info-readonly"><span>Tên đăng nhập</span><b>{user.username || "—"}</b><small>Tên đăng nhập không thể thay đổi tại đây.</small></div>
            <div className="user-info-actions"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Đang lưu…" : <><Icon name="check" size={17} /> Lưu thay đổi</>}</button></div>
          </form>
        </div>
      </div>
    </div>
  );
}
