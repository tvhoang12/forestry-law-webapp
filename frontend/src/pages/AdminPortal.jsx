import React, { useEffect, useMemo, useState } from "react";
import AdminLayout, { AdminAlert } from "../components/admin/AdminLayout";
import { getNews } from "../features/news/api/newsApi";
import { getUsers } from "../features/user/api/userApi";
import { getSystemHealth } from "../services/appApi";
import { apiErrorText } from "../utils/apiErrors";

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

function makeLinePoints(data, max, width = 760, height = 250, padX = 28, padY = 22) {
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  return data.map((item, i) => {
    const x = data.length === 1 ? width / 2 : padX + (i / (data.length - 1)) * usableW;
    const y = height - padY - (item.value / max) * usableH;
    return { ...item, x, y };
  });
}

export default function AdminPortal() {
  const [news, setNews] = useState([]);
  const [users, setUsers] = useState([]);
  const [visits, setVisits] = useState(readVisits());
  const [period, setPeriod] = useState("7days");
  const [systemHealth, setSystemHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const [loadErrors, setLoadErrors] = useState([]);

  useEffect(() => {
    Promise.allSettled([getNews(), getUsers()]).then(([a, b]) => {
      const errors = [];
      if (a.status === "fulfilled") setNews(arr(a.value));
      else errors.push(`Không tải được tin tức: ${apiErrorText(a.reason, "Không rõ nguyên nhân.")}`);
      if (b.status === "fulfilled") setUsers(arr(b.value));
      else errors.push(`Không tải được danh sách tài khoản: ${apiErrorText(b.reason, "Không rõ nguyên nhân.")}`);
      setLoadErrors(errors);
    });
    setVisits(readVisits());
    getSystemHealth().then(setSystemHealth).catch((error) => setHealthError(apiErrorText(error, "Không lấy được trạng thái hệ thống.")));
  }, []);

  const chart = useMemo(() => buildChart(period, visits.daily), [period, visits.daily]);
  const max = Math.max(...chart.map((x) => x.value), 4);
  const points = useMemo(() => makeLinePoints(chart, max), [chart, max]);
  const totalPeriod = chart.reduce((sum, x) => sum + x.value, 0);
  const userCount = users.length;
  const adminCount = users.filter((x) => String(x.role || "").toLowerCase() === "admin").length;
  const lawyerCount = users.filter((x) => String(x.role || "").toLowerCase() === "lawyer").length;
  const customerCount = Math.max(userCount - adminCount - lawyerCount, 0);
  const periodLabel = period === "today" ? "Hôm nay" : period === "7days" ? "7 ngày" : "Tháng này";

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = points.length ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} 228 L ${points[0].x.toFixed(1)} 228 Z` : "";
  const visibleLabels = chart.length <= 8 ? chart : chart.filter((_, i) => i % Math.ceil(chart.length / 7) === 0 || i === chart.length - 1);

  const share = (n) => (userCount ? (n / userCount) * 100 : 0);
  const segments = [
    { label: "Người dùng thường", value: customerCount, color: "#cf1d34" },
    { label: "Luật sư", value: lawyerCount, color: "#23558e" },
    { label: "Quản trị viên", value: adminCount, color: "#81909e" },
  ];
  let acc = 0;
  const donutBg = userCount
    ? `conic-gradient(${segments.map((s) => { const from = acc; acc += share(s.value); return `${s.color} ${from}% ${acc}%`; }).join(", ")})`
    : "var(--lva-soft)";
  const healthState = healthError ? "error" : systemHealth ? "ok" : "checking";

  const periodSelect = (
    <select className="lva-select-sm" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Khoảng thời gian">
      <option value="today">Hôm nay</option>
      <option value="7days">7 ngày</option>
      <option value="month">Tháng này</option>
    </select>
  );

  return (
    <AdminLayout icon="layers" title="Tổng quan" description="Số liệu người dùng, nội dung và lượt truy cập của hệ thống.">
      {loadErrors.map((text) => <AdminAlert key={text}>{text}</AdminAlert>)}

      <div className="lva-stack">
        <section className="lva-card lva-health" aria-live="polite">
          <span className={`lva-health-dot${healthState === "ok" ? " is-ok" : healthState === "error" ? " is-error" : ""}`} aria-hidden="true" />
          <div>
            <b>Trạng thái backend</b>
            <p>{healthError ? `Chưa kiểm tra được: ${healthError}` : systemHealth ? "API health đã phản hồi." : "Đang kiểm tra kết nối API…"}</p>
          </div>
          <span className={`lva-badge ${healthState === "ok" ? "lva-badge-ok" : healthState === "error" ? "lva-badge-rose" : ""}`}>
            {healthState === "ok" ? "Đã phản hồi" : healthState === "error" ? "Chưa xác minh" : "Đang kiểm tra"}
          </span>
        </section>

        <section className="lva-grid-3">
          <div className="lva-card lva-stat"><small>Người dùng</small><strong>{userCount.toLocaleString("vi-VN")}</strong><span>Tổng tài khoản trong hệ thống</span></div>
          <div className="lva-card lva-stat"><small>Bài báo</small><strong>{news.length.toLocaleString("vi-VN")}</strong><span>Nội dung đang có trên trang Tin tức</span></div>
          <div className="lva-card lva-stat"><small>Lượt xem</small><strong>{visits.total.toLocaleString("vi-VN")}</strong><span>Ghi nhận trên trình duyệt này</span></div>
        </section>

        <section className="lva-grid-main">
          <div className="lva-card">
            <div className="lva-card-head">
              <div><h2>Lượt xem</h2><p>{periodLabel} · {totalPeriod.toLocaleString("vi-VN")} lượt</p></div>
              {periodSelect}
            </div>
            <div className="lva-chart">
              <div className="lva-chart-y" aria-hidden="true"><span>{max}</span><span>{Math.round(max * .75)}</span><span>{Math.round(max * .5)}</span><span>{Math.round(max * .25)}</span><span>0</span></div>
              <svg viewBox="0 0 760 250" preserveAspectRatio="none" role="img" aria-label={`Biểu đồ lượt xem ${periodLabel}`}>
                <defs><linearGradient id="lvaTrafficFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#cf1d34" stopOpacity=".16" /><stop offset="100%" stopColor="#cf1d34" stopOpacity="0" /></linearGradient></defs>
                {[22, 74, 125, 177, 228].map((y) => <line key={y} x1="28" x2="748" y1={y} y2={y} className="lva-chart-grid" />)}
                {areaPath && <path d={areaPath} className="lva-chart-area" />}
                {linePath && <path d={linePath} className="lva-chart-line" />}
                {points.map((p) => <circle key={p.key} cx={p.x} cy={p.y} r="3.5" className="lva-chart-point"><title>{`${p.label}: ${p.value}`}</title></circle>)}
              </svg>
            </div>
            <div className="lva-chart-x" aria-hidden="true">{visibleLabels.map((x) => <span key={x.key}>{x.label}</span>)}</div>
          </div>

          <div className="lva-card">
            <div className="lva-card-head"><div><h2>Theo thời gian</h2><p>Số lượt xem từng mốc</p></div></div>
            <div className="lva-bars">
              {chart.map((item, i) => (
                <div className="lva-bar" key={item.key} title={`${item.label}: ${item.value}`}>
                  <span style={{ visibility: item.value ? "visible" : "hidden" }}>{item.value}</span>
                  <i className={item.value ? "" : "is-zero"} style={{ height: `${Math.max((item.value / max) * 100, item.value ? 6 : 2)}%` }} />
                  <small>{chart.length <= 10 || i % Math.ceil(chart.length / 6) === 0 ? item.label : ""}</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lva-grid-main">
          <div className="lva-card">
            <div className="lva-card-head"><div><h2>Hoạt động gần đây</h2><p>Dữ liệu mô phỏng, chờ backend cung cấp API nhật ký.</p></div></div>
            <div className="lva-table-wrap">
              <table className="lva-table">
                <thead><tr><th>Thời gian</th><th>Hành động</th><th>Tài khoản</th><th>Chi tiết</th></tr></thead>
                <tbody>
                  <tr><td>Hôm nay</td><td>Đăng nhập</td><td><span className="lva-badge lva-badge-rose">admin</span></td><td>Đăng nhập thành công</td></tr>
                  <tr><td>Hôm nay</td><td>Thêm bài báo</td><td><span className="lva-badge lva-badge-info">lawyer</span></td><td>Cập nhật nội dung bài viết</td></tr>
                  <tr><td>Hôm nay</td><td>Tạo tài khoản</td><td><span className="lva-badge lva-badge-rose">admin</span></td><td>Tạo tài khoản nội bộ</td></tr>
                  <tr><td>Hôm nay</td><td>Sửa bài báo</td><td><span className="lva-badge lva-badge-info">lawyer</span></td><td>Chỉnh sửa bài viết</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="lva-card">
            <div className="lva-card-head"><div><h2>Phân bố người dùng</h2><p>Theo vai trò tài khoản</p></div></div>
            <div className="lva-donut-area">
              <div className="lva-donut" style={{ background: donutBg }} role="img" aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(", ")}>
                <div><strong>{userCount.toLocaleString("vi-VN")}</strong><span>người dùng</span></div>
              </div>
              <div className="lva-legend">
                {segments.map((s) => (
                  <div key={s.label}><i style={{ background: s.color }} /><span>{s.label}</span><b>{s.value.toLocaleString("vi-VN")}</b><small>{share(s.value).toFixed(1)}%</small></div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <p className="lva-note">Lượt xem được đếm trên trình duyệt (localStorage), chưa phải số liệu toàn hệ thống.</p>
    </AdminLayout>
  );
}
