import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getDocumentById, getDownloadUrl } from "../api/documentsApi";
const title = (x) =>
  x?.title || x?.name || x?.documentName || x?.tenVanBan || "Văn bản pháp luật";
const desc = (x) =>
  x?.description ||
  x?.summary ||
  x?.content ||
  "Thông tin văn bản đang được cập nhật.";
export default function DocumentDetail() {
  const { id } = useParams();
  const [item, setItem] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    getDocumentById(id)
      .then((r) => {
        const x = r?.data || r;
        if (alive) setItem(x);
        try {
          const key = "lam-luat-document-history";
          const current = JSON.parse(localStorage.getItem(key) || "[]");
          const entry = { ...x, id: String(x.id ?? id), viewedAt: new Date().toISOString() };
          const next = [entry, ...current.filter((v) => String(v.id) !== String(entry.id))].slice(0, 20);
          localStorage.setItem(key, JSON.stringify(next));
        } catch {}
      })
      .catch((e) => { if (alive) { setItem(null); setError(e.message || "Không thể tải văn bản."); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, reloadKey]);
  if (loading)
    return (
      <div className="page">
        <div className="container">
          <div className="loading-box font-mono">ĐANG TẢI DỮ LIỆU VĂN BẢN…</div>
        </div>
      </div>
    );
  if (error || !item)
    return (
      <div className="page">
        <div className="container">
          <div className="empty font-mono" role="alert">
            <b>KHÔNG THỂ TẢI VĂN BẢN</b>
            <p>{error || "Văn bản không tồn tại hoặc chưa được cung cấp."}</p>
            <button className="btn btn-primary font-mono" onClick={() => setReloadKey((v) => v + 1)}>
              THỬ LẠI
            </button>{" "}
            <Link to="/documents" className="text-link font-mono">
              TRỞ LẠI: KHO VĂN BẢN
            </Link>
          </div>
        </div>
      </div>
    );
  const url = item.fileUrl || item.pdfUrl || item.url || getDownloadUrl(id);
  return (
    <div className="page">
      <div className="container detail-grid">
        <main className="detail-card">
          <Link to="/documents" className="back-link font-mono">
            TRỞ LẠI: KHO VĂN BẢN
          </Link>
          <h1>{title(item)}</h1>
          <div className="meta-grid font-mono">
            <div>
              <small>LOẠI VĂN BẢN</small>
              <b>{item.fileType || "Tài liệu"}</b>
            </div>
            <div>
              <small>MÃ / SỐ HIỆU</small>
              <b>
                {item.documentNumber ||
                  item.code ||
                  item.documentCode ||
                  "Đang cập nhật"}
              </b>
            </div>
            <div>
              <small>NGÀY BAN HÀNH</small>
              <b>
                {item.issueDate
                  ? new Date(item.issueDate).toLocaleDateString("vi-VN")
                  : "Đang cập nhật"}
              </b>
            </div>
          </div>
          <div className="article-content">
            <p>{desc(item)}</p>
          </div>
          <div className="document-ai-cta">
            <div className="document-ai-body">
              <h3>Tra cứu và giải thích điều khoản cùng Trợ lý AI</h3>
              <p>Đưa nội dung văn bản sang trợ lý AI để phân tích theo ngôn ngữ dễ hiểu và viện dẫn điều khoản áp dụng.</p>
            </div>
            <Link to={`/chatbot?document=${encodeURIComponent(title(item))}`} className="btn btn-primary font-mono">
              TRA CỨU VỚI LÂM LUẬT AI
            </Link>
          </div>
        </main>
        <aside className="side-card">
          <div className="doc-big font-mono">PDF</div>
          <h3>Tra cứu tài liệu</h3>
          <p>Xem hoặc tải bản tài liệu được cung cấp bởi hệ thống.</p>
          {url ? (
            <a
              className="btn btn-primary full font-mono whitespace-nowrap"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              MỞ TÀI LIỆU PDF
            </a>
          ) : (
            <span className="muted font-mono">VĂN BẢN CHƯA CÓ LIÊN KẾT TÀI LIỆU</span>
          )}
        </aside>
      </div>
    </div>
  );
}
