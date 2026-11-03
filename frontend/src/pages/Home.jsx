import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getNews } from "../features/news/api/newsApi";
import { getDocuments } from "../features/documents/api/documentsApi";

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
  {
    id: "demo-1",
    title: "Cập nhật chính sách và quy định mới trong lĩnh vực lâm nghiệp",
    summary: "Những nội dung đáng chú ý được cập nhật để hỗ trợ người dân và tổ chức tra cứu, áp dụng đúng quy chuẩn hiện hành.",
    createdAt: new Date().toISOString(),
    mediaUrl: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85",
    category: "Chính sách pháp luật",
  },
  {
    id: "demo-2",
    title: "Tăng cường bảo vệ và phát triển rừng bền vững giai đoạn mới",
    summary: "Các định hướng mới về quản lý, bảo vệ và phát triển tài nguyên rừng theo tiêu chuẩn quản lý rừng bền vững.",
    createdAt: new Date().toISOString(),
    mediaUrl: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=900&q=80",
    category: "Bảo vệ rừng",
  },
  {
    id: "demo-3",
    title: "Hướng dẫn thực hiện hồ sơ nguồn gốc lâm sản hợp pháp",
    summary: "Lưu ý quan trọng cho các cơ sở chế biến, kinh doanh lâm sản khi lập bảng kê và xác nhận lâm sản.",
    createdAt: new Date().toISOString(),
    category: "Hướng dẫn pháp luật",
  },
  {
    id: "demo-4",
    title: "Trách nhiệm quản lý và phòng cháy, chữa cháy rừng mùa khô",
    summary: "Quy chuẩn an toàn và biện pháp kiểm soát nguy cơ cháy rừng tại các vùng trọng điểm lâm nghiệp.",
    createdAt: new Date().toISOString(),
    category: "Bảo vệ rừng",
  },
  {
    id: "demo-5",
    title: "Quy định về thẩm quyền phê duyệt phương án quản lý rừng bền vững",
    summary: "Phân định rõ trách nhiệm giữa các cấp chính quyền và chủ rừng trong công tác lập và thẩm định hồ sơ.",
    createdAt: new Date().toISOString(),
    category: "Quản lý rừng",
  },
];

const DEMO_DOCS = [
  {
    id: "16-2017-qh14",
    code: "16/2017/QH14",
    title: "Luật Lâm nghiệp",
    description: "Quy định về quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản trên toàn quốc.",
    issuer: "Quốc hội",
    issueDate: "15/11/2017",
    effectiveDate: "01/01/2019",
    type: "Luật",
  },
  {
    id: "156-2018-nd-cp",
    code: "156/2018/NĐ-CP",
    title: "Nghị định quy định chi tiết thi hành một số điều của Luật Lâm nghiệp",
    description: "Quy định phân loại rừng, quy chế quản lý bảo vệ rừng, giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng.",
    issuer: "Chính phủ",
    issueDate: "16/11/2018",
    effectiveDate: "01/01/2019",
    type: "Nghị định",
  },
  {
    id: "91-2024-nd-cp",
    code: "91/2024/NĐ-CP",
    title: "Nghị định sửa đổi, bổ sung một số điều của Nghị định 156/2018/NĐ-CP",
    description: "Tháo gỡ vướng mắc trong thủ tục chuyển mục đích sử dụng rừng sang mục đích khác và tạm sử dụng rừng.",
    issuer: "Chính phủ",
    issueDate: "18/07/2024",
    effectiveDate: "18/07/2024",
    type: "Nghị định",
  },
  {
    id: "27-2018-tt-bnnptnt",
    code: "27/2018/TT-BNNPTNT",
    title: "Thông tư quy định về quản lý, truy xuất nguồn gốc lâm sản",
    description: "Quy định hồ sơ lâm sản hợp pháp và kiểm tra nguồn gốc lâm sản trên phạm vi toàn quốc.",
    issuer: "Bộ Nông nghiệp & PTNT",
    issueDate: "16/11/2018",
    effectiveDate: "01/01/2019",
    type: "Thông tư",
  },
  {
    id: "01-2019-tt-bnnptnt",
    code: "01/2019/TT-BNNPTNT",
    title: "Thông tư quy định chi tiết về phòng cháy và chữa cháy rừng",
    description: "Quy chuẩn kỹ thuật, phương án chữa cháy và phân loại cấp dự báo cháy rừng.",
    issuer: "Bộ Nông nghiệp & PTNT",
    issueDate: "04/01/2019",
    effectiveDate: "20/02/2019",
    type: "Thông tư",
  },
];

