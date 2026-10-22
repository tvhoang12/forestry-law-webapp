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
