import { signout } from "../features/auth/api/authApi";
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { getNews } from "../features/news/api/newsApi";
import { getUsers } from "../features/user/api/userApi";
import { getSystemHealth } from "../services/appApi";

const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);

function readVisits() {
  let daily = {};
  try { daily = JSON.parse(localStorage.getItem("portal_daily_visits") || "{}"); } catch {}
  return {
    total: Number(localStorage.getItem("portal_visit_count") || 0),
    daily,
  };
}

function keyOf(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildChart(period, daily) {
  const now = new Date();
  const result = [];
  if (period === "today") {
    for (let h = 0; h <= now.getHours(); h++) {
      result.push({ key: `${keyOf(now)}-${String(h).padStart(2, "0")}`, label: `${String(h).padStart(2, "0")}h`, value: 0 });
    }
    return result;
  }
  if (period === "7days") {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = keyOf(d);
      result.push({ key, label: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`, value: Number(daily[key] || 0) });
    }
    return result;
  }
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  for (let day = 1; day <= lastDay; day++) {
    const d = new Date(now.getFullYear(), now.getMonth(), day);
    const key = keyOf(d);
    result.push({ key, label: `${String(day).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}`, value: Number(daily[key] || 0) });
  }
  return result;
}

function makeLinePoints(data, width = 760, height = 250, padX = 28, padY = 22) {
  const max = Math.max(...data.map((x) => x.value), 1);
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  return data.map((item, i) => {
    const x = data.length === 1 ? width / 2 : padX + (i / (data.length - 1)) * usableW;
    const y = height - padY - (item.value / max) * usableH;
    return { ...item, x, y };
  });
}

function getUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
}

export default function AdminPortal() {
  const navigate = useNavigate();
  const [news, setNews] = useState([]);
  const [users, setUsers] = useState([]);
  const [visits, setVisits] = useState(readVisits());
  const [period, setPeriod] = useState("7days");
  const [systemHealth, setSystemHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const me = getUser();

  useEffect(() => {
    Promise.allSettled([getNews(), getUsers()]).then(([a, b]) => {
      if (a.status === "fulfilled") setNews(arr(a.value));
      if (b.status === "fulfilled") setUsers(arr(b.value));
    });
    setVisits(readVisits());
    getSystemHealth().then(setSystemHealth).catch((error) => setHealthError(error.message || "Không lấy được trạng thái hệ thống."));
  }, []);

  const chart = useMemo(() => buildChart(period, visits.daily), [period, visits.daily]);
  const points = useMemo(() => makeLinePoints(chart), [chart]);
  const max = Math.max(...chart.map((x) => x.value), 1);
  const totalPeriod = chart.reduce((sum, x) => sum + x.value, 0);
  const userCount = users.length;
  const adminCount = users.filter((x) => String(x.role || "").toLowerCase() === "admin").length;
  const lawyerCount = users.filter((x) => String(x.role || "").toLowerCase() === "lawyer").length;
  const customerCount = Math.max(userCount - adminCount - lawyerCount, 0);
  const periodLabel = period === "today" ? "Hôm nay" : period === "7days" ? "7 ngày" : "Tháng này";

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = points.length ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} 228 L ${points[0].x.toFixed(1)} 228 Z` : "";
  const visibleLabels = chart.length <= 8 ? chart : chart.filter((_, i) => i % Math.ceil(chart.length / 7) === 0 || i === chart.length - 1);

  const logout = async () => {
    try { await signout(); } catch { /* Clear the local session even if the API is unavailable. */ }
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="admin-portal admin-dashboard-page">
      <aside className="admin-sidebar">
        <div className="admin-side-brand">
          <span className="admin-side-mark"><Icon name="scale" size={25} /></span>
          <span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span>
        </div>

        <div className="admin-side-user admin-side-user-top">
          <span className="admin-avatar"><Icon name="user" size={21} /></span>
          <div><small>Xin chào,</small><b>{me?.username || "Admin"}</b><em>Quản trị viên</em></div>
        </div>

        <div className="admin-side-label">QUẢN LÝ</div>
        <Link className="admin-side-link active" to="/admin"><Icon name="home" size={18} /> <span>Tổng quan</span></Link>
        <Link className="admin-side-link" to="/admin/news"><Icon name="newspaper" size={18} /> <span>Quản lý bài báo</span><Icon name="chevron" size={14} /></Link>
        <Link className="admin-side-link" to="/admin/documents"><Icon name="document" size={18} /> <span>Văn bản pháp luật</span><Icon name="chevron" size={14} /></Link>
        <Link className="admin-side-link" to="/admin/reviews"><Icon name="spark" size={18} /> <span>Xét duyệt đề xuất</span><Icon name="chevron" size={14} /></Link>
        <Link className="admin-side-link" to="/admin/accounts"><Icon name="user" size={18} /> <span>Tài khoản</span><Icon name="chevron" size={14} /></Link>
        <Link className="admin-side-link" to="/admin/api-keys"><Icon name="key" size={18} /> <span>Quản lý API key</span><Icon name="chevron" size={14} /></Link>

        <div className="admin-sidebar-spacer" />
        <button className="admin-side-link admin-logout" onClick={logout}><Icon name="logout" size={19} /> <span>Đăng xuất</span></button>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar admin-dashboard-topbar">
          <div>
            <span className="eyebrow dark">TỔNG QUAN HỆ THỐNG</span>
            <h1>Bảng điều khiển</h1>
            <p>Cập nhật số liệu và hoạt động của hệ thống theo thời gian thực.</p>
          </div>
          <div className="admin-profile"><span className="admin-profile-dot"><Icon name="user" size={15} /></span>{me?.username || "admin"}<Icon name="chevron" size={13} /></div>
        </header>

        <section className="admin-dashboard-head">
          <div><span className="admin-section-icon"><Icon name="shield" size={20} /></span><div><h2>Trạng thái backend</h2><p>{healthError ? `Chưa kiểm tra được: ${healthError}` : systemHealth ? "API health đã phản hồi" : "Đang kiểm tra kết nối API…"}</p></div></div>
          <span className="admin-demo-badge">{healthError ? "Chưa xác minh" : systemHealth ? "Đã phản hồi" : "Đang kiểm tra"}</span>
        </section>
        <section className="admin-dashboard-head">
          <div><span className="admin-section-icon"><Icon name="panel" size={20} /></span><div><h2>Tổng quan hệ thống</h2><p>Cập nhật số liệu theo thời gian thực</p></div></div>
          <div className="admin-period-control"><Icon name="calendar" size={16} /><span>Tháng này (01/{String(new Date().getMonth() + 1).padStart(2, "0")} - {new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()}/{String(new Date().getMonth() + 1).padStart(2, "0")})</span><Icon name="chevron" size={13} /></div>
        </section>

        <section className="admin-stats admin-stats-three">
          <div className="admin-stat-card stat-green"><span className="admin-stat-icon"><Icon name="user" size={21} /></span><div><small>SỐ LƯỢNG NGƯỜI DÙNG</small><strong>{userCount.toLocaleString("vi-VN")}</strong><span>Tổng tài khoản trong hệ thống</span></div><Icon name="user" size={38} /></div>
          <div className="admin-stat-card stat-blue"><span className="admin-stat-icon"><Icon name="newspaper" size={21} /></span><div><small>TỔNG BÀI BÁO</small><strong>{news.length.toLocaleString("vi-VN")}</strong><span>Nội dung đang có trên cổng tin</span></div><Icon name="newspaper" size={38} /></div>
          <div className="admin-stat-card stat-purple"><span className="admin-stat-icon"><Icon name="panel" size={21} /></span><div><small>LƯỢT XEM</small><strong>{visits.total.toLocaleString("vi-VN")}</strong><span>Dữ liệu demo phía FE</span></div><Icon name="panel" size={38} /></div>
        </section>

        <section className="admin-dashboard-grid-main">
          <div className="admin-panel chart-panel">
            <div className="admin-panel-head">
              <div className="panel-title"><span className="mini-icon"><Icon name="panel" size={16} /></span><div><span className="eyebrow dark">TRAFFIC</span><h2>Lượt xem</h2></div></div>
              <div className="traffic-controls"><select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="today">Hôm nay</option><option value="7days">7 ngày</option><option value="month">Tháng này</option></select><span className="admin-demo-badge">{periodLabel}</span></div>
            </div>
            <p className="admin-muted">Thống kê theo khoảng thời gian bạn chọn. “Tháng này” luôn tính từ ngày 01 đến ngày cuối cùng của tháng hiện tại.</p>
            <div className="line-chart-wrap">
              <div className="chart-y-labels"><span>{max}</span><span>{Math.round(max * .75)}</span><span>{Math.round(max * .5)}</span><span>{Math.round(max * .25)}</span><span>0</span></div>
              <svg className="line-chart" viewBox="0 0 760 250" preserveAspectRatio="none" role="img" aria-label={`Biểu đồ lượt xem ${periodLabel}`}>
                <defs><linearGradient id="trafficFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopOpacity=".22" /><stop offset="100%" stopOpacity="0" /></linearGradient></defs>
                {[22, 74, 125, 177, 228].map((y) => <line key={y} x1="28" x2="748" y1={y} y2={y} className="chart-grid-line" />)}
                {areaPath && <path d={areaPath} className="chart-area" />}
                {linePath && <path d={linePath} className="chart-line" />}
                {points.map((p) => <circle key={p.key} cx={p.x} cy={p.y} r="3.3" className="chart-point" />)}
              </svg>
            </div>
            <div className="chart-x-labels">{visibleLabels.map((x) => <span key={x.key}>{x.label}</span>)}</div>
          </div>

          <div className="admin-panel bar-panel">
            <div className="admin-panel-head"><div className="panel-title"><span className="mini-icon"><Icon name="arrow-up" size={16} /></span><div><span className="eyebrow dark">TRAFFIC</span><h2>Lượt xem theo thời gian</h2></div></div></div>
            <div className="bar-controls"><select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="today">Hôm nay</option><option value="7days">7 ngày</option><option value="month">Tháng này</option></select></div>
            <div className="bar-chart">
              {chart.map((item, i) => <div className="bar-col" key={item.key}><span style={{ opacity: item.value ? 1 : 0 }}>{item.value}</span><i style={{ height: `${Math.max((item.value / max) * 100, item.value ? 8 : 2)}%` }} /><small>{chart.length <= 10 || i % Math.ceil(chart.length / 6) === 0 ? item.label : ""}</small></div>)}
            </div>
          </div>
        </section>

        <section className="admin-dashboard-grid-bottom">
          <div className="admin-panel distribution-panel">
            <div className="admin-panel-head"><div className="panel-title"><span className="mini-icon"><Icon name="user" size={16} /></span><div><span className="eyebrow dark">NGƯỜI DÙNG</span><h2>Phân bố người dùng</h2></div></div></div>
            <div className="donut-area">
              <div className="donut" style={{ "--customer": `${customerCount}`, "--lawyer": `${lawyerCount}`, "--admin": `${adminCount}`, "--total": `${Math.max(userCount, 1)}` }}><div><strong>{userCount.toLocaleString("vi-VN")}</strong><span>người dùng</span></div></div>
              <div className="donut-legend">
                <div><i className="dot dot-customer" /><span>Người dùng thường</span><b>{customerCount.toLocaleString("vi-VN")}</b><small>{userCount ? ((customerCount / userCount) * 100).toFixed(1) : "0.0"}%</small></div>
                <div><i className="dot dot-lawyer" /><span>Luật sư</span><b>{lawyerCount.toLocaleString("vi-VN")}</b><small>{userCount ? ((lawyerCount / userCount) * 100).toFixed(1) : "0.0"}%</small></div>
                <div><i className="dot dot-admin" /><span>Admin</span><b>{adminCount.toLocaleString("vi-VN")}</b><small>{userCount ? ((adminCount / userCount) * 100).toFixed(1) : "0.0"}%</small></div>
              </div>
            </div>
          </div>

          <div className="admin-panel activity-panel">
            <div className="admin-panel-head"><div className="panel-title"><span className="mini-icon"><Icon name="clock" size={16} /></span><div><span className="eyebrow dark">HOẠT ĐỘNG</span><h2>Hoạt động gần đây</h2></div></div></div>
            <div className="activity-table">
              <div className="activity-row activity-head"><span>Thời gian</span><span>Hành động</span><span>Tài khoản</span><span>Chi tiết</span></div>
              <div className="activity-row"><span>Hôm nay</span><span>Đăng nhập</span><b className="activity-pill admin-pill">admin</b><span>Đăng nhập thành công</span></div>
              <div className="activity-row"><span>Hôm nay</span><span>Thêm bài báo</span><b className="activity-pill lawyer-pill">lawyer</b><span>Cập nhật nội dung bài viết</span></div>
              <div className="activity-row"><span>Hôm nay</span><span>Tạo tài khoản</span><b className="activity-pill admin-pill">admin</b><span>Tạo tài khoản nội bộ</span></div>
              <div className="activity-row"><span>Hôm nay</span><span>Sửa bài báo</span><b className="activity-pill lawyer-pill">lawyer</b><span>Chỉnh sửa bài viết</span></div>
            </div>
            <small className="activity-note">* Nhật ký hoạt động hiện là dữ liệu mô phỏng phía FE, chờ BE cung cấp API thống kê.</small>
          </div>
        </section>

        <div className="dashboard-footnote">Lượt xem kỳ này: <b>{totalPeriod.toLocaleString("vi-VN")}</b> · Dữ liệu thống kê hiển thị theo tài khoản và lượt truy cập được ghi nhận trên FE.</div>
      </main>
    </div>
  );
}
