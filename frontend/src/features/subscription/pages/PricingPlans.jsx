import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getPlans, getMyPlan, getMyOrders, createSepayCheckout } from "../api/subscriptionApi";
import PaymentModal from "../components/PaymentModal";
import { useSessionUser } from "../../../services/session";
import { orderStatusLabel, normalizeOrderStatus } from "../orderStatus";
import { apiErrorText } from "../../../utils/apiErrors";
import ChatIcon from "../../chatbot/components/ChatIcon";
import "./PricingPlans.css";

const PROPOSAL_PERK_PATTERN = /đề xuất/i;
const PLAN_TIERS = { free: 0, plus: 1, pro: 2, max: 3 };

const visibleFeatures = (features) =>
  (Array.isArray(features) ? features : []).filter((feat) => !PROPOSAL_PERK_PATTERN.test(String(feat)));
const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} đ`;
const dateTime = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : `${date.toLocaleDateString("vi-VN")} ${date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;
};

export default function PricingPlans() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useSessionUser();
  const userId = user?.id ?? null;
  const [plans, setPlans] = useState([]);
  const [myPlan, setMyPlan] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submittingPlan, setSubmittingPlan] = useState(null);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [activeOrder, setActiveOrder] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [plansRes, myPlanRes, ordersRes] = await Promise.allSettled([
        getPlans(),
        user ? getMyPlan() : Promise.resolve(null),
        user ? getMyOrders() : Promise.resolve(null),
      ]);
      if (plansRes.status === "fulfilled") {
        const rawPlans = plansRes.value?.plans || plansRes.value?.data || plansRes.value || [];
        setPlans(Array.isArray(rawPlans) ? rawPlans : []);
      }
      setMyPlan(myPlanRes.status === "fulfilled" ? myPlanRes.value || null : null);
      if (ordersRes.status === "fulfilled") {
        const rawOrders = ordersRes.value?.orders || ordersRes.value?.data || [];
        setOrders(Array.isArray(rawOrders) ? rawOrders : []);
      } else setOrders([]);
      const failures = [["danh sách gói", plansRes], ["gói hiện tại", myPlanRes], ["lịch sử đơn hàng", ordersRes]]
        .filter(([, result]) => result.status === "rejected")
        .map(([name, result]) => `Không tải được ${name}: ${apiErrorText(result.reason, "Không rõ nguyên nhân.")}`);
      if (failures.length) setError(failures.join(" "));
    } catch {
      setError("Không thể tải thông tin gói dịch vụ. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (searchParams.get("payment") === "success") {
      setMsg("Thanh toán thành công. Gói dịch vụ đã được kích hoạt và token đã được cộng vào tài khoản.");
    } else if (searchParams.get("payment") === "cancel") {
      setError("Giao dịch thanh toán đã được hủy.");
    }
  }, [searchParams, userId]);

  const handlePaymentSuccess = async (completedOrder) => {
    setMsg(`Thanh toán thành công gói ${completedOrder?.planName || ""}. Tài khoản đã được cộng +${Number(completedOrder?.tokensGranted || 0).toLocaleString("vi-VN")} token.`);
    await loadData();
  };

  const handleSubscribe = async (planCode) => {
    if (!user) {
      navigate("/login?next=chatbot", { state: { workspaceReturn: "/pricing" } });
      return;
    }
    setSubmittingPlan(planCode);
    setMsg("");
    setError("");
    try {
      const checkoutRes = await createSepayCheckout(planCode);
      const data = checkoutRes?.data || checkoutRes;
      setActiveOrder({
        orderCode: data.orderCode,
        planName: data.planName,
        amount: data.amount,
        tokensGranted: data.tokensGranted,
        qrCodeUrl: data.qrCodeUrl,
        bankInfo: data.bankInfo,
        expiresInSeconds: data.expiresInSeconds,
      });
      setIsModalOpen(true);
    } catch (err) {
      setError(apiErrorText(err, "Lỗi khi khởi tạo thanh toán SePay. Vui lòng thử lại."));
    } finally {
      setSubmittingPlan(null);
    }
  };

  const currentPlanCode = (myPlan?.subscription?.plan || "free").toLowerCase();
  const isUnlimited = myPlan?.subscription?.isUnlimited;
  const tokenBalance = isUnlimited ? "Không giới hạn" : (myPlan?.tokenBalance ?? myPlan?.subscription?.tokenBalance ?? 10000).toLocaleString("vi-VN");
  const minTokenAsk = myPlan?.minTokenAsk ?? myPlan?.subscription?.minTokenAsk ?? 50;
  const paidCodes = user ? ["plus", "pro", "max"] : ["free", "plus", "pro", "max"];
  const corePlans = paidCodes.map((code) => plans.find((p) => p.code?.toLowerCase() === code)).filter(Boolean);
  const displayPlans = corePlans.length > 0 ? corePlans : plans;
  const userTier = PLAN_TIERS[currentPlanCode] ?? 0;

  return (
    <section className={`moc-library moc-plans${user ? "" : " is-guest"}`} aria-labelledby="moc-plans-title">
      <header className="moc-page-heading">
        <div className="moc-page-icon"><ChatIcon name="card" size={24} /></div>
        <h1 id="moc-plans-title">Gói dịch vụ</h1>
        <p>Mở rộng hạn mức token mỗi ngày để hỏi đáp và tra cứu pháp luật lâm nghiệp chuyên sâu cùng Mộc.</p>
      </header>

      {msg && <p className="moc-library-notice" role="status"><ChatIcon name="check" size={20} /><span>{msg}</span></p>}
      {error && <p className="moc-alert" role="alert">{error}</p>}

      {user && (
        <div className="moc-plan-current">
          <div>
            <small>Gói hiện tại</small>
            <strong>{(myPlan?.subscription?.plan || "free").toUpperCase()}</strong>
            {myPlan?.subscription?.expiresAt && <span>Hết hạn {dateTime(myPlan.subscription.expiresAt)}</span>}
          </div>
          <div>
            <small>Số dư token trong ngày</small>
            <strong>{tokenBalance}{!isUnlimited && <em> token</em>}</strong>
            <span>Đặt lại lúc 00:00 UTC · Tối thiểu {minTokenAsk} token mỗi câu hỏi</span>
          </div>
        </div>
      )}

      {loading && !plans.length ? (
        <div className="moc-skeleton" aria-hidden="true"><i /><i /><i /></div>
      ) : (
        <ul className={`moc-plan-grid${displayPlans.length === 4 ? " has-four" : ""}`}>
          {displayPlans.map((plan) => {
            const code = plan.code?.toLowerCase();
            const planTier = PLAN_TIERS[code] ?? 0;
            const isCurrent = Boolean(user) && currentPlanCode === code;
            const isFeatured = code === "pro";
            const isFree = Number(plan.price) === 0;
            const isLowerTier = userTier > 0 && planTier < userTier;
            let label = `Đăng ký ${plan.name}`;
            let disabled = submittingPlan === plan.code;
            if (!user && isFree) { label = "Đăng ký miễn phí"; disabled = false; }
            else if (isCurrent) { label = "Gói đang sử dụng"; disabled = true; }
            else if (isFree) { label = "Gói mặc định"; disabled = true; }
            else if (isLowerTier) { label = "Không thể hạ cấp"; disabled = true; }
            else if (planTier > userTier && userTier > 0) label = `Nâng cấp lên ${plan.name}`;
            return (
              <li key={plan.code} className={["moc-plan-card", isFeatured && "is-featured", isCurrent && "is-current"].filter(Boolean).join(" ")}>
                <div className="moc-doc-meta">
                  <span>Gói {plan.code?.toUpperCase()}</span>
                  {isFeatured && <b>Phổ biến nhất</b>}
                  {isCurrent && <b>Đang dùng</b>}
                </div>
                <h2>{plan.name}</h2>
                {plan.description && <p>{plan.description}</p>}
                <div className="moc-plan-price">
                  <strong>{isFree ? "Miễn phí" : money(plan.price)}</strong>
                  {!isFree && <span>/ tháng</span>}
                </div>
                <div className="moc-plan-quota">
                  <ChatIcon name="layers" size={16} />
                  <span><b>+{Number(plan.tokenQuota).toLocaleString("vi-VN")}</b> token mỗi ngày</span>
                </div>
                <ul className="moc-plan-features">
                  {visibleFeatures(plan.features).map((feat, index) => (
                    <li key={index}><ChatIcon name="check" size={16} /> <span>{feat}</span></li>
                  ))}
                </ul>
                <button type="button" className={isFeatured && !disabled ? "moc-primary-action" : "moc-secondary-action"}
                  disabled={disabled} onClick={() => (!user && isFree ? navigate("/register?next=chatbot") : handleSubscribe(plan.code))}>
                  {submittingPlan === plan.code ? "Đang tạo đơn…" : label}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="moc-plan-note">
        <ChatIcon name="info" size={16} />
        <span>Thanh toán qua SePay bằng mã VietQR. Sau khi giao dịch được xác nhận, hệ thống tự kích hoạt gói, cộng token vào tài khoản và gửi email xác nhận.</span>
      </p>

      {user && orders.length > 0 && (
        <section className="moc-plan-orders" aria-labelledby="moc-plan-orders-title">
          <div className="moc-library-meta">
            <h2 id="moc-plan-orders-title">Lịch sử giao dịch</h2>
            <span>{orders.length} giao dịch</span>
          </div>
          <div className="moc-plan-table">
            <table>
              <thead>
                <tr><th>Mã đơn</th><th>Gói</th><th>Số tiền</th><th>Token</th><th>Trạng thái</th><th>Thời gian</th></tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id || order.orderCode}>
                    <td className="moc-plan-code">{order.orderCode}</td>
                    <td>{order.planName}</td>
                    <td>{money(order.amount)}</td>
                    <td>+{Number(order.tokensGranted).toLocaleString("vi-VN")}</td>
                    <td><span className={`moc-order-status is-${normalizeOrderStatus(order.paymentStatus) || "unknown"}`}>{orderStatusLabel(order.paymentStatus)}</span></td>
                    <td>{dateTime(order.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <PaymentModal orderData={activeOrder} isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={handlePaymentSuccess} />
    </section>
  );
}
