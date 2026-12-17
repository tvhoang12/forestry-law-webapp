import React, { useEffect, useState } from "react";
import AdminLayout, { AdminAlert } from "../components/admin/AdminLayout";
import { createDocument, deleteDocument, getDocuments, unwrapDocuments, updateDocument } from "../features/documents/api/documentsApi";

const emptyDocument = { title: "", description: "", fileUrl: "", fileType: "pdf" };

export default function AdminDocuments() {
  const [documents, setDocuments] = useState([]);
  const [form, setForm] = useState(emptyDocument);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    try { setDocuments(unwrapDocuments(await getDocuments())); } catch (requestError) { setError(requestError.message); }
  };
  useEffect(() => { load(); }, []);

  const reset = () => { setForm(emptyDocument); setEditing(null); };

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

  return (
    <AdminLayout icon="file" title="Tài liệu" description="Thêm, chỉnh sửa hoặc xóa tài liệu pháp luật trong kho dữ liệu.">
      <AdminAlert tone={error ? "error" : "success"}>{error || message}</AdminAlert>
      <div className="lva-split">
        <form className="lva-card lva-form" onSubmit={submit}>
          <div className="lva-card-head"><div><h2>{editing ? "Chỉnh sửa văn bản" : "Thêm văn bản"}</h2></div></div>
          <label className="lva-field">Tên văn bản<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label className="lva-field">Mô tả<textarea required rows="8" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <div className="lva-form-grid lva-form-grid-wide">
            <label className="lva-field">URL tệp<input type="url" value={form.fileUrl} onChange={(event) => setForm({ ...form, fileUrl: event.target.value })} placeholder="https://…" /></label>
            <label className="lva-field">Loại tệp<input value={form.fileType} onChange={(event) => setForm({ ...form, fileType: event.target.value })} /></label>
          </div>
          <div className="lva-actions">
            <button className="lva-btn">{editing ? "Lưu thay đổi" : "Thêm văn bản"}</button>
            {editing && <button type="button" className="lva-btn lva-btn-secondary" onClick={reset}>Hủy</button>}
          </div>
        </form>

        <section className="lva-card">
          <div className="lva-card-head"><div><h2>Văn bản trong kho<span className="lva-count">{documents.length}</span></h2></div></div>
          {documents.length ? (
            <ul className="lva-list">
              {documents.map((document, index) => (
                <li className={`lva-row${editing === document.id ? " is-editing" : ""}`} key={document.id || index}>
                  <div className="lva-row-main">
                    <div className="lva-row-title">{document.title || "Không có tiêu đề"}{document.fileType && <span className="lva-badge">{String(document.fileType).toUpperCase()}</span>}</div>
                    <div className="lva-row-meta">{document.description || "Không có mô tả"}</div>
                  </div>
                  <div className="lva-row-actions">
                    {document.fileUrl && <a className="lva-btn lva-btn-secondary lva-btn-sm" href={document.fileUrl} target="_blank" rel="noopener noreferrer">Mở tệp</a>}
                    <button type="button" className="lva-btn lva-btn-secondary lva-btn-sm" onClick={() => edit(document)}>Sửa</button>
                    <button type="button" className="lva-btn lva-btn-soft lva-btn-sm" onClick={() => remove(document)}>Xóa</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <div className="lva-empty"><b>Chưa có văn bản</b><span>Văn bản bạn thêm sẽ hiện ở đây.</span></div>}
        </section>
      </div>
    </AdminLayout>
  );
}
