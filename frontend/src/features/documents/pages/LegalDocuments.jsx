import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getDocuments } from "../api/documentsApi";

const unwrap = (r) => (Array.isArray(r) ? r : r?.data || r?.items || r?.results || []);
const title = (x) =>
  x?.title || x?.name || x?.documentName || x?.tenVanBan || "Văn bản pháp luật";
const desc = (x) =>
  x?.description || x?.summary || x?.content || "Thông tin văn bản quy phạm pháp luật.";

export default function LegalDocuments() {
  const [params] = useSearchParams();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState(() => params.get("q") || "");
  const [type, setType] = useState("Tất cả");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [saved, setSaved] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("lam-luat-saved-docs") || "[]");
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr("");
    getDocuments()
      .then((r) => {
        if (alive) setItems(unwrap(r));
      })
      .catch((e) => {
        if (alive) {
          setItems([]);
          setErr(e.message || "Không thể tải văn bản.");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const types = ["Tất cả", "Luật", "Nghị định", "Thông tư", "Quyết định"];

  const toggleSaved = (id, doc) =>
    setSaved((prev) => {
      const key = String(id);
      const existing = prev.map((x) =>
        typeof x === "object" ? x : { id: String(x), title: "Văn bản đã lưu" }
      );
      const next = existing.some((x) => String(x.id) === key)
        ? existing.filter((x) => String(x.id) !== key)
        : [...existing, { ...doc, id: key, savedAt: new Date().toISOString() }];
      localStorage.setItem("lam-luat-saved-docs", JSON.stringify(next));
      return next;
    });

  const filtered = useMemo(
    () =>
      items.filter((x) => {
        const text = (
          title(x) +
          " " +
          desc(x) +
          " " +
          (x.documentNumber || "")
        ).toLowerCase();
        const matches = text.includes(q.toLowerCase());
        const raw = String(
          x.documentType || x.type || x.fileType || ""
        ).toLowerCase();
        const t = type === "Tất cả" || raw.includes(type.toLowerCase());
        return matches && t;
      }),
    [items, q, type]
  );

  return (
    <div className="page documents-redesign">
      <div className="container">
        <div className="page-hero">
          <span className="eyebrow dark">KHO VĂN BẢN QUY PHẠM</span>
          <h1>Văn bản pháp luật lâm nghiệp</h1>
          <p>
            Hệ thống tra cứu các Luật, Nghị định, Thông tư và quy chuẩn kỹ thuật chuyên ngành lâm nghiệp hiện hành.
          </p>
        </div>

        <div className="documents-toolbar">
          <div className="searchbar">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nhập tên văn bản, số hiệu hoặc nội dung trích yếu..."
              aria-label="Tìm kiếm văn bản"
            />
          </div>
          <div className="document-filters">
            {types.map((t) => (
              <button
                key={t}
                className={type === t ? "active" : ""}
                onClick={() => setType(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {err && (
          <div className="alert error" role="alert">
            {err}{" "}
            <button
              type="button"
              className="text-link"
              onClick={() => setReloadKey((v) => v + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        <div className="document-result-head">
          <b>{filtered.length}</b> văn bản phù hợp <span>·</span> Đối chiếu theo công báo chính thức
        </div>

        {loading ? (
          <div className="document-list-skeleton">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} />
            ))}
          </div>
        ) : filtered.length ? (
          <div className="law-library">
            {filtered.map((d, i) => (
              <article className="law-row" key={d.id || i}>
                <div className="law-badge-type">
                  <span>{String(d.documentType || d.type || "VB").toUpperCase()}</span>
                </div>
                <div className="law-main">
                  <div className="law-meta">
                    <span className="doc-num-tag">{d.documentNumber || d.code || "Số hiệu cập nhật"}</span>
                    <span className="meta-sep">/</span>
                    <span className="doc-date-tag">
                      {d.issueDate
                        ? new Date(d.issueDate).toLocaleDateString("vi-VN")
                        : "Ban hành"}
                    </span>
                  </div>
                  <h3>
                    <Link to={`/documents/${d.id}`}>{title(d)}</Link>
                  </h3>
                  <p>{desc(d).slice(0, 180)}...</p>
                </div>

                <div className="law-actions">
                  <button
                    className={`law-save ${saved.some((x) => String(typeof x === "object" ? x.id : x) === String(d.id)) ? "saved" : ""}`}
                    onClick={() => toggleSaved(d.id, d)}
                    title={
                      saved.some(
                        (x) =>
                          String(typeof x === "object" ? x.id : x) === String(d.id)
                      )
                        ? "Bỏ lưu khỏi tủ cá nhân"
                        : "Lưu văn bản vào tủ cá nhân"
                    }
                  >
                    {saved.some((x) => String(typeof x === "object" ? x.id : x) === String(d.id))
                      ? "★ Đã lưu"
                      : "☆ Lưu"}
                  </button>
                  <Link
                    className="law-open"
                    to={`/documents/${d.id}`}
                    aria-label="Xem chi tiết"
                  >
                    Xem văn bản →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">
            {err
              ? "Không thể tải dữ liệu văn bản."
              : items.length
                ? "Không tìm thấy văn bản phù hợp với từ khóa tra cứu."
                : "Chưa có dữ liệu văn bản được công khai."}
          </div>
        )}
      </div>
    </div>
  );
}
