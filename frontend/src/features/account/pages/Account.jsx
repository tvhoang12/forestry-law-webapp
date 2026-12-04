import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getMyPlan,
  getPlans,
  upgradePlan,
} from "../../subscription/api/subscriptionApi";
import { getUser, updateUser } from "../../user/api/userApi";
import { getSessionUser, updateSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";
export default function Account() {
  const navigate = useNavigate();
  const [user, setUser] = useState(getSessionUser);
  const [plan, setPlan] = useState(null);
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState({});
  const [savedDocs] = useState(() => { try { return JSON.parse(localStorage.getItem("lam-luat-saved-docs") || "[]"); } catch { return []; } });
  const [chatCount] = useState(() => { try { return JSON.parse(localStorage.getItem("lam-luat-ai-chats-v2") || "[]").length; } catch { return 0; } });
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
        updateSessionUser(x);
      })
      .catch((e) => setError(e.message));
    getMyPlan()
      .then(setPlan)
      .catch((e) => setError(e.message));
    getPlans()
      .then((r) => setPlans(r?.plans || r?.data || []))
      .catch((e) => setError(`Không tải được danh sách gói: ${apiErrorText(e, "Không rõ nguyên nhân.")}`));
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
      updateSessionUser(x);
      setMsg("Đã cập nhật tài khoản.");
    } catch (e) {
      setError(e.message);
    }
  };
  // Gói trả phí chỉ được nâng sau khi thanh toán qua cổng SePay ở trang /pricing.
  // Chỉ gói miễn phí được kích hoạt trực tiếp tại đây.
  const upgrade = async (p) => {
    if (Number(p.price) > 0) {
      navigate("/pricing");
      return;
    }
    try {
      const r = await upgradePlan(p.code);
      setPlan(await getMyPlan());
      setMsg(r?.message || "Đã kích hoạt gói.");
    } catch (e) {
      setError(e.message);
    }
  };
  const current = plan?.subscription?.plan || "free";
  return (
    <div className="page">
      <div className="container">
        <div className="page-hero">
          <h1>Không gian cá nhân</h1>
          <p>Quản lý thông tin và quyền sử dụng trợ lý pháp luật AI.</p>
        </div>
        {msg && <div className="alert success font-mono">{msg}</div>}
        {error && <div className="alert error font-mono">{error}</div>}
        <div className="account-stats font-mono">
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
            <button className="btn btn-primary font-mono">LƯU THAY ĐỔI</button>
          </form>
          <div className="plan-card">
            <div className="font-mono" style={{ fontSize: "11px", letterSpacing: "0.08em", fontWeight: 700, color: "var(--color-accent)" }}>GÓI HIỆN TẠI</div>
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
              <h2>Các gói cước AI</h2>
            </div>
          </div>
          <div className="plan-grid">
            {plans.map((p) => (
              <div
                className={`price-card ${p.code === current ? "current" : ""}`}
                key={p.code}
              >
                <span>{p.code === current ? "ĐANG SỬ DỤNG" : "GÓI AI"}</span>
                <h3>{p.name || p.code}</h3>
                <strong>
                  {Number(p.price) <= 0 ? "Miễn phí" : `${Number(p.price).toLocaleString("vi-VN")} VND`}
                </strong>
                <p>{p.description}</p>
                <button
                  disabled={p.code === current}
                  className="btn btn-primary full"
                  onClick={() => upgrade(p)}
                >
                  {p.code === current ? "Gói hiện tại" : Number(p.price) > 0 ? "Thanh toán để nâng cấp" : "Chọn gói này"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
