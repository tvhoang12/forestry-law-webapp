import React, { useEffect, useState } from "react";
import {
  createAppointment,
  getAppointments,
  deleteAppointment,
} from "../api/appointmentsApi";

const unwrap = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);
const user = () => JSON.parse(localStorage.getItem("user") || "null");

export default function Appointments() {
  const u = user();

  const [form, setForm] = useState({
    clientName: u?.username || "",
    clientEmail: u?.email || "",
    clientPhone: "",
    appointmentDate: "",
    description: "",
  });

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = () => {
    if (!u?.id) return;
    getAppointments()
      .then((r) => {
        const unwrapped = unwrap(r);
        setItems(
          unwrapped.filter(
            (x) => !x.userId || String(x.userId) === String(u.id),
          ),
        );
      })
      .catch(() => {});
  };

  useEffect(load, []);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg("");
    setError("");

    try {
      const r = await createAppointment({
        ...form,
        userId: u?.id || null,
        appointmentDate: new Date(form.appointmentDate).toISOString(),
      });
      setMsg(r?.message || "Đặt lịch thành công.");
      setForm({
        ...form,
        appointmentDate: "",
        description: "",
      });
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (!u) {
    return (
      <div className="page">
        <div className="container">
          <div className="empty">
            <h2>Đăng nhập để đặt lịch</h2>
            <p>Bạn cần tài khoản để hệ thống lưu lịch tư vấn.</p>
            <a className="btn btn-primary" href="/login">
              Đăng nhập
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="container">
        <div className="page-hero">
          <span className="eyebrow dark">TƯ VẤN CHUYÊN GIA</span>
          <h1>Đặt lịch tư vấn</h1>
          <p>Gửi nhu cầu của bạn để được sắp xếp một buổi tư vấn phù hợp.</p>
        </div>

        <div className="appointment-grid">
          <form className="form-card" onSubmit={submit}>
            <h2>Thông tin buổi tư vấn</h2>
            {msg && <div className="alert success">{msg}</div>}
            {error && <div className="alert error">{error}</div>}

            <div className="form-grid">
              <label>
                Họ và tên
                <input
                  required
                  value={form.clientName}
                  onChange={(e) =>
                    setForm({ ...form, clientName: e.target.value })
                  }
                />
              </label>
              <label>
                Email
                <input
                  required
                  type="email"
                  value={form.clientEmail}
                  onChange={(e) =>
                    setForm({ ...form, clientEmail: e.target.value })
                  }
                />
              </label>
              <label>
                Số điện thoại
                <input
                  value={form.clientPhone}
                  onChange={(e) =>
                    setForm({ ...form, clientPhone: e.target.value })
                  }
                />
              </label>
              <label>
                Thời gian
                <input
                  required
                  type="datetime-local"
                  value={form.appointmentDate}
                  onChange={(e) =>
                    setForm({ ...form, appointmentDate: e.target.value })
                  }
                />
              </label>
            </div>

            <label>
              Nội dung cần tư vấn
              <textarea
                required
                rows="6"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Ví dụ: Tôi cần tư vấn về thủ tục khai thác rừng..."
              />
            </label>
            <button className="btn btn-primary" disabled={loading}>
              {loading ? "Đang gửi..." : "Xác nhận đặt lịch"}
            </button>
          </form>

          <aside className="side-card">
            <span className="eyebrow dark">LỊCH CỦA BẠN</span>
            <h2>Các lịch đã tạo</h2>
            {items.length ? (
              <div className="appointment-list">
                {items.map((x) => (
                  <div className="appointment-item" key={x.id}>
                    <div>
                      <b>
                        {x.appointmentDate
                          ? new Date(x.appointmentDate).toLocaleString("vi-VN")
                          : "Chưa có thời gian"}
                      </b>
                      <small>{x.description || "Không có mô tả"}</small>
                      <span
                        className={`status ${String(x.status || "Pending").toLowerCase()}`}
                      >
                        {x.status || "Pending"}
                      </span>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          await deleteAppointment(x.id);
                          load();
                        } catch (e) {
                          setError(e.message);
                        }
                      }}
                    >
                      Hủy
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Bạn chưa có lịch tư vấn nào.</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
