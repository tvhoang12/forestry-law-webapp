import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import AdminDashboard from "./pages/AdminDashboard";
import AdminPortal from "./pages/AdminPortal";
import AdminApiKeys from "./pages/AdminApiKeys";
import AdminDocuments from "./pages/AdminDocuments";
import AdminReviews from "./pages/AdminReviews";
import PricingPlans from "./features/subscription/pages/PricingPlans";
import PaymentResult from "./features/subscription/pages/PaymentResult";
import Login from "./features/auth/pages/Login";
import AdminLogin from "./features/auth/pages/AdminLogin";
import Register from "./features/auth/pages/Register";
import ForgotPassword from "./features/auth/pages/ForgotPassword";
import VerifyCode from "./features/auth/pages/VerifyCode";
import SetPassword from "./features/auth/pages/SetPassword";
import AuthCallback from "./features/auth/pages/AuthCallback";
import Chatbot from "./features/chatbot/pages/Chatbot";
import News from "./features/news/pages/News";
import NewsDetail from "./features/news/pages/NewsDetail";
import LegalDocuments from "./features/documents/pages/LegalDocuments";
import DocumentDetail from "./features/documents/pages/DocumentDetail";
// Đặt lịch tư vấn: tính năng đang phát triển, chưa chính thức. Route bị tắt để không trang nào gọi tới.
// import Appointments from "./features/appointments/pages/Appointments";
import Account from "./features/account/pages/Account";
import UserInfo from "./features/account/pages/UserInfo";
import "./index.css";
import "./theme-editorial.css";

function Guard({ children }) {
  return localStorage.getItem("token") && localStorage.getItem("user") ? children : <Navigate to="/login" replace />;
}

function getUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
}

function AdminGuard({ children, roles = ["admin", "lawyer"] }) {
  const user = getUser();
  if (localStorage.getItem("token") && roles.includes(String(user?.role || user?.roleName || user?.userRole || "").toLowerCase())) return children;
  return <Navigate to="/admin/login" replace />;
}

export default function App() {
  React.useEffect(() => {
    if (window.location.pathname.startsWith("/admin")) return;
    const today = new Date().toISOString().slice(0, 10);
    const total = Number(localStorage.getItem("portal_visit_count") || 0) + 1;
    let daily = {};
    try { daily = JSON.parse(localStorage.getItem("portal_daily_visits") || "{}"); } catch { }
    daily[today] = Number(daily[today] || 0) + 1;
    localStorage.setItem("portal_visit_count", String(total));
    localStorage.setItem("portal_daily_visits", JSON.stringify(daily));
  }, []);
  return <Router><AppShell /></Router>;
}

function AppShell() {
  const { pathname } = useLocation();
  const isAdminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  const isChatbot = pathname === "/chatbot";

  React.useEffect(() => {
    if (isChatbot) {
      document.body.classList.add("chatbot-body-lock");
    } else {
      document.body.classList.remove("chatbot-body-lock");
    }
    return () => {
      document.body.classList.remove("chatbot-body-lock");
    };
  }, [isChatbot]);

  return (
    <div className={`app-container ${isChatbot ? "app-chatbot-mode" : ""}`}>
      {!isAdminArea && <Navbar />}
      <main className={isChatbot ? "main-chatbot-viewport" : ""}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/verify-code" element={<VerifyCode />} />
          <Route path="/reset-password" element={<SetPassword />} />
          <Route path="/set-password" element={<SetPassword />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:id" element={<NewsDetail />} />
          <Route path="/documents" element={<LegalDocuments />} />
          <Route path="/documents/:id" element={<DocumentDetail />} />
          <Route path="/chatbot" element={<Chatbot />} />
          {/* Đặt lịch tư vấn đang phát triển, chưa chính thức: tắt route.
          <Route path="/appointments" element={<Appointments />} /> */}
          <Route path="/library" element={<Navigate to="/documents" replace />} />
          <Route path="/guide" element={<Navigate to="/" replace />} />
          <Route path="/quiz" element={<Navigate to="/" replace />} />
          <Route path="/pricing" element={<PricingPlans />} />
          <Route path="/subscription" element={<PricingPlans />} />
          <Route path="/payment" element={<Navigate to="/pricing" replace />} />
          <Route path="/payment/result" element={<PaymentResult />} />
          <Route path="/account" element={<Guard><Account /></Guard>} />
          <Route path="/user-info" element={<Guard><UserInfo /></Guard>} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminGuard roles={["admin"]}><AdminPortal /></AdminGuard>} />
          <Route path="/admin/news" element={<AdminGuard><AdminDashboard mode="news" /></AdminGuard>} />
          <Route path="/admin/accounts" element={<AdminGuard roles={["admin"]}><AdminDashboard mode="accounts" /></AdminGuard>} />
          <Route path="/admin/documents" element={<AdminGuard roles={["admin"]}><AdminDocuments /></AdminGuard>} />
          <Route path="/admin/reviews" element={<AdminGuard roles={["admin"]}><AdminReviews /></AdminGuard>} />
          <Route path="/admin/proposals" element={<Navigate to="/admin/reviews" replace />} />
          <Route path="/admin/reviews" element={<AdminGuard roles={["admin"]}><AdminReviews /></AdminGuard>} />
          <Route path="/admin/proposals" element={<Navigate to="/admin/reviews" replace />} />
          <Route path="/admin/api-keys" element={<AdminGuard roles={["admin"]}><AdminApiKeys /></AdminGuard>} />
          <Route path="/admin/manage" element={<Navigate to="/admin/news" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!isAdminArea && !isChatbot && <Footer />}
    </div>
  );
}
