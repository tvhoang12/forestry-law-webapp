import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { createDocument, deleteDocument, getDocuments, updateDocument } from "../features/documents/api/documentsApi";
import { signout } from "../features/auth/api/authApi";

const emptyDocument = { title: "", description: "", fileUrl: "", fileType: "pdf" };
const list = (response) => (Array.isArray(response) ? response : response?.data || response?.items || []);

function getUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
}

export default function AdminDocuments() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [form, setForm] = useState(emptyDocument);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const me = getUser();

  const load = async () => {
    try { setDocuments(list(await getDocuments())); } catch (requestError) { setError(requestError.message); }
  };
  useEffect(() => { load(); }, []);

  const reset = () => { setForm(emptyDocument); setEditing(null); };
  const logout = async () => {
    try { await signout(); } catch {}
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };
  const submit = async (event) => {
    event.preventDefault(); setMessage(""); setError("");
    try {
      editing ? await updateDocument(editing, form) : await createDocument(form);
      setMessage(editing ? "Đã cập nhật văn bản." : "Đã tạo văn bản."); reset(); await load();
    } catch (requestError) { setError(requestError.message); }
  };
  const edit = (document) => {
    setEditing(document.id);
    setForm({ title: document.title || "", description: document.description || "", fileUrl: document.fileUrl || "", fileType: document.fileType || "pdf" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const remove = async (document) => {
    if (!window.confirm(`Xóa văn bản "${document.title || "này"}"?`)) return;
    try { await deleteDocument(document.id); setMessage("Đã xóa văn bản."); await load(); } catch (requestError) { setError(requestError.message); }
  };

  return <div className="admin-portal">
    <aside className="admin-sidebar">
      <div className="admin-side-brand"><span className="admin-side-mark"><Icon name="scale" size={23} /></span><span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span></div>
      <div className="admin-side-label">QUẢN LÝ</div>
      <Link className="admin-side-link" to="/admin"><Icon name="home" size={17} /> Tổng quan</Link>
      <Link className="admin-side-link" to="/admin/news"><Icon name="newspaper" size={17} /> Quản lý bài báo</Link>
      <Link className="admin-side-link active" to="/admin/documents"><Icon name="document" size={17} /> Văn bản pháp luật</Link>
      <Link className="admin-side-link" to="/admin/reviews"><Icon name="spark" size={17} /> Xét duyệt đề xuất</Link>
      <div className="admin-side-label">TÀI KHOẢN</div>
      <div className="admin-side-user"><Icon name="shield" size={16} /><div><b>Admin</b><small>{me?.username}</small></div></div>
      <button className="admin-side-link admin-logout" onClick={logout}><Icon name="logout" size={17} /> Đăng xuất</button>
    </aside>
    <main className="admin-main">
      <div className="admin-topbar"><div><span className="eyebrow dark">LEGAL DOCUMENTS</span><h1>Quản lý văn bản</h1><p>Thêm, chỉnh sửa hoặc xóa tài liệu pháp luật trong kho dữ liệu.</p></div><div className="admin-profile"><Icon name="user" size={18} /> {me?.username}</div></div>
      {(message || error) && <div className={`alert ${error ? "error" : "success"}`}>{error || message}</div>}
      <div className="admin-management-grid">
        <form className="form-card" onSubmit={submit}><span className="eyebrow dark">NỘI DUNG</span><h2>{editing ? "Chỉnh sửa văn bản" : "Thêm văn bản"}</h2>
          <label>Tên văn bản<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Mô tả<textarea required rows="10" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label>URL tệp<input type="url" value={form.fileUrl} onChange={(event) => setForm({ ...form, fileUrl: event.target.value })} placeholder="https://..." /></label>
          <label>Loại tệp<input value={form.fileType} onChange={(event) => setForm({ ...form, fileType: event.target.value })} /></label>
          <div className="form-actions"><button className="btn btn-primary">{editing ? "Lưu thay đổi" : "Thêm văn bản"}</button>{editing && <button type="button" className="btn btn-secondary" onClick={reset}>Hủy</button>}</div>
        </form>
        <div className="admin-list">{documents.map((document, index) => <div className="admin-item" key={document.id || index}><div><b>{document.title || "Không có tiêu đề"}</b><small>{document.description || "Không có mô tả"}</small></div><div className="admin-actions"><button className="edit" onClick={() => edit(document)}>Sửa</button><button onClick={() => remove(document)}>Xóa</button></div></div>)}{!documents.length && <div className="empty">Chưa có văn bản.</div>}</div>
      </div>
    </main>
  </div>;
}
