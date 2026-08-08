import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
// Shared pages
import Home from './pages/Home';
import AdminDashboard from './pages/AdminDashboard';
// Feature-driven pages
import Login from './features/auth/pages/Login';
import Register from './features/auth/pages/Register';
import Chatbot from './features/chatbot/pages/Chatbot';
import News from './features/news/pages/News';
import LegalDocuments from './features/documents/pages/LegalDocuments';
import Appointments from './features/appointments/pages/Appointments';

function App() {
  return (
    <Router>
      <div className="app-container">
        <Navbar />
        <main className="content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/chatbot" element={<Chatbot />} />
            <Route path="/news" element={<News />} />
            <Route path="/documents" element={<LegalDocuments />} />
            <Route path="/appointments" element={<Appointments />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </Router>
  );
}

export default App;
