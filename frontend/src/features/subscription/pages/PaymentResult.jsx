import React, { useEffect, useState } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";
import { getOrderDetails } from "../api/subscriptionApi";
import "./PricingPlans.css";

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const orderCode = searchParams.get("orderCode") || searchParams.get("order_invoice_number");
  const statusParam = searchParams.get("status") || "success";

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!orderCode) {
      setError("Không tìm thấy mã đơn hàng thanh toán.");
      setLoading(false);
      return;
    }

    const fetchOrder = async () => {
      try {
        const res = await getOrderDetails(orderCode);
        const orderData = res?.order || res?.data?.order || res?.data || res;
        setOrder(orderData);
      } catch (err) {
        // Nếu vừa thanh toán xong, webhook có thể cần 1-2s xử lý
        console.warn("Chưa tải được chi tiết đơn hàng:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
  }, [orderCode]);

  const isSuccess = statusParam === "success" || order?.paymentStatus === "completed";

  return (
    <div className="page pricing-page" style={{ minHeight: "80vh", padding: "60px 0" }}>
      <div className="container" style={{ maxWidth: "680px", margin: "0 auto" }}>
        <div
          style={{
            background: "#ffffff",
            borderRadius: "16px",
            border: "1px solid #e2e8f0",
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)",
            padding: "40px 32px",
            textAlign: "center",
          }}
        >
          {/* Header Icon */}
          <div
            style={{
              width: "72px",
              height: "72px",
              borderRadius: "50%",
              background: isSuccess ? "#ecfdf5" : "#fef2f2",
              color: isSuccess ? "#16a34a" : "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 20px auto",
            }}
          >
            <Icon name={isSuccess ? "check" : "alert"} size={40} />
          </div>

          <h2 style={{ fontSize: "24px", fontWeight: "700", color: "#0f172a", marginBottom: "8px" }}>
            {isSuccess ? "Thanh Toán Thành Công!" : "Giao Dịch Chưa Hoàn Tất"}
          </h2>
          <p style={{ color: "#64748b", fontSize: "15px", marginBottom: "32px", lineHeight: "1.5" }}>
            {isSuccess
              ? "Cảm ơn bạn đã tin tưởng dịch vụ. Gói cước của bạn đã được kích hoạt thành công cùng hạn mức Token AI tương ứng."
              : "Giao dịch thanh toán chưa được xác nhận hoặc đã bị hủy. Vui lòng kiểm tra lại trạng thái ngân hàng."}
          </p>

          {/* Bill / Invoice Receipt Card */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
              padding: "24px",
              textAlign: "left",
              marginBottom: "32px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px dashed #cbd5e1",
                paddingBottom: "14px",
                marginBottom: "16px",
              }}
            >
              <span style={{ fontSize: "13px", fontWeight: "600", color: "#64748b", textTransform: "uppercase" }}>
                Hóa đơn dịch vụ
              </span>
              <span
                style={{
                  fontSize: "12.5px",
                  fontWeight: "700",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  background: isSuccess ? "#dcfce7" : "#fee2e2",
                  color: isSuccess ? "#15803d" : "#b91c1c",
                }}
              >
                {order?.paymentStatus ? String(order.paymentStatus).toUpperCase() : (isSuccess ? "COMPLETED" : "PENDING")}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px", fontSize: "14.5px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#64748b" }}>Mã đơn hàng:</span>
                <strong style={{ color: "#1e293b", fontFamily: "monospace", fontSize: "14px" }}>
                  {orderCode || "---"}
                </strong>
              </div>

              {order?.planName && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b" }}>Gói cước:</span>
                  <strong style={{ color: "#0f172a" }}>{order.planName}</strong>
                </div>
              )}

              {order?.tokensGranted > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b" }}>Token được cộng:</span>
                  <strong style={{ color: "#0284c7" }}>
                    +{Number(order.tokensGranted).toLocaleString("vi-VN")} Tokens
                  </strong>
                </div>
              )}

              {order?.amount !== undefined && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b" }}>Tổng thanh toán:</span>
                  <strong style={{ color: "#15803d", fontSize: "16px" }}>
                    {Number(order.amount).toLocaleString("vi-VN")} VNĐ
                  </strong>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#64748b" }}>Cổng thanh toán:</span>
                <span style={{ color: "#1e293b", fontWeight: "500" }}>SePay PG (VietQR)</span>
              </div>

              {order?.createdAt && (
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b" }}>Thời gian:</span>
                  <span style={{ color: "#64748b" }}>
                    {new Date(order.createdAt).toLocaleString("vi-VN")}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <button
              onClick={() => navigate("/pricing")}
              style={{
                width: "100%",
                padding: "13px 24px",
                background: "#245c43",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                fontSize: "15px",
                fontWeight: "600",
                cursor: "pointer",
                transition: "background 0.2s ease",
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = "#1b4733")}
              onMouseOut={(e) => (e.currentTarget.style.background = "#245c43")}
            >
              Quay về trang gói cước
            </button>

            <button
              onClick={() => navigate("/dashboard")}
              style={{
                width: "100%",
                padding: "12px 24px",
                background: "transparent",
                color: "#475569",
                border: "1px solid #cbd5e1",
                borderRadius: "8px",
                fontSize: "14.5px",
                fontWeight: "500",
                cursor: "pointer",
              }}
            >
              Vào trang quản lý tài khoản
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

