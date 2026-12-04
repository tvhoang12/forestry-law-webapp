import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getUserProfile } from "../api/userInfoApi";
import ProfileView from "../components/ProfileView";
import SecurityView from "../components/SecurityView";
import SavedArticlesView from "../components/SavedArticlesView";
import ActivityHistoryView from "../components/ActivityHistoryView";
import { getSessionUser, updateSessionUser } from "../../../services/session";
import "./UserInfo.css";

const HERO_CONFIG = {
  profile: {
    eyebrow: "HỒ SƠ NGƯỜI DÙNG",
    title: "Thông Tin Cá Nhân",
    desc: "Quản lý dữ liệu định danh, liên hệ và đơn vị công tác của bạn.",
  },
  security: {
    eyebrow: "BẢO MẬT HỆ THỐNG",
    title: "Bảo Mật Tài Khoản",
    desc: "Quản lý mật khẩu, phương thức xác thực và phiên làm việc của bạn.",
  },
  saved: {
    eyebrow: "KHO LƯU TRỮ",
    title: "Nội Dung Đã Lưu",
    desc: "Danh sách tin tức và văn bản pháp luật bạn đã đánh dấu để tra cứu.",
  },
  activity: {
    eyebrow: "NHẬT KÝ HỆ THỐNG",
    title: "Lịch Sử Hoạt Động",
    desc: "Nhật ký xem tin, hỏi đáp trợ lý AI và lịch hẹn tư vấn pháp luật.",
  },
};

const dateLabel = (value) => {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleDateString("vi-VN");
};

export default function UserInfo() {
  const [params] = useSearchParams();
  const currentTab = params.get("tab") || "profile";

  // Trang nằm sau Guard nên phiên đã được máy chủ xác nhận; hồ sơ đầy đủ lấy từ /user-info/profile.
  const [user, setUser] = useState(getSessionUser);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    getUserProfile()
      .then((response) => {
        const profile = response?.data || response?.user || response;
        if (!profile || typeof profile !== "object") {
          throw new Error("Máy chủ không trả về hồ sơ người dùng.");
        }
        setUser(profile);
        setProfileLoaded(true);
        updateSessionUser(profile);
      })
      .catch((error) => setLoadError(error.message || "Không tải được hồ sơ người dùng."))
      .finally(() => setLoading(false));
  }, []);

  if (!user && !loading) {
    return (
      <div className="page user-info-page">
        <div className="container">
          <div className="empty-account-card">
            <h3>Yêu cầu đăng nhập</h3>
            <p>Vui lòng đăng nhập để truy cập trang quản lý thông tin cá nhân của bạn.</p>
            <a href="/login" className="btn btn-primary">
              Đăng nhập ngay
            </a>
          </div>
        </div>
      </div>
    );
  }

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "Người dùng";
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "U";
  const avatar = user?.avatarUrl || localStorage.getItem("lamluat_user_avatar") || "";
  const role = user?.roleName || user?.role || "Thành viên";
  const joinedDate = user?.createdAt || user?.createdDate;
  const heroInfo = HERO_CONFIG[currentTab] || HERO_CONFIG.profile;

  return (
    <div className="page user-info-page">
      <div className="container">
        {/* Banner Hero */}
        <div className="user-info-hero">
          <h1>{heroInfo.title}</h1>
          <p>{heroInfo.desc}</p>
        </div>

        {/* Master Card */}
        <div className={`user-master-card ${currentTab !== "profile" ? "clean-card" : ""}`}>

          {/* Dynamic Template Content */}
          <div className="template-content-container">
            {loadError && (
              <div className="forestry-alert-admin error font-mono">
                <span className="alert-code">KHÔNG TẢI ĐƯỢC HỒ SƠ</span>
                <span className="alert-text">{loadError}</span>
              </div>
            )}
            {currentTab === "profile" && loading && <div className="empty">Đang tải hồ sơ…</div>}
            {/* Biểu mẫu chỉ hiện khi đã có hồ sơ đầy đủ từ máy chủ, tránh lưu đè các trường còn trống. */}
            {currentTab === "profile" && profileLoaded && <ProfileView user={user} setUser={setUser} />}
            {currentTab === "security" && <SecurityView user={user} />}
            {currentTab === "saved" && <SavedArticlesView />}
            {currentTab === "activity" && <ActivityHistoryView />}
          </div>
        </div>
      </div>
    </div>
  );
}
