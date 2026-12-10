import React, { useEffect, useState } from "react";
import AdminSidebar from "../components/admin/AdminSidebar";
import TipTapEditor from "../components/TipTapEditor";
import { getNews, createNews, createNewsWithFiles, updateNews, deleteNews, uploadNewsImage } from "../features/news/api/newsApi";
import { getUsers, createUser, updateUser, deleteUser } from "../features/user/api/userApi";
import { useSessionUser } from "../services/session";
import { apiErrorText } from "../utils/apiErrors";

const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);
const emptyNews = { title: "", content: "", mediaUrl: "", thumbnailUrl: "", categoryName: "Chính sách pháp luật" };
const THUMBNAIL_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_NEWS_CATEGORIES = ["Chính sách pháp luật", "Bảo vệ và phát triển rừng", "Hoạt động lâm nghiệp", "Hướng dẫn pháp luật", "Tin tức khác"].map((name) => ({ name, visible: true }));
const emptyUser = { username: "", email: "", password: "", firstName: "", lastName: "", phoneNumber: "", role: "lawyer" };

export default function AdminDashboard({ mode = "news" }) {
  const me = useSessionUser();
  const isAccounts = mode === "accounts";
  const [news, setNews] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyNews);
  const [userForm, setUserForm] = useState(emptyUser);
  const [editing, setEditing] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loadErrors, setLoadErrors] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_NEWS_CATEGORIES);
  const [categoryInput, setCategoryInput] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [imageFiles, setImageFiles] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);
  const [thumbnailBusy, setThumbnailBusy] = useState(false);
  const [thumbnailError, setThumbnailError] = useState("");
  const [thumbnailInputKey, setThumbnailInputKey] = useState(0);

  const load = async () => {
    const results = await Promise.allSettled([getNews(), getUsers()]);
    const errors = [];
    if (results[0].status === "fulfilled") setNews(arr(results[0].value));
    else errors.push(`Không tải được danh sách bài báo: ${apiErrorText(results[0].reason, "Không rõ nguyên nhân.")}`);
    if (results[1].status === "fulfilled") setUsers(arr(results[1].value));
    else errors.push(`Không tải được danh sách tài khoản: ${apiErrorText(results[1].reason, "Không rõ nguyên nhân.")}`);
    setLoadErrors(errors);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const previews = imageFiles.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setImagePreviews(previews);
    return () => previews.forEach((preview) => URL.revokeObjectURL(preview.url));
  }, [imageFiles]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("lamluat_news_categories") || "null");
      const initial = Array.isArray(saved) && saved.length ? saved : DEFAULT_NEWS_CATEGORIES;
      setCategories(initial);
      if (!Array.isArray(saved) || !saved.length) localStorage.setItem("lamluat_news_categories", JSON.stringify(initial));
    } catch {
      setCategories(DEFAULT_NEWS_CATEGORIES);
      localStorage.setItem("lamluat_news_categories", JSON.stringify(DEFAULT_NEWS_CATEGORIES));
    }
  }, []);

  const persistCategories = (next) => {
    setCategories(next);
    localStorage.setItem("lamluat_news_categories", JSON.stringify(next));
  };
  const addCategory = (e) => {
    e.preventDefault();
    const name = categoryInput.trim();
    if (!name) return;
    if (categories.some((c) => c.name.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi"))) {
      setError("Danh mục này đã tồn tại."); return;
    }
    persistCategories([...categories, { name, visible: true }]);
    setCategoryInput(""); setMsg("Đã thêm danh mục trên giao diện hiện tại."); setError("");
  };
  const toggleCategory = (name) => {
    const next = categories.map((c) => c.name === name ? { ...c, visible: c.visible === false } : c);
    persistCategories(next); setMsg("Đã cập nhật trạng thái danh mục."); setError("");
  };

  const resetNews = () => { setForm(emptyNews); setEditing(null); setPdfFile(null); setImageFiles([]); setThumbnailError(""); setThumbnailInputKey((k) => k + 1); };

  const pickThumbnail = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setThumbnailError("");
    if (!file.type.startsWith("image/")) { setThumbnailError("Chỉ chấp nhận file hình ảnh (PNG, JPG, WEBP, GIF)."); setThumbnailInputKey((k) => k + 1); return; }
    if (file.size > THUMBNAIL_MAX_BYTES) { setThumbnailError(`Ảnh “${file.name}” vượt quá dung lượng 10 MB.`); setThumbnailInputKey((k) => k + 1); return; }
    setThumbnailBusy(true);
    try {
      const res = await uploadNewsImage(file);
      const url = res?.url || res?.data?.url;
      if (!url) throw new Error("Không nhận được đường dẫn ảnh từ server.");
      setForm((current) => ({ ...current, thumbnailUrl: url }));
    } catch (err) {
      setThumbnailError(`Không tải được ảnh thumbnail: ${apiErrorText(err, err?.message || "Không rõ nguyên nhân.")}`);
    } finally {
      setThumbnailBusy(false);
      setThumbnailInputKey((k) => k + 1);
    }
  };
  const removeThumbnail = () => { setForm((current) => ({ ...current, thumbnailUrl: "" })); setThumbnailError(""); };
  const resetUser = () => { setUserForm(emptyUser); setEditingUser(null); };

  const submitNews = async (e) => {
    e.preventDefault(); setMsg(""); setError("");
    try {
      if (thumbnailBusy) { setError("Ảnh thumbnail đang được tải lên, vui lòng đợi trong giây lát."); return; }
      const payload = { title: form.title, content: form.content, mediaUrl: form.mediaUrl, mediaType: form.mediaUrl ? "image" : null, thumbnailUrl: form.thumbnailUrl || "", categoryName: form.categoryName };
      if ((pdfFile || imageFiles.length) && editing) {
        setError("Để tránh mất file đính kèm hiện có, hãy tạo bài báo mới khi cần tải PDF/ảnh lên. Cập nhật file của bài đã đăng cần API cập nhật file từ backend.");
        return;
      }
      if (pdfFile || imageFiles.length) {
        setPdfBusy(true);
        await createNewsWithFiles({ ...payload, pdfFileName: pdfFile?.name || "" }, { pdfFile, imageFiles });
      } else {
        editing ? await updateNews(editing, payload) : await createNews(payload);
      }
      setMsg(editing ? "Đã cập nhật bài báo." : "Đã tạo bài báo."); resetNews(); await load();
    } catch (e) { setError((pdfFile || imageFiles.length) ? `Không tải được bài báo kèm file. Backend cần hỗ trợ POST /api/news dạng multipart/form-data (trường “pdf” và các trường “images”). Chi tiết: ${e.message}` : e.message); } finally { setPdfBusy(false); }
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

  const editNews = (x) => { setEditing(x.id); setForm({ title: x.title || "", content: x.content || "", mediaUrl: x.mediaUrl || "", thumbnailUrl: x.thumbnailUrl || "", categoryName: x.categoryName || x.category?.name || x.category || "Chính sách pháp luật" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const editUser = (x) => { setEditingUser(x.id); setUserForm({ username: x.username || "", email: x.email || "", password: "", firstName: x.firstName || "", lastName: x.lastName || "", phoneNumber: x.phoneNumber || "", role: x.role === "admin" ? "admin" : "lawyer" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const removeNews = async (x) => { if (!window.confirm(`Xóa bài báo "${x.title || "này"}"?`)) return; try { await deleteNews(x.id); setMsg("Đã xóa bài báo."); await load(); } catch (e) { setError(e.message); } };
  const removeUser = async (x) => { if (x.id === me?.id) { setError("Không thể xóa tài khoản đang đăng nhập."); return; } if (!window.confirm(`Xóa tài khoản "${x.username || x.email || "này"}"?`)) return; try { await deleteUser(x.id); setMsg("Đã xóa tài khoản."); await load(); } catch (e) { setError(e.message); } };

  return (
    <div className="admin-portal">
      <AdminSidebar />

      <main className="admin-main">
        <div className="admin-topbar">
          <div><span className="eyebrow dark">{isAccounts ? "ACCOUNT MANAGEMENT" : "NEWS MANAGEMENT"}</span><h1>{isAccounts ? "Quản lý tài khoản" : "Quản lý bài báo"}</h1><p>{isAccounts ? "Tạo và quản lý các tài khoản nội bộ của hệ thống." : "Thêm, chỉnh sửa hoặc xóa các bài báo trên cổng thông tin."}</p></div>
          <div className="admin-profile">{me?.username}</div>
        </div>
        {loadErrors.map((text) => <div key={text} className="alert error">{text}</div>)}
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
          <div className="admin-news-management-grid">
            <form className="form-card admin-news-editor-card" onSubmit={submitNews}><span className="eyebrow dark">NỘI DUNG</span><h2>{editing ? "Chỉnh sửa bài báo" : "Thêm bài báo"}</h2>
              <label>Tiêu đề<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <div className="admin-editor-field">
                <label>Nội dung bài báo</label>
                <TipTapEditor value={form.content} onChange={(content) => setForm((current) => ({ ...current, content }))} disabled={pdfBusy} />
                <input className="rte-required-proxy" aria-hidden="true" tabIndex={-1} value={(form.content.replace(/<[^>]*>/g, "").trim() || form.content.includes("<img")) ? "ok" : ""} required onChange={() => {}} />
              </div>
              <div className="admin-pdf-upload admin-thumbnail-upload">
                <label htmlFor="news-thumbnail-input">Ảnh thumbnail</label>
                <small className="muted">Ảnh hiển thị ở thẻ tin tức và bài tiêu điểm trên trang Tin tức. Để trống thì trang dùng ảnh đầu tiên trong bài.</small>
                {form.thumbnailUrl ? (
                  <div className="admin-thumbnail-preview">
                    <img src={form.thumbnailUrl} alt="Ảnh thumbnail bài báo" />
                    <div className="admin-thumbnail-actions">
                      <label className="btn btn-secondary" htmlFor="news-thumbnail-input">{thumbnailBusy ? "Đang tải ảnh..." : "Đổi ảnh"}</label>
                      <button type="button" className="btn btn-secondary" onClick={removeThumbnail} disabled={thumbnailBusy}>Gỡ ảnh</button>
                    </div>
                  </div>
                ) : thumbnailBusy ? <div className="admin-pdf-selected"><div><b>Đang tải ảnh thumbnail lên...</b></div></div> : null}
                <input key={thumbnailInputKey} id="news-thumbnail-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pickThumbnail} disabled={thumbnailBusy || pdfBusy} className={form.thumbnailUrl ? "admin-thumbnail-input-hidden" : undefined} />
                {thumbnailError && <div className="alert error">{thumbnailError}</div>}
              </div>
              <label>Danh mục<select value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value })}>{categories.filter((c) => c.visible !== false).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
              <div className="form-actions"><button className="btn btn-primary" disabled={pdfBusy || thumbnailBusy}>{pdfBusy ? "Đang tải file..." : editing ? "Lưu thay đổi" : (pdfFile || imageFiles.length) ? "Đăng bài kèm file" : "Đăng bài"}</button>{editing && <button type="button" className="btn btn-secondary" onClick={resetNews}>Hủy</button>}</div>
            </form>
          </div>
          <section className="admin-news-list-section">
            <div className="admin-news-list-heading"><div><span className="eyebrow dark">DANH SÁCH NỘI DUNG</span><h2>Bài báo đã thêm <span>{news.length}</span></h2><p>Các bài báo hiện có được hiển thị bên dưới khu vực soạn thảo.</p></div>{editing && <button type="button" className="btn btn-secondary" onClick={resetNews}>Thoát chỉnh sửa</button>}</div>
            <div className="admin-list">{news.map((x, i) => <div className="admin-item" key={x.id || i}><div><b>{x.title || "Không có tiêu đề"}</b><small>{x.categoryName || x.category?.name || x.category || "Chưa phân loại"} · {String(x.content || "Không có nội dung").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220)}</small></div><div className="admin-actions"><button className="edit" onClick={() => editNews(x)}>Sửa</button><button type="button" onClick={() => removeNews(x)}>Xóa</button></div></div>)}{!news.length && <div className="empty">Chưa có bài báo.</div>}</div>
          </section>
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
}
