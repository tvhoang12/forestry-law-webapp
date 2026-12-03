import React, { useState } from "react";
import { Link } from "react-router-dom";

const NEWS_HISTORY_KEY = "lamluat_news_history";
// Đặt lịch tư vấn đang phát triển, chưa chính thức: phần lịch hẹn bị ẩn.
// const APPOINTMENT_HISTORY_KEY = "lamluat_appointment_history";
const AI_CHATS_KEY = "lam-luat-ai-chats-v2";

const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

const dateLabel = (value) => {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleDateString("vi-VN");
};

const newsTitle = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const newsId = (x) => String(x?.id ?? x?._id ?? "");

export default function ActivityHistoryView() {
  const [newsHistory, setNewsHistory] = useState(() => readList(NEWS_HISTORY_KEY));
  // const [appointments, setAppointments] = useState(() => readList(APPOINTMENT_HISTORY_KEY));
  const [aiChats] = useState(() => readList(AI_CHATS_KEY));

  const clearNewsHistory = () => {
    setNewsHistory([]);
    localStorage.removeItem(NEWS_HISTORY_KEY);
  };

  // const clearAppointments = () => {
  //   setAppointments([]);
  //   localStorage.removeItem(APPOINTMENT_HISTORY_KEY);
  // };

  return (
    <div className="template-view activity-template-view">
      <div className="template-header">
        <div>
          <h3>Lịch sử hoạt động</h3>
          <p>Nhật ký tương tác tra cứu tin tức và trò chuyện với Trợ lý AI.</p>
        </div>
      </div>

      <div className="activity-metrics-grid">
        <div className="activity-metric-box">
          <div className="metric-info">
            <strong>{newsHistory.length}</strong>
            <small>Bài viết đã xem</small>
          </div>
        </div>

        <div className="activity-metric-box">
          <div className="metric-info">
            <strong>{aiChats.length}</strong>
            <small>Phiên hỏi đáp AI</small>
          </div>
        </div>

        {/* Lịch hẹn tư vấn: tính năng đang phát triển, chưa chính thức.
        <div className="activity-metric-box">
          <div className="metric-info">
            <strong>{appointments.length}</strong>
            <small>Lịch hẹn tư vấn</small>
          </div>
        </div>
        */}
      </div>

      {/* Subsection: Lịch sử tin tức */}
      <div className="activity-section">
        <div className="activity-section-header">
          <h4>Tin tức xem gần đây</h4>
          {newsHistory.length > 0 && (
            <button type="button" className="btn-clear-history font-mono" onClick={clearNewsHistory}>
              XÓA LỊCH SỬ TIN TỨC
            </button>
          )}
        </div>

        {newsHistory.length > 0 ? (
          <div className="activity-list">
            {newsHistory.slice(0, 10).map((item, i) => (
              <div key={newsId(item) || i} className="activity-item">
                <div className="activity-item-body">
                  <h5 className="activity-item-title">{newsTitle(item)}</h5>
                  <div className="activity-meta-line font-mono">
                    <span className="activity-item-badge">TIN TỨC</span>
                    <small className="activity-item-date">
                      Đã xem lúc: {dateLabel(item.viewedAt || item.createdAt)}
                    </small>
                  </div>
                </div>
                {newsId(item) && (
                  <Link to={`/news/${newsId(item)}`} className="btn-item-link font-mono">
                    XEM LẠI
                  </Link>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="activity-empty-state">
            <p>Chưa có dữ liệu bài viết đã xem gần đây trên thiết bị này.</p>
          </div>
        )}
      </div>

      {/* Subsection: Lịch sử Chat AI */}
      <div className="activity-section">
        <div className="activity-section-header">
          <h4>Cuộc trò chuyện Trợ lý AI gần đây</h4>
          <Link to="/chatbot" className="btn-item-link font-mono">
            MỞ TRỢ LÝ AI
          </Link>
        </div>

        {aiChats.length > 0 ? (
          <div className="activity-list">
            {aiChats.slice(0, 6).map((chat, i) => (
              <div key={chat.id || i} className="activity-item">
                <div className="activity-item-body">
                  <h5 className="activity-item-title">{chat.title || "Cuộc trò chuyện AI"}</h5>
                  <div className="activity-meta-line font-mono">
                    <span className="activity-item-badge">HỘI THOẠI AI</span>
                    <small className="activity-item-date">
                      {(chat.messages || []).length} tin nhắn / Cập nhật: {dateLabel(chat.updatedAt)}
                    </small>
                  </div>
                </div>
                <Link to="/chatbot" className="btn-item-link font-mono">
                  MỞ ĐOẠN CHAT
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="activity-empty-state">
            <p>Chưa có cuộc trò chuyện AI nào được lưu lại trên trình duyệt.</p>
          </div>
        )}
      </div>

      {/* Subsection: Lịch hẹn tư vấn — tính năng đang phát triển, chưa chính thức, nên bị ẩn.
      <div className="activity-section">
        <div className="activity-section-header">
          <h4>Lịch hẹn tư vấn pháp lý</h4>
          <div className="activity-section-actions">
            <Link to="/appointments" className="btn-item-link font-mono">
              ĐẶT LỊCH MỚI
            </Link>
            {appointments.length > 0 && (
              <button type="button" className="btn-clear-history font-mono" onClick={clearAppointments}>
                XÓA DANH SÁCH
              </button>
            )}
          </div>
        </div>

        {appointments.length > 0 ? (
          <div className="activity-list">
            {appointments.map((item, i) => (
              <div key={item.id || i} className="activity-item">
                <div className="activity-item-body">
                  <h5 className="activity-item-title">{item.fullName || "Yêu cầu tư vấn luật"}</h5>
                  <div className="activity-meta-line font-mono">
                    <span className="activity-item-badge">LỊCH HẸN</span>
                    <small className="activity-item-date">
                      Ngày hẹn: {item.date || "Chưa rõ ngày"} / Giờ: {item.time || "Chưa rõ giờ"}
                      {item.requestCode && ` / Mã tra cứu: ${item.requestCode}`}
                    </small>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="activity-empty-state">
            <p>Chưa có lịch hẹn tư vấn pháp luật nào được đăng ký.</p>
          </div>
        )}
      </div>
      */}
    </div>
  );
}

