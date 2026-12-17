export const listOf = (r, key) => {
  if (Array.isArray(r)) return r;
  const source = (key && r?.[key]) || r?.data || r?.items || [];
  return Array.isArray(source) ? source : [];
};

export const roleOf = (user) => String(user?.role || "").toLowerCase();

export const toDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatVnd = (value) => `${Math.round(Number(value) || 0).toLocaleString("vi-VN")} ₫`;

export const formatDateTime = (value) => {
  const date = toDate(value);
  return date ? `${date.toLocaleDateString("vi-VN")} ${date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : "—";
};

export const isCompletedOrder = (order) => String(order?.paymentStatus || "").toLowerCase() === "completed";

const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const PERIOD_LABELS = { today: "Hôm nay", "7days": "7 ngày", month: "Tháng này" };

export function buildSeries(period, items, valueOf = () => 1) {
  const now = new Date();
  const buckets = [];
  if (period === "today") {
    for (let h = 0; h <= now.getHours(); h++) buckets.push({ key: `${dayKey(now)}-${pad(h)}`, label: `${pad(h)}h`, value: 0 });
  } else if (period === "7days") {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      buckets.push({ key: dayKey(d), label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, value: 0 });
    }
  } else {
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let day = 1; day <= lastDay; day++) {
      const d = new Date(now.getFullYear(), now.getMonth(), day);
      buckets.push({ key: dayKey(d), label: `${pad(day)}/${pad(d.getMonth() + 1)}`, value: 0 });
    }
  }
  const index = new Map(buckets.map((b) => [b.key, b]));
  for (const item of items) {
    const date = toDate(item?.createdAt);
    if (!date) continue;
    const key = period === "today" ? `${dayKey(date)}-${pad(date.getHours())}` : dayKey(date);
    const bucket = index.get(key);
    if (bucket) bucket.value += Number(valueOf(item)) || 0;
  }
  return buckets;
}
