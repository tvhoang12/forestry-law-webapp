import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getDocuments } from "../api/documentsApi";
const unwrap = (r) =>
  Array.isArray(r) ? r : r?.data || r?.items || r?.results || [];
const title = (x) =>
  x.title || x.name || x.documentName || x.tenVanBan || "Văn bản pháp luật";
const desc = (x) =>
  x.description || x.summary || x.content || "Thông tin văn bản pháp luật.";
export default function LegalDocuments() {
  const [items, setItems] = useState([]),
    [q, setQ] = useState(""),
    [loading, setLoading] = useState(true),
    [err, setErr] = useState("");
  useEffect(() => {
    getDocuments()
      .then((r) => setItems(unwrap(r)))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);
  const filtered = useMemo(
    () =>
      items.filter((x) =>
        (title(x) + " " + desc(x)).toLowerCase().includes(q.toLowerCase()),
      ),
    [items, q],
  );
  return (
    <div className="page">
      <div className="container">
        <div className="page-hero">
          <span className="eyebrow dark">KHO VĂN BẢN</span>
          <h1>Văn bản pháp luật</h1>
          <p>
            Tra cứu các luật, nghị định, thông tư và tài liệu liên quan đến lĩnh
            vực lâm nghiệp.
          </p>
        </div>
        <div className="searchbar">
          <span>⌕</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên hoặc nội dung văn bản..."
          />
        </div>
        {err && <div className="alert error">{err}</div>}
        {loading ? (
          <div className="loading-box">Đang tải văn bản...</div>
        ) : (
          <div className="document-list document-page-list">
            {filtered.map((d, i) => (
              <div className="document-row" key={d.id || i}>
                <span className="doc-icon">
                  {(d.fileType || "PDF").toUpperCase()}
                </span>
                <div>
                  <h3>{title(d)}</h3>
                  <p>
                    {d.documentNumber ? `${d.documentNumber} · ` : ""}
                    {d.issueDate
                      ? new Date(d.issueDate).toLocaleDateString("vi-VN") +
                        " · "
                      : ""}
                    {desc(d).slice(0, 130)}
                  </p>
                </div>
                <Link className="outline-btn" to={`/documents/${d.id}`}>
                  Chi tiết →
                </Link>
              </div>
            ))}
            {!filtered.length && (
              <div className="empty">
                {items.length
                  ? "Không tìm thấy văn bản phù hợp."
                  : "API chưa trả về dữ liệu văn bản."}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
