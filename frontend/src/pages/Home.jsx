import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getNews } from "../features/news/api/newsApi";
import { getDocuments } from "../features/documents/api/documentsApi";

const unwrap = (r) =>
  Array.isArray(r) ? r : r?.data || r?.items || r?.results || [];
const titleOf = (x) =>
  x.title ||
  x.name ||
  x.documentName ||
  x.tenVanBan ||
  x.subject ||
  "Nội dung pháp luật";
const descOf = (x) =>
  x.description ||
  x.summary ||
  x.content ||
  "Thông tin pháp luật được cập nhật trên cổng thông tin.";
export default function Home() {
  const [news, setNews] = useState([]),
    [docs, setDocs] = useState([]),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.allSettled([getNews(), getDocuments()])
      .then(([n, d]) => {
        if (n.status === "fulfilled") setNews(unwrap(n.value));
        if (d.status === "fulfilled") setDocs(unwrap(d.value));
      })
      .finally(() => setLoading(false));
  }, []);
  return (
    <>
      <section className="hero">
        <div className="hero-overlay">
          <div className="container hero-content">
            <span className="eyebrow">CỔNG THÔNG TIN PHÁP LUẬT LÂM NGHIỆP</span>
            <h1>
              Tra cứu pháp luật.
              <br />
              <em>Hiểu đúng để hành động đúng.</em>
            </h1>
            <p>
              Khám phá văn bản pháp luật, tin tức chuyên ngành và nhận hỗ trợ từ
              trợ lý pháp luật AI.
            </p>
            <div className="hero-actions">
              <Link to="/documents" className="btn btn-primary">
                Tra cứu văn bản →
              </Link>
              <Link to="/chatbot" className="btn btn-light">
                Hỏi trợ lý AI
              </Link>
            </div>
          </div>
        </div>
      </section>
      <section className="quick container">
        <Link to="/documents">
          <b>📚</b>
          <span>
            <strong>Văn bản pháp luật</strong>
            <small>Tra cứu & theo dõi văn bản</small>
          </span>
        </Link>
        <Link to="/news">
          <b>📰</b>
          <span>
            <strong>Tin tức lâm nghiệp</strong>
            <small>Cập nhật thông tin mới nhất</small>
          </span>
        </Link>
        <Link to="/chatbot">
          <b>🤖</b>
          <span>
            <strong>Trợ lý pháp luật AI</strong>
            <small>Giải đáp câu hỏi nhanh chóng</small>
          </span>
        </Link>
        <Link to="/appointments">
          <b>📅</b>
          <span>
            <strong>Tư vấn chuyên gia</strong>
            <small>Đặt lịch tư vấn trực tuyến</small>
          </span>
        </Link>
      </section>
      <section className="section container">
        <div className="section-head">
          <div>
            <span className="eyebrow dark">CẬP NHẬT MỚI</span>
            <h2>Tin tức nổi bật</h2>
          </div>
          <Link to="/news" className="text-link">
            Xem tất cả →
          </Link>
        </div>
        <div className="news-grid">
          {loading ? (
            [1, 2, 3].map((i) => <div className="card skeleton" key={i} />)
          ) : news.slice(0, 3).length ? (
            news.slice(0, 3).map((n, i) => (
              <article className="news-card" key={n.id || i}>
                <div
                  className="news-image"
                  style={{
                    backgroundImage: `url(${n.mediaUrl || n.imageUrl || n.image || "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80"})`,
                  }}
                >
                  <span>TIN TỨC</span>
                </div>
                <div className="news-body">
                  <small>
                    {n.createdAt
                      ? new Date(n.createdAt).toLocaleDateString("vi-VN")
                      : "Cập nhật mới"}
                  </small>
                  <h3>{titleOf(n)}</h3>
                  <p>{descOf(n).slice(0, 130)}</p>
                  <Link to="/news">Đọc tiếp →</Link>
                </div>
              </article>
            ))
          ) : (
            <div className="empty wide">Chưa có dữ liệu tin tức từ API.</div>
          )}
        </div>
      </section>
      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow dark">TRA CỨU</span>
              <h2>Văn bản pháp luật</h2>
            </div>
            <Link to="/documents" className="text-link">
              Xem kho văn bản →
            </Link>
          </div>
          <div className="document-list">
            {docs.slice(0, 5).map((d, i) => (
              <div className="document-row" key={d.id || i}>
                <span className="doc-icon">PDF</span>
                <div>
                  <h3>{titleOf(d)}</h3>
                  <p>{descOf(d).slice(0, 100)}</p>
                </div>
                <span className="arrow">→</span>
              </div>
            ))}
            {!docs.length && !loading && (
              <div className="empty">Chưa có dữ liệu văn bản từ API.</div>
            )}
          </div>
        </div>
      </section>
      <section className="ai-banner">
        <div className="container ai-inner">
          <div className="ai-icon">✦</div>
          <div>
            <span className="eyebrow">TRỢ LÝ PHÁP LUẬT AI</span>
            <h2>Không chắc quy định áp dụng thế nào?</h2>
            <p>
              Đặt câu hỏi bằng ngôn ngữ tự nhiên và nhận câu trả lời hỗ trợ tra
              cứu pháp luật.
            </p>
          </div>
          <Link to="/chatbot" className="btn btn-light">
            Bắt đầu hỏi →
          </Link>
        </div>
      </section>
    </>
  );
}
