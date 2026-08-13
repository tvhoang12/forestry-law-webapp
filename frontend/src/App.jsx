import React from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import AdminDashboard from "./pages/AdminDashboard";
import Login from "./features/auth/pages/Login";
import Register from "./features/auth/pages/Register";
import Chatbot from "./features/chatbot/pages/Chatbot";
import News from "./features/news/pages/News";
import NewsDetail from "./features/news/pages/NewsDetail";
import LegalDocuments from "./features/documents/pages/LegalDocuments";
import DocumentDetail from "./features/documents/pages/DocumentDetail";
import Appointments from "./features/appointments/pages/Appointments";
import Account from "./features/account/pages/Account";
import "./index.css";

function Guard({ children }) {
  return localStorage.getItem("token") && localStorage.getItem("user") ? (
    <>{children}</>
  ) : (
    <Navigate to="/login" replace />
  );
}
function AdminGuard({ children }) {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  return user?.role === "admin" ? children : <Navigate to="/" replace />;
}
export default function App() {
  return (
    <Router>
      <div className="app-container">
        <Navbar />
        <main>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/news" element={<News />} />
            <Route path="/news/:id" element={<NewsDetail />} />
            <Route path="/documents" element={<LegalDocuments />} />
            <Route path="/documents/:id" element={<DocumentDetail />} />
            <Route path="/chatbot" element={<Chatbot />} />
            <Route
              path="/appointments"
              element={
                <Guard>
                  <Appointments />
                </Guard>
              }
            />
            <Route
              path="/account"
              element={
                <Guard>
                  <Account />
                </Guard>
              }
            />
            <Route
              path="/admin"
              element={
                <AdminGuard>
                  <AdminDashboard />
                </AdminGuard>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </Router>
  );
}
