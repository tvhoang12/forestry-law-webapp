import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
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
                <h1>Thanh toán thành công</h1>
                <div className="bill-status-badge success font-mono">
                  XÁC THỰC GIAO DỊCH THÀNH CÔNG
                </div>
                <p>Giao dịch qua Cổng thanh toán SePay PG đã hoàn tất thành công.</p>
                <div className="bill-success-banner success font-mono">
                  <span>
                    GÓI CƯỚC ĐÃ ĐƯỢC KÍCH HOẠT VÀ TOKEN ĐÃ CỘNG VÀO TÀI KHOẢN
                  </span>
                </div>
              </>
            ) : isCancelled ? (
              <>
                <h1>Giao dịch đã hủy</h1>
                <div className="bill-status-badge cancel font-mono">
                  GIAO DỊCH ĐÃ HỦY
                </div>
                <p>Bạn đã hủy phiên thanh toán hoặc phiên thanh toán đã hết hạn.</p>
                <div className="bill-success-banner error font-mono">
                  <span>GIAO DỊCH CHƯA ĐƯỢC TRỪ TIỀN. BẠN CÓ THỂ THỬ LẠI BẤT CỨ LÚC NÀO</span>
                </div>
              </>
            ) : (
              <>
                <h1>Đang xác nhận thanh toán…</h1>
                <div className="bill-status-badge pending font-mono">
                  ĐANG ĐỐI SOÁT THANH TOÁN
                </div>
                <p>Hệ thống đang đồng bộ dữ liệu giao dịch từ SePay.</p>
                <div className="bill-success-banner pending font-mono">
                  <span>VUI LÒNG CHỜ TRONG GIÂY LÁT HOẶC KIỂM TRA LỊCH SỬ GÓI CƯỚC</span>
                </div>
              </>
            )}
          </div>

          {/* Bill Details */}
          <div className="bill-details">
            <div style={{ marginBottom: "14px", fontWeight: "700", color: "var(--color-ink)", fontSize: "15px" }}>
              Chi tiết hóa đơn thanh toán
            </div>

            <div className="bill-row">
              <span className="bill-label">Mã đơn hàng</span>
              <span className="bill-value font-mono">
                {order?.orderCode || orderCode || "N/A"}
              </span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Gói cước AI</span>
              <span className="bill-value">{order?.planName || "Gói dịch vụ AI"}</span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Số tiền thanh toán</span>
              <span className="bill-value highlight-price font-mono">
                {order?.amount ? `${Number(order.amount).toLocaleString("vi-VN")} đ` : "Theo hóa đơn"}
              </span>
            </div>

            <div className="bill-row">
              <span className="bill-label">Token cấp vào tài khoản</span>
              <span className="bill-value highlight-token font-mono">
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
                <span className={`bill-badge ${isCompleted ? "success" : "pending"} font-mono`}>
                  {isCompleted ? "THÀNH CÔNG · ĐÃ KÍCH HOẠT" : isCancelled ? "ĐÃ HỦY" : "ĐANG XỬ LÝ"}
                </span>
              </span>
            </div>

            {order?.createdAt && (
              <div className="bill-row font-mono">
                <span className="bill-label">Thời gian giao dịch</span>
                <span className="bill-value">
                  {new Date(order.createdAt).toLocaleDateString("vi-VN")}{" "}
                  {new Date(order.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="bill-footer-actions font-mono">
            <button className="btn-bill-primary font-mono whitespace-nowrap" onClick={() => navigate("/pricing")}>
              <span>TRANG GÓI CƯỚC</span>
            </button>

            <button className="btn-bill-secondary font-mono whitespace-nowrap" onClick={() => navigate("/chatbot")}>
              <span>HỎI ĐÁP TRỢ LÝ AI</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

