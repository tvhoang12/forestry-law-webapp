import React, { useEffect, useState } from "react";
import {
  getNews,
  createNews,
  updateNews,
  deleteNews,
} from "../features/news/api/newsApi";
import {
  getDocuments,
  createDocument,
  updateDocument,
  deleteDocument,
} from "../features/documents/api/documentsApi";
const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);
const title = (x) => x.title || x.name || x.documentName || "Không có tiêu đề";
const empty = {
  title: "",
  content: "",
  description: "",
  mediaUrl: "",
  fileUrl: "",
  fileType: "pdf",
};
export default function AdminDashboard() {
  const [tab, setTab] = useState("news"),
    [news, setNews] = useState([]),
    [docs, setDocs] = useState([]),
    [form, setForm] = useState(empty),
    [editing, setEditing] = useState(null),
    [msg, setMsg] = useState(""),
    [error, setError] = useState("");
  const load = () =>
    Promise.allSettled([getNews(), getDocuments()]).then(([a, b]) => {
      if (a.status === "fulfilled") setNews(arr(a.value));
      if (b.status === "fulfilled") setDocs(arr(b.value));
    });
  useEffect(load, []);
  const reset = () => {
    setForm(empty);
    setEditing(null);
  };
  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    setError("");
    try {
      if (tab === "news") {
        const p = {
          title: form.title,
          content: form.content,
          mediaUrl: form.mediaUrl,
          mediaType: "image",
        };
        editing ? await updateNews(editing, p) : await createNews(p);
      } else {
        const p = {
          title: form.title,
          description: form.description,
          fileUrl: form.fileUrl,
          fileType: form.fileType,
        };
        editing ? await updateDocument(editing, p) : await createDocument(p);
      }
      setMsg(editing ? "Đã cập nhật dữ liệu." : "Đã tạo dữ liệu.");
      reset();
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const edit = (x) => {
    setEditing(x.id);
    setForm(
      tab === "news"
        ? {
            ...empty,
            title: x.title || "",
            content: x.content || x.description || "",
            mediaUrl: x.mediaUrl || x.imageUrl || "",
          }
        : {
            ...empty,
            title: x.title || "",
            description: x.description || "",
            fileUrl: x.fileUrl || x.url || "",
            fileType: x.fileType || "pdf",
          },
    );
  };
  const remove = async (x) => {
    if (!window.confirm("Bạn có chắc muốn xóa nội dung này?")) return;
    try {
      tab === "news" ? await deleteNews(x.id) : await deleteDocument(x.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const list = tab === "news" ? news : docs;
  return (
    <div className="page">
      <div className="container">
        <div className="admin-head">
          <div>
            <span className="eyebrow dark">QUẢN TRỊ HỆ THỐNG</span>
            <h1>Trung tâm quản trị</h1>
            <p>Quản lý tin tức và văn bản trực tiếp qua API.</p>
          </div>
        </div>
        <div className="admin-tabs">
          <button
            className={tab === "news" ? "selected" : ""}
            onClick={() => {
              setTab("news");
              reset();
            }}
          >
            Tin tức ({news.length})
          </button>
          <button
            className={tab === "docs" ? "selected" : ""}
            onClick={() => {
              setTab("docs");
              reset();
            }}
          >
            Văn bản ({docs.length})
          </button>
        </div>
        {(msg || error) && (
          <div className={`alert ${error ? "error" : "success"}`}>
            {error || msg}
          </div>
        )}
        <div className="admin-grid">
          <form className="form-card" onSubmit={submit}>
            <h2>
              {editing ? "Chỉnh sửa" : "Thêm"}{" "}
              {tab === "news" ? "tin tức" : "văn bản"}
            </h2>
            <label>
              Tiêu đề
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            {tab === "news" ? (
              <>
                <label>
                  Nội dung
                  <textarea
                    required
                    rows="8"
                    value={form.content}
                    onChange={(e) =>
                      setForm({ ...form, content: e.target.value })
                    }
                  />
                </label>
                <label>
                  Ảnh minh họa (URL)
                  <input
                    value={form.mediaUrl}
                    onChange={(e) =>
                      setForm({ ...form, mediaUrl: e.target.value })
                    }
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  Mô tả
                  <textarea
                    required
                    rows="6"
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                  />
                </label>
                <label>
                  URL tài liệu
                  <input
                    value={form.fileUrl}
                    onChange={(e) =>
                      setForm({ ...form, fileUrl: e.target.value })
                    }
                  />
                </label>
                <label>
                  Loại file
                  <input
                    value={form.fileType}
                    onChange={(e) =>
                      setForm({ ...form, fileType: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            <div className="form-actions">
              <button className="btn btn-primary">
                {editing ? "Lưu thay đổi" : "Tạo mới"}
              </button>
              {editing && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={reset}
                >
                  Hủy
                </button>
              )}
            </div>
          </form>
          <div className="admin-list">
            {list.map((x, i) => (
              <div className="admin-item" key={x.id || i}>
                <div>
                  <b>{title(x)}</b>
                  <small>
                    {x.content || x.description || "Không có mô tả"}
                  </small>
                </div>
                <div className="admin-actions">
                  <button className="edit" onClick={() => edit(x)}>
                    Sửa
                  </button>
                  <button onClick={() => remove(x)}>Xóa</button>
                </div>
              </div>
            ))}
            {!list.length && <div className="empty">Chưa có dữ liệu.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
