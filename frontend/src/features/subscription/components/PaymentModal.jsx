import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";
import { getOrderDetails, simulatePaymentSuccess } from "../api/subscriptionApi";
import "./PaymentModal.css";

export default function PaymentModal({ orderData, isOpen, onClose, onSuccess }) {
  const navigate = useNavigate();
  const [paymentStatus, setPaymentStatus] = useState("pending"); // pending | completed | failed
  const [copiedField, setCopiedField] = useState(null);
  const [checking, setChecking] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [timeLeft, setTimeLeft] = useState(900); // 15 phút đếm ngược
  const [completedOrder, setCompletedOrder] = useState(null);

  const orderCode = orderData?.orderCode;

  // Countdown timer
  useEffect(() => {
    if (!isOpen || paymentStatus === "completed") return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, paymentStatus]);

  // Polling lắng nghe webhook SePay cập nhật trạng thái đơn hàng
  useEffect(() => {
    if (!isOpen || !orderCode || paymentStatus === "completed") return;

    let isSubscribed = true;

    const checkOrderStatus = async () => {
      try {
        const res = await getOrderDetails(orderCode);
        const order = res?.order || res?.data?.order || res?.data || res;
        if (order && order.paymentStatus === "completed" && isSubscribed) {
          setPaymentStatus("completed");
          setCompletedOrder(order);
          if (onSuccess) onSuccess(order);
        }
      } catch (err) {
        // Lỗi tạm thời không chặn polling
      }
    };

    // Kiểm tra ngay khi mở modal, sau đó lặp lại mỗi 2.5 giây
    checkOrderStatus();
    const interval = setInterval(checkOrderStatus, 2500);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
    };
  }, [isOpen, orderCode, paymentStatus, onSuccess]);

  if (!isOpen || !orderData) return null;

  const handleCopy = (text, field) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleManualCheck = async () => {
    if (checking || !orderCode) return;
    setChecking(true);
    try {
      const res = await getOrderDetails(orderCode);
      const order = res?.order || res?.data?.order || res?.data || res;
      if (order && order.paymentStatus === "completed") {
        setPaymentStatus("completed");
        setCompletedOrder(order);
        if (onSuccess) onSuccess(order);
      }
    } catch (err) {
      console.warn("Chưa ghi nhận thanh toán:", err);
    } finally {
      setTimeout(() => setChecking(false), 600);
    }
  };

  // Mở cổng SePay PG chính thức trong tab mới
  const handleOpenSepayGateway = () => {
    if (!orderData.checkoutUrl || !orderData.formFields) return;

    const form = document.createElement("form");
    form.method = "POST";
    form.action = orderData.checkoutUrl;
    form.target = "_blank"; // Mở tab mới, popup vẫn chạy và lắng nghe
    form.style.display = "none";

    Object.entries(orderData.formFields).forEach(([key, value]) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = key;
      input.value = value !== null && value !== undefined ? String(value) : "";
      form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
    document.body.removeChild(form);
  };

  // Mô phỏng thanh toán thành công (Sandbox/Test Mode)
  const handleSimulatePayment = async () => {
    if (simulating || !orderCode) return;
    setSimulating(true);
    try {
      await simulatePaymentSuccess(orderCode);
      await handleManualCheck();
    } catch (err) {
      alert("Lỗi mô phỏng thanh toán: " + (err?.response?.data?.message || err.message));
    } finally {
      setSimulating(false);
    }
  };

  const formatMinutes = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const bankName = orderData.bankInfo?.bankName || "MBBank";
  const bankAccount = orderData.bankInfo?.bankAccount || "0987654321";
  const accountName = orderData.bankInfo?.accountName || "CONG TY LUAT LAM NGHIEP";
  const qrImage =
    orderData.qrCodeUrl ||
    `https://qr.sepay.vn/img?acc=${bankAccount}&bank=${bankName}&amount=${orderData.amount}&des=${orderCode}`;

  return (
    <div className="payment-modal-backdrop" onClick={onClose}>
      <div className="payment-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Nút đóng */}
        <button className="payment-modal-close" onClick={onClose} aria-label="Đóng">
          <Icon name="close" size={20} />
        </button>

        {paymentStatus === "completed" ? (
          /* ================= GIAO DIỆN KHI THANH TOÁN THÀNH CÔNG ================= */
          <div className="payment-modal-success">
            <div className="payment-success-icon-wrap">
              <Icon name="check" size={48} />
            </div>

            <span className="payment-success-badge">GIAO DỊCH HOÀN TẤT</span>
            <h2>Thanh Toán Thành Công!</h2>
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
                <strong style={{ color: "#0284c7" }}>
                  +{Number(orderData.tokensGranted).toLocaleString("vi-VN")} Tokens
                </strong>
              </div>
              <div className="receipt-row">
                <span>Số tiền thanh toán:</span>
                <strong style={{ color: "#15803d", fontSize: "16px" }}>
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
                className="btn-modal-primary"
                onClick={() => {
                  onClose();
                  navigate(`/payment/result?orderCode=${orderCode}&status=success`);
                }}
              >
                Xem Hóa Đơn & Biên Nhận
              </button>
              <button className="btn-modal-secondary" onClick={onClose}>
                Hoàn tất & Bắt đầu sử dụng
              </button>
            </div>
          </div>
        ) : (
          /* ================= GIAO DIỆN CHỜ THANH TOÁN (POPUP CHÍNH) ================= */
          <div className="payment-modal-body">
            {/* Header */}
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
                Quét mã <strong>VietQR</strong> bên dưới bằng bất kỳ ứng dụng Ngân hàng nào để kích hoạt gói tức thì.
              </p>
            </div>

            {/* Layout 2 Cột: Bên trái là VietQR, bên phải là Thông tin Chuyển khoản */}
            <div className="payment-content-grid">
              {/* Cột 1: Mã QR VietQR */}
              <div className="payment-qr-col">
                <div className="vietqr-frame">
                  <img
                    src={qrImage}
                    alt={`VietQR thanh toán ${orderCode}`}
                    className="vietqr-image"
                  />
                  <div className="vietqr-footer">
                    <Icon name="spark" size={14} style={{ color: "#245c43" }} />
                    <span>Quét mã VietQR trên mọi App Ngân hàng</span>
                  </div>
                </div>
              </div>

              {/* Cột 2: Chi tiết chuyển khoản */}
              <div className="payment-details-col">
                <div className="payment-field-group">
                  <label>Ngân hàng thụ hưởng:</label>
                  <div className="payment-field-val">
                    <strong>{bankName}</strong>
                  </div>
                </div>

                <div className="payment-field-group">
                  <label>Số tài khoản:</label>
                  <div className="payment-field-row">
                    <span className="field-data font-mono">{bankAccount}</span>
                    <button
                      className="btn-copy-chip"
                      onClick={() => handleCopy(bankAccount, "acc")}
                      title="Sao chép số tài khoản"
                    >
                      <Icon name="copy" size={14} />
                      {copiedField === "acc" ? "Đã chép" : "Chép"}
                    </button>
                  </div>
                </div>

                <div className="payment-field-group">
                  <label>Chủ tài khoản:</label>
                  <div className="payment-field-val">
                    <span>{accountName}</span>
                  </div>
                </div>

                <div className="payment-field-group">
                  <label>Số tiền thanh toán:</label>
                  <div className="payment-field-row">
                    <span className="field-data amount-val">
                      {Number(orderData.amount).toLocaleString("vi-VN")} VNĐ
                    </span>
                    <button
                      className="btn-copy-chip"
                      onClick={() => handleCopy(orderData.amount, "amount")}
                      title="Sao chép số tiền"
                    >
                      <Icon name="copy" size={14} />
                      {copiedField === "amount" ? "Đã chép" : "Chép"}
                    </button>
                  </div>
                </div>

                <div className="payment-field-group highlight-memo">
                  <label>Nội dung chuyển khoản (Bắt buộc giữ nguyên):</label>
                  <div className="payment-field-row">
                    <strong className="field-data memo-val font-mono">{orderCode}</strong>
                    <button
                      className="btn-copy-chip active-copy"
                      onClick={() => handleCopy(orderCode, "memo")}
                      title="Sao chép nội dung chuyển khoản"
                    >
                      <Icon name="copy" size={14} />
                      {copiedField === "memo" ? "Đã chép!" : "Chép mã"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Thanh trạng thái kiểm tra tự động */}
            <div className="payment-listening-bar">
              <div className="listening-spinner"></div>
              <span>
                Hệ thống đang tự động lắng nghe phản hồi từ SePay. Gói cước sẽ được kích hoạt ngay khi nhận được tiền.
              </span>
            </div>

            {/* Các nút hành động */}
            <div className="payment-modal-footer">
              <button
                className="btn-sepay-gateway"
                onClick={handleOpenSepayGateway}
                title="Mở cổng SePay PG trong tab mới để thanh toán"
              >
                <Icon name="shield" size={16} />
                Mở Cổng Thanh Toán SePay (Tab mới)
              </button>

              <button
                className="btn-check-manual"
                onClick={handleManualCheck}
                disabled={checking}
              >
                <Icon name="refresh" size={16} className={checking ? "rotating" : ""} />
                {checking ? "Đang đối soát..." : "Tôi đã chuyển khoản"}
              </button>
            </div>

            {/* Sandbox Simulation Helper (Chỉ hiển thị để test tiện lợi) */}
            <div className="payment-test-box">
              <button
                className="btn-test-simulate"
                onClick={handleSimulatePayment}
                disabled={simulating}
              >
                ⚡ {simulating ? "Đang xử lý mô phỏng..." : "Mô phỏng SePay đã nhận tiền (Sandbox Test)"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

