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
  const [copied, setCopied] = useState(false);
  const [recentAppointments, setRecentAppointments] = useState(readLocalHistory);

  const minDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (errors[field]) {
      setErrors((current) => ({ ...current, [field]: "" }));
    }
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
      <div className="page appointment-editorial-page">
        <div className="container appointment-narrow-container">
          <section className="appointment-receipt-card" aria-labelledby="receipt-title">
            <div className="receipt-status-mark" aria-hidden="true">✓</div>
            <h1 id="receipt-title" className="receipt-title">Đặt lịch tư vấn thành công</h1>
            <p className="receipt-subtitle">
              Hồ sơ đã được tiếp nhận vào sổ đăng ký tham vấn.
            </p>

            <div className="receipt-code-panel">
              <span className="receipt-code-label">Mã số hồ sơ tham vấn</span>
              <div className="receipt-code-row">
                <span className="receipt-code-value tabular-nums">{requestCode}</span>
                <button
                  type="button"
                  className="receipt-copy-btn"
                  onClick={copyCode}
                  aria-label="Sao chép mã hồ sơ"
                >
                  {copied ? "Đã sao chép" : "Sao chép mã"}
                </button>
              </div>
            </div>

            <div className="receipt-meta-grid">
              <div className="receipt-meta-cell">
                <span className="meta-label">Người liên hệ</span>
                <strong className="meta-value">{submittedForm.fullName || "Đã lưu"}</strong>
              </div>
              <div className="receipt-meta-cell">
                <span className="meta-label">Số điện thoại</span>
                <strong className="meta-value tabular-nums">{submittedForm.phone || "Đã lưu"}</strong>
              </div>
              <div className="receipt-meta-cell">
                <span className="meta-label">Địa chỉ email</span>
                <strong className="meta-value">{submittedForm.email || "Đã lưu"}</strong>
              </div>
              <div className="receipt-meta-cell">
                <span className="meta-label">Thời gian làm việc</span>
                <strong className="meta-value tabular-nums">
                  {formatDate(submittedForm.date)} ({submittedForm.time})
                </strong>
              </div>
            </div>

            <div className="receipt-note">
              <span>Lưu ý:</span> Bạn có thể lưu lại mã hồ sơ trên để tra cứu hoặc bổ sung tài liệu khi chuyên viên pháp chế liên hệ làm việc.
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
      </div >
    );
  }

  return (
    <div className="page appointment-editorial-page">
      <div className="page appointment-editorial-page">
        <div className="container">
          {/* Page Header / Hero with balanced typography scale */}
          <header className="appointment-header-block">
            <div className="appointment-header-meta">
              <span className="appointment-badge">Tham vấn chuyên môn</span>
              <span className="appointment-badge-sub">Mở công khai, không bắt buộc đăng nhập</span>
            </div>
            <h1 className="appointment-main-title">Đặt lịch tư vấn pháp luật lâm nghiệp</h1>
            <p className="appointment-main-lead">
              Đặt lịch làm việc cùng chuyên gia pháp chế lâm nghiệp để giải quyết nhanh vướng mắc thủ tục và hồ sơ.
            </p>
          </header>

          {/* 2-Column Asymmetrical Editorial Grid */}
          <div className="appointment-grid-layout">
            {/* Main Form Section */}
            <main className="appointment-form-panel">
              <div className="panel-step-banner">
                <span className="panel-step-label">Bước 1 trên 2</span>
                <h2 className="panel-step-title">Thông tin người liên hệ & lịch làm việc</h2>
              </div>

              <form onSubmit={goConfirm} noValidate className="editorial-booking-form">
                <div className="form-row-duo">
                  <form onSubmit={goConfirm} noValidate className="editorial-booking-form">
                    <div className="form-row-duo">
                      <label className={fieldClass("fullName")}>
                        <span className="field-label-text">
                          Họ và tên <abbr title="Bắt buộc" className="required-mark">*</abbr>
                        </span>
                        <input
                          type="text"
                          className="field-input"
                          value={form.fullName}
                          onChange={(e) => update("fullName", e.target.value)}
                          placeholder="Nguyễn Văn A"
                          autoComplete="name"
                        />
                        {errors.fullName && <span className="field-error-msg">{errors.fullName}</span>}
                      </label>


                      <label className={fieldClass("phone")}>
                        <span className="field-label-text">
                          Số điện thoại <abbr title="Bắt buộc" className="required-mark">*</abbr>
                        </span>
                        <input
                          type="tel"
                          className="field-input tabular-nums"
                          value={form.phone}
                          onChange={(e) => update("phone", e.target.value)}
                          placeholder="090 123 4567"
                          inputMode="tel"
                          autoComplete="tel"
                        />
                        {errors.phone && <span className="field-error-msg">{errors.phone}</span>}
                      </label>
                    </div>

                    <div className="form-row-single">
                      <label className={fieldClass("email")}>
                        <span className="field-label-text">
                          Địa chỉ email tiếp nhận tài liệu <abbr title="Bắt buộc" className="required-mark">*</abbr>
                        </span>
                        <input
                          type="email"
                          className="field-input"
                          value={form.email}
                          onChange={(e) => update("email", e.target.value)}
                          placeholder="diachi.email@coquan.vn"
                          autoComplete="email"
                        />
                        {errors.email && <span className="field-error-msg">{errors.email}</span>}
                      </label>
                    </div>

                    <div className="form-row-duo">
                    </div>

                    <div className="form-row-duo">
                      <label className={fieldClass("date")}>
                        <span className="field-label-text">
                          Ngày mong muốn <abbr title="Bắt buộc" className="required-mark">*</abbr>
                        </span>
                        <input
                          type="date"
                          min={minDate}
                          className="field-input tabular-nums"
                          value={form.date}
                          onChange={(e) => update("date", e.target.value)}
                        />
                        {errors.date && <span className="field-error-msg">{errors.date}</span>}
                      </label>


                      <label className={fieldClass("time")}>
                        <span className="field-label-text">
                          Khung giờ làm việc <abbr title="Bắt buộc" className="required-mark">*</abbr>
                        </span>
                        <select
                          className="field-select tabular-nums"
                          value={form.time}
                          onChange={(e) => update("time", e.target.value)}
                        >
                          <option value="">Chọn khung giờ</option>
                          <option value="08:30 - 09:30">Buổi sáng: 08:30 - 09:30</option>
                          <option value="09:30 - 10:30">Buổi sáng: 09:30 - 10:30</option>
                          <option value="14:00 - 15:00">Buổi chiều: 14:00 - 15:00</option>
                          <option value="15:00 - 16:00">Buổi chiều: 15:00 - 16:00</option>
                        </select>
                        {errors.time && <span className="field-error-msg">{errors.time}</span>}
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

                    <div className="form-footer-action-bar">
                      <p className="privacy-assurance-text">
                        Dữ liệu cá nhân và nội dung trao đổi được bảo mật tuyệt đối theo nguyên tắc hành nghề pháp lý.
                      </p>
                      <button type="submit" className="btn-editorial-primary">
                        <span>Kiểm tra thông tin</span>
                        <svg className="btn-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M3 8h10M9 4l4 4-4 4" />
                        </svg>
                      </button>
                    </div>
                  </form>
                </main>
            </main>

            {/* Editorial Advisory Aside */}
            <aside className="appointment-aside-panel" aria-label="Thông tin quy trình tham vấn">
              <div className="aside-guidance-card">
                <h2 className="aside-card-title">Quy trình làm việc</h2>
                <ol className="aside-steps-ledger">
                  <li className="ledger-step-item">
                    <span className="step-num tabular-nums">01</span>
                    <div className="step-body">
                      <strong className="step-heading">Tiếp nhận & phân loại</strong>
                      <p className="step-desc">Hệ thống phân luồng vụ việc tới chuyên gia chuyên trách theo đúng lĩnh vực quy định.</p>
                    </div>
                  </li>
                  <li className="ledger-step-item">
                    <span className="step-num tabular-nums">02</span>
                    <div className="step-body">
                      <strong className="step-heading">Đối chiếu hồ sơ</strong>
                      <p className="step-desc">Chuyên viên tổng hợp các điều luật, nghị định và thông tư hiện hành tương ứng.</p>
                    </div>
                  </li>
                  <li className="ledger-step-item">
                    <span className="step-num tabular-nums">03</span>
                    <div className="step-body">
                      <strong className="step-heading">Trao đổi tham vấn</strong>
                      <p className="step-desc">Tổ chức buổi làm việc trực tiếp hoặc trực tuyến theo đúng khung giờ đã xác nhận.</p>
                    </div>
                  </li>
                </ol>
              </div>

              <div className="aside-contact-card">
                <h3 className="contact-unit-title">Bộ phận Thường trực Tư vấn</h3>
                <div className="contact-details-list">
                  <div className="contact-entry">
                    <span className="contact-label">Tổng đài hỗ trợ</span>
                    <strong className="contact-val tabular-nums">1900 6868</strong>
                  </div>
                  <div className="contact-entry">
                    <span className="contact-label">Hộp thư điện tử</span>
                    <span className="contact-val">banbientap@lamluat.vn</span>
                  </div>
                  <div className="contact-entry">
                    <span className="contact-label">Khung giờ tiếp nhận</span>
                    <span className="contact-val tabular-nums">08:00 đến 17:00 (thứ Hai đến thứ Sáu)</span>
                  </div>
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
          {/* Modal: Confirmation Step */}
          {step === "confirm" && (
            <div className="appointment-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
              <div className="appointment-modal-dialog">
                <div className="modal-header">
                  <div>
                    <span className="modal-step-tag">Bước 2 trên 2</span>
                    <h2 id="confirm-modal-title" className="modal-heading">Xác nhận thông tin đặt lịch</h2>
                  </div>
                  <button
                    type="button"
                    className="modal-close-icon-btn"
                    onClick={() => setStep("form")}
                    aria-label="Đóng bảng xác nhận"
                  >
                    ✕
                  </button>
                </div>

                <p className="modal-subtext">
                  Vui lòng rà soát lại thông tin liên hệ và thời gian dự kiến trước khi chuyển tới bộ phận xử lý.
                </p>

                <dl className="confirm-details-dl">
                  <div className="confirm-dl-row">
                    <dt>Họ và tên người hỏi</dt>
                    <dd><strong>{form.fullName}</strong></dd>
                  </div>
                  <div className="confirm-dl-row">
                    <dt>Số điện thoại</dt>
                    <dd className="tabular-nums"><strong>{form.phone}</strong></dd>
                  </div>
                  <div className="confirm-dl-row">
                    <dt>Địa chỉ email</dt>
                    <dd><strong>{form.email}</strong></dd>
                  </div>
                  <div className="confirm-dl-row">
                    <dt>Thời gian làm việc</dt>
                    <dd className="tabular-nums">
                      <strong>{formatDate(form.date)} · {form.time}</strong>
                    </dd>
                  </div>
                  <div className="confirm-dl-row full-span">
                    <dt>Tóm tắt nội dung vướng mắc</dt>
                    <dd className="confirm-content-box">{form.content}</dd>
                  </div>
                </dl>

                {submitError && (
                  <div className="editorial-form-alert error" role="alert">
                    {submitError}
                  </div>
                )}

                <div className="modal-actions-bar">
                  <button
                    type="button"
                    className="btn-editorial-secondary"
                    onClick={() => setStep("form")}
                    disabled={sending}
                  >
                    Quay lại chỉnh sửa
                  </button>
                  <button
                    type="button"
                    className="btn-editorial-primary"
                    onClick={submitAppointment}
                    disabled={sending}
                  >
                    <span>{sending ? "Đang gửi hồ sơ..." : "Xác nhận gửi yêu cầu"}</span>
                    {!sending && (
                      <svg className="btn-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M3 8h10M9 4l4 4-4 4" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      );
}
