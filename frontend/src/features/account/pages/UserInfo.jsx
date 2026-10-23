import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getUser, updateUser } from "../../user/api/userApi";
import { signout } from "../../auth/api/authApi";
import { getNews } from "../../news/api/newsApi";
import Icon from "../../../components/Icon";
import "./UserInfo.css";

const AVATAR_KEY = "lamluat_user_avatar";
const SAVED_NEWS_KEY = "lamluat_saved_news";
const NEWS_HISTORY_KEY = "lamluat_news_history";
const APPOINTMENT_HISTORY_KEY = "lamluat_appointment_history";
const AI_CHATS_KEY = "lam-luat-ai-chats-v2";
const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
const readList = (key) => { try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; } };
const unwrap = (r) => { const d = r?.data ?? r; return Array.isArray(d) ? d : d?.items || d?.results || d?.news || []; };
const newsTitle = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const newsId = (x) => String(x?.id ?? x?._id ?? "");
const dateLabel = (value) => { if (!value) return "Chưa cập nhật"; const date = new Date(value); return Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleDateString("vi-VN"); };

export default function UserInfo() {
  const [user, setUser] = useState(readUser);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phoneNumber: "" });
  const [avatar, setAvatar] = useState(() => localStorage.getItem(AVATAR_KEY) || "");
  const [tab, setTab] = useState("profile");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [savedNews, setSavedNews] = useState(() => readList(SAVED_NEWS_KEY));
  const [newsHistory, setNewsHistory] = useState(() => readList(NEWS_HISTORY_KEY));
  const [appointments, setAppointments] = useState(() => readList(APPOINTMENT_HISTORY_KEY));
  const [aiChats] = useState(() => readList(AI_CHATS_KEY));
  const [newsItems, setNewsItems] = useState([]);
  const [newsError, setNewsError] = useState("");
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordNotice, setPasswordNotice] = useState("");

  useEffect(() => {
    if (!user?.id && !user?._id) return;
    getUser(user.id || user._id).then((response) => {
      const profile = response?.data?.user || response?.data || response?.user || response;
      if (!profile || typeof profile !== "object") return;
      setUser(profile);
      setForm({ firstName: profile.firstName || "", lastName: profile.lastName || "", email: profile.email || "", phoneNumber: profile.phoneNumber || profile.phone || "" });
      localStorage.setItem("user", JSON.stringify(profile));
    }).catch(() => {
      setForm({ firstName: user.firstName || "", lastName: user.lastName || "", email: user.email || "", phoneNumber: user.phoneNumber || user.phone || "" });
    });
  }, []);

  useEffect(() => {
    let alive = true;
    getNews().then((response) => { if (alive) setNewsItems(unwrap(response)); })
      .catch((e) => { if (alive) setNewsError(e?.message || "Chưa tải được tin tức để đối chiếu."); });
    return () => { alive = false; };
  }, []);

  const displayName = [form.firstName, form.lastName].filter(Boolean).join(" ") || user?.fullName || user?.username || "Người dùng";
  const initials = displayName.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toUpperCase();
  const role = user?.roleName || user?.role || user?.userRole || "Thành viên";
  const joined = user?.createdAt || user?.created_at || user?.createdDate;

  const save = async (event) => {
    event.preventDefault(); setBusy(true); setMessage(""); setError("");
    try {
      const response = await updateUser(user.id || user._id, form);
      const updated = response?.data?.user || response?.user || response?.data || response;
      const next = { ...user, ...form, ...updated };
      setUser(next); localStorage.setItem("user", JSON.stringify(next));
      setMessage("Thông tin cá nhân đã được cập nhật.");
    } catch (e) { setError(e.message || "Không thể cập nhật thông tin. Vui lòng thử lại."); }
    finally { setBusy(false); }
  };

  const uploadAvatar = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Vui lòng chọn tệp ảnh."); return; }
    if (file.size > 3 * 1024 * 1024) { setError("Ảnh đại diện tối đa 3 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => { const value = String(reader.result || ""); setAvatar(value); localStorage.setItem(AVATAR_KEY, value); setMessage("Đã cập nhật ảnh đại diện trên trình duyệt này."); };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const removeSavedNews = (id) => {
    const next = savedNews.filter((item) => newsId(item) !== String(id));
    setSavedNews(next); localStorage.setItem(SAVED_NEWS_KEY, JSON.stringify(next));
  };
  const savedWithLinks = useMemo(() => savedNews.map((saved) => {
    const found = newsItems.find((item) => newsId(item) === newsId(saved));
    return found ? { ...saved, ...found } : saved;
  }), [savedNews, newsItems]);
  const clearNewsHistory = () => { setNewsHistory([]); localStorage.removeItem(NEWS_HISTORY_KEY); };
  const clearAppointments = () => { setAppointments([]); localStorage.removeItem(APPOINTMENT_HISTORY_KEY); };
  const changePassword = (event) => {
    event.preventDefault(); setPasswordNotice("");
    if (passwordForm.newPassword.length < 8) { setPasswordNotice("Mật khẩu mới nên có ít nhất 8 ký tự."); return; }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) { setPasswordNotice("Mật khẩu xác nhận chưa khớp."); return; }
    setPasswordNotice("API đổi mật khẩu chưa có trong danh sách endpoint đã xác nhận. Chưa gửi hay thay đổi mật khẩu nào; cần backend cung cấp endpoint đổi mật khẩu.");
  };
  const logout = async () => { try { await signout(); } catch {} localStorage.removeItem("token"); localStorage.removeItem("user"); window.location.href = "/"; };

  if (!user) return <div className="page"><div className="container"><div className="empty">Vui lòng đăng nhập để xem thông tin cá nhân.</div></div></div>;

  return (
    <div className="page user-info-page">
      <div className="container">
        <div className="user-info-hero"><span className="eyebrow dark">KHÔNG GIAN CÁ NHÂN</span><h1>Thông tin cá nhân</h1><p>Quản lý hồ sơ, bảo mật và hoạt động của bạn trên cổng thông tin Lâm Luật.</p></div>
        <div className="user-info-card">
          <div className="user-info-profile">
            <div className="user-info-avatar">{avatar ? <img src={avatar} alt="Ảnh đại diện" /> : initials || <Icon name="user" size={30} />}</div>
            <div className="user-info-identity"><h2>{displayName}</h2><p><Icon name="user" size={15} /> @{user.username || "user"}</p><small>Thành viên từ {dateLabel(joined)}</small></div>
            <span className="user-info-badge"><Icon name="shield" size={14} /> {String(role)}</span>
          </div>
          <div className="user-info-tabs" role="tablist" aria-label="Các mục tài khoản">
            {[["profile","user","Hồ sơ"],["security","shield","Bảo mật"],["saved","bookmark","Bài viết đã lưu"],["activity","clock","Lịch sử hoạt động"]].map(([key,icon,label]) => <button key={key} type="button" role="tab" aria-selected={tab===key} className={tab===key?"active":""} onClick={()=>{setTab(key);setMessage("");setError("");}}><Icon name={icon} size={16}/><span>{label}</span></button>)}
          </div>
          <div className="user-info-panel">
            {tab === "profile" && <>
              <div className="user-info-section-title"><Icon name="user" size={18}/><div><h3>Hồ sơ cá nhân</h3><p>Chỉnh sửa thông tin và ảnh đại diện.</p></div></div>
              {message && <div className="alert success">{message}</div>}{error && <div className="alert error">{error}</div>}
              <div className="user-info-avatar-tools"><label className="user-avatar-upload"><Icon name="image" size={16}/> Tải ảnh đại diện<input type="file" accept="image/*" onChange={uploadAvatar} hidden /></label>{avatar && <button type="button" className="user-avatar-remove" onClick={()=>{setAvatar("");localStorage.removeItem(AVATAR_KEY);setMessage("Đã gỡ ảnh đại diện khỏi trình duyệt.");}}>Gỡ ảnh</button>}<small>JPG, PNG hoặc WEBP · tối đa 3 MB · lưu trên trình duyệt hiện tại</small></div>
              <form onSubmit={save} className="user-info-form-inner"><div className="user-info-fields"><label>Họ<input name="firstName" value={form.firstName} onChange={e=>setForm(o=>({...o,firstName:e.target.value}))} placeholder="Nhập họ"/></label><label>Tên<input name="lastName" value={form.lastName} onChange={e=>setForm(o=>({...o,lastName:e.target.value}))} placeholder="Nhập tên"/></label><label>Email<input name="email" type="email" value={form.email} onChange={e=>setForm(o=>({...o,email:e.target.value}))} placeholder="email@example.com"/></label><label>Số điện thoại<input name="phoneNumber" type="tel" value={form.phoneNumber} onChange={e=>setForm(o=>({...o,phoneNumber:e.target.value}))} placeholder="Nhập số điện thoại"/></label></div><div className="user-info-readonly"><span>Tên đăng nhập</span><b>{user.username || "—"}</b><small>Tên đăng nhập không thể thay đổi tại đây.</small><span>Trạng thái tài khoản</span><b>{user.isActive === false || user.status === "inactive" ? "Không hoạt động" : "Đang hoạt động"}</b><small>Trạng thái hiển thị theo thông tin API trả về; nếu API không cung cấp thì đây chỉ là trạng thái mặc định.</small></div><div className="user-info-actions"><button className="btn btn-primary" type="submit" disabled={busy}>{busy?"Đang lưu…":<><Icon name="check" size={17}/> Lưu thay đổi</>}</button></div></form>
            </>}
            {tab === "security" && <>
              <div className="user-info-section-title"><Icon name="shield" size={18}/><div><h3>Bảo mật tài khoản</h3><p>Kiểm tra trạng thái đăng nhập và quản lý mật khẩu.</p></div></div>
              <div className="security-status"><span className="security-status-dot"/><div><b>Đang đăng nhập</b><p>Phiên đăng nhập hiện tại được lưu trong trình duyệt.</p></div><button type="button" className="user-avatar-remove" onClick={logout}>Đăng xuất</button></div>
              <form className="password-form" onSubmit={changePassword}><h4>Đổi mật khẩu</h4><p>Biểu mẫu được chuẩn bị sẵn; API đổi mật khẩu chưa có trong danh sách endpoint được cung cấp nên chưa gửi thông tin mật khẩu.</p><label>Mật khẩu hiện tại<input type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={e=>setPasswordForm(o=>({...o,currentPassword:e.target.value}))} /></label><label>Mật khẩu mới<input type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={e=>setPasswordForm(o=>({...o,newPassword:e.target.value}))} /></label><label>Xác nhận mật khẩu mới<input type="password" autoComplete="new-password" value={passwordForm.confirmPassword} onChange={e=>setPasswordForm(o=>({...o,confirmPassword:e.target.value}))} /></label><button className="btn btn-primary" type="submit">Kiểm tra thông tin</button>{passwordNotice && <div className="alert">{passwordNotice}</div>}</form>
              <div className="user-info-readonly"><span>Trạng thái tài khoản</span><b>{user.isActive === false || user.status === "inactive" ? "Không hoạt động" : user.status || "Chưa có trạng thái xác nhận"}</b><small>Thông tin chính xác phụ thuộc dữ liệu backend.</small></div>
            </>}
            {tab === "saved" && <>
              <div className="user-info-section-title"><Icon name="bookmark" size={18}/><div><h3>Bài viết đã lưu</h3><p>Danh sách được lưu cục bộ trên trình duyệt này.</p></div></div>
              <div className="user-info-list-head"><b>{savedWithLinks.length} bài viết</b><Link to="/news">Khám phá tin tức <Icon name="arrow" size={14}/></Link></div>
              {savedWithLinks.length ? <div className="user-info-activity-list">{savedWithLinks.map((item,i)=><article key={newsId(item)||i}><span className="activity-icon"><Icon name="newspaper" size={18}/></span><div className="activity-main"><b>{newsTitle(item)}</b><small>{item.categoryName || item.category || "Tin tức lâm nghiệp"} · {dateLabel(item.publishedAt || item.createdAt)}</small><div className="activity-actions">{newsId(item) && <Link to={`/news/${newsId(item)}`}>Đọc bài viết</Link>}<button type="button" onClick={()=>removeSaved(newsId(item))}>Bỏ lưu</button></div></div></article>)}</div> : <div className="user-info-empty"><Icon name="bookmark" size={25}/><b>Bạn chưa lưu bài viết nào</b><p>Mở trang tin tức và chọn “Lưu bài viết” để xem lại tại đây.</p><Link className="btn btn-primary" to="/news">Xem tin tức</Link></div>}
            </>}
            {tab === "activity" && <>
              <div className="user-info-section-title"><Icon name="clock" size={18}/><div><h3>Lịch sử hoạt động</h3><p>Dữ liệu trình duyệt hiện có; chưa phải nhật ký hoạt động đồng bộ từ máy chủ.</p></div></div>
              <div className="activity-summary"><div><Icon name="newspaper" size={18}/><b>{newsHistory.length}</b><small>Bài báo đã xem</small></div><div><Icon name="spark" size={18}/><b>{aiChats.length}</b><small>Cuộc trò chuyện AI</small></div><div><Icon name="calendar" size={18}/><b>{appointments.length}</b><small>Lịch hẹn trên thiết bị</small></div></div>
              <div className="user-info-subsection"><div className="user-info-list-head"><h4>Tin tức đã xem</h4><button type="button" onClick={clearNewsHistory} disabled={!newsHistory.length}>Xóa lịch sử</button></div>{newsHistory.length ? <div className="user-info-activity-list">{newsHistory.slice(0,8).map((item,i)=><article key={newsId(item)||i}><span className="activity-icon"><Icon name="newspaper" size={18}/></span><div className="activity-main"><b>{newsTitle(item)}</b><small>Đã xem {dateLabel(item.viewedAt)}</small>{newsId(item)&&<Link to={`/news/${newsId(item)}`}>Đọc lại</Link>}</div></article>)}</div> : <p className="user-info-muted">Chưa có lịch sử tin tức trên trình duyệt này.</p>}</div>
              <div className="user-info-subsection"><div className="user-info-list-head"><h4>Cuộc trò chuyện AI gần đây</h4><Link to="/chatbot">Mở trợ lý AI</Link></div>{aiChats.length ? <div className="user-info-activity-list">{aiChats.slice(0,6).map((chat,i)=><article key={chat.id||i}><span className="activity-icon"><Icon name="spark" size={18}/></span><div className="activity-main"><b>{chat.title || "Cuộc trò chuyện AI"}</b><small>{(chat.messages||[]).length} tin nhắn · {dateLabel(chat.updatedAt)}</small><Link to="/chatbot">Mở trợ lý AI</Link></div></article>)}</div> : <p className="user-info-muted">Chưa có cuộc trò chuyện AI được lưu trên trình duyệt này.</p>}</div>
              <div className="user-info-subsection"><div className="user-info-list-head"><h4>Lịch hẹn tư vấn trên thiết bị</h4><Link to="/appointments">Đặt lịch tư vấn</Link><button type="button" onClick={clearAppointments} disabled={!appointments.length}>Xóa</button></div>{appointments.length ? <div className="user-info-activity-list">{appointments.map((item,i)=><article key={item.id||i}><span className="activity-icon"><Icon name="calendar" size={18}/></span><div className="activity-main"><b>{item.fullName || "Yêu cầu tư vấn"}</b><small>{item.date || "Chưa rõ ngày"} · {item.time || "Chưa rõ giờ"} · {item.requestCode || "Lưu cục bộ"}</small></div></article>)}</div> : <p className="user-info-muted">Lịch hẹn được gửi lên API chưa được liên kết với tài khoản trong endpoint hiện có. Mục này chỉ hiện lịch hẹn nếu trang đặt lịch đã lưu trên thiết bị.</p>}</div>
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}
