import React, { useEffect, useState } from "react";
import AdminLayout, { AdminAlert } from "../components/admin/AdminLayout";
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
    const results = await Promise.allSettled([getNews({ limit: 100 }), getUsers()]);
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

  const internalUsers = users.filter((x) => ["admin", "lawyer"].includes(String(x.role || "").toLowerCase()));
  const plainText = (html) => String(html || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const categoryOf = (x) => x.categoryName || x.category?.name || x.category || "Chưa phân loại";
  const alerts = (
    <>
      {loadErrors.map((text) => <AdminAlert key={text}>{text}</AdminAlert>)}
      <AdminAlert tone={error ? "error" : "success"}>{error || msg}</AdminAlert>
    </>
  );

  if (isAccounts) {
    return (
      <AdminLayout icon="user" title="Tài khoản nội bộ" description="Tạo và quản lý tài khoản Admin và Luật sư của hệ thống.">
        {alerts}
        <div className="lva-split">
          <form className="lva-card lva-form" onSubmit={submitUser}>
            <div className="lva-card-head">
              <div><h2>{editingUser ? "Chỉnh sửa tài khoản" : "Tạo tài khoản mới"}</h2><p>Chỉ Admin được tạo tài khoản nội bộ.</p></div>
            </div>
            <div className="lva-form-grid">
              <label className="lva-field">Tên đăng nhập<input required disabled={Boolean(editingUser)} value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} /></label>
              <label className="lva-field">Số điện thoại<input required value={userForm.phoneNumber} onChange={(e) => setUserForm({ ...userForm, phoneNumber: e.target.value })} /></label>
              <label className="lva-field">Họ<input required value={userForm.firstName} onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })} /></label>
              <label className="lva-field">Tên<input required value={userForm.lastName} onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })} /></label>
            </div>
            <label className="lva-field">Email<input required type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} /></label>
            <label className="lva-field">{editingUser ? "Mật khẩu mới" : "Mật khẩu"}{editingUser && <small>Để trống nếu không đổi.</small>}<input required={!editingUser} type="password" autoComplete="new-password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} /></label>
            <label className="lva-field">Loại tài khoản<select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}><option value="admin">Admin — Toàn quyền</option><option value="lawyer">Luật sư — Quản lý bài báo</option></select></label>
            <div className="lva-callout"><b>{userForm.role === "admin" ? "Admin" : "Luật sư"}</b><span>{userForm.role === "admin" ? "Có toàn bộ quyền quản trị hệ thống." : "Được thêm, sửa và xóa bài báo; không quản lý tài khoản."}</span></div>
            <div className="lva-actions">
              <button className="lva-btn">{editingUser ? "Lưu thay đổi" : "Tạo tài khoản"}</button>
              {editingUser && <button type="button" className="lva-btn lva-btn-secondary" onClick={resetUser}>Hủy</button>}
            </div>
          </form>

          <section className="lva-card">
            <div className="lva-card-head"><div><h2>Danh sách tài khoản<span className="lva-count">{internalUsers.length}</span></h2></div></div>
            {internalUsers.length ? (
              <ul className="lva-list">
                {internalUsers.map((x, i) => {
                  const isAdminRow = String(x.role).toLowerCase() === "admin";
                  return (
                    <li className={`lva-row${editingUser === x.id ? " is-editing" : ""}`} key={x.id || i}>
                      <span className="lva-avatar" aria-hidden="true">{(x.username || x.email || "?").slice(0, 2).toUpperCase()}</span>
                      <div className="lva-row-main">
                        <div className="lva-row-title">{`${x.firstName || ""} ${x.lastName || ""}`.trim() || x.username || "—"}<span className={`lva-badge ${isAdminRow ? "lva-badge-rose" : "lva-badge-info"}`}>{isAdminRow ? "Admin" : "Luật sư"}</span></div>
                        <div className="lva-row-meta">{x.username || "—"} · {x.email || "—"}</div>
                      </div>
                      <div className="lva-row-actions">
                        <button type="button" className="lva-btn lva-btn-secondary lva-btn-sm" onClick={() => editUser(x)}>Sửa</button>
                        <button type="button" className="lva-btn lva-btn-soft lva-btn-sm" onClick={() => removeUser(x)}>Xóa</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <div className="lva-empty"><b>Chưa có tài khoản nội bộ</b><span>Danh sách trống hoặc chưa tải được từ máy chủ.</span></div>}
          </section>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout icon="news" title="Bài báo" description="Soạn, chỉnh sửa hoặc gỡ các bài báo hiển thị trên trang Tin tức."
      actions={editing && <button type="button" className="lva-btn lva-btn-secondary" onClick={resetNews}>Thoát chỉnh sửa</button>}>
      {alerts}
      <div className="lva-stack">
        <form className="lva-card lva-form" onSubmit={submitNews}>
          <div className="lva-card-head">
            <div><h2>{editing ? "Chỉnh sửa bài báo" : "Thêm bài báo"}</h2><p>{editing ? "Bạn đang sửa một bài đã đăng." : "Bài đăng xong sẽ hiện ngay trên trang Tin tức."}</p></div>
          </div>
          <div className="lva-form-grid lva-form-grid-wide">
            <label className="lva-field">Tiêu đề<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label className="lva-field">Danh mục<select value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value })}>{categories.filter((c) => c.visible !== false).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
          </div>
          <div className="lva-editor-field">
            <span>Nội dung bài báo</span>
            <TipTapEditor value={form.content} onChange={(content) => setForm((current) => ({ ...current, content }))} disabled={pdfBusy} />
            <input className="rte-required-proxy" aria-hidden="true" tabIndex={-1} value={(form.content.replace(/<[^>]*>/g, "").trim() || form.content.includes("<img")) ? "ok" : ""} required onChange={() => {}} />
          </div>
          <div className="lva-field">
            <label htmlFor="news-thumbnail-input">Ảnh thumbnail</label>
            <small>Hiện ở thẻ tin và bài tiêu điểm. Để trống thì dùng ảnh đầu tiên trong bài. PNG, JPG, WEBP hoặc GIF, tối đa 10 MB.</small>
            {form.thumbnailUrl ? (
              <div className="lva-thumb">
                <img src={form.thumbnailUrl} alt="Ảnh thumbnail bài báo" />
                <div className="lva-actions">
                  <label className="lva-btn lva-btn-secondary lva-btn-sm" htmlFor="news-thumbnail-input">{thumbnailBusy ? "Đang tải ảnh…" : "Đổi ảnh"}</label>
                  <button type="button" className="lva-btn lva-btn-soft lva-btn-sm" onClick={removeThumbnail} disabled={thumbnailBusy}>Gỡ ảnh</button>
                </div>
              </div>
            ) : thumbnailBusy ? <div className="lva-callout"><b>Đang tải ảnh thumbnail lên…</b></div> : null}
            <input key={thumbnailInputKey} id="news-thumbnail-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pickThumbnail} disabled={thumbnailBusy || pdfBusy} className={form.thumbnailUrl ? "lva-visually-hidden" : undefined} />
            {thumbnailError && <AdminAlert>{thumbnailError}</AdminAlert>}
          </div>
          <div className="lva-actions">
            <button className="lva-btn" disabled={pdfBusy || thumbnailBusy}>{pdfBusy ? "Đang tải file…" : editing ? "Lưu thay đổi" : (pdfFile || imageFiles.length) ? "Đăng bài kèm file" : "Đăng bài"}</button>
            {editing && <button type="button" className="lva-btn lva-btn-secondary" onClick={resetNews}>Hủy</button>}
          </div>
        </form>

        <section className="lva-card">
          <div className="lva-card-head"><div><h2>Bài báo đã đăng<span className="lva-count">{news.length}</span></h2></div></div>
          {news.length ? (
            <ul className="lva-list">
              {news.map((x, i) => (
                <li className={`lva-row${editing === x.id ? " is-editing" : ""}`} key={x.id || i}>
                  <div className="lva-row-main">
                    <div className="lva-row-title">{x.title || "Không có tiêu đề"}<span className="lva-badge">{categoryOf(x)}</span></div>
                    <div className="lva-row-meta">{plainText(x.content).slice(0, 220) || "Không có nội dung"}</div>
                  </div>
                  <div className="lva-row-actions">
                    <button type="button" className="lva-btn lva-btn-secondary lva-btn-sm" onClick={() => editNews(x)}>Sửa</button>
                    <button type="button" className="lva-btn lva-btn-soft lva-btn-sm" onClick={() => removeNews(x)}>Xóa</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <div className="lva-empty"><b>Chưa có bài báo</b><span>Bài bạn đăng sẽ hiện ở đây.</span></div>}
        </section>

        <section className="lva-card">
          <div className="lva-card-head"><div><h2>Danh mục tin tức</h2><p>Lưu trong trình duyệt này. Khi có API danh mục, cần chuyển sang backend để đồng bộ cho mọi người.</p></div></div>
          {me?.role === "admin" && (
            <form className="lva-inline-form" onSubmit={addCategory}>
              <input className="lva-input" value={categoryInput} onChange={(e) => setCategoryInput(e.target.value)} placeholder="Tên danh mục mới" aria-label="Tên danh mục mới" required />
              <button className="lva-btn">Thêm</button>
            </form>
          )}
          <div className="lva-chips">
            {categories.map((c) => (
              <div className={`lva-chip${c.visible === false ? " is-hidden" : ""}${me?.role === "admin" ? "" : " is-static"}`} key={c.name}>
                <span>{c.name}{c.visible === false && " · đang ẩn"}</span>
                {me?.role === "admin" && <button type="button" onClick={() => toggleCategory(c.name)}>{c.visible === false ? "Hiện lại" : "Ẩn"}</button>}
              </div>
            ))}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
