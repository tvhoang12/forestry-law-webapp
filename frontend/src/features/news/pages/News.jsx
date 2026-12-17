import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getNews } from "../api/newsApi";
import { getSavedNews, saveNews, unsaveNews, unwrapList } from "../../account/api/userDataApi";
import { useSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";
import ChatIcon from "../../chatbot/components/ChatIcon";
import { categoryOf, dateOf, dateValue, idOf, imageOf, isPublic, readingTimeOf, searchTextOf, summaryOf, titleOf, unwrapNews } from "../newsModel";
import "./News.css";

const pageSize = 12;
const savedTab = "Đã lưu";
const loginState = { workspaceReturn: "/news" };

export function NewsThumb({ item }) {
  const [failed, setFailed] = useState(false);
  const src = imageOf(item);
  return (
    <span className="moc-news-thumb" aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <ChatIcon name="leaf" size={28} />}
    </span>
  );
}

export default function News() {
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [visible, setVisible] = useState(pageSize);
  const [saved, setSaved] = useState([]);
  const [notice, setNotice] = useState("");
  const searchRef = useRef(null);
  const userId = useSessionUser()?.id ?? null;

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setError("");
    getNews()
      .then((response) => {
        if (!active) return;
        setItems(unwrapNews(response).filter(isPublic));
        setStatus("ready");
      })
      .catch((reason) => {
        if (!active) return;
        setItems([]);
        setError(reason?.message || "Không thể tải danh sách tin tức lúc này.");
        setStatus("error");
      });
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    setSaved([]);
    if (!userId) return undefined;
    let active = true;
    getSavedNews().then((response) => { if (active) setSaved(unwrapList(response)); }).catch(() => {});
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const focusSearch = (event) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.closest?.("input, textarea, select, [contenteditable], dialog")) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const savedIds = useMemo(() => new Set(saved.map(idOf)), [saved]);
  const categories = useMemo(() => [...new Set(items.map(categoryOf).filter((name) => name && name !== "Chưa phân loại"))]
    .sort((a, b) => a.localeCompare(b, "vi")), [items]);

  const filtered = useMemo(() => {
    const query = q.trim().toLocaleLowerCase("vi");
    const start = from ? new Date(`${from}T00:00:00`) : null;
    const end = to ? new Date(`${to}T23:59:59.999`) : null;
    return items.filter((item) => {
      if (category === savedTab) { if (!savedIds.has(idOf(item))) return false; }
      else if (category && categoryOf(item) !== category) return false;
      if (query && !searchTextOf(item).includes(query)) return false;
      if (start || end) {
        const date = dateValue(item) ? new Date(dateValue(item)) : null;
        if (!date || Number.isNaN(date.getTime())) return false;
        if ((start && date < start) || (end && date > end)) return false;
      }
      return true;
    }).sort((a, b) => (new Date(dateValue(b)).getTime() || 0) - (new Date(dateValue(a)).getTime() || 0));
  }, [items, q, category, from, to, savedIds]);

  const hasFilters = Boolean(q || category || from || to);
  const resetVisible = (setter) => (value) => { setter(value); setVisible(pageSize); };

  const clearFilters = () => {
    setQ(""); setCategory(""); setFrom(""); setTo(""); setVisible(pageSize);
    searchRef.current?.focus();
  };

  const toggleSaved = async (item) => {
    const id = idOf(item);
    if (!id) return;
    if (!userId) {
      setNotice("login");
      return;
    }
    const exists = savedIds.has(id);
    try {
      if (exists) await unsaveNews(id);
      else await saveNews(id);
      setSaved((current) => exists ? current.filter((entry) => idOf(entry) !== id) : [{ ...item, id }, ...current]);
      setNotice(exists ? "Đã bỏ lưu bài viết." : "Đã lưu bài viết vào tài khoản.");
    } catch (reason) {
      setNotice(`Không cập nhật được bài viết đã lưu: ${apiErrorText(reason, "Lỗi không rõ.")}`);
    }
  };

  return (
    <section className="moc-library moc-news" aria-labelledby="moc-news-title">
      <header className="moc-page-heading">
        <div className="moc-page-icon"><ChatIcon name="news" size={24} /></div>
        <h1 id="moc-news-title">Tin tức</h1>
        <p>Cập nhật chính sách, hướng dẫn và hoạt động quản lý, bảo vệ và phát triển rừng.</p>
      </header>

      <label className="moc-library-search">
        <ChatIcon name="search" size={20} />
        <input ref={searchRef} value={q} onChange={(event) => resetVisible(setQ)(event.target.value)}
          type="search" aria-label="Tìm kiếm tin tức" placeholder="Tìm theo tiêu đề, nội dung hoặc từ khóa" />
        <kbd>/</kbd>
      </label>

      <div className="moc-library-filters" role="group" aria-label="Chuyên mục tin tức">
        {["", ...categories, savedTab].map((value) => (
          <button type="button" key={value || "all"} aria-pressed={value === category} onClick={() => resetVisible(setCategory)(value)}>
            {value === savedTab && <ChatIcon name="bookmark" size={16} />}
            {value || "Tất cả"}
          </button>
        ))}
      </div>

      <details className="moc-advanced-filters" open={from || to ? true : undefined}>
        <summary>Lọc theo thời gian</summary>
        <div className="moc-advanced-grid">
          <label>Đăng từ ngày
            <input type="date" value={from} max={to || undefined} onChange={(event) => resetVisible(setFrom)(event.target.value)} />
          </label>
          <label>Đăng đến ngày
            <input type="date" value={to} min={from || undefined} onChange={(event) => resetVisible(setTo)(event.target.value)} />
          </label>
        </div>
      </details>

      {status === "error" && (
        <div className="moc-library-notice" role="alert">
          <ChatIcon name="info" size={20} />
          <span>{error}</span>
          <button type="button" onClick={() => setReload((value) => value + 1)}>Tải lại</button>
        </div>
      )}
      {notice === "login" ? (
        <p className="moc-library-notice" role="status">
          <ChatIcon name="user" size={20} />
          <span><Link to="/login?next=chatbot" state={loginState}>Đăng nhập</Link> để lưu bài viết vào tài khoản.</span>
        </p>
      ) : notice && <p className="moc-library-notice" role="status"><ChatIcon name="check" size={20} /><span>{notice}</span></p>}

      <div className="moc-library-meta">
        <span role="status">{status === "loading" ? "Đang tải tin tức…" : `${filtered.length} bài viết`}</span>
        {hasFilters && <button type="button" onClick={clearFilters}>Xóa bộ lọc</button>}
      </div>

      {filtered.length ? (
        <>
          <ul className="moc-document-list">
            {filtered.slice(0, visible).map((item, index) => {
              const id = idOf(item);
              const link = `/news/${encodeURIComponent(id)}`;
              const isSaved = savedIds.has(id);
              return (
                <li key={id || index}>
                  <article className="moc-doc-card moc-news-card">
                    <Link to={link} tabIndex={-1} aria-hidden="true"><NewsThumb item={item} /></Link>
                    <div className="moc-doc-summary">
                      <div className="moc-doc-meta"><span>{categoryOf(item)}</span><b>{dateOf(item)}</b></div>
                      <h2><Link to={link}>{titleOf(item)}</Link></h2>
                      <p>{summaryOf(item)}</p>
                      <div className="moc-doc-date"><ChatIcon name="clock" size={12} /> {readingTimeOf(item)}</div>
                    </div>
                    <div className="moc-doc-actions">
                      <button type="button" className="moc-icon-button" aria-pressed={isSaved}
                        aria-label={isSaved ? `Bỏ lưu: ${titleOf(item)}` : `Lưu: ${titleOf(item)}`}
                        title={isSaved ? "Bỏ lưu" : "Lưu bài viết"} onClick={() => toggleSaved(item)}>
                        <ChatIcon name="bookmark" size={20} />
                      </button>
                      <Link className="moc-icon-button" aria-label={`Đọc ${titleOf(item)}`} to={link}>
                        <ChatIcon name="arrow" size={20} />
                      </Link>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
          {filtered.length > visible && (
            <button className="moc-secondary-action moc-more-documents" type="button"
              onClick={() => setVisible((value) => value + pageSize)}>Xem thêm bài viết</button>
          )}
        </>
      ) : status === "loading" ? (
        <div className="moc-skeleton" aria-hidden="true"><i /><i /><i /></div>
      ) : status === "ready" && (
        <div className="moc-library-empty">
          <ChatIcon name={category === savedTab ? "bookmark" : "search"} size={24} />
          <h2>{category === savedTab ? "Chưa có bài viết đã lưu" : "Không tìm thấy bài viết phù hợp"}</h2>
          <p>{category === savedTab ? "Bấm biểu tượng lưu trên bài viết để xem lại ở đây." : "Thử từ khóa ngắn hơn hoặc bỏ bớt bộ lọc."}</p>
          {hasFilters && <button type="button" className="moc-secondary-action" onClick={clearFilters}>Xem tất cả tin tức</button>}
        </div>
      )}
    </section>
  );
}