export default function Home() {
  const [news, setNews] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [heroQuery, setHeroQuery] = useState("");
  const [interests, setInterests] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("lam-luat-interest-topics") || "[]");
    } catch {
      return [];
    }
  });

  const topics = [
    "Bảo vệ rừng",
    "Khai thác lâm sản",
    "Đất lâm nghiệp",
    "Chính sách pháp luật",
    "Xử phạt vi phạm",
  ];

  const toggleInterest = (topic) =>
    setInterests((prev) => {
      const next = prev.includes(topic)
        ? prev.filter((x) => x !== topic)
        : [...prev, topic];
      localStorage.setItem("lam-luat-interest-topics", JSON.stringify(next));
      return next;
    });

  const personalizedNews = useMemo(() => {
    if (!interests.length) return news;
    const keywords = {
      "Bảo vệ rừng": ["bảo vệ", "phòng cháy", "chữa cháy", "phát triển rừng"],
      "Khai thác lâm sản": ["khai thác", "lâm sản", "bảng kê", "truy xuất"],
      "Đất lâm nghiệp": ["đất", "giao rừng", "cho thuê", "chuyển mục đích"],
      "Chính sách pháp luật": ["luật", "nghị định", "thông tư", "chính sách"],
      "Xử phạt vi phạm": ["xử phạt", "vi phạm", "hành chính", "hình sự"],
    };
    return [...news].sort((a, b) => {
      const score = (item) => {
        const text = `${titleOf(item)} ${descOf(item)}`.toLowerCase();
        return interests.reduce(
          (total, topic) =>
            total +
            (keywords[topic] || []).reduce(
              (n, word) => n + (text.includes(word) ? 1 : 0),
              0
            ),
          0
        );
      };
      return score(b) - score(a);
    });
  }, [news, interests]);

  const goSearch = (e) => {
    e.preventDefault();
    const q = heroQuery.trim();
    window.location.href = q ? `/documents?q=${encodeURIComponent(q)}` : "/documents";
  };

  useEffect(() => {
    Promise.allSettled([getNews(), getDocuments()])
      .then(([n, d]) => {
        if (n.status === "fulfilled") {
          const apiNews = unwrap(n.value);
          setNews(
            apiNews.length
              ? [
                ...apiNews,
                ...DEMO_NEWS.filter(
                  (d) => !apiNews.some((a) => String(a.id) === String(d.id))
                ),
              ].slice(0, 6)
              : DEMO_NEWS
          );
        } else {
          setNews(DEMO_NEWS);
        }

        if (d.status === "fulfilled") {
          const apiDocs = unwrap(d.value);
          setDocs(apiDocs.length ? apiDocs.slice(0, 5) : DEMO_DOCS);
        } else {
          setDocs(DEMO_DOCS);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <section className="hero">
        <div className="hero-overlay">
          <div className="container hero-content">
            <h1>
              Luật lâm nghiệp
              <br />
              <span>Tra cứu chuẩn xác</span>
            </h1>
            <p className="lead">
              Hệ thống văn bản pháp luật và trợ lý AI lâm nghiệp.
            </p>
            <form className="hero-search" onSubmit={goSearch}>
              <Icon name="search" size={20} />
              <input value={heroQuery} onChange={(e) => setHeroQuery(e.target.value)} placeholder="Bạn muốn tra cứu điều gì? Ví dụ: điều kiện khai thác rừng..." />
              <button type="submit">Tra cứu</button>
            </form>

            <div className="gazette-quick-tags">
              <span className="tag-label">Từ khóa trọng tâm:</span>
              <Link to="/documents?q=16/2017/QH14">Luật Lâm nghiệp 2017</Link>
              <Link to="/documents?q=156/2018">Nghị định 156/2018/NĐ-CP</Link>
              <Link to="/documents?q=91/2024">Nghị định 91/2024/NĐ-CP</Link>
              <Link to="/documents?q=27/2018">Truy xuất lâm sản</Link>
              <Link to="/chatbot">Hỏi nhanh trợ lý AI</Link>
            </div>
          </div>
        </div>
      </section>
      <section className="quick container">
        <Link to="/documents"><b><Icon name="scale" size={25} /></b><span><strong>Văn bản pháp luật</strong><small>Tra cứu & theo dõi văn bản</small></span></Link>
        <Link to="/news"><b><Icon name="newspaper" size={25} /></b><span><strong>Tin tức lâm nghiệp</strong><small>Cập nhật thông tin mới nhất</small></span></Link>
        <Link to="/chatbot"><b><Icon name="bot" size={25} /></b><span><strong>Trợ lý pháp luật AI</strong><small>Giải đáp câu hỏi nhanh chóng</small></span></Link>
        <Link to="/appointments"><b><Icon name="calendar" size={25} /></b><span><strong>Tư vấn chuyên gia</strong><small>Đặt lịch tư vấn trực tuyến</small></span></Link>
      </section>
      <section className="home-stats container">
        <div><span className="stat-mark"><Icon name="document" size={18} /></span><b>{docs.length || "—"}</b><small>Văn bản trong hệ thống</small></div>
        <div><span className="stat-mark"><Icon name="newspaper" size={18} /></span><b>{news.length || "—"}</b><small>Tin tức & sự kiện</small></div>
        <div><span className="stat-mark"><Icon name="spark" size={18} /></span><b>24/7</b><small>Trợ lý AI hỗ trợ tra cứu</small></div>
        <div><span className="stat-mark"><Icon name="shield" size={18} /></span><b>Toàn diện</b><small>Tra cứu, tham vấn và lưu trữ</small></div>
      </section>
      <section className="new-tools-section section container">
        <div className="section-head"><div><h2>Công cụ hỗ trợ pháp lý</h2></div></div>
        <div className="new-tools-grid">
          <Link to="/guide" className="new-tool-card guide-tool"><span className="new-tool-icon"><Icon name="search" size={22} /></span><div><small>ĐỊNH HƯỚNG</small><h3>Tôi đang gặp vấn đề gì?</h3><p>Chọn tình huống đời thực để nhận lộ trình tra cứu pháp luật phù hợp.</p></div><Icon name="arrow" size={17} /></Link>
          <Link to="/quiz" className="new-tool-card quiz-tool"><span className="new-tool-icon"><Icon name="shield" size={22} /></span><div><small>LUYỆN KIẾN THỨC</small><h3>Trắc nghiệm pháp luật 7 câu</h3><p>Trả lời nhanh, xem giải thích và ghi tên mình lên bảng xếp hạng.</p></div><Icon name="arrow" size={17} /></Link>
        </div>
      </section>
      <section className="personalization-section section container">
        <div className="personalization-head">
          <div>
            <h2>Tin tức dành cho bạn</h2>
            <p>Chọn những chủ đề bạn quan tâm. Lâm Luật sẽ ưu tiên các nội dung liên quan ở trang chủ.</p>
          </div>
          <Link to="/library" className="library-mini-link"><Icon name="book" size={16} /> Tủ pháp luật của tôi <Icon name="arrow" size={14} /></Link>
        </div>
        <div className="interest-chips">
          {topics.map((topic) => <button key={topic} className={interests.includes(topic) ? "active" : ""} onClick={() => toggleInterest(topic)}><span>{interests.includes(topic) ? "✓" : "+"}</span>{topic}</button>)}
        </div>
        <div className="personalized-news-grid">
          {personalizedNews.slice(0, 3).map((n, i) => <Link className="personalized-news-card" to={`/news/${n.id}`} key={n.id || i}>
            <span className="personalized-index num" aria-hidden="true">0{i + 1}</span>
            <div><small>{n.createdAt ? new Date(n.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật"}</small><h3>{titleOf(n)}</h3><p>{descOf(n).slice(0, 110)}</p></div>
            <Icon name="arrow" size={16} />
          </Link>)}
        </div>
      </section>
      <section className="home-news-section section container">
        <div className="section-head"><div><h2>Cập nhật mới nhất</h2></div><Link to="/news" className="text-link">Xem tất cả <Icon name="arrow" size={15} /></Link></div>
        {loading ? <div className="home-news-layout"><div className="home-news-column"><div className="card skeleton" /></div><article className="featured-news skeleton" /><div className="home-news-column"><div className="card skeleton" /></div></div> : news.length ? <div className="home-news-layout">
          <div className="home-news-column"><div className="side-heading"><span>Tin mới nhất</span><span className="side-line" /></div>{news.slice(1, 4).map((n, i) => <article className="side-news" key={n.id || `l-${i}`}><span className="side-number num" aria-hidden="true">0{i + 1}</span><div><small>{n.createdAt ? new Date(n.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật"}</small><Link to={`/news/${n.id}`}><h3>{titleOf(n)}</h3></Link></div></article>)}</div>
          {news[0] && <article className="featured-news"><Link to={`/news/${news[0].id}`} className="featured-image" style={{ backgroundImage: `url(${news[0].mediaUrl || news[0].imageUrl || news[0].image || "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=1200&q=85"})` }}><span className="featured-tag" role="status">Tin nổi bật</span></Link><div className="featured-body"><small>{news[0].createdAt ? new Date(news[0].createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật"}</small><h3><Link to={`/news/${news[0].id}`}>{titleOf(news[0])}</Link></h3><p>{descOf(news[0]).slice(0, 210)}</p><Link className="featured-read" to={`/news/${news[0].id}`}>Đọc toàn bộ bài viết <Icon name="arrow" size={16} /></Link></div></article>}
          <div className="home-news-column"><div className="side-heading"><span>Đáng chú ý</span><span className="side-line" /></div>{news.slice(4, 7).map((n, i) => <article className="side-news" key={n.id || `r-${i}`}><span className="side-number num" aria-hidden="true">0{i + 1}</span><div><small>{n.createdAt ? new Date(n.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật"}</small><Link to={`/news/${n.id}`}><h3>{titleOf(n)}</h3></Link></div></article>)}{!news.slice(4, 7).length && news.slice(1, 4).map((n, i) => <article className="side-news" key={`r2-${i}`}><span className="side-number num" aria-hidden="true">0{i + 1}</span><div><small>{n.createdAt ? new Date(n.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật"}</small><Link to={`/news/${n.id}`}><h3>{titleOf(n)}</h3></Link></div></article>)}</div>
        </div> : <div className="empty">Chưa có dữ liệu tin tức từ API.</div>}
      </section>
      <section className="section section-alt">
        <div className="container">
          <div className="editorial-section-head">
            <div>
              <h2>Văn bản pháp luật</h2>
            </div>
            <Link to="/documents" className="text-link">
              Xem kho văn bản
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
                <span className="arrow"><Icon name="arrow" size={14} /></span>
              </Link>
            ))}
            {!docs.length && !loading && (
              <div className="empty">Chưa có dữ liệu văn bản từ API.</div>
            )}
          </div>
        </div>
      </section>
      <section className="ai-bridge section container">
        <div className="ai-bridge-glow" />
        <div className="ai-bridge-copy">
          <h2>Không chỉ tìm thấy luật<br /><span>Hiểu đúng và áp dụng đúng</span></h2>
          <p>Mở một văn bản bất kỳ, sau đó chuyển thẳng sang Lâm Luật AI để hỏi về nội dung bạn đang đọc.</p>
          <div className="ai-bridge-actions"><Link to="/chatbot" className="btn btn-primary"><Icon name="spark" size={16} /> Hỏi Lâm Luật AI</Link><Link to="/documents" className="text-link">Khám phá kho văn bản <Icon name="arrow" size={15} /></Link></div>
        </div>
        <div className="ai-bridge-card"><div className="ai-card-top"><span className="top-ai-mark"><Icon name="spark" size={15} /></span><span>Lâm Luật AI</span><span className="status-live">Sẵn sàng phản hồi</span></div><div className="fake-user">Điều kiện để khai thác rừng tự nhiên là gì?</div><div className="fake-ai"><div className="fake-avatar"><Icon name="scale" size={14} /></div><div><b>Trợ lý pháp luật</b><p>Dưới đây là các nhóm điều kiện chính và căn cứ pháp lý liên quan…</p><span><Icon name="book" size={14} /> 3 nguồn tham khảo</span></div></div></div>
      </section>
      <section className="ai-banner">
        <div className="container ai-inner">
          <div className="ai-icon"><Icon name="bot" size={44} /></div>
          <div>
            <h2>Không chắc quy định áp dụng thế nào?</h2>
            <p>
              Đặt câu hỏi bằng ngôn ngữ tự nhiên và nhận câu trả lời hỗ trợ tra
              cứu pháp luật.
            </p>
          </div>
          <Link to="/chatbot" className="btn btn-light">
            Bắt đầu hỏi
          </Link>
        </div>
      </section>
    </div >
  );
}
