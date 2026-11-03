import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { createAppointment } from "../api/appointmentsApi";

const emptyForm = {
  fullName: "",
  phone: "",
  email: "",
  date: "",
  time: "",
  content: "",
};

function formatDate(date) {
  if (!date) return "";
  try {
    return new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return date;
  }
}

function readLocalHistory() {
  try {
    const raw = localStorage.getItem("lamluat_appointment_history");
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
  } catch {
    return [];
  }
}

export default function Appointments() {
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState("form");
  const [errors, setErrors] = useState({});
  const [requestCode, setRequestCode] = useState("");
  const [submittedForm, setSubmittedForm] = useState(emptyForm);
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [copied, setCopied] = useState(false);
  const [recentAppointments, setRecentAppointments] = useState(readLocalHistory);

  const minDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: "" }));
    }
  };

  const validate = () => {
    const next = {};
    const name = form.fullName.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    const content = form.content.trim();

    if (!name) {
      next.fullName = "Vui lòng nhập họ và tên.";
    } else if (name.length < 2) {
      next.fullName = "Họ và tên cần có ít nhất 2 ký tự.";
    }

    if (!phone) {
      next.phone = "Vui lòng nhập số điện thoại.";
    } else if (!/^(0|\+84)(\d[ .-]?){8,10}$/.test(phone)) {
      next.phone = "Số điện thoại chưa đúng định dạng (VD: 0901234567).";
    }

    if (!email) {
      next.email = "Vui lòng nhập email.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = "Email chưa đúng định dạng (VD: ban@domain.vn).";
    }

    if (!form.date) {
      next.date = "Vui lòng chọn ngày mong muốn tham vấn.";
    }
    if (!form.time) {
      next.time = "Vui lòng chọn khung giờ thích hợp.";
    }

    if (!content) {
      next.content = "Vui lòng nhập nội dung muốn được giải đáp.";
    } else if (content.length < 10) {
      next.content = "Nội dung cần có ít nhất 10 ký tự để chuyên viên chuẩn bị hồ sơ.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goConfirm = (event) => {
    event.preventDefault();
    if (validate()) {
      setStep("confirm");
    }
  };

  const submitAppointment = async () => {
    setSending(true);
    setSubmitError("");
    try {
      const result = await createAppointment({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        date: form.date,
        time: form.time,
        content: form.content.trim(),
      });
      const data = result?.data || result || {};
      const code = data.code || data.requestCode || data.referenceCode || data.id || data._id || "";
      const generatedCode = String(code || `LL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`);
      setRequestCode(generatedCode);

      try {
        const key = "lamluat_appointment_history";
        const old = JSON.parse(localStorage.getItem(key) || "[]");
        const list = Array.isArray(old) ? old : [];
        const nextItem = {
          id: generatedCode,
          requestCode: generatedCode,
          date: form.date,
          time: form.time,
          fullName: form.fullName.trim(),
          createdAt: new Date().toISOString(),
        };
        const updatedList = [nextItem, ...list].slice(0, 20);
        localStorage.setItem(key, JSON.stringify(updatedList));
        setRecentAppointments(updatedList.slice(0, 4));
      } catch { }

      setSubmittedForm({ ...form });
      setStep("success");
      setForm(emptyForm);
    } catch (error) {
      setSubmitError(`Chưa gửi được yêu cầu đến hệ thống. ${error?.message || "Vui lòng kiểm tra kết nối mạng rồi thử lại."}`);
    } finally {
      setSending(false);
    }
  };

  const copyCode = () => {
    if (!requestCode) return;
    try {
      navigator.clipboard.writeText(requestCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch { }
  };

  const fieldClass = (field) => errors[field] ? "editorial-field has-error" : "editorial-field";

  if (step === "success") {
    return (
      <div className="page appointment-page">
        <div className="container">
          <div className="appointment-success">
            <div className="success-icon"><span style={{ fontSize: "28px", fontWeight: "700", color: "#16a34a" }}>✓</span></div>
            <span className="eyebrow dark">YÊU CẦU ĐÃ ĐƯỢC TIẾP NHẬN</span>
            <h1>Đặt lịch thành công</h1>
            <p>Hệ thống đã phản hồi thành công với yêu cầu tư vấn của bạn. Hãy lưu lại mã yêu cầu để tiện đối chiếu khi cần.</p>
            <div className="success-code">
              <span>Mã yêu cầu</span>
              <b>{requestCode}</b>
            </div>
            <div className="success-meta">
              <div><span>Ngày hẹn: {formatDate(submittedForm.date) || "Thông tin đã được lưu"}</span></div>
              <div><span>Người phụ trách sẽ liên hệ lại với bạn.</span></div>
            </div>
            <div className="success-actions">
              <button className="btn btn-primary" onClick={() => setStep("form")}>Đặt lịch khác →</button>
              <Link className="btn btn-secondary" to="/">Về trang chủ</Link>
            </div>

            <div className="receipt-actions">
              <button
                type="button"
                className="btn-editorial-primary"
                onClick={() => setStep("form")}
              >
                Tạo lịch hẹn khác
              </button>
              <Link to="/" className="btn-editorial-secondary">
                Về trang chủ
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="page appointment-editorial-page">
      <div className="container">
        <div className="appointment-hero">
          <div>
            <span className="eyebrow dark">TƯ VẤN CHUYÊN GIA</span><div className="appointment-public-badge">Không cần đăng nhập để đặt lịch</div>
            <h1>Đặt lịch tư vấn<br /><em>pháp luật</em></h1>
            <p>Gửi câu hỏi và chọn thời gian phù hợp. Bạn có thể gửi yêu cầu trực tiếp mà không cần đăng nhập; người phụ trách pháp luật sẽ tiếp nhận và liên hệ lại với bạn.</p>
          </div>
          <div className="appointment-hero-note">
            <b>Quy trình đơn giản</b>
            <span>Điền thông tin → Xác nhận → Tiếp nhận</span>
          </div>
        </div>

        <div className="appointment-layout">
          <section className="appointment-form-card">
            <div className="appointment-form-head">
              <div>
                <span className="form-step">BƯỚC 01 / 02</span>
                <h2>Thông tin người liên hệ</h2>
                <p>Vui lòng cung cấp thông tin chính xác để chuyên gia có thể liên hệ lại.</p>
              </div>
              <div className="step-indicator"><i className="active" /><i /><i /></div>
            </div>

            <form onSubmit={goConfirm} noValidate className="editorial-booking-form">
              <div className="form-row-duo">
                <label className={fieldClass("fullName")}>
                  <span>Họ và tên <b>*</b></span>
                  <div className="input-shell"><input value={form.fullName} onChange={(e) => update("fullName", e.target.value)} placeholder="Nguyễn Văn A" autoComplete="name" /></div>
                  {errors.fullName && <small>{errors.fullName}</small>}
                </label>

                <label className={fieldClass("phone")}>
                  <span>Số điện thoại <b>*</b></span>
                  <div className="input-shell"><input value={form.phone} onChange={(e) => update("phone", e.target.value)} placeholder="090 123 4567" inputMode="tel" autoComplete="tel" /></div>
                  {errors.phone && <small>{errors.phone}</small>}
                </label>
                <label className={`${fieldClass("email")} appointment-field-wide`}>
                  <span>Email <b>*</b></span>
                  <div className="input-shell"><input value={form.email} onChange={(e) => update("email", e.target.value)} placeholder="tenban@gmail.com" type="email" autoComplete="email" /></div>
                  {errors.email && <small>{errors.email}</small>}
                </label>
              </div>

              <div className="form-row-duo">
                <label className={fieldClass("date")}>
                  <span>Ngày mong muốn <b>*</b></span>
                  <div className="input-shell"><input min={minDate} value={form.date} onChange={(e) => update("date", e.target.value)} type="date" /></div>
                  {errors.date && <small>{errors.date}</small>}
                </label>

                <label className={fieldClass("time")}>
                  <span>Khung giờ <b>*</b></span>
                  <div className="input-shell"><select value={form.time} onChange={(e) => update("time", e.target.value)}><option value="">Chọn khung giờ</option><option value="08:30 - 09:30">08:30 - 09:30</option><option value="09:30 - 10:30">09:30 - 10:30</option><option value="14:00 - 15:00">14:00 - 15:00</option><option value="15:00 - 16:00">15:00 - 16:00</option></select></div>
                  {errors.time && <small>{errors.time}</small>}
                </label>
              </div>

              <div className="form-row-single">
                <label className={fieldClass("content")}>
                  <div className="field-label-flex">
                    <span className="field-label-text">
                      Tóm tắt vấn đề cần tham vấn <abbr title="Bắt buộc" className="required-mark">*</abbr>
                    </span>
                    <span className="field-counter tabular-nums">{form.content.length} / 1000 ký tự</span>
                  </div>
                  <textarea
                    rows={5}
                    maxLength={1000}
                    className="field-textarea"
                    value={form.content}
                    onChange={(e) => update("content", e.target.value)}
                    placeholder="Mô tả cụ thể vướng mắc pháp lý: thủ tục giao thuê đất rừng, cấp phép khai thác, tranh chấp ranh giới, thẩm định hồ sơ môi trường rừng..."
                  />
                  {errors.content && <span className="field-error-msg">{errors.content}</span>}
                </label>
              </div>

              <div className="appointment-form-footer">
                <span>Thông tin chỉ được sử dụng cho mục đích tư vấn pháp luật.</span>
                <button className="btn btn-primary appointment-submit" type="submit">Kiểm tra thông tin →</button>
              </div>
            </form>
          </main>

          <aside className="appointment-aside">
            <div className="appointment-aside-card">
              <span className="eyebrow light">HỖ TRỢ PHÁP LUẬT</span>
              <h2>Bạn chưa biết<br />bắt đầu từ đâu?</h2>
              <p>Hãy mô tả vấn đề bằng ngôn ngữ dễ hiểu. Người phụ trách sẽ xem xét yêu cầu và trao đổi với bạn.</p>
              <div className="aside-points">
                <div>✓ <span>Thông tin liên hệ rõ ràng</span></div>
                <div>✓ <span>Chủ động chọn thời gian</span></div>
                <div>✓ <span>Gửi yêu cầu nhanh chóng</span></div>
              </div>
            </div>

            {recentAppointments.length > 0 && (
              <div className="aside-recent-card">
                <h3 className="recent-card-title">Lịch hẹn gần đây trên thiết bị</h3>
                <div className="recent-list">
                  {recentAppointments.map((item) => (
                    <div key={item.id} className="recent-item">
                      <div className="recent-topline">
                        <span className="recent-code tabular-nums">{item.requestCode}</span>
                        <span className="recent-time tabular-nums">{item.time}</span>
                      </div>
                      <div className="recent-date tabular-nums">{formatDate(item.date)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>

        {/* Modal: Confirmation Step */}
        {step === "confirm" && (
          <div className="appointment-modal-backdrop" role="dialog" aria-modal="true">
            <div className="appointment-modal">
              <button className="modal-close" onClick={() => setStep("form")} aria-label="Đóng">×</button>
              <span className="eyebrow dark">BƯỚC 02 / 02</span>
              <h2>Xác nhận thông tin</h2>
              <p className="modal-subtitle">Hãy kiểm tra lại thông tin trước khi gửi yêu cầu tư vấn.</p>
              <div className="confirm-summary">
                <div><span>Họ và tên</span><b>{form.fullName}</b></div>
                <div><span>Số điện thoại</span><b>{form.phone}</b></div>
                <div><span>Email</span><b>{form.email}</b></div>
                <div><span>Lịch mong muốn</span><b>{formatDate(form.date)} · {form.time}</b></div>
                <div className="confirm-content"><span>Nội dung</span><p>{form.content}</p></div>
              </div>
              <div className="confirm-notice"><span>Yêu cầu chỉ được xác nhận sau khi hệ thống phản hồi thành công. Email thông báo phụ thuộc cấu hình phía máy chủ.</span></div>
              <div className="modal-actions">
                {submitError && <div className="alert error" role="alert">{submitError}</div>}
                <button className="btn btn-secondary" onClick={() => setStep("form")} disabled={sending}>Chỉnh sửa</button>
                <button className="btn btn-primary" onClick={submitAppointment} disabled={sending}>{sending ? "Đang tiếp nhận..." : "Xác nhận gửi →"}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
