import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getOrderDetails } from "../api/subscriptionApi";
import { ORDER_STATUS, isFinalOrderStatus, normalizeOrderStatus, orderStatusLabel } from "../orderStatus";
import { apiErrorText } from "../../../utils/apiErrors";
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

  return (
    <div className="payment-modal-backdrop" onClick={onClose}>
      <div className="payment-modal-card" onClick={(e) => e.stopPropagation()}>
        <button className="payment-modal-close font-mono" onClick={onClose} aria-label="Đóng">
          ĐÓNG
        </button>

        {paymentStatus === "completed" ? (
          <div className="payment-modal-success">
            <span className="payment-success-badge font-mono">XÁC THỰC: GIAO DỊCH HOÀN TẤT</span>
            <p className="payment-success-sub">
              Hệ thống SePay đã xác nhận thanh toán. Gói cước của bạn đã được kích hoạt và cộng token tức thì.
            </p>

            <div className="payment-receipt-box">
              <div className="receipt-row">
                <span>Gói cước đã mua:</span>
                <strong>{orderData.planName}</strong>
              </div>
              <div className="receipt-row">
                <span>Hạn mức Token nhận được:</span>
                <strong className="receipt-token font-mono">
                  +{Number(orderData.tokensGranted).toLocaleString("vi-VN")} Tokens
                </strong>
              </div>
              <div className="receipt-row">
                <span>Số tiền thanh toán:</span>
                <strong className="receipt-val font-mono">
                  {Number(orderData.amount).toLocaleString("vi-VN")} VNĐ
                </strong>
              </div>
              <div className="receipt-row">
                <span>Mã giao dịch:</span>
                <span className="receipt-code">{orderCode}</span>
              </div>
            </div>

            <div className="payment-success-actions">
              <button
                className="btn-modal-primary font-mono whitespace-nowrap"
                onClick={() => {
                  onClose();
                  navigate(`/payment/result?orderCode=${orderCode}&status=success`);
                }}
              >
                XEM HÓA ĐƠN & BIÊN NHẬN
              </button>
              <button className="btn-modal-secondary font-mono whitespace-nowrap" onClick={onClose}>
                HOÀN TẤT & BẮT ĐẦU SỬ DỤNG
              </button>
            </div>
          </div>
        ) : (
          <div className="payment-modal-body">
            <div className="payment-modal-header">
              <div className="payment-header-top">
                <span className="payment-status-pill">
                  <span className="pulsing-radar-dot"></span>
                  ĐANG CHỜ THANH TOÁN
                </span>
                <span className="payment-countdown">
                  Hết hạn trong: <strong>{formatMinutes(timeLeft)}</strong>
                </span>
              </div>
              <h3>Thanh toán {orderData.planName}</h3>
              <p className="payment-modal-desc">
                Mở ứng dụng ngân hàng, quét mã <strong>VietQR</strong> bên dưới rồi chuyển khoản.
                Số tiền và nội dung chuyển khoản đã được điền sẵn trong mã; gói cước kích hoạt
                ngay khi SePay xác nhận tiền vào đúng mã đơn này.
              </p>
            </div>

            {!transferReady ? (
              <div className="alert error">
                Máy chủ chưa cấu hình tài khoản nhận tiền SePay nên không tạo được mã QR cho đơn này.
                Vui lòng đóng và liên hệ quản trị viên.
              </div>
            ) : (
              <div className="payment-transfer-grid">
                <div className="payment-qr-col">
                  {isFinal ? null : qrReady ? (
                    <div className="payment-qr-frame">
                      <img
                        className="payment-qr-img"
                        src={qrCodeUrl}
                        alt={`Mã VietQR chuyển khoản ${Number(orderData.amount).toLocaleString("vi-VN")} VNĐ cho đơn ${orderCode}`}
                        onError={() => setQrFailed(true)}
                      />
                    </div>
                  ) : (
                    <div className="payment-qr-frame payment-qr-fallback">
                      <span className="font-mono">KHÔNG TẢI ĐƯỢC MÃ QR</span>
                      <p>Vui lòng chuyển khoản thủ công theo thông tin bên cạnh.</p>
                    </div>
                  )}
                  <span className="payment-qr-caption font-mono">QUÉT BẰNG ỨNG DỤNG NGÂN HÀNG</span>
                </div>

                <div className="payment-details-col">
                  <div className="payment-field-group">
                    <label>Ngân hàng:</label>
                    <div className="payment-field-val">
                      <strong className="font-mono">{bankInfo.bankName}</strong>
                    </div>
                  </div>

                  <div className="payment-field-group">
                    <label>Số tài khoản:</label>
                    <div className="payment-field-val">
                      <strong className="font-mono">{bankInfo.accountNumber}</strong>
                      <button
                        type="button"
                        className="btn-copy-field font-mono"
                        onClick={() => copyField("account", bankInfo.accountNumber)}
                      >
                        {copiedField === "account" ? "ĐÃ COPY" : "COPY"}
                      </button>
                    </div>
                  </div>

                  {bankInfo.accountHolder ? (
                    <div className="payment-field-group">
                      <label>Chủ tài khoản:</label>
                      <div className="payment-field-val">
                        <span className="field-data">{bankInfo.accountHolder}</span>
                      </div>
                    </div>
                  ) : null}

                  <div className="payment-field-group">
                    <label>Số tiền thanh toán:</label>
                    <div className="payment-field-val">
                      <span className="field-data amount-val">
                        {Number(orderData.amount).toLocaleString("vi-VN")} VNĐ
                      </span>
                      <button
                        type="button"
                        className="btn-copy-field font-mono"
                        onClick={() => copyField("amount", bankInfo.amount ?? orderData.amount)}
                      >
                        {copiedField === "amount" ? "ĐÃ COPY" : "COPY"}
                      </button>
                    </div>
                  </div>

                  <div className="payment-field-group">
                    <label>Nội dung chuyển khoản:</label>
                    <div className="payment-field-val">
                      <strong className="font-mono">{bankInfo.transferContent || orderCode}</strong>
                      <button
                        type="button"
                        className="btn-copy-field font-mono"
                        onClick={() => copyField("content", bankInfo.transferContent || orderCode)}
                      >
                        {copiedField === "content" ? "ĐÃ COPY" : "COPY"}
                      </button>
                    </div>
                  </div>

                  <p className="payment-transfer-warning">
                    Giữ nguyên nội dung chuyển khoản <strong>{bankInfo.transferContent || orderCode}</strong>.
                    Sai nội dung thì hệ thống không khớp được giao dịch với đơn hàng.
                  </p>
                </div>
              </div>
            )}

            {paymentStatus === ORDER_STATUS.CANCELLED || paymentStatus === ORDER_STATUS.VOIDED ? (
              <div className="alert error" role="alert">
                <strong>{orderStatusLabel(paymentStatus)}</strong>
                <div>
                  {paymentStatus === ORDER_STATUS.VOIDED
                    ? "SePay đã hủy giao dịch thanh toán của đơn này sau khi gói được kích hoạt. Đơn không còn được tính là đã thanh toán; quản trị viên sẽ xử lý gói cước liên quan."
                    : "Giao dịch của đơn này đã bị hủy trước khi gói được kích hoạt. Vui lòng tạo đơn mới nếu muốn thanh toán lại."}
                </div>
              </div>
            ) : (
              <div className="payment-listening-bar">
                <div className="listening-spinner"></div>
                <span>
                  Hệ thống đang tự động lắng nghe phản hồi từ SePay. Gói cước sẽ được kích hoạt ngay khi nhận được tiền.
                </span>
              </div>
            )}
            {checkError && (
              <div className="alert error" role="alert">
                {checkError}
              </div>
            )}

            <div className="payment-modal-footer">
              <button
                className="btn-modal-recheck font-mono whitespace-nowrap"
                onClick={handleManualCheck}
                disabled={checking}
              >
                {checking ? "ĐANG KIỂM TRA…" : "KIỂM TRA LẠI"}
              </button>

              <button
                className="btn-modal-cancel font-mono whitespace-nowrap"
                onClick={onClose}
              >
                ĐÓNG GIAO DỊCH
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

