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
    <div className="home-editorial">
      {/* 1. Masthead & Hero Search */}
      <section className="gazette-hero">
        <div className="container">
          <div className="gazette-meta-strip">
            <span className="gazette-colophon-tag">CỔNG DỮ LIỆU & TRỢ LÝ PHÁP LUẬT LÂM NGHIỆP</span>
            <span className="gazette-colophon-date">
              Cập nhật quy định hiện hành đến năm {new Date().getFullYear()}
            </span>
          </div>

          <div className="gazette-hero-body">
            <h1 className="gazette-headline">
              Hệ thống Tra cứu & Trợ lý Pháp luật Lâm nghiệp
            </h1>
            <p className="gazette-lead">
              Nền tảng tra cứu chuẩn xác Luật Lâm nghiệp, các nghị định hướng dẫn thi hành và giải đáp tình huống pháp lý bằng trí tuệ nhân tạo.
            </p>

            <form className="gazette-search-form" onSubmit={goSearch}>
              <div className="search-input-wrap">
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Nhập số hiệu, điều khoản hoặc tình huống cần tra cứu (ví dụ: Nghị định 156/2018, điều kiện khai thác rừng...)"
                  aria-label="Tra cứu văn bản pháp luật"
                />
              </div>
              <button type="submit" className="gazette-search-btn">
                Tra cứu văn bản
              </button>
            </form>

            <div className="gazette-quick-tags">
              <span className="tag-label">Từ khóa trọng tâm:</span>
              <Link to="/documents?q=16/2017/QH14">Luật Lâm nghiệp 2017</Link>
              <Link to="/documents?q=156/2018">Nghị định 156/2018/NĐ-CP</Link>
              <Link to="/documents?q=91/2024">Nghị định 91/2024/NĐ-CP</Link>
              <Link to="/documents?q=27/2018">Truy xuất lâm sản</Link>
              <Link to="/chatbot">Hỏi nhanh trợ lý AI</Link>
            </div>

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

      {/* 2. System Ledger Metrics Strip */}
      <section className="ledger-metrics-strip">
        <div className="container metrics-row">
          <div className="metric-cell">
            <span className="metric-num num">{docs.length ? `${docs.length}+` : "150+"}</span>
            <span className="metric-label">Văn bản quy phạm chuyên ngành</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num num">{news.length ? `${news.length}+` : "240+"}</span>
            <span className="metric-label">Bản tin phân tích & chính sách</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num num">24/7</span>
            <span className="metric-label">Trợ lý AI đối chiếu căn cứ pháp lý</span>
          </div>
          <div className="metric-cell">
            <span className="metric-num num">100%</span>
            <span className="metric-label">Văn bản pháp điển hóa chính xác</span>
          </div>
        </div>
      </section>

      {/* 3. Editorial Gazette News Section */}
      <section className="gazette-news-section">
        <div className="container">
          <div className="editorial-section-head">
            <div>
              <span className="section-kicker">THỜI SỰ PHÁP LUẬT</span>
              <h2 className="section-title">Bản tin Chính sách & Pháp luật Lâm nghiệp</h2>
            </div>
            <Link to="/news" className="editorial-view-all">
              Xem toàn bộ bản tin →
            </Link>
          </div>

          {/* Personalized Topic Filter Strip */}
          <div className="topic-filter-bar">
            <span className="topic-bar-label">Lọc theo chủ đề bạn quan tâm:</span>
            <div className="topic-pills">
              {topics.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={interests.includes(t) ? "topic-pill active" : "topic-pill"}
                  onClick={() => toggleInterest(t)}
                >
                  {interests.includes(t) ? `✓ ${t}` : `+ ${t}`}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="news-loading-skeleton">Đang tải bản tin chính sách...</div>
          ) : (
            <div className="gazette-news-layout">
              {/* Primary Lead Story */}
              {personalizedNews[0] && (
                <article className="gazette-lead-story">
                  <Link
                    to={`/news/${personalizedNews[0].id}`}
                    className="lead-story-image-wrap"
                  >
                    <img
                      src={
                        personalizedNews[0].mediaUrl ||
                        personalizedNews[0].imageUrl ||
                        personalizedNews[0].image ||
                        "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85"
                      }
                      alt={titleOf(personalizedNews[0])}
                      className="lead-story-img"
                    />
                    <span className="lead-tag">Tiêu điểm chính sách</span>
                  </Link>

                  <div className="lead-story-content">
                    <div className="story-meta">
                      <span className="story-category">
                        {personalizedNews[0].category || "Chính sách pháp luật"}
                      </span>
                      <span className="meta-sep">/</span>
                      <span className="story-date">
                        {personalizedNews[0].createdAt
                          ? new Date(personalizedNews[0].createdAt).toLocaleDateString("vi-VN")
                          : "Hôm nay"}
                      </span>
                    </div>

                    <h3 className="lead-story-title">
                      <Link to={`/news/${personalizedNews[0].id}`}>
                        {titleOf(personalizedNews[0])}
                      </Link>
                    </h3>

                    <p className="lead-story-excerpt">
                      {descOf(personalizedNews[0]).slice(0, 260)}...
                    </p>

                    <Link
                      to={`/news/${personalizedNews[0].id}`}
                      className="story-read-link"
                    >
                      Đọc toàn văn bài viết →
                    </Link>
                  </div>
                </article>
              )}

              {/* Side Chronological Dispatches */}
              <div className="gazette-side-dispatches">
                <div className="side-column-heading">
                  <span>Cập nhật mới nhất</span>
                </div>

                <div className="dispatches-list">
                  {personalizedNews.slice(1, 5).map((item, idx) => (
                    <article className="dispatch-item" key={item.id || idx}>
                      <span className="dispatch-index num">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <div className="dispatch-body">
                        <div className="dispatch-meta">
                          <span className="dispatch-category">
                            {item.category || "Thông tin pháp lý"}
                          </span>
                          <span className="meta-sep">·</span>
                          <span className="dispatch-date">
                            {item.createdAt
                              ? new Date(item.createdAt).toLocaleDateString("vi-VN")
                              : "Mới cập nhật"}
                          </span>
                        </div>
                        <h4 className="dispatch-title">
                          <Link to={`/news/${item.id}`}>{titleOf(item)}</Link>
                        </h4>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Statutory Register (Văn bản quy phạm mới ban hành) */}
      <section className="statutory-register-section">
        <div className="container">
          <div className="editorial-section-head">
            <div className="editorial-section-head">
              <div>
                <span className="section-kicker">CÔNG BÁO QUY PHẠM</span>
                <h2 className="section-title">Niên giám Văn bản Quy phạm Pháp luật</h2>
              </div>
              <Link to="/documents" className="editorial-view-all">
                Mở kho văn bản đầy đủ →
              </Link>
            </div>

            <div className="register-table-wrap">
              <table className="register-table">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "16%" }}>Số hiệu</th>
                    <th scope="col" style={{ width: "48%" }}>Tên loại & Trích yếu nội dung</th>
                    <th scope="col" style={{ width: "20%" }}>Cơ quan ban hành</th>
                    <th scope="col" style={{ width: "16%" }}>Ngày ban hành</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.slice(0, 5).map((doc, idx) => (
                    <tr key={doc.id || idx} className="register-row">
                      <td className="register-code num">
                        <b>{doc.code || doc.documentCode || doc.soHieu || doc.id}</b>
                        {doc.type && <span className="doc-type-badge">{doc.type}</span>}
                      </td>
                      <td className="register-title-cell">
                        <Link to={`/documents/${doc.id}`} className="register-doc-link">
                          {titleOf(doc)}
                        </Link>
                        <p className="register-doc-desc">
                          {descOf(doc).slice(0, 140)}...
                        </p>
                      </td>
                      <td className="register-issuer">
                        {doc.issuer || doc.coQuanBanHanh || "Cơ quan có thẩm quyền"}
                      </td>
                      <td className="register-date num">
                        {doc.issueDate || doc.ngayBanHanh || "Đang hiệu lực"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
      </section>

      {/* 5. AI Legal Assistant Workbench Spotlight */}
      <section className="ai-workbench-section">
        <div className="container">
          <div className="ai-workbench-card">
            <div className="ai-workbench-copy">
              <span className="workbench-kicker">TRÍ TUỆ NHÂN TẠO PHÁP LUẬT</span>
              <h2 className="workbench-title">
                Hỏi đáp điều khoản chính xác theo ngữ cảnh thực tế
              </h2>
              <p className="workbench-desc">
                Trợ lý AI của Lâm Luật được trang bị dữ liệu Luật Lâm nghiệp, các Nghị định và Thông tư chuyên ngành. Mỗi câu trả lời đều kèm căn cứ pháp lý minh bạch để bạn đối chiếu.
              </p>

              <div className="workbench-features-list">
                <div className="feature-item">
                  <b>Tra cứu theo tình huống đời thực</b>
                  <span>Đặt câu hỏi bằng ngôn ngữ tự nhiên, không cần thuộc lòng số hiệu văn bản.</span>
                </div>
                <div className="feature-item">
                  <b>Căn cứ pháp lý rõ ràng</b>
                  <span>Chỉ rõ điều khoản, khoản mục và số hiệu văn bản áp dụng.</span>
                </div>
                <div className="feature-item">
                  <b>Tóm tắt & diễn giải dễ hiểu</b>
                  <span>Diễn đạt các quy phạm phức tạp thành giải pháp cụ thể cho cá nhân và tổ chức.</span>
                </div>
              </div>

              <div className="workbench-actions">
                <Link to="/chatbot" className="gazette-primary-btn">
                  Trò chuyện với Trợ lý AI →
                </Link>
                <Link to="/documents" className="gazette-ghost-link">
                  Tra cứu danh mục văn bản
                </Link>
              </div>
            </div>

            <div className="ai-workbench-preview">
              <div className="preview-terminal">
                <div className="terminal-header">
                  <span className="terminal-dot" />
                  <span className="terminal-title">LÂM LUẬT AI · PHIÊN THAM VẤN MẪU</span>
                </div>

                <div className="terminal-body">
                  <div className="terminal-bubble user-bubble">
                    <span className="bubble-sender">Người dân hỏi:</span>
                    <p>Hộ gia đình được giao đất rừng sản xuất muốn khai thác gỗ thì phải chuẩn bị hồ sơ gì?</p>
                  </div>

                  <div className="terminal-bubble ai-bubble">
                    <span className="bubble-sender">Lâm Luật AI trả lời:</span>
                    <p>
                      Theo <b>Điều 15 Thông tư 27/2018/TT-BNNPTNT</b> và <b>Luật Lâm nghiệp 2017</b>:
                    </p>
                    <ul className="terminal-list">
                      <li>Đối với rừng tự đầu tư: Chủ rừng tự quyết định khai thác và lập Bảng kê lâm sản, không phải phê duyệt phương án.</li>
                      <li>Sau khai thác phải báo cáo UBND cấp xã để tổng hợp theo dõi.</li>
                    </ul>
                    <div className="terminal-citation">
                      <span className="citation-title">Căn cứ trích dẫn:</span>
                      <span>1. Khoản 1 Điều 59 Luật Lâm nghiệp 2017</span>
                      <span>2. Điều 15 Thông tư 27/2018/TT-BNNPTNT</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Practical Navigation & Self-Help Tools */}
      <section className="practical-tools-section">
        <div className="container">
          <div className="practical-grid">
            <Link to="/guide" className="practical-card">
              <span className="practical-category">HƯỚNG DẪN TÌNH HUỐNG</span>
              <h3 className="practical-heading">Tôi đang gặp vấn đề pháp lý gì?</h3>
              <p className="practical-text">
                Chọn tình huống cụ thể (tranh chấp ranh giới rừng, thủ tục xin khai thác, chuyển mục đích sử dụng) để nhận lộ trình pháp lý chuẩn xác.
              </p>
              <span className="practical-action">Xem hướng dẫn từng bước →</span>
            </Link>

            <Link to="/quiz" className="practical-card">
              <span className="practical-category">TỰ ĐÁNH GIÁ KIẾN THỨC</span>
              <h3 className="practical-heading">Trắc nghiệm Pháp luật Lâm nghiệp</h3>
              <p className="practical-text">
                Bộ 7 câu hỏi tình huống thực tế giúp chủ rừng, cán bộ lâm nghiệp và doanh nghiệp kiểm tra mức độ nắm vững quy định hiện hành.
              </p>
              <span className="practical-action">Bắt đầu làm bài trắc nghiệm →</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
