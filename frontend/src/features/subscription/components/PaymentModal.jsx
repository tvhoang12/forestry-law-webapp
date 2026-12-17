import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getOrderDetails } from "../api/subscriptionApi";
import { ORDER_STATUS, isFinalOrderStatus, normalizeOrderStatus, orderStatusLabel } from "../orderStatus";
import { apiErrorText } from "../../../utils/apiErrors";
import ChatIcon from "../../chatbot/components/ChatIcon";
import "./PaymentModal.css";

export default function PaymentModal({ orderData, isOpen, onClose, onSuccess }) {
  const navigate = useNavigate();
  const [paymentStatus, setPaymentStatus] = useState("pending");
  const [checkError, setCheckError] = useState("");
  const [checking, setChecking] = useState(false);
  const [timeLeft, setTimeLeft] = useState(orderData?.expiresInSeconds || 900);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [copiedField, setCopiedField] = useState("");

  const orderCode = orderData?.orderCode;
  const bankInfo = orderData?.bankInfo;
  const qrCodeUrl = orderData?.qrCodeUrl;
  const expiresInSeconds = orderData?.expiresInSeconds || 900;

  const isFinal = isFinalOrderStatus(paymentStatus);

  /** Áp trạng thái đơn do máy chủ trả về: thành công, hoặc đơn bị hủy (cancelled/voided) thì dừng chờ */
  const applyOrder = (order) => {
    const status = normalizeOrderStatus(order?.paymentStatus);
    if (status === ORDER_STATUS.COMPLETED) {
      setPaymentStatus(ORDER_STATUS.COMPLETED);
      setCompletedOrder(order);
      if (onSuccess) onSuccess(order);
    } else if (status === ORDER_STATUS.CANCELLED || status === ORDER_STATUS.VOIDED) {
      setPaymentStatus(status);
    }
  };

  // Đơn mới: bắt đầu lại từ trạng thái chờ thanh toán.
  useEffect(() => {
    setPaymentStatus(ORDER_STATUS.PENDING);
    setCompletedOrder(null);
    setCheckError("");
    setQrFailed(false);
    setCopiedField("");
    setTimeLeft(expiresInSeconds);
  }, [orderCode, expiresInSeconds]);

  // Countdown timer
  useEffect(() => {
    if (!isOpen || isFinal) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, isFinal]);

  // Polling lắng nghe webhook SePay cập nhật trạng thái đơn hàng
  useEffect(() => {
    if (!isOpen || !orderCode || isFinal) return;

    let isSubscribed = true;

    const checkOrderStatus = async () => {
      try {
        const res = await getOrderDetails(orderCode);
        const order = res?.order || res?.data?.order || res?.data || res;
        if (!isSubscribed) return;
        setCheckError("");
        applyOrder(order);
      } catch (err) {
        // Lỗi tạm thời không chặn polling, nhưng hiện thông báo thật của máy chủ.
        if (isSubscribed) setCheckError(apiErrorText(err, "Không kiểm tra được trạng thái đơn hàng."));
      }
    };

    // Kiểm tra ngay khi mở modal, sau đó lặp lại mỗi 2.5 giây
    checkOrderStatus();
    const interval = setInterval(checkOrderStatus, 2500);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [isOpen, orderCode, isFinal, onSuccess]);

  if (!isOpen || !orderData) return null;

  const qrReady = Boolean(qrCodeUrl) && !qrFailed;
  const transferReady = Boolean(bankInfo?.accountNumber && bankInfo?.bankName);

  /** Sao chép một trường chuyển khoản để người dùng nhập tay khi không quét được QR */
  const copyField = async (field, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedField(field);
      setTimeout(() => setCopiedField(""), 1800);
    } catch {
      setCheckError("Trình duyệt không cho phép sao chép. Vui lòng chọn và copy thủ công.");
    }
  };

  const handleManualCheck = async () => {
    if (checking || !orderCode) return;
    setChecking(true);
    try {
      const res = await getOrderDetails(orderCode);
      const order = res?.order || res?.data?.order || res?.data || res;
      setCheckError("");
      applyOrder(order);
    } catch (err) {
      setCheckError(apiErrorText(err, "Không kiểm tra được trạng thái đơn hàng."));
    } finally {
      setTimeout(() => setChecking(false), 600);
    }
  };

  const formatMinutes = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const transferContent = bankInfo?.transferContent || orderCode;
  const copyButton = (field, value) => (
    <button type="button" className="moc-icon-button" onClick={() => copyField(field, value)}
      aria-label={copiedField === field ? "Đã sao chép" : "Sao chép"} title={copiedField === field ? "Đã sao chép" : "Sao chép"}>
      <ChatIcon name={copiedField === field ? "check" : "copy"} size={16} />
    </button>
  );

  return (
    <div className="moc-pay-backdrop" onClick={onClose}>
      <div className="moc-pay-card" role="dialog" aria-modal="true" aria-labelledby="moc-pay-title" onClick={(e) => e.stopPropagation()}>
        {paymentStatus === ORDER_STATUS.COMPLETED ? (
          <div className="moc-pay-done">
            <span className="moc-page-icon"><ChatIcon name="check" size={24} /></span>
            <h2 id="moc-pay-title">Thanh toán thành công</h2>
            <p>SePay đã xác nhận giao dịch. Gói dịch vụ đã được kích hoạt và token đã được cộng vào tài khoản.</p>
            <dl className="moc-pay-receipt">
              <div><dt>Gói đã mua</dt><dd>{orderData.planName}</dd></div>
              <div><dt>Token nhận được</dt><dd>+{Number(orderData.tokensGranted).toLocaleString("vi-VN")}</dd></div>
              <div><dt>Số tiền</dt><dd>{Number(orderData.amount).toLocaleString("vi-VN")} đ</dd></div>
              <div><dt>Mã giao dịch</dt><dd>{orderCode}</dd></div>
            </dl>
            <div className="moc-pay-actions">
              <button type="button" className="moc-secondary-action" onClick={() => {
                onClose();
                navigate(`/payment/result?orderCode=${encodeURIComponent(orderCode)}&status=success`);
              }}>Xem hóa đơn</button>
              <button type="button" className="moc-primary-action" onClick={onClose}>Hoàn tất</button>
            </div>
          </div>
        ) : (
          <>
            <header className="moc-pay-header">
              <div className="moc-pay-status">
                <span className="moc-pay-dot" aria-hidden="true" />
                <span>Đang chờ thanh toán</span>
                <span className="moc-pay-timer"><ChatIcon name="clock" size={14} /> {formatMinutes(timeLeft)}</span>
              </div>
              <h2 id="moc-pay-title">Thanh toán {orderData.planName}</h2>
              <p>Mở ứng dụng ngân hàng và quét mã VietQR. Số tiền và nội dung chuyển khoản đã có sẵn trong mã; gói được kích hoạt ngay khi SePay xác nhận.</p>
            </header>

            {!transferReady ? (
              <p className="moc-alert" role="alert">
                Máy chủ chưa cấu hình tài khoản nhận tiền SePay nên không tạo được mã QR cho đơn này. Vui lòng đóng và liên hệ quản trị viên.
              </p>
            ) : (
              <div className="moc-pay-grid">
                <figure className="moc-pay-qr">
                  {isFinal ? null : qrReady ? (
                    <img src={qrCodeUrl} onError={() => setQrFailed(true)}
                      alt={`Mã VietQR chuyển khoản ${Number(orderData.amount).toLocaleString("vi-VN")} đồng cho đơn ${orderCode}`} />
                  ) : (
                    <div className="moc-pay-qr-missing">
                      <ChatIcon name="info" size={20} />
                      <span>Không tải được mã QR. Hãy chuyển khoản theo thông tin bên cạnh.</span>
                    </div>
                  )}
                  <figcaption>Quét bằng ứng dụng ngân hàng</figcaption>
                </figure>

                <dl className="moc-pay-fields">
                  <div><dt>Ngân hàng</dt><dd><strong>{bankInfo.bankName}</strong></dd></div>
                  <div><dt>Số tài khoản</dt><dd><strong>{bankInfo.accountNumber}</strong>{copyButton("account", bankInfo.accountNumber)}</dd></div>
                  {bankInfo.accountHolder ? <div><dt>Chủ tài khoản</dt><dd>{bankInfo.accountHolder}</dd></div> : null}
                  <div><dt>Số tiền</dt><dd><strong className="moc-pay-amount">{Number(orderData.amount).toLocaleString("vi-VN")} đ</strong>{copyButton("amount", bankInfo.amount ?? orderData.amount)}</dd></div>
                  <div><dt>Nội dung chuyển khoản</dt><dd><strong>{transferContent}</strong>{copyButton("content", transferContent)}</dd></div>
                </dl>
              </div>
            )}

            {transferReady && (
              <p className="moc-pay-warning">Giữ nguyên nội dung <strong>{transferContent}</strong>. Sai nội dung thì hệ thống không khớp được giao dịch với đơn hàng.</p>
            )}

            {paymentStatus === ORDER_STATUS.CANCELLED || paymentStatus === ORDER_STATUS.VOIDED ? (
              <div className="moc-alert" role="alert">
                <strong>{orderStatusLabel(paymentStatus)}</strong>
                <p>
                  {paymentStatus === ORDER_STATUS.VOIDED
                    ? "SePay đã hủy giao dịch thanh toán của đơn này sau khi gói được kích hoạt. Đơn không còn được tính là đã thanh toán; quản trị viên sẽ xử lý gói liên quan."
                    : "Giao dịch của đơn này đã bị hủy trước khi gói được kích hoạt. Vui lòng tạo đơn mới nếu muốn thanh toán lại."}
                </p>
              </div>
            ) : (
              <p className="moc-library-notice moc-pay-listening" role="status">
                <span className="moc-pay-spinner" aria-hidden="true" />
                <span>Hệ thống đang tự kiểm tra phản hồi từ SePay.</span>
              </p>
            )}
            {checkError && <p className="moc-alert" role="alert">{checkError}</p>}

            <div className="moc-pay-actions">
              <button type="button" className="moc-secondary-action" onClick={onClose}>Đóng</button>
              <button type="button" className="moc-primary-action" onClick={handleManualCheck} disabled={checking}>
                <ChatIcon name="retry" size={16} /> {checking ? "Đang kiểm tra…" : "Kiểm tra lại"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
