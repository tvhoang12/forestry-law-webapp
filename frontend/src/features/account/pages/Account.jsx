import React, { useEffect, useState } from "react";
import {
  getMyPlan,
  getPlans,
  upgradePlan,
} from "../../subscription/api/subscriptionApi";
import { getUser, updateUser } from "../../user/api/userApi";
import {
  STORAGE_KEYS,
  getUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";
export default function Account() {
  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem("user") || "null"),
  );
  const currentUserId = user?.id ?? getCurrentUserId();
  const [plan, setPlan] = useState(null);
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState({});
  const [savedDocs] = useState(() => getUserItem(STORAGE_KEYS.SAVED_DOCS, currentUserId, []));
  const [chatCount] = useState(() => getUserItem(STORAGE_KEYS.AI_CHATS, currentUserId, []).length);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user?.id) return;
    getUser(user.id)
      .then((r) => {
        const x = r?.data || r;
        setForm({
          firstName: x.firstName || "",
          lastName: x.lastName || "",
          email: x.email || "",
          phoneNumber: x.phoneNumber || "",
        });
        setUser(x);
        localStorage.setItem("user", JSON.stringify(x));
      })
      .catch(() => {});
    getMyPlan()
      .then(setPlan)
      .catch((e) => setError(e.message));
    getPlans()
      .then((r) => setPlans(r?.plans || r?.data || []))
      .catch(() => {});
  }, []);
  if (!user)
    return (
      <div className="page">
        <div className="container">
          <div className="empty">Vui lòng đăng nhập để xem tài khoản.</div>
        </div>
      </div>
    );
  const save = async (e) => {
    e.preventDefault();
    try {
      const r = await updateUser(user.id, form);
      const x = r?.user || r?.data || r;
      setUser({ ...user, ...x });
      localStorage.setItem("user", JSON.stringify({ ...user, ...x }));
      setMsg("Đã cập nhật tài khoản.");
    } catch (e) {
      setError(e.message);
    }
  };
  const upgrade = async (p) => {
    try {
      const r = await upgradePlan(p);
      setPlan(await getMyPlan());
      setMsg(r?.message || "Đã nâng cấp gói.");
    } catch (e) {
      setError(e.message);
    }
  };
  const current = plan?.subscription?.plan || "free";
  return (
    <div className="page">
      <div className="container">
        <div className="page-hero">
          <span className="eyebrow dark">TÀI KHOẢN</span>
          <h1>Không gian cá nhân</h1>
          <p>Quản lý thông tin và quyền sử dụng trợ lý pháp luật AI.</p>
        </div>
        {msg && <div className="alert success">{msg}</div>}
        {error && <div className="alert error">{error}</div>}
        <div className="account-stats">
          <div><span>01</span><b>{savedDocs.length}</b><small>Văn bản đã lưu</small></div>
          <div><span>02</span><b>{chatCount}</b><small>Cuộc trò chuyện AI</small></div>
          <div><span>03</span><b>{current === "free" ? "FREE" : current.toUpperCase()}</b><small>Gói hiện tại</small></div>
        </div>
        <div className="account-grid">
          <form className="form-card" onSubmit={save}>
            <h2>Thông tin tài khoản</h2>
            <label>
              Họ
              <input
                value={form.firstName || ""}
                onChange={(e) =>
                  setForm({ ...form, firstName: e.target.value })
                }
              />
            </label>
            <label>
              Tên
              <input
                value={form.lastName || ""}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
            </label>
            <label>
              Số điện thoại
              <input
                value={form.phoneNumber || ""}
                onChange={(e) =>
                  setForm({ ...form, phoneNumber: e.target.value })
                }
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={form.email || ""}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
            <button className="btn btn-primary">Lưu thay đổi</button>
          </form>
          <div className="plan-card">
            <span className="eyebrow dark">GÓI HIỆN TẠI</span>
            <div className="plan-name">{current.toUpperCase()}</div>
            {plan && (
              <>
                <p>
                  Đã sử dụng: <b>{plan.usageToday?.used}</b> /{" "}
                  {plan.usageToday?.dailyLimit}
                </p>
                <div className="usage">
                  <span
                    style={{
                      width:
                        plan.usageToday?.dailyLimit === "Không giới hạn"
                          ? "20%"
                          : `${Math.min(100, (Number(plan.usageToday?.used || 0) / Math.max(1, Number(plan.usageToday?.dailyLimit || 1))) * 100)}%`,
                    }}
                  />
                </div>
                <small>Còn lại: {plan.usageToday?.remaining}</small>
              </>
            )}
          </div>
        </div>
        <section className="plans">
          <div className="section-head">
            <div>
              <span className="eyebrow dark">NÂNG CẤP</span>
              <h2>Các gói AI</h2>
            </div>
          </div>
          <div className="plan-grid">
            {plans.map((p) => (
              <div
                className={`price-card ${p.plan === current ? "current" : ""}`}
                key={p.plan}
              >
                <span>{p.plan === current ? "ĐANG SỬ DỤNG" : "GÓI AI"}</span>
                <h3>{p.plan}</h3>
                <strong>
                  {p.price === 0 ? "Miễn phí" : `$${p.price}/tháng`}
                </strong>
                <p>{p.description}</p>
                <button
                  disabled={p.plan === current}
                  className="btn btn-primary full"
                  onClick={() => upgrade(p.plan)}
                >
                  {p.plan === current ? "Gói hiện tại" : "Chọn gói này"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
