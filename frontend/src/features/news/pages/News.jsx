import React, { useEffect, useMemo, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { getNews } from "../api/newsApi";
import { getSavedNews, saveNews, unsaveNews, unwrapList } from "../../account/api/userDataApi";
import { useSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";

const unwrap = (r) => (Array.isArray(r) ? r : r?.data || r?.items || r?.results || []);
const titleOf = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const bodyOf = (x) => x?.content || x?.description || x?.summary || "";

/** Nội dung bài viết là HTML từ trình soạn thảo: thẻ tin tức chỉ hiển thị phần chữ (bỏ thẻ, ảnh, giải mã &nbsp; &amp;...) */
const htmlToText = (html) => {
  const raw = String(html || "");
  if (!raw) return "";
  const text =
    typeof DOMParser !== "undefined"
      ? new DOMParser().parseFromString(raw.replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>|<br\s*\/?>/gi, "$& "), "text/html").body.textContent || ""
      : raw.replace(/<[^>]*>/g, " ");
  return text.replace(/\s+/g, " ").trim();
};

const summaryCache = new WeakMap();
const summaryOf = (x) => {
  if (x && typeof x === "object" && summaryCache.has(x)) return summaryCache.get(x);
  const text =
    htmlToText(x?.summary) ||
    htmlToText(x?.description) ||
    htmlToText(bodyOf(x)) ||
    "Thông tin pháp luật và hoạt động lâm nghiệp.";
  if (x && typeof x === "object") summaryCache.set(x, text);
  return text;
};
const categoryOf = (x) => x?.category?.name || x?.categoryName || x?.category || x?.topic || "Chưa phân loại";
const dateValue = (x) => x?.publishedAt || x?.createdAt || x?.created_at || x?.date || "";

const dateOf = (x) => {
  const d = dateValue(x) ? new Date(dateValue(x)) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "Mới cập nhật";
};

const imageOf = (x) => x?.thumbnailUrl || x?.mediaUrl || x?.imageUrl || x?.image || "";

const isPublic = (x) => {
  const status = String(x?.status || x?.publicationStatus || "").toLowerCase();
  if (!status) return x?.published === false || x?.isPublished === false ? false : true;
  return (
    ["published", "public", "approved", "đã duyệt", "đã công khai", "active"].includes(status) ||
    x?.isPublished === true ||
    x?.published === true
  );
};

const readingTimeOf = (x) => {
  const text = htmlToText(bodyOf(x)) || summaryOf(x);
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(wordCount / 160));
  return `${mins} phút đọc`;
};

const DEFAULT_CATEGORIES = [
  "Chính sách pháp luật",
  "Bảo vệ và phát triển rừng",
  "Hoạt động lâm nghiệp",
  "Hướng dẫn pháp luật",
  "Tin tức khác",
];
const PAGE_SIZES = [6, 9, 12];

function ForestPlaceholderSvg() {
  return (
    <svg className="news-placeholder-svg" viewBox="0 0 400 240" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="400" height="240" fill="var(--color-paper-2, #f1ede3)" />
      <path d="M0 195 Q100 178 200 200 T400 192 L400 240 L0 240 Z" fill="var(--tint-moss, rgba(35, 92, 62, 0.12))" />
      <path d="M0 215 Q120 200 240 220 T400 210 L400 240 L0 240 Z" fill="var(--tint-forest-border, rgba(35, 92, 62, 0.2))" />
      <g stroke="var(--color-accent, #235c3e)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.65">
        <path d="M200 65 L200 170" />
        <path d="M200 70 L180 98 L188 98 L170 126 L184 126 L160 156 L240 156 L216 126 L230 126 L212 98 L220 98 Z" fill="var(--tint-moss, rgba(35, 92, 62, 0.16))" />
        <path d="M140 100 L140 170" opacity="0.7" />
        <path d="M140 105 L126 124 L132 124 L120 144 L130 144 L112 165 L168 165 L150 144 L160 144 L148 124 L154 124 Z" fill="var(--tint-moss, rgba(35, 92, 62, 0.12))" opacity="0.7" />
        <path d="M260 108 L260 170" opacity="0.7" />
        <path d="M260 112 L246 130 L252 130 L240 148 L250 148 L234 167 L286 167 L270 148 L280 148 L268 130 L274 130 Z" fill="var(--tint-moss, rgba(35, 92, 62, 0.12))" opacity="0.7" />
      </g>
      <text x="200" y="218" textAnchor="middle" fill="var(--color-muted, #536b5e)" fontSize="12" fontFamily="var(--font-body, sans-serif)" letterSpacing="0.06em" fontWeight="600">
        BẢN TIN LÂM NGHIỆP
      </text>
    </svg>
  );
}

