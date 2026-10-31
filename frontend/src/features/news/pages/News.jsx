import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../../../components/Icon";
import { getNews, proposeNews } from "../api/newsApi";
import { getMyPlan } from "../../subscription/api/subscriptionApi";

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
  const navigate = useNavigate();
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

  // Proposal modal states
  const [showProposeModal, setShowProposeModal] = useState(false);
  const [showUpgradeNotice, setShowUpgradeNotice] = useState(false);
  const [proposeForm, setProposeForm] = useState({
    title: "",
    categoryName: "Chính sách pháp luật",
    mediaUrl: "",
    content: "",
  });
  const [proposeSubmitting, setProposeSubmitting] = useState(false);
  const [proposeMsg, setProposeMsg] = useState("");
  const [proposeErr, setProposeErr] = useState("");

  const handleOpenPropose = async () => {
    const rawUser = localStorage.getItem("user");
    if (!rawUser) {
      navigate("/login?redirect=/news");
      return;
    }

    try {
      const myPlanRes = await getMyPlan();
      const plan = myPlanRes?.subscription?.plan || "free";
      const canPropose = Boolean(
        myPlanRes?.canProposeContent ||
        myPlanRes?.subscription?.canProposeContent ||
        ["pro", "max"].includes(plan.toLowerCase()) ||
        myPlanRes?.subscription?.isAdmin
      );

      if (canPropose) {
        setShowProposeModal(true);
      } else {
        setShowUpgradeNotice(true);
      }
    } catch {
      setShowUpgradeNotice(true);
    }
  };

  const handleProposeSubmit = async (e) => {
    e.preventDefault();
    if (!proposeForm.title.trim() || !proposeForm.content.trim()) {
      setProposeErr("Vui lòng nhập đầy đủ tiêu đề và nội dung bài viết.");
      return;
    }

    setProposeSubmitting(true);
    setProposeMsg("");
    setProposeErr("");

    try {
      const res = await proposeNews({
        title: proposeForm.title.trim(),
        categoryName: proposeForm.categoryName,
        mediaUrl: proposeForm.mediaUrl.trim() || null,
        content: proposeForm.content.trim(),
      });
      setProposeMsg(
        res?.message ||
          "Đề xuất bài viết thành công! Bài viết đang chờ Admin xét duyệt trước khi xuất bản."
      );
      setProposeForm({ title: "", categoryName: "Chính sách pháp luật", mediaUrl: "", content: "" });
      setTimeout(() => {
        setShowProposeModal(false);
        setProposeMsg("");
      }, 2500);
    } catch (err) {
      setProposeErr(
        err?.response?.data?.message || err?.message || "Lỗi khi gửi đề xuất bài viết."
      );
    } finally {
      setProposeSubmitting(false);
    }
  };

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
    <div className="page-hero news-hero" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "20px" }}>
      <div>
        <span className="eyebrow dark">TIN TỨC & KIẾN THỨC</span>
        <h1>Góc nhìn pháp luật lâm nghiệp</h1>
        <p>Cập nhật chính sách, tin tức chuyên ngành và kiến thức hữu ích trong lĩnh vực lâm nghiệp.</p>
      </div>
      <div>
        <button
          type="button"
          onClick={handleOpenPropose}
          style={{
            background: "#245c43",
            color: "#ffffff",
            border: "none",
            borderRadius: "10px",
            padding: "12px 20px",
            fontSize: "14px",
            fontWeight: "700",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            boxShadow: "0 4px 14px rgba(36, 92, 67, 0.2)",
          }}
        >
          <Icon name="spark" size={17} />
          <span>Đề xuất bài viết mới (Pro/Max)</span>
        </button>
      </div>
    </div>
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

    {/* Proposal Modal for Pro/Max Users */}
    {showProposeModal && (
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.65)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
        <div style={{ background: "#ffffff", borderRadius: "16px", width: "92%", maxWidth: "620px", maxHeight: "90vh", overflowY: "auto", padding: "30px", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Icon name="spark" size={20} style={{ color: "#245c43" }} />
              <h2 style={{ margin: 0, fontSize: "20px", color: "#111827" }}>Đề xuất bài viết tin tức mới</h2>
            </div>
            <button onClick={() => setShowProposeModal(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}><Icon name="close" size={20} /></button>
          </div>
          <p style={{ margin: "0 0 20px 0", fontSize: "13.5px", color: "#64748b" }}>
            Đặc quyền dành riêng cho gói <strong>PRO / MAX</strong>. Bài viết của bạn sẽ được gửi tới Ban quản trị kiểm duyệt trước khi xuất bản chính thức.
          </p>

          {proposeMsg && <div className="alert success">{proposeMsg}</div>}
          {proposeErr && <div className="alert error">{proposeErr}</div>}

          <form onSubmit={handleProposeSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", marginBottom: "6px" }}>Tiêu đề bài viết *</label>
              <input required style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }} placeholder="Nhập tiêu đề tin tức lâm nghiệp..." value={proposeForm.title} onChange={(e) => setProposeForm({ ...proposeForm, title: e.target.value })} />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", marginBottom: "6px" }}>Chuyên mục</label>
              <select style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }} value={proposeForm.categoryName} onChange={(e) => setProposeForm({ ...proposeForm, categoryName: e.target.value })}>
                {DEFAULT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", marginBottom: "6px" }}>URL ảnh đại diện (Tùy chọn)</label>
              <input style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }} placeholder="https://..." value={proposeForm.mediaUrl} onChange={(e) => setProposeForm({ ...proposeForm, mediaUrl: e.target.value })} />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", marginBottom: "6px" }}>Nội dung bài viết *</label>
              <textarea required rows={7} style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontFamily: "inherit", fontSize: "13.5px" }} placeholder="Soạn thảo nội dung bài viết..." value={proposeForm.content} onChange={(e) => setProposeForm({ ...proposeForm, content: e.target.value })} />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowProposeModal(false)}>Hủy</button>
              <button type="submit" disabled={proposeSubmitting} className="btn btn-primary">{proposeSubmitting ? "Đang gửi..." : "Gửi đề xuất xét duyệt"}</button>
            </div>
          </form>
        </div>
      </div>
    )}

    {/* Upgrade Notice Modal for Free/Plus users */}
    {showUpgradeNotice && (
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.65)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
        <div style={{ background: "#ffffff", borderRadius: "16px", width: "90%", maxWidth: "480px", padding: "30px", textAlign: "center", boxShadow: "0 20px 40px rgba(0,0,0,0.2)" }}>
          <div style={{ width: "54px", height: "54px", background: "#fef3c7", color: "#d97706", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px auto" }}>
            <Icon name="spark" size={28} />
          </div>
          <h2 style={{ margin: "0 0 10px 0", fontSize: "20px", color: "#0f172a" }}>Đặc quyền gói PRO & MAX</h2>
          <p style={{ color: "#64748b", fontSize: "14px", lineHeight: "1.6", margin: "0 0 24px 0" }}>
            Tính năng <strong>Đề xuất bài viết tin tức & tài liệu</strong> để Ban biên tập phê duyệt chỉ áp dụng cho người dùng đăng ký từ gói <strong>PRO</strong> trở lên.
          </p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
            <button className="btn btn-secondary" onClick={() => setShowUpgradeNotice(false)}>Để sau</button>
            <Link to="/pricing" className="btn btn-primary" style={{ textDecoration: "none" }}>Xem bảng giá & Nâng cấp</Link>
          </div>
        </div>
      </div>
    )}
  </div></div>;
}
