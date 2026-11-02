import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getDocumentById, getDownloadUrl } from "../api/documentsApi";
import { recordDocumentHistory } from "../../account/api/userInfoApi";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";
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
          const currentUserId = getCurrentUserId();
          const current = getUserItem(STORAGE_KEYS.DOC_HISTORY, currentUserId, []);
          const entry = { ...x, id: String(x.id ?? id), viewedAt: new Date().toISOString() };
          const next = [entry, ...(Array.isArray(current) ? current.filter((v) => String(v.id) !== String(entry.id)) : [])].slice(0, 20);
          setUserItem(STORAGE_KEYS.DOC_HISTORY, next, currentUserId);

          if (currentUserId !== "guest" && (x.id || id)) {
            recordDocumentHistory(x.id || id).catch(() => {});
          }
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
          <div className="loading-box">Đang tải văn bản...</div>
        </div>
      </div>
    );
  if (error || !item)
    return (
      <div className="page">
        <div className="container">
          <div className="empty" role="alert"><b>Không thể tải văn bản.</b><p>{error || "Văn bản không tồn tại hoặc chưa được cung cấp."}</p><button className="btn btn-primary" onClick={() => setReloadKey((v) => v + 1)}>Thử lại</button> <Link to="/documents" className="text-link">Quay lại kho văn bản</Link></div>
        </div>
      </div>
    );
  const url = item.fileUrl || item.pdfUrl || item.url || getDownloadUrl(id);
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
          <div className="document-ai-cta">
            <div className="document-ai-icon">✦</div>
            <div><span className="eyebrow dark">LÂM LUẬT AI</span><h3>Chưa rõ điều khoản này?</h3><p>Đưa câu hỏi sang trợ lý AI để được giải thích theo cách dễ hiểu.</p></div>
            <Link to={`/chatbot?document=${encodeURIComponent(title(item))}`} className="btn btn-primary">Hỏi AI <span>→</span></Link>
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
