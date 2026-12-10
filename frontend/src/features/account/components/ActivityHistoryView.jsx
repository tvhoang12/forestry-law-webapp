import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getChatSessions } from "../../chatbot/api/chatbotApi";
import { getNewsHistory, clearNewsHistory as clearNewsHistoryApi, unwrapList } from "../api/userDataApi";
import { useSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";

const dateLabel = (value) => {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleDateString("vi-VN");
};

const newsTitle = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const newsId = (x) => String(x?.id ?? x?._id ?? "");

export default function ActivityHistoryView() {
  const sessionUserId = useSessionUser()?.id ?? null;
  // Lịch sử xem tin tức luôn đọc từ database của tài khoản đang đăng nhập
  const [newsHistory, setNewsHistory] = useState([]);
  useEffect(() => {
    setNewsHistory([]);
    if (!sessionUserId) return undefined;
    let alive = true;
    getNewsHistory()
      .then((r) => {
        if (alive) setNewsHistory(unwrapList(r));
      })
      .catch(() => {
        if (alive) setNewsHistory([]);
      });
    return () => {
      alive = false;
    };
  }, [sessionUserId]);
  // Phiên hỏi đáp AI luôn đọc từ máy chủ, không giữ trong trình duyệt
  const [aiChats, setAiChats] = useState([]);
  useEffect(() => {
    setAiChats([]);
    if (!sessionUserId) return undefined;
    let alive = true;
    getChatSessions()
      .then((response) => {
        const source = response?.data ?? response;
        const list = Array.isArray(source) ? source : source?.items || source?.sessions || [];
        if (alive) setAiChats(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (alive) setAiChats([]);
      });
    return () => {
      alive = false;
    };
  }, [sessionUserId]);

  const clearNewsHistory = async () => {
    try {
      await clearNewsHistoryApi();
      setNewsHistory([]);
    } catch (error) {
      window.alert(`Không xóa được lịch sử tin tức: ${apiErrorText(error, "Lỗi không rõ.")}`);
    }
  };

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

      </div>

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
                      {Number(chat.messageCount ?? (chat.messages || []).length) || 0} tin nhắn / Cập nhật: {dateLabel(chat.updatedAt)}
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
            <p>Chưa có cuộc trò chuyện AI nào.</p>
          </div>
        )}
      </div>

    </div>
  );
}

