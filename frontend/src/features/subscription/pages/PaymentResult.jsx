import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import Icon from "../../../components/Icon";
import { getOrderDetails } from "../api/subscriptionApi";
import "./PaymentResult.css";

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const orderCode = searchParams.get("orderCode") || searchParams.get("order_invoice_number") || "";
  const initialStatus = searchParams.get("status") || searchParams.get("payment") || "success";

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const fetchOrder = async (code) => {
    if (!code) {
      setLoading(false);
      return;
    }
    try {
      const res = await getOrderDetails(code);
      const data = res?.data || res;
      setOrder(data);
    } catch (err) {
      setErrorMsg("Không tìm thấy thông tin đơn hàng hoặc đơn hàng chưa được tạo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderCode) {
      fetchOrder(orderCode);

      // Polling nhẹ nếu đơn hàng đang ở trạng thái pending (chờ webhook hoàn tất)
      const interval = setInterval(async () => {
        try {
          const res = await getOrderDetails(orderCode);
          const data = res?.data || res;
          if (data?.paymentStatus === "completed") {
            setOrder(data);
            clearInterval(interval);
          }
        } catch {
          // ignore
        }
      }, 3000);

      const timeout = setTimeout(() => clearInterval(interval), 15000);
      return () => {
        clearInterval(interval);
        clearTimeout(timeout);
      };
    } else {
      setLoading(false);
    }
  }, [orderCode]);

  const isCompleted =
    order?.paymentStatus === "completed" ||
    initialStatus === "success";

  const isCancelled =
    initialStatus === "cancel" ||
    order?.paymentStatus === "cancelled";

  return (
    <div className="payment-result-page">
      <div className="payment-result-container">
        <div className="payment-bill-card">
          {/* Header */}
          <div className="bill-header">
            {isCompleted ? (
              <>
                <div className="bill-status-icon success">
                  <Icon name="check" size={38} />
                </div>
                <h1>Thanh Toán Thành Công!</h1>
                <p>Giao dịch qua Cổng thanh toán SePay PG đã hoàn tất thành công.</p>
                <div className="bill-success-banner success">
                  <Icon name="spark" size={18} />
                  <span>
                    🎉 Gói cước của bạn đã được kích hoạt và token đã được cộng trực tiếp vào tài khoản!
                  </span>
                </div>
              </>
            ) : isCancelled ? (
              <>
                <div className="bill-status-icon cancel">
                  <Icon name="x" size={38} />
                </div>
                <h1>Giao Dịch Đã Hủy</h1>
                <p>Bạn đã hủy phiên thanh toán hoặc phiên thanh toán đã hết hạn.</p>
                <div className="bill-success-banner error">
                  <span>Giao dịch chưa được trừ tiền. Bạn có thể quay lại trang gói cước để thử lại bất cứ lúc nào.</span>
                </div>
              </>
            ) : (
              <>
                <div className="bill-status-icon pending">
                  <Icon name="clock" size={38} />
                </div>
                <h1>Đang Xác Nhận Thanh Toán...</h1>
                <p>Hệ thống đang đồng bộ dữ liệu giao dịch từ SePay.</p>
                <div className="bill-success-banner pending">
                  <span>Vui lòng chờ trong giây lát hoặc kiểm tra lịch sử gói cước của bạn.</span>
                </div>
              </>
            )}
          </div>

          {/* Bill Details */}
          <div className="bill-details">
            <div style={{ marginBottom: "14px", fontWeight: "700", color: "#334155", fontSize: "15px" }}>
              Chi tiết hóa đơn thanh toán
            </div>

            <div className="bill-row">
              <span className="bill-label">Mã đơn hàng</span>
              <span className="bill-value" style={{ fontFamily: "monospace" }}>
                {order?.orderCode || orderCode || "N/A"}
              </span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Gói cước AI</span>
              <span className="bill-value">{order?.planName || "Gói dịch vụ AI"}</span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Số tiền thanh toán</span>
              <span className="bill-value highlight-price">
                {order?.amount ? `${Number(order.amount).toLocaleString("vi-VN")} đ` : "Theo hóa đơn"}
              </span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Token cấp vào tài khoản</span>
              <span className="bill-value highlight-token">
                +{order?.tokensGranted ? Number(order.tokensGranted).toLocaleString("vi-VN") : "0"} Token
              </span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Phương thức thanh toán</span>
              <span className="bill-value">Chuyển khoản SePay VietQR</span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Trạng thái đơn hàng</span>
              <span className="bill-value">
                <span className={`bill-badge ${isCompleted ? "success" : "pending"}`}>
                  {isCompleted ? "Thành công (Đã kích hoạt)" : isCancelled ? "Đã hủy" : "Đang xử lý"}
                </span>
              </span>
            </div>

            {order?.createdAt && (
              <div className="bill-row">
                <span className="bill-label">Thời gian giao dịch</span>
                <span className="bill-value">
                  {new Date(order.createdAt).toLocaleDateString("vi-VN")}{" "}
                  {new Date(order.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="bill-footer-actions">
            <button className="btn-bill-primary" onClick={() => navigate("/pricing")}>
              <Icon name="arrow" size={16} style={{ transform: "rotate(180deg)" }} />
              <span>Quay về trang gói cước</span>
            </button>

            <button className="btn-bill-secondary" onClick={() => navigate("/chatbot")}>
              <Icon name="bot" size={16} />
              <span>Bắt đầu hỏi đáp với Trợ lý AI</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

