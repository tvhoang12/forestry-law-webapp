import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout, { AdminAlert } from "../components/admin/AdminLayout";
import { PERIOD_LABELS, buildSeries, formatDateTime, formatVnd, isCompletedOrder, listOf, roleOf, toDate } from "../components/admin/adminData";
import { getNews } from "../features/news/api/newsApi";
import { getUsers } from "../features/user/api/userApi";
import { getAdminOrders } from "../features/subscription/api/subscriptionApi";
import { orderStatusLabel } from "../features/subscription/orderStatus";
import { getSystemHealth } from "../services/appApi";
import { apiErrorText } from "../utils/apiErrors";

const NEWS_LIMIT = 100;

function makeLinePoints(data, max, width = 760, height = 250, padX = 28, padY = 22) {
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  return data.map((item, i) => {
    const x = data.length === 1 ? width / 2 : padX + (i / (data.length - 1)) * usableW;
    const y = height - padY - (item.value / max) * usableH;
    return { ...item, x, y };
  });
}

const compactVnd = (value) => {
  const n = Number(value) || 0;
  if (n >= 1e6) return `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}tr`;
  if (n >= 1e3) return `${Math.round(n / 1e3).toLocaleString("vi-VN")}k`;
  return String(Math.round(n));
};

const orderTone = (status) => ({ completed: "lva-badge-ok", pending: "lva-badge-warn", cancelled: "", voided: "lva-badge-rose" })[String(status || "").toLowerCase()] ?? "";

