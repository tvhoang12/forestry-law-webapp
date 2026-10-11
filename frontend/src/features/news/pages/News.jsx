import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../../components/Icon";
import { getNews } from "../api/newsApi";

const unwrap = (r) => Array.isArray(r) ? r : r?.data || r?.items || r?.results || [];
const titleOf = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const bodyOf = (x) => x?.content || x?.description || x?.summary || "";
const summaryOf = (x) => x?.summary || x?.description || bodyOf(x) || "Thông tin pháp luật và hoạt động lâm nghiệp.";
const categoryOf = (x) => x?.category?.name || x?.categoryName || x?.category || x?.topic || "Chưa phân loại";
const dateValue = (x) => x?.publishedAt || x?.createdAt || x?.created_at || x?.date || "";
const dateOf = (x) => {
  const d = dateValue(x) ? new Date(dateValue(x)) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("vi-VN") : "Chưa có ngày đăng";
};
const imageOf = (x) => x?.mediaUrl || x?.imageUrl || x?.image || x?.thumbnailUrl || "";
const isPublic = (x) => {
  const status = String(x?.status || x?.publicationStatus || "").toLowerCase();
  if (!status) return x?.published === false || x?.isPublished === false ? false : true;
  return ["published", "public", "approved", "đã duyệt", "đã công khai", "published"].includes(status) || x?.isPublished === true || x?.published === true;
};
const DEFAULT_CATEGORIES = ["Chính sách pháp luật", "Bảo vệ và phát triển rừng", "Hoạt động lâm nghiệp", "Hướng dẫn pháp luật", "Tin tức khác"];
const PAGE_SIZES = [6, 9, 12];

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

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("lamluat_news_categories") || "[]");
      setCustomCategories(Array.isArray(saved) ? saved.filter((x) => x && x.visible !== false).map((x) => typeof x === "string" ? x : x.name).filter(Boolean) : []);
    } catch { setCustomCategories([]); }
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    getNews()
      .then((r) => { if (alive) setItems(unwrap(r).filter(isPublic)); })
      .catch((e) => { if (alive) { setItems([]); setError(e?.message || "Không thể tải tin tức lúc này."); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);

  const categories = useMemo(() => [...new Set([...DEFAULT_CATEGORIES, ...customCategories, ...items.map(categoryOf)].filter((x) => x && x !== "Chưa phân loại"))].sort((a, b) => a.localeCompare(b, "vi")), [items, customCategories]);
  const filtered = useMemo(() => {
    const query = q.trim().toLocaleLowerCase("vi");
    return [...items].filter((x) => {
      const haystack = [titleOf(x), bodyOf(x), x?.keywords, x?.tags, categoryOf(x)].flat().join(" ").toLocaleLowerCase("vi");
      if (query && !haystack.includes(query)) return false;
      if (category !== "all" && categoryOf(x) !== category) return false;
      const rawDate = dateValue(x);
      const date = rawDate ? new Date(rawDate) : null;
      if (fromDate && (!date || Number.isNaN(date.getTime()) || date < new Date(`${fromDate}T00:00:00`))) return false;
      if (toDate && (!date || Number.isNaN(date.getTime()) || date > new Date(`${toDate}T23:59:59.999`))) return false;
      return true;
    }).sort((a, b) => {
      const da = dateValue(a) ? new Date(dateValue(a)).getTime() : 0;
      const db = dateValue(b) ? new Date(dateValue(b)).getTime() : 0;
      return db - da;
    });
  }, [items, q, category, fromDate, toDate]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const hasFilters = Boolean(q || category !== "all" || fromDate || toDate);
  const showFeatured = !hasFilters && safePage === 1 && pageItems.length > 0;
  const gridItems = showFeatured ? pageItems.slice(1) : pageItems;
  const clearFilters = () => { setQ(""); setCategory("all"); setFromDate(""); setToDate(""); setPage(1); };
  const update = (setter) => (value) => { setter(value); setPage(1); };

  return <div className="page news-redesign"><div className="container">
    <div className="page-hero news-hero"><span className="eyebrow dark">TIN TỨC & KIẾN THỨC</span><h1>Góc nhìn pháp luật lâm nghiệp</h1><p>Cập nhật chính sách, tin tức chuyên ngành và kiến thức hữu ích trong lĩnh vực lâm nghiệp.</p></div>
    <section className="news-filter-panel" aria-label="Tìm kiếm và lọc tin tức">
      <div className="news-toolbar"><label className="searchbar news-search"><Icon name="search" size={18}/><input value={q} onChange={(e) => update(setQ)(e.target.value)} placeholder="Tìm tiêu đề, nội dung hoặc từ khóa..." aria-label="Tìm kiếm tin tức"/><button type="button" className="news-clear-search" onClick={() => update(setQ)("")} aria-label="Xóa nội dung tìm kiếm" hidden={!q}>×</button></label><div className="news-count"><b>{filtered.length}</b> bài viết</div></div>
      <div className="news-filter-row">
        <label>Danh mục<select value={category} onChange={(e) => update(setCategory)(e.target.value)}><option value="all">Tất cả danh mục</option>{categories.map((c) => <option value={c} key={c}>{c}</option>)}</select></label>
        <label>Từ ngày<input type="date" value={fromDate} max={toDate || undefined} onChange={(e) => update(setFromDate)(e.target.value)} /></label>
        <label>Đến ngày<input type="date" value={toDate} min={fromDate || undefined} onChange={(e) => update(setToDate)(e.target.value)} /></label>
        <label>Hiển thị<select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>{PAGE_SIZES.map((n) => <option key={n} value={n}>{n} bài/trang</option>)}</select></label>
        {hasFilters && <button type="button" className="news-reset-button" onClick={clearFilters}><Icon name="x" size={15}/> Xóa bộ lọc</button>}
      </div>
    </section>
    {error && <div className="news-error-state"><div><b>Chưa thể tải tin tức</b><p>{error}</p></div><button type="button" className="btn btn-primary" onClick={() => setReloadKey((v) => v + 1)}>Thử lại</button></div>}
    {loading ? <div className="news-feature-skeleton" aria-label="Đang tải tin tức"/> : pageItems.length ? <>
      {showFeatured && <section className="news-feature"><Link to={`/news/${pageItems[0].id || pageItems[0]._id}`} className="news-feature-image" style={imageOf(pageItems[0]) ? {backgroundImage: `url(${imageOf(pageItems[0])})`} : undefined} aria-label={`Đọc ${titleOf(pageItems[0])}`}>{imageOf(pageItems[0]) ? null : <span className="news-image-placeholder"><Icon name="trees" size={38}/></span>}<span className="feature-tag">MỚI NHẤT</span></Link><div className="news-feature-copy"><span className="eyebrow dark">{categoryOf(pageItems[0])} · {dateOf(pageItems[0])}</span><h2><Link to={`/news/${pageItems[0].id || pageItems[0]._id}`}>{titleOf(pageItems[0])}</Link></h2><p>{summaryOf(pageItems[0]).slice(0, 320)}</p><Link className="feature-link" to={`/news/${pageItems[0].id || pageItems[0]._id}`}>Đọc bài viết <Icon name="arrow" size={15}/></Link></div></section>}
      <div className="news-section-label"><span>BÀI VIẾT MỚI NHẤT</span><i/></div></> : null}
    {!loading && gridItems.length ? <div className="news-editorial-grid">{gridItems.map((n, i) => <article className="editorial-card" key={n.id || n._id || `${titleOf(n)}-${i}`}><Link to={`/news/${n.id || n._id}`} className="editorial-image" style={imageOf(n) ? {backgroundImage: `url(${imageOf(n)})`} : undefined}><span>{String((safePage - 1) * pageSize + i + (showFeatured ? 2 : 1)).padStart(2, "0")}</span>{!imageOf(n) && <span className="news-image-placeholder"><Icon name="trees" size={28}/></span>}</Link><div className="editorial-body"><small>{categoryOf(n)} · {dateOf(n)}</small><h3><Link to={`/news/${n.id || n._id}`}>{titleOf(n)}</Link></h3><p>{summaryOf(n).slice(0, 160)}</p><Link className="editorial-link" to={`/news/${n.id || n._id}`}>Xem chi tiết →</Link></div></article>)}</div> : null}
    {!loading && !pageItems.length && <div className="news-empty-state"><span><Icon name="search" size={25}/></span><h2>{error ? "Tin tức tạm thời không khả dụng" : "Không tìm thấy tin tức phù hợp"}</h2><p>{error ? "Hãy kiểm tra kết nối rồi thử tải lại." : "Thử đổi từ khóa hoặc bỏ bớt điều kiện lọc để xem thêm kết quả."}</p>{hasFilters && <button type="button" className="btn btn-secondary" onClick={clearFilters}>Xóa bộ lọc</button>}{error && <button type="button" className="btn btn-primary" onClick={() => setReloadKey((v) => v + 1)}>Thử lại</button>}</div>}
    {!loading && filtered.length > 0 && <nav className="news-pagination" aria-label="Phân trang tin tức"><span>Trang <b>{safePage}</b> / {pageCount} · {filtered.length} kết quả</span><div><button type="button" disabled={safePage <= 1} onClick={() => {setPage(1); window.scrollTo({top:0,behavior:"smooth"});}}>Đầu</button><button type="button" disabled={safePage <= 1} onClick={() => {setPage((p) => Math.max(1,p-1)); window.scrollTo({top:0,behavior:"smooth"});}}>← Trước</button><button type="button" disabled={safePage >= pageCount} onClick={() => {setPage((p) => Math.min(pageCount,p+1)); window.scrollTo({top:0,behavior:"smooth"});}}>Tiếp →</button><button type="button" disabled={safePage >= pageCount} onClick={() => {setPage(pageCount); window.scrollTo({top:0,behavior:"smooth"});}}>Cuối</button></div></nav>}
  </div></div>;
}
