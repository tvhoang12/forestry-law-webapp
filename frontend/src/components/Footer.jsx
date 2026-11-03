import React from "react";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="site-footer">
      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-brand-col">
            <div className="footer-wordmark">
              <b>LÂM LUẬT</b>
              <small>CỔNG THÔNG TIN & TRỢ LÝ PHÁP LUẬT LÂM NGHIỆP</small>
            </div>
            <p className="footer-mission">
              Hệ sinh thái số phục vụ tra cứu văn bản quy phạm pháp luật, cập nhật chính sách lâm nghiệp và tham vấn trợ lý AI hỗ trợ người dân, cơ quan, doanh nghiệp.
            </p>
          </div>

          <div className="footer-col">
            <h4 className="footer-col-title">Hệ thống</h4>
            <Link to="/documents">Văn bản quy phạm</Link>
            <Link to="/news">Bản tin chính sách</Link>
            <Link to="/chatbot">Trợ lý pháp lý AI</Link>

            <div className="footer-col">
              <h4 className="footer-col-title">Hệ thống</h4>
              <Link to="/documents">Văn bản quy phạm</Link>
              <Link to="/news">Bản tin chính sách</Link>
              <Link to="/chatbot">Trợ lý pháp lý AI</Link>
              <Link to="/appointments">Đặt lịch tư vấn</Link>
            </div>

            <div className="footer-col">
              <h4 className="footer-col-title">Tiện ích tra cứu</h4>
              <Link to="/library">Tủ pháp luật cá nhân</Link>
              <Link to="/guide">Định hướng tình huống</Link>
              <Link to="/quiz">Trắc nghiệm kiến thức</Link>
              <Link to="/pricing">Gói nâng cấp dịch vụ</Link>
            </div>

            <div className="footer-col">
              <h4 className="footer-col-title">Thông tin hỗ trợ</h4>
              <p>Email: banbientap@lamluat.vn</p>
              <p>Tổng đài tư vấn: 1900 6868</p>
              <p>Địa chỉ: Hà Nội, Việt Nam</p>
            </div>
          </div>

          <div className="container footer-colophon">
            <div className="colophon-left">
              <span>© 2026 Lâm Luật. Mọi thông tin tra cứu đối chiếu với Công báo và văn bản hiện hành.</span>
            </div>
            <div className="colophon-right">
              <Link to="/documents">Quy chế sử dụng</Link>
              <span className="colophon-sep">/</span>
              <Link to="/chatbot">Giới hạn trách nhiệm AI</Link>
            </div>

            <div className="container footer-colophon">
              <div className="colophon-left">
                <span>© 2026 Lâm Luật. Mọi thông tin tra cứu đối chiếu với Công báo và văn bản hiện hành.</span>
              </div>
              <div className="colophon-right">
                <Link to="/documents">Quy chế sử dụng</Link>
                <span className="colophon-sep">/</span>
                <Link to="/chatbot">Giới hạn trách nhiệm AI</Link>
              </div>
            </div>
          </footer>
          );
}
