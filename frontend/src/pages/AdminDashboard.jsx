import { signout } from "../features/auth/api/authApi";
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { createNews, deleteNews, getNews, updateNews } from "../features/news/api/newsApi";

const emptyNews = { title: "", content: "", mediaUrl: "", mediaType: "image", categoryName: "Chính sách pháp luật" };
const list = (response) => (Array.isArray(response) ? response : response?.data || response?.items || []);
const getUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [news, setNews] = useState([]);
  const [form, setForm] = useState(emptyNews);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const me = getUser();

  const load = async () => {
    try { setNews(list(await getNews())); } catch (requestError) { setError(requestError.message); }
  };
  useEffect(() => { load(); }, []);

  const logout = async () => {
    try { await fetch(`${import.meta.env.VITE_API_BASE_URL || "/api"}/user/logout`, { method: "POST", credentials: "include" }); } catch {}
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };
  const reset = () => { setForm(emptyNews); setEditing(null); };
  const submit = async (event) => {
    event.preventDefault(); setMessage(""); setError("");
    try {
      editing ? await updateNews(editing, form) : await createNews(form);
      setMessage(editing ? "Đã cập nhật bài báo." : "Đã tạo bài báo."); reset(); await load();
    } catch (requestError) { setError(requestError.message); }
  };
  const edit = (article) => {
    setEditing(article.id);
    setForm({ title: article.title || "", content: article.content || "", mediaUrl: article.mediaUrl || "", mediaType: article.mediaType || "image", categoryName: article.categoryName || "Chính sách pháp luật" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const remove = async (article) => {
    if (!window.confirm(`Xóa bài báo "${article.title || "này"}"?`)) return;
    try { await deleteNews(article.id); setMessage("Đã xóa bài báo."); await load(); } catch (requestError) { setError(requestError.message); }
  };

  const logout = async () => { try { await signout(); } catch {} localStorage.removeItem("token"); localStorage.removeItem("user"); navigate("/admin/login", { replace: true }); };
  const resetNews = () => { setForm(emptyNews); setEditing(null); };
  const resetUser = () => { setUserForm(emptyUser); setEditingUser(null); };

  const submitNews = async (e) => {
    e.preventDefault(); setMsg(""); setError("");
    try {
      const payload = { title: form.title, content: form.content, mediaUrl: form.mediaUrl, mediaType: form.mediaUrl ? "image" : null, categoryName: form.categoryName };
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

  const editNews = (x) => { setEditing(x.id); setForm({ title: x.title || "", content: x.content || "", mediaUrl: x.mediaUrl || "", categoryName: x.categoryName || x.category?.name || x.category || "Chính sách pháp luật" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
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
        {me?.role === "admin" && <Link className="admin-side-link" to="/admin/api-keys"><Icon name="key" size={17} /> Quản lý API key</Link>}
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
          <>
          <div className="admin-management-grid">
            <form className="form-card" onSubmit={submitNews}><span className="eyebrow dark">NỘI DUNG</span><h2>{editing ? "Chỉnh sửa bài báo" : "Thêm bài báo"}</h2>
              <label>Tiêu đề<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <label>Nội dung<textarea required rows="12" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
              <label>Danh mục<select value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value })}>{categories.filter((c) => c.visible !== false).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
              <label>Ảnh minh họa (URL)<input value={form.mediaUrl} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} placeholder="https://..." /></label>
              <div className="form-actions"><button className="btn btn-primary">{editing ? "Lưu thay đổi" : "Đăng bài"}</button>{editing && <button type="button" className="btn btn-secondary" onClick={resetNews}>Hủy</button>}</div>
            </form>
            <div className="admin-list">{news.map((x, i) => <div className="admin-item" key={x.id || i}><div><b>{x.title || "Không có tiêu đề"}</b><small>{x.categoryName || x.category?.name || x.category || "Chưa phân loại"} · {x.content || "Không có nội dung"}</small></div><div className="admin-actions"><button className="edit" onClick={() => editNews(x)}>Sửa</button><button onClick={() => removeNews(x)}>Xóa</button></div></div>)}{!news.length && <div className="empty">Chưa có bài báo.</div>}</div>
          </div>
          <section className="admin-category-manager">
            <div><span className="eyebrow dark">PHÂN LOẠI NỘI DUNG</span><h2>Danh mục tin tức</h2><p>Danh mục được lưu trong trình duyệt hiện tại. Khi có API quản lý danh mục, cần chuyển phần lưu trữ này sang backend để đồng bộ cho mọi người dùng.</p></div>
            {me?.role === "admin" && <form className="admin-category-add" onSubmit={addCategory}><input value={categoryInput} onChange={(e) => setCategoryInput(e.target.value)} placeholder="Tên danh mục mới" aria-label="Tên danh mục mới" required/><button className="btn btn-primary">Thêm danh mục</button></form>}
            <div className="admin-category-list">{categories.map((c) => <div className="admin-category-item" key={c.name}><span>{c.name}</span><small>{c.visible === false ? "Đang ẩn" : "Đang sử dụng"}</small>{me?.role === "admin" && <button type="button" className="btn btn-secondary" onClick={() => toggleCategory(c.name)}>{c.visible === false ? "Hiện lại" : "Ẩn danh mục"}</button>}</div>)}</div>
          </section>
          </>
        )}
      </main>
    </div>
  );
  return <div className="admin-portal">
    <aside className="admin-sidebar">
      <div className="admin-side-brand"><span className="admin-side-mark"><Icon name="scale" size={23} /></span><span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span></div>
      <div className="admin-side-label">QUẢN LÝ</div>
      <Link className="admin-side-link" to="/admin"><Icon name="home" size={17} /> Tổng quan</Link>
      <Link className="admin-side-link active" to="/admin/news"><Icon name="newspaper" size={17} /> Quản lý bài báo</Link>
      <Link className="admin-side-link" to="/admin/documents"><Icon name="document" size={17} /> Văn bản pháp luật</Link>
      <div className="admin-side-label">TÀI KHOẢN</div>
      <div className="admin-side-user"><Icon name="shield" size={16} /><div><b>Admin</b><small>{me?.username}</small></div></div>
      <button className="admin-side-link admin-logout" onClick={logout}><Icon name="logout" size={17} /> Đăng xuất</button>
    </aside>
    <main className="admin-main">
      <div className="admin-topbar"><div><span className="eyebrow dark">NEWS MANAGEMENT</span><h1>Quản lý bài báo</h1><p>Thêm, chỉnh sửa hoặc xóa các bài báo trên cổng thông tin.</p></div><div className="admin-profile"><Icon name="user" size={18} /> {me?.username}</div></div>
      {(message || error) && <div className={`alert ${error ? "error" : "success"}`}>{error || message}</div>}
      <div className="admin-management-grid">
        <form className="form-card" onSubmit={submit}><span className="eyebrow dark">NỘI DUNG</span><h2>{editing ? "Chỉnh sửa bài báo" : "Thêm bài báo"}</h2>
          <label>Tiêu đề<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Nội dung<textarea required rows="12" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} /></label>
          <label>Danh mục<input value={form.categoryName} onChange={(event) => setForm({ ...form, categoryName: event.target.value })} /></label>
          <label>Ảnh minh họa (URL)<input type="url" value={form.mediaUrl} onChange={(event) => setForm({ ...form, mediaUrl: event.target.value })} placeholder="https://..." /></label>
          <div className="form-actions"><button className="btn btn-primary">{editing ? "Lưu thay đổi" : "Đăng bài"}</button>{editing && <button type="button" className="btn btn-secondary" onClick={reset}>Hủy</button>}</div>
        </form>
        <div className="admin-list">{news.map((article, index) => <div className="admin-item" key={article.id || index}><div><b>{article.title || "Không có tiêu đề"}</b><small>{article.categoryName || "Chưa phân loại"} · {article.content || "Không có nội dung"}</small></div><div className="admin-actions"><button className="edit" onClick={() => edit(article)}>Sửa</button><button onClick={() => remove(article)}>Xóa</button></div></div>)}{!news.length && <div className="empty">Chưa có bài báo.</div>}</div>
      </div>
    </main>
  </div>;
}
