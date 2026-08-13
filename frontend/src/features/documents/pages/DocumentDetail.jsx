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
    [error, setError] = useState("");
  useEffect(() => {
    getDocumentById(id)
      .then((r) => setItem(r?.data || r))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);
  if (loading)
    return (
      <div className="page">
        <div className="container">
          <div className="loading-box">Đang tải văn bản...</div>
        </div>
      </div>
    );
  if (error || !item)
    return (
      <div className="page">
        <div className="container">
          <div className="empty">Không thể tải văn bản. {error}</div>
        </div>
      </div>
    );
  const url = item.fileUrl || item.url || null;
  return (
    <div className="page">
      <div className="container detail-grid">
        <main className="detail-card">
          <Link to="/documents" className="back-link">
            ← Kho văn bản
          </Link>
          <span className="eyebrow dark">VĂN BẢN PHÁP LUẬT</span>
          <h1>{title(item)}</h1>
          <div className="meta-grid">
            <div>
              <small>Loại văn bản</small>
              <b>{item.fileType || "Tài liệu"}</b>
            </div>
            <div>
              <small>Mã / số hiệu</small>
              <b>
                {item.documentNumber ||
                  item.code ||
                  item.documentCode ||
                  "Đang cập nhật"}
              </b>
            </div>
            <div>
              <small>Ngày ban hành</small>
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
        </main>
        <aside className="side-card">
          <div className="doc-big">PDF</div>
          <h3>Tra cứu tài liệu</h3>
          <p>Xem hoặc tải bản tài liệu được cung cấp bởi hệ thống.</p>
          {url ? (
            <a
              className="btn btn-primary full"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              Mở / tải tài liệu
            </a>
          ) : (
            <span className="muted">Văn bản chưa có liên kết tài liệu.</span>
          )}
        </aside>
      </div>
    </div>
  );
}
