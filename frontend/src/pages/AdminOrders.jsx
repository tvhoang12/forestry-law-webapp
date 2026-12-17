import React, { useEffect, useMemo, useState } from "react";
import AdminLayout, { AdminAlert } from "../components/admin/AdminLayout";
import { formatDateTime, formatVnd, isCompletedOrder, listOf } from "../components/admin/adminData";
import { getAdminOrders } from "../features/subscription/api/subscriptionApi";
import { normalizeOrderStatus, orderStatusLabel } from "../features/subscription/orderStatus";
import { apiErrorText } from "../utils/apiErrors";

const STATUS_TONE = { completed: "lva-badge-ok", pending: "lva-badge-warn", cancelled: "", voided: "lva-badge-rose" };
const METHOD_LABEL = { sepay_bank_transfer: "Chuyển khoản SePay", direct_activation: "Kích hoạt trực tiếp" };

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setOrders(listOf(await getAdminOrders(), "orders"));
    } catch (err) {
      setError(`Không tải được đơn hàng: ${apiErrorText(err, "Không rõ nguyên nhân.")}`);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const completed = useMemo(() => orders.filter(isCompletedOrder), [orders]);
  const revenue = completed.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  const pending = orders.filter((o) => normalizeOrderStatus(o.paymentStatus) === "pending").length;
  const statuses = useMemo(() => [...new Set(orders.map((o) => normalizeOrderStatus(o.paymentStatus)).filter(Boolean))], [orders]);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("vi");
    return orders.filter((o) => {
      if (status !== "all" && normalizeOrderStatus(o.paymentStatus) !== status) return false;
      if (!q) return true;
      return [o.orderCode, o.username, o.userAccountEmail, o.userEmail, o.planName, o.planCode]
        .some((v) => String(v || "").toLocaleLowerCase("vi").includes(q));
    });
  }, [orders, status, query]);

  return (
    <AdminLayout icon="card" title="Đơn hàng" description="Các lần mua gói dịch vụ, mới nhất trước. Backend trả tối đa 100 đơn gần nhất."
      actions={<button type="button" className="lva-btn lva-btn-secondary" onClick={load} disabled={loading}>{loading ? "Đang tải…" : "Tải lại"}</button>}>
      <AdminAlert>{error}</AdminAlert>

      <div className="lva-stack">
        <section className="lva-grid-3">
          <div className="lva-card lva-stat"><small>Doanh thu</small><strong>{formatVnd(revenue)}</strong><span>Từ {completed.length.toLocaleString("vi-VN")} đơn thành công</span></div>
          <div className="lva-card lva-stat"><small>Tổng đơn</small><strong>{orders.length.toLocaleString("vi-VN")}</strong><span>{orders.length >= 100 ? "Đang xem 100 đơn gần nhất" : "Tất cả đơn trong hệ thống"}</span></div>
          <div className="lva-card lva-stat"><small>Chờ thanh toán</small><strong>{pending.toLocaleString("vi-VN")}</strong><span>Đơn đã tạo mã QR, chưa nhận tiền</span></div>
        </section>

        <section className="lva-card">
          <div className="lva-toolbar" style={{ marginBottom: 20 }}>
            <input className="lva-input lva-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã đơn, tài khoản, email, gói…" aria-label="Tìm đơn hàng" />
            <div className="lva-filter">
              <label htmlFor="order-status">Trạng thái</label>
              <select id="order-status" className="lva-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">Tất cả</option>
                {statuses.map((s) => <option key={s} value={s}>{orderStatusLabel(s)}</option>)}
              </select>
            </div>
          </div>

          {loading ? <div className="lva-empty" role="status">Đang tải đơn hàng…</div>
            : visible.length ? (
              <div className="lva-table-wrap">
                <table className="lva-table">
                  <thead><tr><th>Mã đơn</th><th>Tài khoản</th><th>Gói</th><th style={{ textAlign: "right" }}>Số tiền</th><th>Trạng thái</th><th>Phương thức</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    {visible.map((o) => {
                      const key = normalizeOrderStatus(o.paymentStatus);
                      return (
                        <tr key={o.id || o.orderCode}>
                          <td><code className="lva-code">{o.orderCode}</code></td>
                          <td><b>{o.username || `User #${o.userId}`}</b><div className="lva-muted">{o.userAccountEmail || o.userEmail || "—"}</div></td>
                          <td>{o.planName || o.planCode}{Number(o.tokensGranted) > 0 && <div className="lva-muted">{Number(o.tokensGranted).toLocaleString("vi-VN")} token</div>}</td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{formatVnd(o.amount)}</td>
                          <td><span className={`lva-badge ${STATUS_TONE[key] ?? ""}`}>{orderStatusLabel(o.paymentStatus)}</span></td>
                          <td>{METHOD_LABEL[o.paymentMethod] || o.paymentMethod || "—"}</td>
                          <td style={{ whiteSpace: "nowrap" }}>{formatDateTime(o.createdAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <div className="lva-empty"><b>{orders.length ? "Không có đơn phù hợp" : "Chưa có đơn hàng"}</b><span>{orders.length ? "Thử đổi bộ lọc hoặc từ khóa." : "Đơn sẽ hiện ở đây khi người dùng mua gói."}</span></div>}
        </section>
      </div>
    </AdminLayout>
  );
}
