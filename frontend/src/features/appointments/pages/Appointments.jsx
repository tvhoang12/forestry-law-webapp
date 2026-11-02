import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../../components/Icon";
import { createAppointment } from "../api/appointmentsApi";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";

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
  return new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}


export default function Appointments() {
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState("form");
  const [errors, setErrors] = useState({});
  const [requestCode, setRequestCode] = useState("");
  const [submittedForm, setSubmittedForm] = useState(emptyForm);
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const minDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  const validate = () => {
    const next = {};
    const name = form.fullName.trim();
    const phone = form.phone.trim();
    const email = form.email.trim();
    const content = form.content.trim();

    if (!name) next.fullName = "Vui lòng nhập họ và tên.";
    else if (name.length < 2) next.fullName = "Họ và tên chưa hợp lệ.";

    if (!phone) next.phone = "Vui lòng nhập số điện thoại.";
    else if (!/^(0|\+84)(\d[ .-]?){8,10}$/.test(phone)) next.phone = "Số điện thoại chưa đúng định dạng.";

    if (!email) next.email = "Vui lòng nhập email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Email chưa đúng định dạng.";

    if (!form.date) next.date = "Vui lòng chọn ngày hẹn.";
    if (!form.time) next.time = "Vui lòng chọn khung giờ.";

    if (!content) next.content = "Vui lòng nhập nội dung muốn hỏi.";
    else if (content.length < 10) next.content = "Nội dung nên có ít nhất 10 ký tự.";

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const goConfirm = (event) => {
    event.preventDefault();
    if (validate()) setStep("confirm");
  };

  const submitAppointment = async () => {
    setSending(true);
    setSubmitError("");
    const currentUserId = getCurrentUserId();
    try {
      const result = await createAppointment({
        userId: currentUserId !== "guest" ? Number(currentUserId) : null,
        clientName: form.fullName.trim(),
        clientPhone: form.phone.trim(),
        clientEmail: form.email.trim(),
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        date: form.date,
        time: form.time,
        content: form.content.trim(),
        description: form.content.trim(),
      });
      const data = result?.data || result || {};
      const code = data.code || data.requestCode || data.referenceCode || data.id || data._id || "";
      setRequestCode(String(code || "Đã được hệ thống tiếp nhận"));
      // Lưu lịch sử đặt lịch theo User ID
      try {
        const old = getUserItem(STORAGE_KEYS.APPOINTMENTS, currentUserId, []);
        const list = Array.isArray(old) ? old : [];
        const next = [
          {
            id: String(code || Date.now()),
            requestCode: String(code || "Đã tiếp nhận"),
            date: form.date,
            time: form.time,
            createdAt: new Date().toISOString(),
          },
          ...list,
        ].slice(0, 20);
        setUserItem(STORAGE_KEYS.APPOINTMENTS, next, currentUserId);
      } catch { }
      setSubmittedForm({ ...form });
      setStep("success");
      setForm(emptyForm);
    } catch (error) {
      setSubmitError(`Chưa gửi được yêu cầu đến hệ thống. ${error?.message || "Vui lòng kiểm tra kết nối rồi thử lại."}`);
    } finally {
      setSending(false);
    }
  };

  const fieldClass = (field) => errors[field] ? "appointment-field has-error" : "appointment-field";

  if (step === "success") {
    return (
      <div className="page appointment-page">
        <div className="container">
          <div className="appointment-success">
            <div className="success-icon"><Icon name="shield" size={30} /></div>
            <span className="eyebrow dark">YÊU CẦU ĐÃ ĐƯỢC TIẾP NHẬN</span>
            <h1>Đặt lịch thành công</h1>
            <p>Hệ thống đã phản hồi thành công với yêu cầu tư vấn của bạn. Hãy lưu lại mã yêu cầu để tiện đối chiếu khi cần.</p>
            <div className="success-code">
              <span>Mã yêu cầu</span>
              <b>{requestCode}</b>
            </div>
            <div className="success-meta">
              <div><Icon name="calendar" size={17} /><span>{formatDate(submittedForm.date) || "Thông tin đã được lưu"}</span></div>
              <div><Icon name="message" size={17} /><span>Người phụ trách sẽ liên hệ lại với bạn.</span></div>
            </div>
            <div className="success-actions">
              <button className="btn btn-primary" onClick={() => setStep("form")}>Đặt lịch khác <Icon name="arrow" size={15} /></button>
              <Link className="btn btn-secondary" to="/">Về trang chủ</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page appointment-page">
      <div className="container">
        <div className="appointment-hero">
          <div>
            <span className="eyebrow dark">TƯ VẤN CHUYÊN GIA</span><div className="appointment-public-badge"><Icon name="shield" size={13} /> Không cần đăng nhập để đặt lịch</div>
            <h1>Đặt lịch tư vấn<br /><em>pháp luật</em></h1>
            <p>Gửi câu hỏi và chọn thời gian phù hợp. Bạn có thể gửi yêu cầu trực tiếp mà không cần đăng nhập; người phụ trách pháp luật sẽ tiếp nhận và liên hệ lại với bạn.</p>
          </div>
          <div className="appointment-hero-note">
            <div className="appointment-note-icon"><Icon name="calendar" size={22} /></div>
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

            <form onSubmit={goConfirm} noValidate>
              <div className="appointment-fields">
                <label className={fieldClass("fullName")}>
                  <span>Họ và tên <b>*</b></span>
                  <div className="input-shell"><Icon name="user" size={17} /><input value={form.fullName} onChange={(e) => update("fullName", e.target.value)} placeholder="Nguyễn Văn A" autoComplete="name" /></div>
                  {errors.fullName && <small>{errors.fullName}</small>}
                </label>
                <label className={fieldClass("phone")}>
                  <span>Số điện thoại <b>*</b></span>
                  <div className="input-shell"><Icon name="message" size={17} /><input value={form.phone} onChange={(e) => update("phone", e.target.value)} placeholder="090 123 4567" inputMode="tel" autoComplete="tel" /></div>
                  {errors.phone && <small>{errors.phone}</small>}
                </label>
                <label className={`${fieldClass("email")} appointment-field-wide`}>
                  <span>Email <b>*</b></span>
                  <div className="input-shell"><Icon name="message" size={17} /><input value={form.email} onChange={(e) => update("email", e.target.value)} placeholder="tenban@gmail.com" type="email" autoComplete="email" /></div>
                  {errors.email && <small>{errors.email}</small>}
                </label>
                <label className={fieldClass("date")}>
                  <span>Ngày mong muốn <b>*</b></span>
                  <div className="input-shell"><Icon name="calendar" size={17} /><input min={minDate} value={form.date} onChange={(e) => update("date", e.target.value)} type="date" /></div>
                  {errors.date && <small>{errors.date}</small>}
                </label>
                <label className={fieldClass("time")}>
                  <span>Khung giờ <b>*</b></span>
                  <div className="input-shell"><Icon name="calendar" size={17} /><select value={form.time} onChange={(e) => update("time", e.target.value)}><option value="">Chọn khung giờ</option><option value="08:30 - 09:30">08:30 - 09:30</option><option value="09:30 - 10:30">09:30 - 10:30</option><option value="14:00 - 15:00">14:00 - 15:00</option><option value="15:00 - 16:00">15:00 - 16:00</option></select></div>
                  {errors.time && <small>{errors.time}</small>}
                </label>
                <label className={`${fieldClass("content")} appointment-field-wide`}>
                  <span>Nội dung muốn hỏi <b>*</b></span>
                  <div className="textarea-shell"><textarea value={form.content} onChange={(e) => update("content", e.target.value)} rows="6" maxLength={1000} placeholder="Hãy mô tả ngắn gọn vấn đề pháp lý bạn đang quan tâm..." /><span>{form.content.length}/1000</span></div>
                  {errors.content && <small>{errors.content}</small>}
                </label>
              </div>

              <div className="appointment-form-footer">
                <span><Icon name="shield" size={15} /> Thông tin chỉ được sử dụng cho mục đích tư vấn.</span>
                <button className="btn btn-primary appointment-submit" type="submit">Kiểm tra thông tin <Icon name="arrow" size={16} /></button>
              </div>
            </form>
          </section>

          <aside className="appointment-aside">
            <div className="appointment-aside-card">
              <span className="eyebrow light">HỖ TRỢ PHÁP LUẬT</span>
              <h2>Bạn chưa biết<br />bắt đầu từ đâu?</h2>
              <p>Hãy mô tả vấn đề bằng ngôn ngữ dễ hiểu. Người phụ trách sẽ xem xét yêu cầu và trao đổi với bạn.</p>
              <div className="aside-points">
                <div><Icon name="check" size={18} /><span>Thông tin liên hệ rõ ràng</span></div>
                <div><Icon name="check" size={18} /><span>Chủ động chọn thời gian</span></div>
                <div><Icon name="check" size={18} /><span>Gửi yêu cầu nhanh chóng</span></div>
              </div>
            </div>
            <div className="appointment-aside-contact">
              <span>NGƯỜI PHỤ TRÁCH</span>
              <b>Bộ phận tư vấn pháp luật</b>
              <small>Thông tin email sẽ được xử lý ở phía hệ thống khi BE được kết nối.</small>
            </div>
          </aside>
        </div>

        {step === "confirm" && (
          <div className="appointment-modal-backdrop" role="dialog" aria-modal="true">
            <div className="appointment-modal">
              <button className="modal-close" onClick={() => setStep("form")} aria-label="Đóng"><Icon name="close" size={20} /></button>
              <div className="modal-icon"><Icon name="shield" size={22} /></div>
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
              <div className="confirm-notice"><Icon name="message" size={16} /><span>Yêu cầu chỉ được xác nhận sau khi hệ thống phản hồi thành công. Email thông báo phụ thuộc cấu hình phía máy chủ.</span></div>
              <div className="modal-actions">
                {submitError && <div className="alert error" role="alert">{submitError}</div>}
                <button className="btn btn-secondary" onClick={() => setStep("form")} disabled={sending}>Chỉnh sửa</button>
                <button className="btn btn-primary" onClick={submitAppointment} disabled={sending}>{sending ? "Đang tiếp nhận..." : "Xác nhận gửi"} {!sending && <Icon name="arrow" size={16} />}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