export default function AdminPortal() {
  const [news, setNews] = useState([]);
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [period, setPeriod] = useState("7days");
  const [systemHealth, setSystemHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const [loadErrors, setLoadErrors] = useState([]);

  useEffect(() => {
    Promise.allSettled([getNews({ limit: NEWS_LIMIT }), getUsers(), getAdminOrders()]).then(([a, b, c]) => {
      const errors = [];
      if (a.status === "fulfilled") setNews(listOf(a.value));
      else errors.push(`Không tải được tin tức: ${apiErrorText(a.reason, "Không rõ nguyên nhân.")}`);
      if (b.status === "fulfilled") setUsers(listOf(b.value));
      else errors.push(`Không tải được danh sách tài khoản: ${apiErrorText(b.reason, "Không rõ nguyên nhân.")}`);
      if (c.status === "fulfilled") setOrders(listOf(c.value, "orders"));
      else errors.push(`Không tải được đơn hàng: ${apiErrorText(c.reason, "Không rõ nguyên nhân.")}`);
      setLoadErrors(errors);
    });
    getSystemHealth().then(setSystemHealth).catch((error) => setHealthError(apiErrorText(error, "Không lấy được trạng thái hệ thống.")));
  }, []);

  const completedOrders = useMemo(() => orders.filter(isCompletedOrder), [orders]);
  const revenue = completedOrders.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  const pendingOrders = orders.filter((o) => String(o.paymentStatus).toLowerCase() === "pending").length;

  const signups = useMemo(() => buildSeries(period, users), [period, users]);
  const revenueSeries = useMemo(() => buildSeries(period, completedOrders, (o) => o.amount), [period, completedOrders]);
  const max = Math.max(...signups.map((x) => x.value), 4);
  const points = useMemo(() => makeLinePoints(signups, max), [signups, max]);
  const revenueMax = Math.max(...revenueSeries.map((x) => x.value), 1);
  const periodSignups = signups.reduce((sum, x) => sum + x.value, 0);
  const periodRevenue = revenueSeries.reduce((sum, x) => sum + x.value, 0);
  const periodLabel = PERIOD_LABELS[period];

  const userCount = users.length;
  const adminCount = users.filter((x) => roleOf(x) === "admin").length;
  const lawyerCount = users.filter((x) => roleOf(x) === "lawyer").length;
  const customerCount = Math.max(userCount - adminCount - lawyerCount, 0);

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = points.length ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} 228 L ${points[0].x.toFixed(1)} 228 Z` : "";
  const visibleLabels = signups.length <= 8 ? signups : signups.filter((_, i) => i % Math.ceil(signups.length / 7) === 0 || i === signups.length - 1);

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

  const activity = useMemo(() => [
    ...users.map((u) => ({ at: u.createdAt, kind: "Đăng ký tài khoản", who: u.username || u.email, detail: u.email || "—", tone: roleOf(u) === "admin" ? "lva-badge-rose" : roleOf(u) === "lawyer" ? "lva-badge-info" : "" })),
    ...news.map((n) => ({ at: n.createdAt, kind: "Đăng bài báo", who: n.categoryName || "Tin tức", detail: n.title || "Không có tiêu đề", tone: "" })),
    ...orders.map((o) => ({ at: o.createdAt, kind: `Mua gói ${o.planName || o.planCode || ""}`.trim(), who: o.username || o.userAccountEmail || `User #${o.userId}`, detail: `${formatVnd(o.amount)} · ${orderStatusLabel(o.paymentStatus)}`, tone: orderTone(o.paymentStatus) })),
  ].filter((x) => toDate(x.at)).sort((a, b) => toDate(b.at) - toDate(a.at)).slice(0, 8), [users, news, orders]);

  const periodSelect = (
    <select className="lva-select-sm" value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Khoảng thời gian">
      {Object.entries(PERIOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  );

  return (
    <AdminLayout icon="layers" title="Tổng quan" description="Người dùng, nội dung và doanh thu của hệ thống, lấy trực tiếp từ backend."
      actions={periodSelect}>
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

        <section className="lva-grid-4">
          <div className="lva-card lva-stat"><small>Người dùng</small><strong>{userCount.toLocaleString("vi-VN")}</strong><span>+{periodSignups.toLocaleString("vi-VN")} trong {periodLabel.toLowerCase()}</span></div>
          <div className="lva-card lva-stat"><small>Bài báo</small><strong>{news.length >= NEWS_LIMIT ? `${NEWS_LIMIT}+` : news.length.toLocaleString("vi-VN")}</strong><span>Đang hiển thị trên trang Tin tức</span></div>
          <Link className="lva-card lva-stat lva-stat-link" to="/admin/orders"><small>Đơn thành công</small><strong>{completedOrders.length.toLocaleString("vi-VN")}</strong><span>{pendingOrders ? `${pendingOrders} đơn chờ thanh toán` : "Không có đơn chờ"}</span></Link>
          <Link className="lva-card lva-stat lva-stat-link" to="/admin/orders"><small>Doanh thu</small><strong>{formatVnd(revenue)}</strong><span>{formatVnd(periodRevenue)} trong {periodLabel.toLowerCase()}</span></Link>
        </section>

        <section className="lva-grid-main">
          <div className="lva-card">
            <div className="lva-card-head"><div><h2>Người dùng mới</h2><p>{periodLabel} · {periodSignups.toLocaleString("vi-VN")} tài khoản</p></div></div>
            <div className="lva-chart">
              <div className="lva-chart-y" aria-hidden="true"><span>{max}</span><span>{Math.round(max * .75)}</span><span>{Math.round(max * .5)}</span><span>{Math.round(max * .25)}</span><span>0</span></div>
              <svg viewBox="0 0 760 250" preserveAspectRatio="none" role="img" aria-label={`Biểu đồ người dùng mới ${periodLabel}`}>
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
            <div className="lva-card-head"><div><h2>Doanh thu</h2><p>{periodLabel} · {formatVnd(periodRevenue)}</p></div></div>
            <div className="lva-bars">
              {revenueSeries.map((item, i) => (
                <div className="lva-bar" key={item.key} title={`${item.label}: ${formatVnd(item.value)}`}>
                  <span style={{ visibility: item.value ? "visible" : "hidden" }}>{compactVnd(item.value)}</span>
                  <i className={item.value ? "" : "is-zero"} style={{ height: `${Math.max((item.value / revenueMax) * 100, item.value ? 6 : 2)}%` }} />
                  <small>{revenueSeries.length <= 10 || i % Math.ceil(revenueSeries.length / 6) === 0 ? item.label : ""}</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lva-grid-main">
          <div className="lva-card">
            <div className="lva-card-head"><div><h2>Hoạt động gần đây</h2><p>Đăng ký, bài báo và đơn hàng mới nhất</p></div></div>
            {activity.length ? (
              <div className="lva-table-wrap">
                <table className="lva-table">
                  <thead><tr><th>Thời gian</th><th>Hoạt động</th><th>Tài khoản</th><th>Chi tiết</th></tr></thead>
                  <tbody>
                    {activity.map((x, i) => (
                      <tr key={`${x.kind}-${x.at}-${i}`}>
                        <td style={{ whiteSpace: "nowrap" }}>{formatDateTime(x.at)}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{x.kind}</td>
                        <td><span className={`lva-badge ${x.tone}`}>{x.who}</span></td>
                        <td className="lva-cell-clip">{x.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className="lva-empty"><b>Chưa có hoạt động</b><span>Dữ liệu sẽ hiện khi có người đăng ký, bài báo hoặc đơn hàng.</span></div>}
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
    </AdminLayout>
  );
}