export default function News() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [pageSize, setPageSize] = useState(9);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [customCategories, setCustomCategories] = useState([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const searchInputRef = useRef(null);

  const sessionUserId = useSessionUser()?.id ?? null;
  // Bài viết đã lưu của tài khoản đang đăng nhập, luôn đọc lại từ database khi tải trang hoặc đổi tài khoản
  const [savedNews, setSavedNews] = useState([]);

  useEffect(() => {
    setSavedNews([]);
    if (!sessionUserId) return undefined;
    let alive = true;
    getSavedNews()
      .then((r) => {
        if (alive) setSavedNews(unwrapList(r));
      })
      .catch(() => {
        if (alive) setSavedNews([]);
      });
    return () => {
      alive = false;
    };
  }, [sessionUserId]);

  // Load custom categories from admin/storage
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("lamluat_news_categories") || "[]");
      setCustomCategories(
        Array.isArray(saved)
          ? saved.filter((x) => x && x.visible !== false).map((x) => (typeof x === "string" ? x : x.name)).filter(Boolean)
          : []
      );
    } catch {
      setCustomCategories([]);
    }
  }, []);

  // Keyboard shortcut '/' to quickly focus search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (
        e.key === "/" &&
        document.activeElement !== searchInputRef.current &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Fetch news from API
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    getNews()
      .then((r) => {
        if (alive) setItems(unwrap(r).filter(isPublic));
      })
      .catch((e) => {
        if (alive) {
          setItems([]);
          setError(e?.message || "Không thể tải danh sách tin tức lúc này.");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  // Bookmark toggle handler
  const isItemSaved = (id) => savedNews.some((x) => String(x.id || x._id) === String(id));

  const showToast = (message) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(""), 2200);
  };

  const toggleBookmark = async (e, item) => {
    e.preventDefault();
    e.stopPropagation();
    const itemId = String(item?.id || item?._id || "");
    if (!itemId) return;
    if (!sessionUserId) {
      showToast("Vui lòng đăng nhập để lưu bài viết vào tài khoản.");
      return;
    }

    const exists = isItemSaved(itemId);
    try {
      if (exists) await unsaveNews(itemId);
      else await saveNews(itemId);
      setSavedNews((current) =>
        exists
          ? current.filter((x) => String(x.id || x._id) !== itemId)
          : [{ ...item, id: itemId, savedAt: new Date().toISOString() }, ...current]
      );
      showToast(exists ? "Đã gỡ bài viết khỏi tủ lưu trữ" : "Đã lưu bài viết vào tủ tài liệu cá nhân");
    } catch (error) {
      showToast(`Không cập nhật được bài viết đã lưu: ${apiErrorText(error, "Lỗi không rõ.")}`);
    }
  };

  const categories = useMemo(() => {
    const combined = [...DEFAULT_CATEGORIES, ...customCategories, ...items.map(categoryOf)];
    return [...new Set(combined.filter((x) => x && x !== "Chưa phân loại"))].sort((a, b) =>
      a.localeCompare(b, "vi")
    );
  }, [items, customCategories]);

  const filtered = useMemo(() => {
    const query = q.trim().toLocaleLowerCase("vi");
    return [...items]
      .filter((x) => {
        // Filter by saved tab
        if (category === "saved") {
          return isItemSaved(x.id || x._id);
        }
        // Filter by category
        if (category !== "all" && categoryOf(x) !== category) return false;

        const haystack = [titleOf(x), bodyOf(x), x?.keywords, x?.tags, categoryOf(x)]
          .flat()
          .join(" ")
          .toLocaleLowerCase("vi");
        if (query && !haystack.includes(query)) return false;

        const rawDate = dateValue(x);
        const date = rawDate ? new Date(rawDate) : null;
        if (fromDate && (!date || Number.isNaN(date.getTime()) || date < new Date(`${fromDate}T00:00:00`)))
          return false;
        if (toDate && (!date || Number.isNaN(date.getTime()) || date > new Date(`${toDate}T23:59:59.999`)))
          return false;

        return true;
      })
      .sort((a, b) => {
        const da = dateValue(a) ? new Date(dateValue(a)).getTime() : 0;
        const db = dateValue(b) ? new Date(dateValue(b)).getTime() : 0;
        return db - da;
      });
  }, [items, q, category, fromDate, toDate, savedNews]);

  const stats = useMemo(() => {
    let policy = 0;
    let protection = 0;
    items.forEach((x) => {
      const cat = categoryOf(x).toLowerCase();
      if (cat.includes("chính sách") || cat.includes("luật") || cat.includes("quy phạm")) policy++;
      if (cat.includes("bảo vệ") || cat.includes("phát triển rừng") || cat.includes("lâm nghiệp")) protection++;
    });
    return {
      total: items.length,
      policy,
      protection,
      saved: savedNews.length,
    };
  }, [items, savedNews]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const hasFilters = Boolean(q || category !== "all" || fromDate || toDate);
  const showFeatured = !hasFilters && safePage === 1 && pageItems.length > 0;
  const gridItems = showFeatured ? pageItems.slice(1) : pageItems;

  const clearFilters = () => {
    setQ("");
    setCategory("all");
    setFromDate("");
    setToDate("");
    setPage(1);
    searchInputRef.current?.focus();
  };

  const update = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
    window.scrollTo({ top: 320, behavior: "smooth" });
  };

  const activeDateFiltersCount = (fromDate ? 1 : 0) + (toDate ? 1 : 0);

  return (
    <div className="page news-redesign">
      <div className="container">
        {toastMessage && (
          <div className="news-toast-alert" role="status">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        <header className="news-masthead">
          <div className="masthead-kicker">
            <span className="masthead-kicker-title">Bản tin &amp; Chuyên san Pháp luật Lâm nghiệp</span>
            <span className="masthead-badge">Hệ thống thông tin chính thống 2026</span>
          </div>

          <div className="news-masthead-hero">
            <div className="masthead-title-block">
              <h1>Góc nhìn &amp; Bản tin pháp luật lâm nghiệp</h1>
              <p className="masthead-lead">
                Cập nhật chính sách, nghị định chỉ đạo của Chính phủ, hướng dẫn chuyên ngành và các phân tích thực tiễn về công tác quản lý, bảo vệ và phát triển rừng trên cả nước.
              </p>
            </div>

            <div className="news-masthead-stats" aria-label="Thống kê dữ liệu tin tức">
              <div className="news-stat-box">
                <span className="news-stat-value tabular-nums">{stats.total}</span>
                <span className="news-stat-label">Tổng bài viết</span>
              </div>
              <div className="news-stat-box">
                <span className="news-stat-value tabular-nums">{stats.policy}</span>
                <span className="news-stat-label">Chính sách &amp; Luật</span>
              </div>
              <div className="news-stat-box">
                <span className="news-stat-value tabular-nums">{stats.protection}</span>
                <span className="news-stat-label">Quản lý &amp; Bảo vệ</span>
              </div>
              <div className="news-stat-box news-stat-box-saved">
                <span className="news-stat-value tabular-nums">{stats.saved}</span>
                <span className="news-stat-label">Đã lưu trong tủ</span>
              </div>
            </div>
          </div>
        </header>

        <section className="news-toolbar-panel" aria-label="Tìm kiếm và lọc tin tức">
          <div className="news-search-row">
            <div className="news-search-field-wrap">
              <span className="news-search-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
              </span>
              <input
                ref={searchInputRef}
                value={q}
                onChange={(e) => update(setQ)(e.target.value)}
                placeholder="Tìm tiêu đề, tóm tắt, nội dung điều khoản hoặc từ khóa (nhấn '/' để tìm nhanh)…"
                aria-label="Tìm kiếm tin tức lâm nghiệp"
                className="news-search-input"
              />
              {q ? (
                <button
                  type="button"
                  className="news-search-clear-btn"
                  onClick={() => {
                    update(setQ)("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Xóa nội dung tìm kiếm"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              ) : (
                <kbd className="news-search-shortcut" title="Phím tắt tìm nhanh">/</kbd>
              )}
            </div>

            <button
              type="button"
              className={`news-advanced-toggle-btn ${showAdvanced ? "is-active" : ""}`}
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              aria-controls="news-advanced-filter-panel"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
              </svg>
              <span>Bộ lọc thời gian</span>
              {activeDateFiltersCount > 0 && (
                <span className="news-active-filter-badge">{activeDateFiltersCount}</span>
              )}
              <svg className={`news-toggle-arrow ${showAdvanced ? "rotated" : ""}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
          </div>

          <div className="news-category-pills-bar" role="tablist" aria-label="Lọc theo chuyên mục tin tức">
            <button
              type="button"
              role="tab"
              aria-selected={category === "all"}
              className={`news-pill-tab ${category === "all" ? "active" : ""}`}
              onClick={() => update(setCategory)("all")}
            >
              <span>Tất cả</span>
              <span className="news-pill-count tabular-nums">{items.length}</span>
            </button>

            {categories.slice(0, 5).map((c) => {
              const count = items.filter((x) => categoryOf(x) === c).length;
              return (
                <button
                  type="button"
                  key={c}
                  role="tab"
                  aria-selected={category === c}
                  className={`news-pill-tab ${category === c ? "active" : ""}`}
                  onClick={() => update(setCategory)(c)}
                >
                  <span>{c}</span>
                  <span className="news-pill-count tabular-nums">{count}</span>
                </button>
              );
            })}

            <button
              type="button"
              role="tab"
              aria-selected={category === "saved"}
              className={`news-pill-tab news-pill-saved ${category === "saved" ? "active" : ""}`}
              onClick={() => update(setCategory)("saved")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill={category === "saved" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
              </svg>
              <span>Đã lưu</span>
              <span className="news-pill-count tabular-nums">{savedNews.length}</span>
            </button>
          </div>

          {showAdvanced && (
            <div id="news-advanced-filter-panel" className="news-advanced-drawer">
              <div className="news-drawer-controls">
                <div className="news-drawer-field">
                  <label htmlFor="news-from-date">Từ ngày:</label>
                  <input
                    id="news-from-date"
                    type="date"
                    value={fromDate}
                    max={toDate || undefined}
                    onChange={(e) => update(setFromDate)(e.target.value)}
                    className="news-date-input"
                  />
                </div>

                <div className="news-drawer-field">
                  <label htmlFor="news-to-date">Đến ngày:</label>
                  <input
                    id="news-to-date"
                    type="date"
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(e) => update(setToDate)(e.target.value)}
                    className="news-date-input"
                  />
                </div>

                <div className="news-drawer-field">
                  <label htmlFor="news-page-size">Hiển thị mỗi trang:</label>
                  <select
                    id="news-page-size"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="news-select-input"
                  >
                    {PAGE_SIZES.map((n) => (
                      <option key={n} value={n}>
                        {n} bài viết
                      </option>
                    ))}
                  </select>
                </div>

                {hasFilters && (
                  <button type="button" className="news-clear-all-btn" onClick={clearFilters}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="1 4 1 10 7 10"></polyline>
                      <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
                    </svg>
                    <span>Thiết lập lại bộ lọc</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="news-summary-bar">
            <div className="news-summary-left">
              <span>Kết quả: </span>
              <strong className="news-summary-number tabular-nums">{filtered.length}</strong> bài viết
              {category !== "all" && (
                <span className="news-summary-tag">
                  Chuyên mục: <i>{category === "saved" ? "Bài viết đã lưu" : category}</i>
                </span>
              )}
              {q && (
                <span className="news-summary-tag">
                  Từ khóa: &ldquo;{q}&rdquo;
                </span>
              )}
            </div>
            {hasFilters && (
              <button type="button" className="news-inline-reset-btn" onClick={clearFilters}>
                Xóa tất cả bộ lọc
              </button>
            )}
          </div>
        </section>

        {error && (
          <div className="news-error-panel" role="alert">
            <div className="news-error-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>
            <div className="news-error-content">
              <h3>Chưa thể tải dữ liệu bản tin</h3>
              <p>{error}</p>
            </div>
            <button type="button" className="news-reload-btn" onClick={() => setReloadKey((v) => v + 1)}>
              Thử tải lại
            </button>
          </div>
        )}

        {loading && (
          <div className="news-loading-skeleton" aria-label="Đang tải danh sách bài viết">
            <div className="news-skeleton-spotlight" />
            <div className="news-skeleton-grid">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="news-skeleton-card" />
              ))}
            </div>
          </div>
        )}

        {!loading && showFeatured && (
          <section className="news-feature-spotlight" aria-label="Bài viết tiêu điểm">
            <div className="spotlight-image-col">
              <Link
                to={`/news/${pageItems[0].id || pageItems[0]._id}`}
                className="spotlight-image-link"
                aria-label={`Đọc chi tiết: ${titleOf(pageItems[0])}`}
              >
                {imageOf(pageItems[0]) ? (
                  <img
                    src={imageOf(pageItems[0])}
                    alt={titleOf(pageItems[0])}
                    className="spotlight-image"
                    loading="lazy"
                  />
                ) : (
                  <ForestPlaceholderSvg />
                )}
                <span className="spotlight-badge">Tiêu điểm hôm nay</span>
              </Link>
            </div>

            <div className="spotlight-copy-col">
              <div className="spotlight-meta-header">
                <span className="spotlight-category">{categoryOf(pageItems[0])}</span>
                <span className="meta-bullet">•</span>
                <span className="spotlight-date tabular-nums">{dateOf(pageItems[0])}</span>
                <span className="meta-bullet">•</span>
                <span className="spotlight-reading-time">{readingTimeOf(pageItems[0])}</span>
              </div>

              <h2 className="spotlight-title">
                <Link to={`/news/${pageItems[0].id || pageItems[0]._id}`}>
                  {titleOf(pageItems[0])}
                </Link>
              </h2>

              <p className="spotlight-excerpt">
                {summaryOf(pageItems[0]).slice(0, 280)}
                {summaryOf(pageItems[0]).length > 280 ? "…" : ""}
              </p>

              <div className="spotlight-actions-row">
                <Link
                  className="spotlight-read-btn"
                  to={`/news/${pageItems[0].id || pageItems[0]._id}`}
                >
                  <span>Đọc bài viết</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </Link>

                <button
                  type="button"
                  className={`spotlight-bookmark-btn ${isItemSaved(pageItems[0].id || pageItems[0]._id) ? "is-saved" : ""}`}
                  onClick={(e) => toggleBookmark(e, pageItems[0])}
                  title={isItemSaved(pageItems[0].id || pageItems[0]._id) ? "Gỡ khỏi bài viết đã lưu" : "Lưu vào bài viết của bạn"}
                  aria-label={isItemSaved(pageItems[0].id || pageItems[0]._id) ? "Gỡ khỏi tủ lưu trữ" : "Lưu bài viết"}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill={isItemSaved(pageItems[0].id || pageItems[0]._id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                  </svg>
                  <span>{isItemSaved(pageItems[0].id || pageItems[0]._id) ? "Đã lưu" : "Lưu bài"}</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {!loading && showFeatured && gridItems.length > 0 && (
          <div className="news-section-divider">
            <span className="news-section-label">Các bài viết mới nhất</span>
            <div className="news-divider-line" aria-hidden="true" />
          </div>
        )}

        {!loading && gridItems.length > 0 && (
          <div className="news-editorial-grid">
            {gridItems.map((n, i) => {
              const itemId = n.id || n._id || `${titleOf(n)}-${i}`;
              const saved = isItemSaved(n.id || n._id);
              const itemIndex = (safePage - 1) * pageSize + i + (showFeatured ? 2 : 1);

              return (
                <article className="news-card" key={itemId}>
                  <div className="news-card-media-wrap">
                    <Link
                      to={`/news/${n.id || n._id}`}
                      className="news-card-media-link"
                      tabIndex="-1"
                      aria-hidden="true"
                    >
                      {imageOf(n) ? (
                        <img
                          src={imageOf(n)}
                          alt=""
                          className="news-card-thumbnail"
                          loading="lazy"
                        />
                      ) : (
                        <ForestPlaceholderSvg />
                      )}
                      <span className="news-card-order-badge tabular-nums">
                        {String(itemIndex).padStart(2, "0")}
                      </span>
                    </Link>

                    <button
                      type="button"
                      className={`news-card-bookmark-btn ${saved ? "is-saved" : ""}`}
                      onClick={(e) => toggleBookmark(e, n)}
                      title={saved ? "Gỡ khỏi danh sách đã lưu" : "Lưu bài viết"}
                      aria-label={saved ? "Gỡ bài viết đã lưu" : "Lưu bài viết"}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                      </svg>
                    </button>
                  </div>

                  <div className="news-card-body">
                    <div className="news-card-meta">
                      <span className="news-card-category">{categoryOf(n)}</span>
                      <span className="meta-bullet">•</span>
                      <span className="news-card-date tabular-nums">{dateOf(n)}</span>
                    </div>

                    <h3 className="news-card-title">
                      <Link to={`/news/${n.id || n._id}`}>
                        {titleOf(n)}
                      </Link>
                    </h3>

                    <p className="news-card-excerpt">
                      {summaryOf(n).slice(0, 140)}
                      {summaryOf(n).length > 140 ? "…" : ""}
                    </p>

                    <div className="news-card-footer">
                      <span className="news-card-reading-time">{readingTimeOf(n)}</span>
                      <Link
                        className="news-card-link"
                        to={`/news/${n.id || n._id}`}
                        aria-label={`Xem bài viết: ${titleOf(n)}`}
                      >
                        <span>Chi tiết</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <line x1="5" y1="12" x2="19" y2="12"></line>
                          <polyline points="12 5 19 12 12 19"></polyline>
                        </svg>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="news-empty-container">
            <div className="news-empty-icon" aria-hidden="true">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
                <polyline points="10 9 9 9 8 9"></polyline>
              </svg>
            </div>
            <h2>
              {category === "saved"
                ? "Chưa có bài viết nào được lưu"
                : error
                ? "Tin tức tạm thời không khả dụng"
                : "Không tìm thấy bài viết phù hợp"}
            </h2>
            <p>
              {category === "saved"
                ? "Bạn có thể nhấn vào biểu tượng dấu trang (Bookmark) ở bất kỳ bài viết nào để lưu lại và tra cứu nhanh tại đây."
                : error
                ? "Hệ thống gặp sự cố khi kết nối dữ liệu. Hãy kiểm tra kết nối mạng rồi thử lại."
                : "Thử điều chỉnh lại từ khóa tra cứu, xóa bộ lọc thời gian hoặc chọn chuyên mục khác để xem kết quả."}
            </p>
            <div className="news-empty-actions">
              {hasFilters && (
                <button type="button" className="news-empty-reset-btn" onClick={clearFilters}>
                  Xóa điều kiện lọc
                </button>
              )}
              {error && (
                <button type="button" className="news-empty-reload-btn" onClick={() => setReloadKey((v) => v + 1)}>
                  Tải lại trang
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && filtered.length > 0 && pageCount > 1 && (
          <nav className="news-pagination-bar" aria-label="Phân trang danh sách bài viết">
            <div className="news-pagination-info">
              Hiển thị{" "}
              <strong className="tabular-nums">
                {(safePage - 1) * pageSize + 1} - {Math.min(safePage * pageSize, filtered.length)}
              </strong>{" "}
              trên <strong className="tabular-nums">{filtered.length}</strong> bài viết
            </div>

            <div className="news-pagination-controls">
              <button
                type="button"
                className="news-page-nav-btn"
                disabled={safePage <= 1}
                onClick={() => handlePageChange(Math.max(1, safePage - 1))}
                aria-label="Trang trước"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
                <span>Trước</span>
              </button>

              <div className="news-page-numbers-group">
                {Array.from({ length: pageCount }, (_, idx) => idx + 1)
                  .filter((p) => p === 1 || p === pageCount || Math.abs(p - safePage) <= 1)
                  .reduce((acc, p, idx, arr) => {
                    if (idx > 0 && p - arr[idx - 1] > 1) {
                      acc.push(`ellipsis-${p}`);
                    }
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((item) => {
                    if (typeof item === "string") {
                      return (
                        <span key={item} className="news-page-ellipsis" aria-hidden="true">
                          …
                        </span>
                      );
                    }
                    return (
                      <button
                        key={item}
                        type="button"
                        className={`news-page-num-btn ${item === safePage ? "is-active" : ""}`}
                        aria-current={item === safePage ? "page" : undefined}
                        onClick={() => handlePageChange(item)}
                      >
                        {item}
                      </button>
                    );
                  })}
              </div>

              <button
                type="button"
                className="news-page-nav-btn"
                disabled={safePage >= pageCount}
                onClick={() => handlePageChange(Math.min(pageCount, safePage + 1))}
                aria-label="Trang tiếp theo"
              >
                <span>Sau</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
