import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { getDocuments, unwrapDocuments } from "../api/documentsApi";
import ChatIcon from "../../chatbot/components/ChatIcon";
import { SaveDocumentButton, useSavedDocuments } from "../components/SavedDocuments";
import {
  documentCode, documentDate, documentDescription, documentIssuer, documentTitle, documentType,
  localDocuments, normalizeSearch, searchDocuments,
} from "../documentsModel";

const types = ["Luật", "Văn bản hợp nhất", "Nghị định", "Thông tư", "Quyết định", "Quốc tế", "Đã lưu"];
const advancedKeys = ["scope", "province", "issuer", "topic", "from", "to", "sort", "text"];
const pageSize = 24;
const optionValues = (items, getValue) =>
  [...new Set(items.map(getValue).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));

function SelectFilter({ label, value, options, onChange, placeholder = "Tất cả" }) {
  return (
    <label>{label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((option) => {
          const [key, name] = Array.isArray(option) ? option : [option, option];
          return <option value={key} key={key}>{name}</option>;
        })}
      </select>
    </label>
  );
}

export default function LegalDocuments() {
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const type = params.get("type") || "";
  const hasQuery = Boolean(q.trim());
  const filters = useMemo(() => Object.fromEntries(advancedKeys.map((key) => [key, params.get(key) || ""])), [params]);
  const hasAdvancedFilters = Object.values(filters).some(Boolean);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [refresh, setRefresh] = useState(0);
  const [indexResult, setIndexResult] = useState(null);
  const [limit, setLimit] = useState({ search, count: pageSize });
  const { isSaved, notice } = useSavedDocuments();
  const searchRef = useRef(null);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    getDocuments()
      .then((response) => {
        if (!active) return;
        setItems(unwrapDocuments(response).filter((doc) => doc?.id != null));
        setStatus("ready");
      })
      .catch(() => { if (active) setStatus("unavailable"); });
    return () => { active = false; };
  }, [refresh]);

  useEffect(() => {
    if (!filters.text || !hasQuery || indexResult) return undefined;
    const loader = new AbortController();
    fetch(`${import.meta.env.BASE_URL}decision-pages.json`, { signal: loader.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Missing page index");
        return response.json();
      })
      .then((pages) => setIndexResult({ pages }))
      .catch(() => { if (!loader.signal.aborted) setIndexResult({ error: true }); });
    return () => loader.abort();
  }, [filters.text, hasQuery, indexResult]);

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

  const records = useMemo(() => {
    const existing = new Set(items.map((doc) => normalizeSearch(documentCode(doc))).filter(Boolean));
    return [...localDocuments.filter((doc) => doc.scope || !existing.has(normalizeSearch(documentCode(doc)))), ...items];
  }, [items]);

  const candidates = type === "Đã lưu" ? [...localDocuments, ...items].filter((doc) => isSaved(doc.id)) : records;
  const filtered = searchDocuments(candidates, q, type, filters, filters.text ? indexResult?.pages : undefined);
  const options = useMemo(() => ({
    scopes: optionValues(records, (doc) => doc.scope),
    provinces: optionValues(records, (doc) => doc.province),
    issuers: optionValues(records, documentIssuer),
    topics: optionValues(records, (doc) => doc.topic),
  }), [records]);
  const visibleCount = limit.search === search ? limit.count : pageSize;
  const loadingPages = filters.text && hasQuery && !indexResult;

  const setFilter = (key, value) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  };

  const clearFilters = () => {
    setParams({}, { replace: true });
    searchRef.current?.focus();
  };

  return (
    <section className="moc-library" aria-labelledby="moc-library-title">
      <header className="moc-page-heading">
        <div className="moc-page-icon"><ChatIcon name="book" size={24} /></div>
        <h1 id="moc-library-title">Kho văn bản</h1>
        <p>Tra cứu pháp luật lâm nghiệp, đọc và tải bản gốc trong Lâm Việt AI.</p>
      </header>

      <label className="moc-library-search">
        <ChatIcon name="search" size={20} />
        <input ref={searchRef} value={q} onChange={(event) => setFilter("q", event.target.value)}
          type="search" aria-label="Tìm kiếm văn bản pháp luật" placeholder="Tìm theo số hiệu, tên văn bản, cơ quan hoặc địa phương" />
        <kbd>/</kbd>
      </label>

      <div className="moc-library-filters" role="group" aria-label="Phân loại văn bản">
        {["", ...types].map((value) => (
          <button type="button" key={value} aria-pressed={value === type} onClick={() => setFilter("type", value)}>
            {value === "Đã lưu" && <ChatIcon name="bookmark" size={16} />}
            {value === "Quốc tế" && <ChatIcon name="globe" size={16} />}
            {value || "Tất cả"}
          </button>
        ))}
      </div>

      <details className="moc-advanced-filters" open={hasAdvancedFilters || undefined}>
        <summary>Bộ lọc nâng cao</summary>
        <div className="moc-advanced-grid">
          <SelectFilter label="Cấp ban hành" value={filters.scope} options={options.scopes} onChange={(value) => setFilter("scope", value)} />
          <SelectFilter label="Tỉnh, thành phố" value={filters.province} options={options.provinces} onChange={(value) => setFilter("province", value)} />
          <SelectFilter label="Cơ quan ban hành" value={filters.issuer} options={options.issuers} onChange={(value) => setFilter("issuer", value)} />
          <SelectFilter label="Chủ đề" value={filters.topic} options={options.topics} onChange={(value) => setFilter("topic", value)} />
          <label>Ban hành từ ngày
            <input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => setFilter("from", event.target.value)} />
          </label>
          <label>Ban hành đến ngày
            <input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => setFilter("to", event.target.value)} />
          </label>
          <SelectFilter label="Sắp xếp" value={filters.sort} placeholder="Phù hợp nhất" options={[["newest", "Mới ban hành nhất"], ["oldest", "Cũ nhất"]]} onChange={(value) => setFilter("sort", value)} />
          <label className="moc-search-fulltext">
            <input type="checkbox" checked={Boolean(filters.text)} onChange={(event) => setFilter("text", event.target.checked ? "1" : "")} />
            Tìm cả trong toàn văn quyết định
          </label>
        </div>
      </details>

      {status === "unavailable" && (
        <div className="moc-library-notice" role="status">
          <ChatIcon name="info" size={20} />
          <span>Đang hiển thị bộ văn bản tích hợp sẵn trong hệ thống.</span>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}>Kết nối lại</button>
        </div>
      )}
      {notice && <p className="moc-alert" role="alert">{notice}</p>}
      {filters.text && indexResult?.error && (
        <p className="moc-alert" role="alert">Chưa tải được chỉ mục toàn văn. <button type="button" onClick={() => setIndexResult(null)}>Thử lại</button></p>
      )}

      <div className="moc-library-meta">
        <span role="status">{loadingPages ? "Đang tìm trong bản gốc…" : `${filtered.length} văn bản`}</span>
        {type === "Đã lưu" && <small>Văn bản tích hợp được lưu trên thiết bị này.</small>}
        {(q || type || hasAdvancedFilters) && <button type="button" onClick={clearFilters}>Xóa bộ lọc</button>}
      </div>

      {filtered.length ? (
        <>
          <ul className="moc-document-list">
            {filtered.slice(0, visibleCount).map(({ doc, match }) => {
              const code = documentCode(doc);
              const date = documentDate(doc.issueDate);
              const issuer = documentIssuer(doc);
              const detailsLink = `/documents/${encodeURIComponent(doc.id)}`;
              const navigation = { librarySearch: search };
              return (
                <li key={doc.id}>
                  <article className="moc-doc-card">
                    <span className="moc-doc-file"><ChatIcon name="file" size={24} /></span>
                    <div className="moc-doc-summary">
                      <div className="moc-doc-meta"><span>{documentType(doc)}</span>{code && <b>{code}</b>}</div>
                      <h2><Link to={detailsLink} state={navigation}>{documentTitle(doc)}</Link></h2>
                      {documentDescription(doc) && <p>{documentDescription(doc)}</p>}
                      <div className="moc-doc-date">
                        {date && <time dateTime={doc.issueDate}>Ban hành {date}</time>}
                        {issuer && <span>{issuer}</span>}
                        {doc.jurisdiction && <span>{doc.jurisdiction}</span>}
                        {doc.topic && <span>{doc.topic}</span>}
                      </div>
                      {match && <Link className="moc-page-hit" to={`${detailsLink}?${new URLSearchParams({ file: match.file, page: match.page })}`}
                        state={navigation}>Tìm thấy trong bản PDF · Trang {match.page} <ChatIcon name="arrow" size={14} /></Link>}
                    </div>
                    <div className="moc-doc-actions">
                      <SaveDocumentButton doc={doc} />
                      <Link className="moc-icon-button" aria-label={`Mở ${documentTitle(doc)}`} to={detailsLink} state={navigation}>
                        <ChatIcon name="arrow" size={20} />
                      </Link>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
          {filtered.length > visibleCount && (
            <button className="moc-secondary-action moc-more-documents" type="button"
              onClick={() => setLimit({ search, count: visibleCount + pageSize })}>Xem thêm văn bản</button>
          )}
        </>
      ) : status === "loading" || loadingPages ? (
        <div className="moc-skeleton" aria-hidden="true"><i /><i /><i /></div>
      ) : (
        <div className="moc-library-empty">
          <ChatIcon name={type === "Đã lưu" ? "bookmark" : "search"} size={24} />
          <h2>{type === "Đã lưu" ? "Chưa có văn bản phù hợp trong danh sách đã lưu" : "Không tìm thấy văn bản phù hợp"}</h2>
          <p>{type === "Đã lưu" ? "Bấm Lưu văn bản trên thẻ tài liệu hoặc trong trình đọc để xem lại ở đây." : "Thử tìm theo số hiệu, dùng từ khóa ngắn hơn hoặc bỏ bớt bộ lọc."}</p>
          <button type="button" className="moc-secondary-action" onClick={clearFilters}>Xem toàn bộ kho</button>
        </div>
      )}
    </section>
  );
}
