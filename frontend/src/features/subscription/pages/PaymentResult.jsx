import React, { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { getOrderDetails } from "../api/subscriptionApi";
import { ORDER_STATUS, isFinalOrderStatus, normalizeOrderStatus, orderStatusLabel } from "../orderStatus";
import { apiErrorText } from "../../../utils/apiErrors";
import ChatIcon from "../../chatbot/components/ChatIcon";
import "./PaymentResult.css";

export default function PaymentResult() {
  const [searchParams] = useSearchParams();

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
      setErrorMsg("");
    } catch (err) {
      setErrorMsg(apiErrorText(err, "Không lấy được thông tin đơn hàng."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderCode) {
      fetchOrder(orderCode);

      const interval = setInterval(async () => {
        try {
          const res = await getOrderDetails(orderCode);
          const data = res?.data || res;
          setOrder(data);
          setErrorMsg("");
          if (isFinalOrderStatus(data?.paymentStatus)) clearInterval(interval);
        } catch (err) {
          setErrorMsg(apiErrorText(err, "Không lấy được thông tin đơn hàng."));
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

  const status = normalizeOrderStatus(order?.paymentStatus);
  const isCompleted = status === ORDER_STATUS.COMPLETED;
  const isVoided = status === ORDER_STATUS.VOIDED;
  const isCancelled = status === ORDER_STATUS.CANCELLED || (!order && initialStatus === "cancel");

  const state = isCompleted
    ? { tone: "success", icon: "check", title: "Thanh toán thành công", text: "Giao dịch qua SePay đã hoàn tất. Gói dịch vụ đã được kích hoạt và token đã được cộng vào tài khoản." }
    : isVoided
      ? { tone: "error", icon: "info", title: "Giao dịch bị hủy sau khi thanh toán", text: "SePay đã hủy giao dịch của đơn này sau khi gói được kích hoạt. Đơn không còn được tính là đã thanh toán; vui lòng liên hệ ban quản trị để được hỗ trợ." }
      : isCancelled
        ? { tone: "error", icon: "close", title: "Giao dịch đã hủy", text: "Bạn đã hủy phiên thanh toán hoặc phiên đã hết hạn. Giao dịch chưa bị trừ tiền, bạn có thể thử lại bất cứ lúc nào." }
        : { tone: "pending", icon: "clock", title: "Đang xác nhận thanh toán…", text: "Hệ thống đang đồng bộ dữ liệu giao dịch từ SePay. Vui lòng chờ trong giây lát hoặc xem lại lịch sử giao dịch." };

  const rows = [
    ["Mã đơn hàng", order?.orderCode || orderCode || "Không có"],
    ["Gói dịch vụ", order?.planName || "Gói dịch vụ AI"],
    ["Số tiền", order?.amount ? `${Number(order.amount).toLocaleString("vi-VN")} đ` : "Theo hóa đơn"],
    ["Token cộng vào tài khoản", `+${order?.tokensGranted ? Number(order.tokensGranted).toLocaleString("vi-VN") : "0"}`],
    ["Phương thức", "Chuyển khoản SePay VietQR"],
    ["Trạng thái", isCompleted ? "Thành công · Đã kích hoạt" : order ? orderStatusLabel(order.paymentStatus) : isCancelled ? "Đã hủy" : "Chưa xác định"],
    ...(order?.createdAt ? [["Thời gian", `${new Date(order.createdAt).toLocaleDateString("vi-VN")} ${new Date(order.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`]] : []),
  ];

  return (
    <section className="moc-library moc-pay-result" aria-labelledby="moc-pay-result-title">
      <Link className="moc-back-link" to="/pricing"><ChatIcon name="arrowLeft" size={16} /> Gói dịch vụ</Link>
      <div className={`moc-pay-result-card is-${state.tone}`}>
        <span className="moc-page-icon"><ChatIcon name={state.icon} size={24} /></span>
        <h1 id="moc-pay-result-title">{state.title}</h1>
        <p>{state.text}</p>
        {loading && <p className="moc-pay-result-loading" role="status">Đang tải thông tin đơn hàng…</p>}
        {errorMsg && <p className="moc-alert" role="alert">{errorMsg}</p>}

        <dl className="moc-pay-result-rows">
          {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>

        <div className="moc-pay-result-actions">
          <Link className="moc-secondary-action" to="/pricing">Về gói dịch vụ</Link>
          <Link className="moc-primary-action" to="/chatbot"><ChatIcon name="message" size={16} /> Hỏi Mộc</Link>
        </div>
      </div>
    </section>
  );
}
