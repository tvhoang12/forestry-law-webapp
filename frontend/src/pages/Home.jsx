import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getNews } from "../features/news/api/newsApi";
import { getDocuments } from "../features/documents/api/documentsApi";
import Icon from "../components/Icon";

const unwrap = (r) =>
  Array.isArray(r) ? r : r?.data || r?.items || r?.results || [];
const titleOf = (x) =>
  x.title ||
  x.name ||
  x.documentName ||
  x.tenVanBan ||
  x.subject ||
  "Nội dung pháp luật";
const descOf = (x) =>
  x.description ||
  x.summary ||
  x.content ||
  "Thông tin pháp luật được cập nhật trên cổng thông tin.";
const DEMO_NEWS = [
  { id: "demo-1", title: "Cập nhật chính sách và quy định mới trong lĩnh vực lâm nghiệp", summary: "Những nội dung đáng chú ý được cập nhật để hỗ trợ người dân và tổ chức tra cứu pháp luật.", createdAt: new Date().toISOString(), mediaUrl: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85" },
  { id: "demo-2", title: "Tăng cường bảo vệ và phát triển rừng bền vững", summary: "Các định hướng mới về quản lý, bảo vệ và phát triển tài nguyên rừng.", createdAt: new Date().toISOString(), mediaUrl: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=900&q=80" },
  { id: "demo-3", title: "Hướng dẫn tra cứu văn bản pháp luật lâm nghiệp", summary: "Một số lưu ý giúp người dùng tìm kiếm và đọc văn bản pháp luật hiệu quả.", createdAt: new Date().toISOString() },
  { id: "demo-4", title: "Quản lý rừng và trách nhiệm của chủ rừng", summary: "Thông tin tổng quan về trách nhiệm trong công tác quản lý và bảo vệ rừng.", createdAt: new Date().toISOString() },
  { id: "demo-5", title: "Một số điểm cần lưu ý khi khai thác lâm sản", summary: "Các quy định cần tham khảo trước khi thực hiện hoạt động khai thác lâm sản.", createdAt: new Date().toISOString() },
  { id: "demo-6", title: "Phòng cháy, chữa cháy rừng trong mùa khô", summary: "Khuyến nghị và quy định liên quan đến công tác phòng cháy, chữa cháy rừng.", createdAt: new Date().toISOString() },
  { id: "demo-7", title: "Chuyển đổi số trong quản lý tài nguyên rừng", summary: "Ứng dụng dữ liệu và công nghệ trong quản lý, theo dõi tài nguyên rừng.", createdAt: new Date().toISOString() },
];
export default function Home() {
  const [news, setNews] = useState([]),
    [docs, setDocs] = useState([]),
    [loading, setLoading] = useState(true),
    [heroQuery, setHeroQuery] = useState(""),
    [interests, setInterests] = useState(() => {
      try { return JSON.parse(localStorage.getItem("lam-luat-interest-topics") || "[]"); } catch { return []; }
    });
  const topics = ["Bảo vệ rừng", "Khai thác rừng", "Đất đai", "Môi trường", "Doanh nghiệp", "Lâm nghiệp"];
  const toggleInterest = (topic) => setInterests((prev) => {
    const next = prev.includes(topic) ? prev.filter((x) => x !== topic) : [...prev, topic];
    localStorage.setItem("lam-luat-interest-topics", JSON.stringify(next));
    return next;
  });
  const personalizedNews = useMemo(() => {
    if (!interests.length) return news;
    const keywords = {
      "Bảo vệ rừng": ["bảo vệ", "phòng cháy", "phát triển rừng"],
      "Khai thác rừng": ["khai thác", "lâm sản"],
      "Đất đai": ["đất", "sử dụng đất", "đất đai"],
      "Môi trường": ["môi trường", "tài nguyên"],
      "Doanh nghiệp": ["doanh nghiệp", "tổ chức"],
      "Lâm nghiệp": ["lâm nghiệp", "rừng", "lâm sản"],
    };
    return [...news].sort((a, b) => {
      const score = (item) => {
        const text = `${titleOf(item)} ${descOf(item)}`.toLowerCase();
        return interests.reduce((total, topic) => total + (keywords[topic] || []).reduce((n, word) => n + (text.includes(word) ? 1 : 0), 0), 0);
      };
      return score(b) - score(a);
    });
  }, [news, interests]);
  const goSearch = (e) => { e.preventDefault(); const q = heroQuery.trim(); window.location.href = q ? `/documents?q=${encodeURIComponent(q)}` : "/documents"; };
  useEffect(() => {
    Promise.allSettled([getNews(), getDocuments()])
      .then(([n, d]) => {
        if (n.status === "fulfilled") { const apiNews = unwrap(n.value); setNews(apiNews.length ? [...apiNews, ...DEMO_NEWS.filter((d) => !apiNews.some((a) => String(a.id) === String(d.id)))].slice(0, 7) : DEMO_NEWS); } else setNews(DEMO_NEWS);
        if (d.status === "fulfilled") setDocs(unwrap(d.value));
      })
      .finally(() => setLoading(false));
  }, []);
  return (
    <>
      <section className="hero">
        <div className="hero-overlay">
          <div className="container hero-content">
            <span className="eyebrow">CỔNG THÔNG TIN PHÁP LUẬT LÂM NGHIỆP</span>
            <h1>
              Tra cứu pháp luật.
              <br />
              <em>Hiểu đúng để hành động đúng.</em>
            </h1>
            <p>
              Một không gian tra cứu pháp luật lâm nghiệp — tìm văn bản, đọc tin tức
              và hỏi trợ lý AI ngay trong một quy trình liền mạch.
            </p>
            <form className="hero-search" onSubmit={goSearch}>
              <Icon name="search" size={20}/>
              <input value={heroQuery} onChange={(e)=>setHeroQuery(e.target.value)} placeholder="Bạn muốn tra cứu điều gì? Ví dụ: điều kiện khai thác rừng..." />
              <button type="submit">Tra cứu <Icon name="arrow" size={16}/></button>
            </form>
            <div className="hero-shortcuts"><span>Gợi ý:</span><Link to="/documents">Khai thác rừng</Link><Link to="/documents">Bảo vệ rừng</Link><Link to="/chatbot">Hỏi AI</Link></div>
          </div>
        </div>
      </section>
      <section className="quick container">
        <Link to="/documents"><b><Icon name="scale" size={25}/></b><span><strong>Văn bản pháp luật</strong><small>Tra cứu & theo dõi văn bản</small></span></Link>
        <Link to="/news"><b><Icon name="newspaper" size={25}/></b><span><strong>Tin tức lâm nghiệp</strong><small>Cập nhật thông tin mới nhất</small></span></Link>
        <Link to="/chatbot"><b><Icon name="bot" size={25}/></b><span><strong>Trợ lý pháp luật AI</strong><small>Giải đáp câu hỏi nhanh chóng</small></span></Link>
        <Link to="/appointments"><b><Icon name="calendar" size={25}/></b><span><strong>Tư vấn chuyên gia</strong><small>Đặt lịch tư vấn trực tuyến</small></span></Link>
      </section>
      <section className="home-stats container">
        <div><span className="stat-mark"><Icon name="document" size={18}/></span><b>{docs.length || "—"}</b><small>Văn bản trong hệ thống</small></div>
        <div><span className="stat-mark"><Icon name="newspaper" size={18}/></span><b>{news.length || "—"}</b><small>Tin tức & sự kiện</small></div>
        <div><span className="stat-mark"><Icon name="spark" size={18}/></span><b>24/7</b><small>Trợ lý AI hỗ trợ tra cứu</small></div>
        <div><span className="stat-mark"><Icon name="shield" size={18}/></span><b>1 nơi</b><small>Tra cứu · đọc · hỏi · lưu</small></div>
      </section>
      <section className="new-tools-section section container">
        <div className="section-head"><div><span className="eyebrow dark">KHÁM PHÁ THÊM</span><h2>Đừng chỉ tra cứu — hãy thử ngay</h2></div></div>
        <div className="new-tools-grid">
          <Link to="/guide" className="new-tool-card guide-tool"><span className="new-tool-icon"><Icon name="search" size={22}/></span><div><small>ĐỊNH HƯỚNG</small><h3>Tôi đang gặp vấn đề gì?</h3><p>Chọn tình huống đời thực để nhận lộ trình tra cứu pháp luật phù hợp.</p></div><Icon name="arrow" size={17}/></Link>
          <Link to="/quiz" className="new-tool-card quiz-tool"><span className="new-tool-icon"><Icon name="shield" size={22}/></span><div><small>LUYỆN KIẾN THỨC</small><h3>Quiz pháp luật · 7 câu</h3><p>Trả lời nhanh, xem giải thích và ghi tên mình lên bảng xếp hạng.</p></div><Icon name="arrow" size={17}/></Link>
        </div>
      </section>
      <section className="personalization-section section container">
        <div className="personalization-head">
          <div>
            <span className="eyebrow dark">CÁ NHÂN HÓA</span>
            <h2>Tin tức dành cho bạn</h2>
            <p>Chọn những chủ đề bạn quan tâm. Lâm Luật sẽ ưu tiên các nội dung liên quan ở trang chủ.</p>
          </div>
          <Link to="/library" className="library-mini-link"><Icon name="book" size={16}/> Tủ pháp luật của tôi <Icon name="arrow" size={14}/></Link>
        </div>
        <div className="interest-chips">
          {topics.map((topic) => <button key={topic} className={interests.includes(topic) ? "active" : ""} onClick={() => toggleInterest(topic)}><span>{interests.includes(topic) ? "✓" : "+"}</span>{topic}</button>)}
        </div>
        <div className="personalized-news-grid">
          {personalizedNews.slice(0, 3).map((n, i) => <Link className="personalized-news-card" to={`/news/${n.id}`} key={n.id || i}>
            <span className="personalized-index">0{i + 1}</span>
            <div><small>{n.createdAt ? new Date(n.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật"}</small><h3>{titleOf(n)}</h3><p>{descOf(n).slice(0, 110)}</p></div>
            <Icon name="arrow" size={16}/>
          </Link>)}
        </div>
        {!loading && !personalizedNews.length && <div className="empty">Chưa có nội dung để cá nhân hóa.</div>}
      </section>
      <section className="home-news-section section container">
        <div className="section-head"><div><span className="eyebrow dark">TIN TỨC & SỰ KIỆN</span><h2>Cập nhật mới nhất</h2></div><Link to="/news" className="text-link">Xem tất cả <Icon name="arrow" size={15}/></Link></div>
        {loading?<div className="home-news-layout"><div className="home-news-column"><div className="card skeleton"/></div><article className="featured-news skeleton"/><div className="home-news-column"><div className="card skeleton"/></div></div>:news.length?<div className="home-news-layout">
          <div className="home-news-column"><div className="side-heading"><span>TIN MỚI NHẤT</span><span className="side-line"/></div>{news.slice(1,4).map((n,i)=><article className="side-news" key={n.id||`l-${i}`}><span className="side-number">0{i+1}</span><div><small>{n.createdAt?new Date(n.createdAt).toLocaleDateString("vi-VN"):"Mới cập nhật"}</small><Link to={`/news/${n.id}`}><h3>{titleOf(n)}</h3></Link></div></article>)}</div>
          {news[0]&&<article className="featured-news"><Link to={`/news/${news[0].id}`} className="featured-image" style={{backgroundImage:`url(${news[0].mediaUrl||news[0].imageUrl||news[0].image||"https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1200&q=85"})`}}><span className="featured-tag">TIN NỔI BẬT</span></Link><div className="featured-body"><small>{news[0].createdAt?new Date(news[0].createdAt).toLocaleDateString("vi-VN"):"Mới cập nhật"}</small><h3><Link to={`/news/${news[0].id}`}>{titleOf(news[0])}</Link></h3><p>{descOf(news[0]).slice(0,210)}</p><Link className="featured-read" to={`/news/${news[0].id}`}>Đọc toàn bộ bài viết <Icon name="arrow" size={16}/></Link></div></article>}
          <div className="home-news-column"><div className="side-heading"><span>ĐÁNG CHÚ Ý</span><span className="side-line"/></div>{news.slice(4,7).map((n,i)=><article className="side-news" key={n.id||`r-${i}`}><span className="side-number">0{i+1}</span><div><small>{n.createdAt?new Date(n.createdAt).toLocaleDateString("vi-VN"):"Mới cập nhật"}</small><Link to={`/news/${n.id}`}><h3>{titleOf(n)}</h3></Link></div></article>)}{!news.slice(4,7).length&&news.slice(1,4).map((n,i)=><article className="side-news" key={`r2-${i}`}><span className="side-number">0{i+1}</span><div><small>{n.createdAt?new Date(n.createdAt).toLocaleDateString("vi-VN"):"Mới cập nhật"}</small><Link to={`/news/${n.id}`}><h3>{titleOf(n)}</h3></Link></div></article>)}</div>
        </div>:<div className="empty">Chưa có dữ liệu tin tức từ API.</div>}
      </section>
      <section className="section section-alt">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow dark">TRA CỨU</span>
              <h2>Văn bản pháp luật</h2>
            </div>
            <Link to="/documents" className="text-link">
              Xem kho văn bản →
            </Link>
          </div>
          <div className="document-list">
            {docs.slice(0, 5).map((d, i) => (
              <Link className="document-row" to={`/documents/${d.id}`} key={d.id || i}>
                <span className="doc-icon">PDF</span>
                <div>
                  <h3>{titleOf(d)}</h3>
                  <p>{descOf(d).slice(0, 100)}</p>
                </div>
                <span className="arrow">→</span>
              </Link>
            ))}
            {!docs.length && !loading && (
              <div className="empty">Chưa có dữ liệu văn bản từ API.</div>
            )}
          </div>
        </div>
      </section>
      <section className="ai-bridge section container">
        <div className="ai-bridge-glow"/>
        <div className="ai-bridge-copy">
          <span className="eyebrow dark">TỪ VĂN BẢN ĐẾN CÂU TRẢ LỜI</span>
          <h2>Không chỉ tìm thấy luật.<br/><em>Hiểu được luật.</em></h2>
          <p>Mở một văn bản bất kỳ, sau đó chuyển thẳng sang Lâm Luật AI để hỏi về nội dung bạn đang đọc.</p>
          <div className="ai-bridge-actions"><Link to="/chatbot" className="btn btn-primary"><Icon name="spark" size={16}/> Hỏi Lâm Luật AI</Link><Link to="/documents" className="text-link">Khám phá kho văn bản <Icon name="arrow" size={15}/></Link></div>
        </div>
        <div className="ai-bridge-card"><div className="ai-card-top"><span className="top-ai-mark"><Icon name="spark" size={15}/></span><span>Lâm Luật AI</span><i>● Đang sẵn sàng</i></div><div className="fake-user">Điều kiện để khai thác rừng tự nhiên là gì?</div><div className="fake-ai"><div className="fake-avatar"><Icon name="scale" size={14}/></div><div><b>Trợ lý pháp luật</b><p>Dưới đây là các nhóm điều kiện chính và căn cứ pháp lý liên quan...</p><span>📚 3 nguồn tham khảo</span></div></div></div>
      </section>
      <section className="ai-banner">
        <div className="container ai-inner">
          <div className="ai-icon"><Icon name="bot" size={44}/></div>
          <div>
            <span className="eyebrow">TRỢ LÝ PHÁP LUẬT AI</span>
            <h2>Không chắc quy định áp dụng thế nào?</h2>
            <p>
              Đặt câu hỏi bằng ngôn ngữ tự nhiên và nhận câu trả lời hỗ trợ tra
              cứu pháp luật.
            </p>
          </div>
          <Link to="/chatbot" className="btn btn-light">
            Bắt đầu hỏi →
          </Link>
        </div>
      </section>
    </>
  );
}
