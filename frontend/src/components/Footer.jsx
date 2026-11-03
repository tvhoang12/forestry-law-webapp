import React from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <div className="footer-brand" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Icon name="trees" size={22} />
            <span>LÂM LUẬT</span>
          </div>
          <p>
            Nền tảng tra cứu văn bản, cập nhật tin tức và hỗ trợ tư vấn pháp
            luật trong lĩnh vực lâm nghiệp.
          </p>
        </div>

        <div className="footer-col">
          <h4 className="footer-col-title">Hệ thống</h4>
          <Link to="/documents">Văn bản quy phạm</Link>
          <Link to="/news">Bản tin chính sách</Link>
          <Link to="/chatbot">Trợ lý pháp lý AI</Link>
          <Link to="/appointments">Đặt lịch tư vấn</Link>
          <Link to="/pricing">Gói nâng cấp dịch vụ</Link>
        </div>
        <div>
          <h4>Liên hệ</h4>
          <p>support@lamluat.vn</p>
          <p>Hotline: 1900 0000</p>
          <p>Hà Nội, Việt Nam</p>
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
      </div>
    </footer>
  );
}
