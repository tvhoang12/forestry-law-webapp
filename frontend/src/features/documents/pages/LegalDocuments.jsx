import React, { useEffect, useMemo, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getDocuments } from "../api/documentsApi";
import { getSavedDocuments, saveDocument, unsaveDocument, unwrapList } from "../../account/api/userDataApi";
import { useSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";

const unwrap = (r) => (Array.isArray(r) ? r : r?.data || r?.items || r?.results || []);
const title = (x) =>
  x?.title || x?.name || x?.documentName || x?.tenVanBan || "Văn bản pháp luật";
const desc = (x) =>
  x?.description || x?.summary || x?.content || "Thông tin văn bản quy phạm pháp luật.";

function normalizeType(x) {
  const raw = String(x?.documentType || x?.type || x?.fileType || "").trim();
  const lower = raw.toLowerCase();
  if (lower.includes("luật") || lower.includes("law")) return "Luật";
  if (lower.includes("nghị định") || lower.includes("nghi dinh")) return "Nghị định";
  if (lower.includes("thông tư") || lower.includes("thong tu")) return "Thông tư";
  if (lower.includes("quyết định") || lower.includes("quyet dinh")) return "Quyết định";
  return raw || "Văn bản";
}

export default function LegalDocuments() {
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [q, setQ] = useState(() => params.get("q") || "");
  const [type, setType] = useState(() => params.get("type") || "Tất cả");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const searchInputRef = useRef(null);

  const sessionUserId = useSessionUser()?.id ?? null;
  // Văn bản đã lưu của tài khoản đang đăng nhập, luôn đọc lại từ database khi tải trang hoặc đổi tài khoản
  const [saved, setSaved] = useState([]);

  useEffect(() => {
    setSaved([]);
    if (!sessionUserId) return undefined;
    let alive = true;
    getSavedDocuments()
      .then((r) => {
        if (alive) setSaved(unwrapList(r));
      })
      .catch(() => {
        if (alive) setSaved([]);
      });
    return () => {
      alive = false;
    };
  }, [sessionUserId]);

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
          setErr(e.message || "Không thể tải danh sách văn bản pháp luật.");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  // Synchronize search params with URL
  useEffect(() => {
    const nextParams = {};
    if (q.trim()) nextParams.q = q.trim();
    if (type !== "Tất cả") nextParams.type = type;
    setParams(nextParams, { replace: true });
  }, [q, type, setParams]);

  // Keyboard shortcut '/' to quickly focus search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "/" && document.activeElement !== searchInputRef.current && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const isDocSaved = (id) =>
    saved.some((x) => String(typeof x === "object" ? x.id : x) === String(id));

  const toggleSaved = async (id, doc) => {
    const key = String(id);
    if (!sessionUserId) {
      window.alert("Vui lòng đăng nhập để lưu văn bản vào tài khoản.");
      return;
    }
    const exists = isDocSaved(key);
    try {
      if (exists) await unsaveDocument(key);
      else await saveDocument(key);
      setSaved((prev) =>
        exists
          ? prev.filter((x) => String(x.id) !== key)
          : [{ ...doc, id: key, savedAt: new Date().toISOString() }, ...prev]
      );
    } catch (error) {
      window.alert(`Không cập nhật được văn bản đã lưu: ${apiErrorText(error, "Lỗi không rõ.")}`);
    }
  };

  const counts = useMemo(() => {
    const c = {
      "Tất cả": items.length,
      "Luật": 0,
      "Nghị định": 0,
      "Thông tư": 0,
      "Quyết định": 0,
      "Đã lưu": saved.length,
    };
    items.forEach((item) => {
      const norm = normalizeType(item);
      if (c[norm] !== undefined) {
        c[norm] += 1;
      }
    });
    return c;
  }, [items, saved]);

  const filterTabs = [
    { key: "Tất cả", label: "Tất cả", count: counts["Tất cả"] },
    { key: "Luật", label: "Luật", count: counts["Luật"] },
    { key: "Nghị định", label: "Nghị định", count: counts["Nghị định"] },
    { key: "Thông tư", label: "Thông tư", count: counts["Thông tư"] },
    { key: "Quyết định", label: "Quyết định", count: counts["Quyết định"] },
    { key: "Đã lưu", label: "Văn bản đã lưu", count: counts["Đã lưu"], isSavedTab: true },
  ];

  const filtered = useMemo(() => {
    return items.filter((x) => {
      const text = (
        title(x) +
        " " +
        desc(x) +
        " " +
        (x.documentNumber || "") +
        " " +
        (x.code || "")
      ).toLowerCase();
      const matchesText = !q.trim() || text.includes(q.trim().toLowerCase());
      if (!matchesText) return false;

      if (type === "Đã lưu") {
        return isDocSaved(x.id);
      }
      if (type === "Tất cả") return true;

      const norm = normalizeType(x);
      return norm.toLowerCase() === type.toLowerCase();
    });
  }, [items, q, type, saved]);

  const handleClearFilters = () => {
    setQ("");
    setType("Tất cả");
    searchInputRef.current?.focus();
  };

  return (
    <div className="page documents-redesign">
      <div className="container">
        <header className="documents-masthead">
          <div className="masthead-kicker">
            <span>Công báo & Kho Lưu Trữ Pháp Luật Lâm Nghiệp</span>
            <span className="masthead-badge">Hệ thống chuẩn hóa 2026</span>
          </div>

          <div className="masthead-hero-row">
            <div className="masthead-title-block">
              <h1>Văn bản pháp luật lâm nghiệp</h1>
              <p className="masthead-lead">
                Hệ thống tra cứu quy phạm pháp luật, đạo luật quản lý và bảo vệ rừng, nghị định chính phủ và quy chuẩn kỹ thuật chuyên ngành hiện hành.
              </p>
            </div>

            <div className="masthead-stats-panel" aria-label="Thống kê dữ liệu văn bản">
              <div className="stat-box">
                <span className="stat-value">{items.length}</span>
                <span className="stat-label">Tổng văn bản</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{counts["Luật"] || 0}</span>
                <span className="stat-label">Đạo luật</span>
              </div>
              <div className="stat-box">
                <span className="stat-value">{counts["Nghị định"] || 0}</span>
                <span className="stat-label">Nghị định</span>
              </div>
              <div className="stat-box stat-box-saved">
                <span className="stat-value">{saved.length}</span>
                <span className="stat-label">Đã lưu trong tủ</span>
              </div>
            </div>
          </div>
        </header>

        <section className="documents-toolbar-panel" aria-label="Bộ lọc và tra cứu">
          <div className="search-row">
            <div className="search-input-container">
              <span className="search-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
              </span>
              <input
                ref={searchInputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Nhập tên văn bản, số hiệu hoặc nội dung trích yếu (nhấn '/' để tìm nhanh)…"
                aria-label="Tìm kiếm văn bản pháp luật"
                className="search-field"
              />
              {q && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => {
                    setQ("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa nội dung tìm kiếm"
                  title="Xóa nội dung tìm kiếm"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              )}
            </div>
          </div>

          <div className="filter-tabs-row" role="tablist" aria-label="Phân loại văn bản">
            {filterTabs.map((tab) => {
              const isActive = type === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`filter-tab-pill ${isActive ? "active" : ""} ${tab.isSavedTab ? "saved-tab-pill" : ""}`}
                  onClick={() => setType(tab.key)}
                >
                  {tab.isSavedTab && (
                    <svg className="tab-bookmark-icon" width="13" height="13" viewBox="0 0 24 24" fill={isActive ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                    </svg>
                  )}
                  <span className="tab-text">{tab.label}</span>
                  <span className="tab-count-badge">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {err && (
          <div className="documents-alert-error" role="alert">
            <div className="alert-content">
              <strong>Không thể tải dữ liệu:</strong> {err}
            </div>
            <button
              type="button"
              className="alert-retry-btn"
              onClick={() => setReloadKey((v) => v + 1)}
            >
              Tải lại trang
            </button>
          </div>
        )}

        <div className="documents-result-meta">
          <div className="result-count-label">
            <span className="result-number">{filtered.length}</span> văn bản phù hợp
            {type !== "Tất cả" && (
              <span className="result-filter-tag">trong danh mục <em>{type}</em></span>
            )}
            {q.trim() && (
              <span className="result-filter-tag">theo từ khóa &ldquo;{q.trim()}&rdquo;</span>
            )}
          </div>

          {(q.trim() || type !== "Tất cả") && (
            <button
              type="button"
              className="clear-all-filters-btn"
              onClick={handleClearFilters}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>

        {loading ? (
          <div className="documents-skeleton-list" aria-busy="true" aria-label="Đang tải danh sách văn bản">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="document-skeleton-card">
                <div className="skeleton-line skeleton-badge" />
                <div className="skeleton-body">
                  <div className="skeleton-line skeleton-title" />
                  <div className="skeleton-line skeleton-meta" />
                  <div className="skeleton-line skeleton-desc" />
                </div>
                <div className="skeleton-actions">
                  <div className="skeleton-line skeleton-btn" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length ? (
          <div className="law-library-archive" role="feed" aria-label="Kho văn bản quy phạm pháp luật">
            {filtered.map((d, i) => {
              const docId = d.id || i;
              const savedActive = isDocSaved(d.id);
              const docType = normalizeType(d);
              const formattedDate = d.issueDate
                ? new Date(d.issueDate).toLocaleDateString("vi-VN", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })
                : "Đang cập nhật";

              return (
                <article className="law-ledger-card" key={docId}>
                  <div className="law-column-meta">
                    <span className={`law-type-chip law-type-${docType.toLowerCase().replace(/\s+/g, "-")}`}>
                      {docType}
                    </span>
                    <span className="law-code-num" title="Số hiệu văn bản">
                      {d.documentNumber || d.code || "Số hiệu cập nhật"}
                    </span>
                    <span className="law-date-issued" title="Ngày ban hành">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                      </svg>
                      {formattedDate}
                    </span>
                  </div>

                  <div className="law-column-content">
                    <h2 className="law-title">
                      <Link to={`/documents/${d.id}`}>{title(d)}</Link>
                    </h2>
                    <p className="law-excerpt">
                      {desc(d).length > 220 ? `${desc(d).slice(0, 220)}…` : desc(d)}
                    </p>
                  </div>

                  <div className="law-column-actions">
                    <button
                      type="button"
                      className={`law-save-action-btn ${savedActive ? "is-saved" : ""}`}
                      onClick={() => toggleSaved(d.id, d)}
                      title={savedActive ? "Bỏ lưu khỏi tủ cá nhân" : "Lưu vào tủ cá nhân để tra cứu sau"}
                      aria-label={savedActive ? "Bỏ lưu khỏi tủ cá nhân" : "Lưu vào tủ cá nhân để tra cứu sau"}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill={savedActive ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                      </svg>
                      <span>{savedActive ? "Đã lưu" : "Lưu văn bản"}</span>
                    </button>

                    <Link to={`/documents/${d.id}`} className="law-inspect-link">
                      <span>Xem chi tiết</span>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <line x1="5" y1="12" x2="19" y2="12"></line>
                        <polyline points="12 5 19 12 12 19"></polyline>
                      </svg>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="documents-empty-state">
            <div className="empty-state-icon" aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="9" y1="15" x2="15" y2="15"></line>
              </svg>
            </div>
            {type === "Đã lưu" ? (
              <>
                <h3>Chưa có văn bản nào trong tủ cá nhân</h3>
                <p>
                  Bạn có thể lưu các Luật, Nghị định và Thông tư quan trọng bằng cách nhấn nút <strong>Lưu văn bản</strong> ở danh sách để xem lại nhanh tại đây.
                </p>
                <button
                  type="button"
                  className="empty-action-btn"
                  onClick={() => setType("Tất cả")}
                >
                  Xem toàn bộ văn bản
                </button>
              </>
            ) : q.trim() ? (
              <>
                <h3>Không tìm thấy văn bản phù hợp</h3>
                <p>
                  Không có tài liệu nào khớp với từ khóa <em>&ldquo;{q.trim()}&rdquo;</em> trong danh mục {type}.
                </p>
                <button
                  type="button"
                  className="empty-action-btn"
                  onClick={handleClearFilters}
                >
                  Xóa bộ lọc tra cứu
                </button>
              </>
            ) : (
              <>
                <h3>Chưa có dữ liệu văn bản</h3>
                <p>Hệ thống đang đồng bộ và cập nhật văn bản quy phạm pháp luật lâm nghiệp mới nhất.</p>
                <button
                  type="button"
                  className="empty-action-btn"
                  onClick={() => setReloadKey((v) => v + 1)}
                >
                  Làm mới danh sách
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
