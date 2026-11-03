import React from "react";
import { Link } from "react-router-dom";
import Icon from "./Icon";

export default function Footer() {
  return (
    <footer className="footer">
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
        <div>
          <h4>Khám phá</h4>
          <Link to="/documents">Văn bản pháp luật</Link>
          <Link to="/news">Tin tức</Link>
          <Link to="/chatbot">Trợ lý AI</Link>
        </div>
        <div>
          <h4>Hỗ trợ</h4>
          <Link to="/appointments">Đặt lịch tư vấn</Link>
          <Link to="/login">Tài khoản</Link>
        </div>
        <div>
          <h4>Liên hệ</h4>
          <p>support@lamluat.vn</p>
          <p>Hotline: 1900 0000</p>
          <p>Hà Nội, Việt Nam</p>
        </div>
      </div>
      <div className="footer-bottom">
        © 2026 Lâm Luật. Nền tảng phục vụ tra cứu pháp luật lâm nghiệp.
      </div>
    </footer>
  );
}
