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
                  Số dư Token: <b>{Number(plan.tokenBalance ?? plan.subscription?.tokenBalance ?? 10000).toLocaleString('vi-VN')} Tokens</b>
                </p>
                <p>
                  Tổng đã dùng: <b>{Number(plan.totalTokensUsed ?? plan.subscription?.totalTokensUsed ?? 0).toLocaleString('vi-VN')} Tokens</b>
                </p>
                <div style={{ margin: "12px 0" }}>
                  <small style={{ color: "#64748b" }}>
                    Chặn dưới mỗi câu hỏi: <strong>{plan.minTokenAsk ?? plan.subscription?.minTokenAsk ?? 50} tokens/câu</strong>
                  </small>
                </div>
                {plan.canProposeContent && (
                  <div style={{ background: "#e0f2fe", color: "#0369a1", padding: "6px 10px", borderRadius: "8px", fontSize: "12px", fontWeight: "700", marginTop: "10px" }}>
                    ⭐ ĐƯỢC ĐỀ XUẤT BÀI BÁO & TÀI LIỆU
                  </div>
                )}
                <div style={{ marginTop: "16px" }}>
                  <Link to="/pricing" className="btn btn-primary full" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
                    Nâng cấp gói cước mới
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
        <section className="plans">
          <div className="section-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span className="eyebrow dark">NÂNG CẤP</span>
              <h2>Các gói AI & Token</h2>
            </div>
            <Link to="/pricing" className="btn btn-secondary" style={{ textDecoration: "none" }}>
              Xem bảng giá chi tiết →
            </Link>
          </div>
          <div className="plan-grid">
            {plans.map((p) => {
              const pCode = p.code || p.plan;
              const pPrice = Number(p.price || 0);
              const formattedP = pPrice === 0 ? "Miễn phí" : `${pPrice.toLocaleString('vi-VN')} đ/tháng`;
              return (
                <div
                  className={`price-card ${pCode === current ? "current" : ""}`}
                  key={pCode}
                >
                  <span>{pCode === current ? "ĐANG SỬ DỤNG" : "GÓI AI"}</span>
                  <h3>{p.name || pCode}</h3>
                  <strong>{formattedP}</strong>
                  <div style={{ fontSize: "13px", color: "#0284c7", fontWeight: "700", margin: "6px 0" }}>
                    +{Number(p.tokenQuota || 10000).toLocaleString('vi-VN')} Tokens
                  </div>
                  <p>{p.description}</p>
                  <button
                    disabled={pCode === current}
                    className="btn btn-primary full"
                    onClick={() => upgrade(pCode)}
                  >
                    {pCode === current ? "Gói hiện tại" : "Chọn gói này"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
