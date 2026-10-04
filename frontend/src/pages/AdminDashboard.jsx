import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { getNews, createNews, updateNews, deleteNews } from "../features/news/api/newsApi";
import { getUsers, createUser, updateUser, deleteUser } from "../features/user/api/userApi";

const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);
const emptyNews = { title: "", content: "", mediaUrl: "" };
const emptyUser = { username: "", email: "", password: "", firstName: "", lastName: "", phoneNumber: "", role: "lawyer" };
const getUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };

export default function AdminDashboard({ mode = "news" }) {
  const navigate = useNavigate();
  const me = getUser();
  const isAccounts = mode === "accounts";
  const [news, setNews] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyNews);
  const [userForm, setUserForm] = useState(emptyUser);
  const [editing, setEditing] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    const results = await Promise.allSettled([getNews(), getUsers()]);
    if (results[0].status === "fulfilled") setNews(arr(results[0].value));
    if (results[1].status === "fulfilled") setUsers(arr(results[1].value));
  };
  useEffect(() => { load(); }, []);

  const logout = () => { localStorage.removeItem("token"); localStorage.removeItem("user"); navigate("/admin/login", { replace: true }); };
  const resetNews = () => { setForm(emptyNews); setEditing(null); };
  const resetUser = () => { setUserForm(emptyUser); setEditingUser(null); };

  const submitNews = async (e) => {
    e.preventDefault(); setMsg(""); setError("");
    try {
      const payload = { title: form.title, content: form.content, mediaUrl: form.mediaUrl, mediaType: form.mediaUrl ? "image" : null };
      editing ? await updateNews(editing, payload) : await createNews(payload);
      setMsg(editing ? "Đã cập nhật bài báo." : "Đã tạo bài báo."); resetNews(); await load();
    } catch (e) { setError(e.message); }
  };

  const submitUser = async (e) => {
    e.preventDefault(); setMsg(""); setError("");
    try {
      const payload = { ...userForm, role: userForm.role };
      if (editingUser) {
        if (!payload.password) delete payload.password;
        delete payload.username;
        await updateUser(editingUser, payload);
        setMsg("Đã cập nhật tài khoản.");
      } else {
        await createUser(payload);
        setMsg("Đã tạo tài khoản nội bộ.");
      }
      resetUser(); await load();
    } catch (e) { setError(e.message); }
  };

  const editNews = (x) => { setEditing(x.id); setForm({ title: x.title || "", content: x.content || "", mediaUrl: x.mediaUrl || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const editUser = (x) => { setEditingUser(x.id); setUserForm({ username: x.username || "", email: x.email || "", password: "", firstName: x.firstName || "", lastName: x.lastName || "", phoneNumber: x.phoneNumber || "", role: x.role === "admin" ? "admin" : "lawyer" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const removeNews = async (x) => { if (!window.confirm(`Xóa bài báo "${x.title || "này"}"?`)) return; try { await deleteNews(x.id); setMsg("Đã xóa bài báo."); await load(); } catch (e) { setError(e.message); } };
  const removeUser = async (x) => { if (x.id === me?.id) { setError("Không thể xóa tài khoản đang đăng nhập."); return; } if (!window.confirm(`Xóa tài khoản "${x.username || x.email || "này"}"?`)) return; try { await deleteUser(x.id); setMsg("Đã xóa tài khoản."); await load(); } catch (e) { setError(e.message); } };

  return (
    <div className="admin-portal">
      <aside className="admin-sidebar">
        <div className="admin-side-brand"><span className="admin-side-mark"><Icon name="scale" size={23} /></span><span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span></div>
        <div className="admin-side-label">QUẢN LÝ</div>
        {me?.role === "admin" && <Link className="admin-side-link" to="/admin"><Icon name="home" size={17} /> Tổng quan</Link>}
        <Link className={`admin-side-link ${!isAccounts ? "active" : ""}`} to="/admin/news"><Icon name="newspaper" size={17} /> Quản lý bài báo</Link>
        {me?.role === "admin" && <Link className={`admin-side-link ${isAccounts ? "active" : ""}`} to="/admin/accounts"><Icon name="user" size={17} /> Tài khoản</Link>}
        <div className="admin-side-label">TÀI KHOẢN</div>
        <div className="admin-side-user"><Icon name="shield" size={16} /><div><b>{me?.role === "admin" ? "Admin" : "Luật sư"}</b><small>{me?.username}</small></div></div>
        <button className="admin-side-link admin-logout" onClick={logout}><Icon name="logout" size={17} /> Đăng xuất</button>
      </aside>

      <main className="admin-main">
        <div className="admin-topbar">
          <div><span className="eyebrow dark">{isAccounts ? "ACCOUNT MANAGEMENT" : "NEWS MANAGEMENT"}</span><h1>{isAccounts ? "Quản lý tài khoản" : "Quản lý bài báo"}</h1><p>{isAccounts ? "Tạo và quản lý các tài khoản nội bộ của hệ thống." : "Thêm, chỉnh sửa hoặc xóa các bài báo trên cổng thông tin."}</p></div>
          <div className="admin-profile"><Icon name="user" size={18} /> {me?.username}</div>
        </div>
        {(msg || error) && <div className={`alert ${error ? "error" : "success"}`}>{error || msg}</div>}

        {isAccounts ? (
          <div className="admin-management-grid">
            <form className="form-card" onSubmit={submitUser}>
              <span className="eyebrow dark">TÀI KHOẢN NỘI BỘ</span><h2>{editingUser ? "Chỉnh sửa tài khoản" : "Tạo tài khoản mới"}</h2>
              <p className="muted admin-form-note">Chỉ Admin có quyền tạo tài khoản. Có đúng 2 loại: Admin toàn quyền và Luật sư quản lý bài báo.</p>
              <div className="form-grid">
                <label>Tên đăng nhập<input required disabled={Boolean(editingUser)} value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} /></label>
                <label>Số điện thoại<input required value={userForm.phoneNumber} onChange={(e) => setUserForm({ ...userForm, phoneNumber: e.target.value })} /></label>
                <label>Họ<input required value={userForm.firstName} onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })} /></label>
                <label>Tên<input required value={userForm.lastName} onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })} /></label>
              </div>
              <label>Email<input required type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></label>
              <label>{editingUser ? "Mật khẩu mới (để trống nếu không đổi)" : "Mật khẩu"}<input required={!editingUser} type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} /></label>
              <label>Loại tài khoản<select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}><option value="admin">Admin — Toàn quyền</option><option value="lawyer">Luật sư — Quản lý bài báo</option></select></label>
              <div className="admin-role-box"><b>{userForm.role === "admin" ? "Admin" : "Luật sư"}</b><span>{userForm.role === "admin" ? "Có toàn bộ quyền quản trị hệ thống." : "Được thêm, sửa và xóa bài báo; không quản lý tài khoản."}</span></div>
              <div className="form-actions"><button className="btn btn-primary">{editingUser ? "Lưu thay đổi" : "Tạo tài khoản"}</button>{editingUser && <button type="button" className="btn btn-secondary" onClick={resetUser}>Hủy</button>}</div>
            </form>
            <div className="admin-list">
              {users.filter((x) => ["admin", "lawyer"].includes(String(x.role || "").toLowerCase())).map((x, i) => <div className="admin-item" key={x.id || i}><div><b>{x.firstName || ""} {x.lastName || ""} <span className="role-pill">{String(x.role).toLowerCase() === "admin" ? "Admin" : "Luật sư"}</span></b><small>{x.username || "—"} · {x.email || "—"}</small></div><div className="admin-actions"><button className="edit" onClick={() => editUser(x)}>Sửa</button><button onClick={() => removeUser(x)}>Xóa</button></div></div>)}
              {!users.filter((x) => ["admin", "lawyer"].includes(String(x.role || "").toLowerCase())).length && <div className="empty">Chưa có tài khoản nội bộ từ BE.</div>}
            </div>
          </div>
        ) : (
          <div className="admin-management-grid">
            <form className="form-card" onSubmit={submitNews}><span className="eyebrow dark">NỘI DUNG</span><h2>{editing ? "Chỉnh sửa bài báo" : "Thêm bài báo"}</h2>
              <label>Tiêu đề<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <label>Nội dung<textarea required rows="12" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
              <label>Ảnh minh họa (URL)<input value={form.mediaUrl} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} placeholder="https://..." /></label>
              <div className="form-actions"><button className="btn btn-primary">{editing ? "Lưu thay đổi" : "Đăng bài"}</button>{editing && <button type="button" className="btn btn-secondary" onClick={resetNews}>Hủy</button>}</div>
            </form>
            <div className="admin-list">{news.map((x, i) => <div className="admin-item" key={x.id || i}><div><b>{x.title || "Không có tiêu đề"}</b><small>{x.content || "Không có nội dung"}</small></div><div className="admin-actions"><button className="edit" onClick={() => editNews(x)}>Sửa</button><button onClick={() => removeNews(x)}>Xóa</button></div></div>)}{!news.length && <div className="empty">Chưa có bài báo.</div>}</div>
          </div>
        )}
      </main>
    </div>
  );
}
