import { signout } from "../features/auth/api/authApi";
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import TipTapEditor from "../components/TipTapEditor";
import { getNews, createNews, createNewsWithFiles, updateNews, deleteNews } from "../features/news/api/newsApi";
import { getUsers, createUser, updateUser, deleteUser } from "../features/user/api/userApi";

const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);
const emptyNews = { title: "", content: "", mediaUrl: "", categoryName: "Chính sách pháp luật" };
const DEFAULT_NEWS_CATEGORIES = ["Chính sách pháp luật", "Bảo vệ và phát triển rừng", "Hoạt động lâm nghiệp", "Hướng dẫn pháp luật", "Tin tức khác"].map((name) => ({ name, visible: true }));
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
  const [categories, setCategories] = useState(DEFAULT_NEWS_CATEGORIES);
  const [categoryInput, setCategoryInput] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [imageFiles, setImageFiles] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);

  const load = async () => {
    const results = await Promise.allSettled([getNews(), getUsers()]);
    if (results[0].status === "fulfilled") setNews(arr(results[0].value));
    if (results[1].status === "fulfilled") setUsers(arr(results[1].value));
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

  const logout = async () => { try { await signout(); } catch {} localStorage.removeItem("token"); localStorage.removeItem("user"); navigate("/admin/login", { replace: true }); };
  const resetNews = () => { setForm(emptyNews); setEditing(null); setPdfFile(null); setImageFiles([]); };
  const resetUser = () => { setUserForm(emptyUser); setEditingUser(null); };

  const submitNews = async (e) => {
    e.preventDefault(); setMsg(""); setError("");
    try {
      const payload = { title: form.title, content: form.content, mediaUrl: form.mediaUrl, mediaType: form.mediaUrl ? "image" : null, categoryName: form.categoryName };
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
        <Link className="admin-side-link" to="/admin/documents"><Icon name="document" size={17} /> Văn bản pháp luật</Link>
        <Link className="admin-side-link" to="/admin/reviews"><Icon name="spark" size={17} /> Xét duyệt đề xuất</Link>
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
          <div className="admin-news-management-grid">
            <form className="form-card admin-news-editor-card" onSubmit={submitNews}><span className="eyebrow dark">NỘI DUNG</span><h2>{editing ? "Chỉnh sửa bài báo" : "Thêm bài báo"}</h2>
              <label>Tiêu đề<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              {/* PHẦN TẢI FILE PDF BÀI BÁO — TẠM ẨN, SẼ DÙNG CHO PHẦN ĐĂNG VĂN BẢN (DOCUMENTS) SAU NÀY
              <div className="admin-pdf-upload">
                <label htmlFor="news-pdf">Tải file PDF bài báo</label>
                <input id="news-pdf" type="file" accept="application/pdf,.pdf" disabled={pdfBusy} onChange={(e) => { const file = e.target.files?.[0] || null; setPdfFile(file); setError(""); if (file && file.size > 25 * 1024 * 1024) { setError("File PDF vượt quá 25 MB. Vui lòng chọn file nhỏ hơn."); setPdfFile(null); e.target.value = ""; return; } if (file && file.type && file.type !== "application/pdf") { setError("Vui lòng chọn file PDF hợp lệ."); setPdfFile(null); e.target.value = ""; } }} />
                {pdfFile && <div className="admin-pdf-selected"><Icon name="file-text" size={19} /><div><b>{pdfFile.name}</b><small>{(pdfFile.size / (1024 * 1024)).toFixed(2)} MB · PDF gốc sẽ được gửi kèm bài báo</small></div><button type="button" onClick={() => setPdfFile(null)}>Bỏ file</button></div>}
                <p className="muted admin-form-note">Chọn PDF để đính kèm. Nội dung trích xuất tự động cần thư viện đọc PDF và API backend hỗ trợ lưu file; nếu backend chưa hỗ trợ, hệ thống sẽ báo rõ thay vì giả lập tải thành công.</p>
              </div>
              */}
              <div className="admin-editor-field">
                <label>Nội dung bài báo</label>
                <TipTapEditor value={form.content} onChange={(content) => setForm((current) => ({ ...current, content }))} disabled={pdfBusy} />
                <input className="rte-required-proxy" aria-hidden="true" tabIndex={-1} value={(form.content.replace(/<[^>]*>/g, "").trim() || form.content.includes("<img")) ? "ok" : ""} required onChange={() => {}} />
              </div>
              <label>Danh mục<select value={form.categoryName} onChange={(e) => setForm({ ...form, categoryName: e.target.value })}>{categories.filter((c) => c.visible !== false).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
              {/* PHẦN ẢNH MINH HỌA NGOÀI — TẠM ẨN VÌ ĐÃ CÓ TIPTAP EDITOR HỖ TRỢ COPY/PASTE VÀ CHÈN ẢNH TRỰC TIẾP
              <div className="admin-pdf-upload admin-image-upload">
                <label htmlFor="news-images">Ảnh minh họa (chọn file ảnh, tối đa 10 ảnh)</label>
                <input id="news-images" type="file" accept="image/*" multiple disabled={pdfBusy} onChange={(e) => {
                  const chosen = Array.from(e.target.files || []);
                  setError("");
                  if (chosen.length > 10) { setError("Bạn chỉ được chọn tối đa 10 ảnh cho một bài báo."); e.target.value = ""; return; }
                  const invalid = chosen.find((file) => !file.type.startsWith("image/"));
                  if (invalid) { setError("Vui lòng chỉ chọn file ảnh hợp lệ."); e.target.value = ""; return; }
                  const tooLarge = chosen.find((file) => file.size > 5 * 1024 * 1024);
                  if (tooLarge) { setError(`Ảnh “${tooLarge.name}” vượt quá 5 MB. Vui lòng chọn ảnh nhỏ hơn.`); e.target.value = ""; return; }
                  setImageFiles(chosen);
                }} />
                <p className="muted admin-form-note">Có thể chọn nhiều ảnh cùng lúc. Hỗ trợ tối đa 10 ảnh, mỗi ảnh tối đa 5 MB. Không cần nhập URL.</p>
                {imageFiles.length > 0 && <div className="admin-image-preview-grid">{imagePreviews.map(({ file, url }, index) => <div className="admin-image-preview" key={`${file.name}-${file.lastModified}-${index}`}><img src={url} alt={`Ảnh xem trước ${index + 1}`} /><div><b>{index + 1}. {file.name}</b><small>{(file.size / (1024 * 1024)).toFixed(2)} MB</small></div></div>)}<button type="button" className="btn btn-secondary" onClick={() => { setImageFiles([]); const input = document.getElementById("news-images"); if (input) input.value = ""; }}>Bỏ tất cả ảnh</button></div>}
              </div>
              */}
              <div className="form-actions"><button className="btn btn-primary" disabled={pdfBusy}>{pdfBusy ? "Đang tải file..." : editing ? "Lưu thay đổi" : (pdfFile || imageFiles.length) ? "Đăng bài kèm file" : "Đăng bài"}</button>{editing && <button type="button" className="btn btn-secondary" onClick={resetNews}>Hủy</button>}</div>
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
