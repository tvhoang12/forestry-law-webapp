import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getPlans, getMyPlan, upgradePlan, getMyOrders, createSepayCheckout } from "../api/subscriptionApi";
import PaymentModal from "../components/PaymentModal";
import "./PricingPlans.css";

const PLAN_TIERS = {
  free: 0,
  plus: 1,
  pro: 2,
  max: 3,
};

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export default function PricingPlans() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [user, setUser] = useState(getUser());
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

      if (myPlanRes.status === "fulfilled" && myPlanRes.value) {
        setMyPlan(myPlanRes.value);
      }

      if (ordersRes.status === "fulfilled" && ordersRes.value) {
        const rawOrders = ordersRes.value?.orders || ordersRes.value?.data || [];
        setOrders(Array.isArray(rawOrders) ? rawOrders : []);
      }
    } catch (err) {
      setError("Không thể tải thông tin gói cước. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    // Thông báo nếu người dùng quay lại từ cổng thanh toán
    if (searchParams.get("payment") === "success") {
      setMsg("Thanh toán thành công! Gói cước của bạn đã được kích hoạt và token đã được cộng vào tài khoản.");
    } else if (searchParams.get("payment") === "cancel") {
      setError("Giao dịch thanh toán đã được hủy bỏ.");
    }
  }, [searchParams]);

  const handlePaymentSuccess = async (completedOrder) => {
    setMsg(
      `Thanh toán thành công gói ${completedOrder?.planName || ""}! Tài khoản đã được kích hoạt và cộng +${Number(
        completedOrder?.tokensGranted || 0
      ).toLocaleString("vi-VN")} Tokens.`
    );
    await loadData();
    window.scrollTo({ top: 120, behavior: "smooth" });
  };

  const handleSubscribe = async (plan) => {
    if (!user) {
      navigate("/login?redirect=/pricing");
      return;
    }

    const planCode = typeof plan === "object" && plan !== null ? plan.code : plan;
    const planObj = typeof plan === "object" && plan !== null ? plan : plans.find(p => p.code === planCode);
    const isFree = planObj ? Number(planObj.price) <= 0 : planCode === "free";

    setSubmittingPlan(planCode);
    setMsg("");
    setError("");

    try {
      if (planCode === "free") {
        const res = await upgradePlan(planCode);
        const successMsg =
          res?.message ||
          `Đăng ký thành công gói ${planCode.toUpperCase()}! Email xác nhận đã được gửi về hòm thư của bạn.`;
        setMsg(successMsg);
        await loadData();
        window.scrollTo({ top: 120, behavior: "smooth" });
        return;
      }

      // Khởi tạo phiên thanh toán SePay PG
      const checkoutRes = await createSepayCheckout(planCode);
      const data = checkoutRes?.data || checkoutRes;

      if (data?.isFree) {
        setMsg(data?.message || "Đăng ký gói cước thành công!");
        await loadData();
        return;
      }

      const { checkoutUrl, checkoutFormfields } = data;
      if (!checkoutUrl || !checkoutFormfields) {
        throw new Error("Không thể tạo liên kết thanh toán SePay. Vui lòng thử lại sau.");
      }

      // Tự động tạo và submit form POST sang cổng thanh toán SePay hiển thị mã VietQR
      const form = document.createElement("form");
      form.method = "POST";
      form.action = checkoutUrl;
      form.style.display = "none";

      Object.entries(checkoutFormfields).forEach(([key, value]) => {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = key;
        input.value = value != null ? String(value) : "";
        form.appendChild(input);
      });

      document.body.appendChild(form);
      form.submit();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        "Lỗi khi khởi tạo cổng thanh toán SePay. Vui lòng thử lại.",
      );
      setSubmittingPlan(null);
    }
  };

  const currentPlanCode = (myPlan?.subscription?.plan || "free").toLowerCase();
  const isUnlimited = myPlan?.subscription?.isUnlimited;
  const tokenBalance = isUnlimited ? "Không giới hạn" : (myPlan?.tokenBalance ?? myPlan?.subscription?.tokenBalance ?? 10000).toLocaleString("vi-VN");
  const minTokenAsk = myPlan?.minTokenAsk ?? myPlan?.subscription?.minTokenAsk ?? 50;
  const canPropose = Boolean(myPlan?.canProposeContent || myPlan?.subscription?.canProposeContent);

  // Filter 3 core tiers: plus, pro, max (and free if needed)
  const corePlans = plans.filter((p) => ["plus", "pro", "max"].includes(p.code?.toLowerCase()));
  const displayPlans = corePlans.length > 0 ? corePlans : plans;

  return (
    <div className="page pricing-page">
      <div className="container">
        {/* Hero Section */}
        <div className="pricing-hero">
          <h1>Gói cước Trợ lý AI Lâm nghiệp</h1>
          <p>
            Mỗi gói cước cung cấp định mức Token đo lường chuẩn xác từ mô hình <strong>Qwen 3.5-4B</strong>.
            Đặc biệt, từ gói <strong>PRO</strong> trở lên, bạn được trao đặc quyền đề xuất bài viết và tài liệu cho Admin xét duyệt lên Cổng thông tin.
          </p>
        </div>

        {msg && <div className="alert success font-mono">{msg}</div>}
        {error && <div className="alert error font-mono">{error}</div>}

        {/* User Balance Overview Bar */}
        {user && (
          <div className="pricing-balance-bar">
            <div className="pricing-balance-info">
              <h4>Gói cước hiện tại của bạn</h4>
              <div className="pricing-balance-stat">
                <span className="font-mono">{(myPlan?.subscription?.plan || "free").toUpperCase()}</span>
                <span className="pricing-badge active-plan font-mono">ĐANG KÍCH HOẠT</span>
                {canPropose && (
                  <span className="pricing-badge perk-allowed font-mono">
                    ĐƯỢC ĐỀ XUẤT TIN TỨC &amp; TÀI LIỆU
                  </span>
                )}
              </div>
              {myPlan?.subscription?.expiresAt && (
                <div style={{ marginTop: "6px", fontSize: "12.5px", color: "var(--color-muted)" }}>
                  <span>Chu kỳ kết thúc: </span>
                  <strong style={{ color: "var(--color-ink)" }}>
                    00:00:00 UTC ngày {new Date(myPlan.subscription.expiresAt).toLocaleDateString("vi-VN", { timeZone: "UTC" })}
                  </strong>
                </div>
              )}
            </div>
            <div style={{ textAlign: "right" }}>
              <h4>Số dư Token trong ngày</h4>
              <div style={{ fontSize: "24px", fontWeight: "800", color: "var(--color-accent)" }}>
                {tokenBalance} <small style={{ fontSize: "14px", color: "var(--color-muted)" }}>Tokens</small>
              </div>
              <small style={{ color: "var(--color-muted)" }}>
                Reset vào <strong>00:00:00 UTC</strong> mỗi ngày / Chặn dưới: <strong>{minTokenAsk} tokens/câu</strong>
              </small>
            </div>
          </div>
        )}

        {/* 3 Core Subscription Tiers Grid */}
        <div className="pricing-grid-3">
          {displayPlans.map((plan) => {
            const planTier = PLAN_TIERS[plan.code?.toLowerCase()] ?? 0;
            const userTier = PLAN_TIERS[currentPlanCode] ?? 0;
            const isCurrent = currentPlanCode === plan.code?.toLowerCase();
            const isFeatured = plan.code?.toLowerCase() === "pro";
            const isLowerTier = userTier > 0 && planTier < userTier;
            const isHigherTier = planTier > userTier;
            const priceFormatted =
              Number(plan.price) === 0
                ? "Miễn phí"
                : `${Number(plan.price).toLocaleString("vi-VN")} đ`;

            let btnLabel = `Đăng ký ${plan.name}`;
            let btnDisabled = submittingPlan === plan.code;

            if (isCurrent) {
              btnLabel = "Gói đang sử dụng";
              btnDisabled = true;
            } else if (isLowerTier) {
              btnLabel = "Không thể hạ cấp";
              btnDisabled = true;
            } else if (isHigherTier && userTier > 0) {
              btnLabel = `Nâng cấp lên ${plan.name}`;
            }

            return (
              <div
                key={plan.code}
                className={`pricing-card-v2 ${isFeatured ? "featured" : ""} ${isCurrent ? "current-user-plan" : ""
                  } ${isLowerTier ? "disabled-card" : ""}`}
              >
                {isFeatured && <div className="featured-pill font-mono">GỢI Ý PHỔ BIẾN NHẤT</div>}

                <div className="card-header-v2">
                  <div className="font-mono" style={{ fontSize: "11px", letterSpacing: "0.08em", fontWeight: 700, color: "var(--color-accent)" }}>
                    GÓI {plan.code?.toUpperCase()}
                  </div>
                  <div className="card-title-v2">{plan.name}</div>
                  <div className="card-desc-v2">{plan.description}</div>
                </div>

                <div className="card-price-v2">
                  <span className="price-number-v2">{priceFormatted}</span>
                  {Number(plan.price) > 0 && <span className="price-cycle-v2">/ tháng</span>}
                </div>

                <div className="token-highlight-box font-mono">
                  <span>Hạn mức Token:</span>
                  <strong>+{Number(plan.tokenQuota).toLocaleString("vi-VN")} Tokens / ngày</strong>
                  <div style={{ fontSize: "11px", color: "var(--color-muted)", marginTop: "3px" }}>Reset vào 00:00:00 UTC mỗi ngày</div>
                </div>

                <ul className="feature-list-v2">
                  {plan.canProposeContent && (
                    <li className="feature-item-v2 highlight-perk">
                      <span>Được quyền đề xuất bài viết tin tức &amp; tài liệu cho Admin xét duyệt</span>
                    </li>
                  )}
                  {Array.isArray(plan.features) &&
                    plan.features.map((feat, idx) => (
                      <li key={idx} className="feature-item-v2">
                        <span>{feat}</span>
                      </li>
                    ))}
                </ul>

                <button
                  disabled={btnDisabled}
                  className={`pricing-btn-v2 ${isFeatured ? "primary" : "secondary"} font-mono`}
                  onClick={() => handleSubscribe(plan.code)}
                >
                  {submittingPlan === plan.code ? "ĐANG XỬ LÝ…" : btnLabel.toUpperCase()}
                </button>
              </div>
            );
          })}
        </div>

        {/* Payment & Security Notice */}
        <div style={{ background: "var(--color-surface)", border: "1px solid var(--color-rule)", borderRadius: "2px", padding: "18px 24px", marginBottom: "40px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--color-ink)", fontWeight: "700", fontSize: "14px" }} className="font-mono">
            <span>BẢO MẬT THANH TOÁN</span>
            <span>Thanh toán an toàn qua Cổng SePay Payment Gateway (VietQR)</span>
          </div>
          <p style={{ margin: "8px 0 0 0", color: "var(--color-muted)", fontSize: "13.5px", lineHeight: "1.6" }}>
            Hệ thống hỗ trợ thanh toán tự động qua cổng <b>SePay PG</b> bằng hình thức quét mã <b>VietQR</b>. Bạn sẽ được chuyển hướng tới giao diện thanh toán an toàn của SePay.<br />
            Sau khi hoàn tất chuyển khoản, hệ thống sẽ tự động kích hoạt gói cước, cộng hạn mức Token AI vào tài khoản và gửi email hóa đơn xác nhận ngay lập tức.
          </p>
        </div>

        {/* User Purchase Orders Table */}
        {user && orders.length > 0 && (
          <div className="pricing-orders-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: "18px", color: "var(--color-ink)" }}>
                Lịch sử giao dịch &amp; đăng ký gói cước
              </h3>
              <span style={{ fontSize: "13px", color: "var(--color-muted)" }} className="font-mono">
                Tổng {orders.length} giao dịch
              </span>
            </div>
            <table className="pricing-orders-table">
              <thead>
                <tr>
                  <th>Mã đơn hàng</th>
                  <th>Gói cước</th>
                  <th>Số tiền</th>
                  <th>Token được cấp</th>
                  <th>Trạng thái</th>
                  <th>Ngày kích hoạt</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => (
                  <tr key={ord.id || ord.orderCode}>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: "600" }}>{ord.orderCode}</td>
                    <td><b>{ord.planName}</b></td>
                    <td>{Number(ord.amount).toLocaleString("vi-VN")} đ</td>
                    <td style={{ color: "var(--color-accent)", fontWeight: "700" }}>+{Number(ord.tokensGranted).toLocaleString("vi-VN")}</td>
                    <td>
                      <span className="pricing-badge active-plan font-mono">
                        {ord.paymentStatus === "completed" ? "THÀNH CÔNG" : ord.paymentStatus}
                      </span>
                    </td>
                    <td>{new Date(ord.createdAt).toLocaleDateString("vi-VN")} {new Date(ord.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* Payment Modal Popup */}
        <PaymentModal
          orderData={activeOrder}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={handlePaymentSuccess}
        />
      </div>
    </div>
  );
}

