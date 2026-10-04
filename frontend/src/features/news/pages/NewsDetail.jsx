import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getNews, getNewsById } from "../api/newsApi";
import Icon from "../../../components/Icon";

const title = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const content = (x) => x?.content || x?.description || x?.summary || "Nội dung bài viết đang được cập nhật.";
const dateOf = (x) => x?.createdAt ? new Date(x.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật";
const imageOf = (x) => x?.mediaUrl || x?.imageUrl || x?.image || "";
const DEMO_NEWS = [
  { id: "demo-1", title: "Cập nhật chính sách và quy định mới trong lĩnh vực lâm nghiệp", content: "Những nội dung đáng chú ý được cập nhật để hỗ trợ người dân và tổ chức tra cứu pháp luật.\n\nNgười dùng có thể tiếp tục tra cứu các văn bản liên quan trong kho văn bản pháp luật của hệ thống.", createdAt: new Date().toISOString(), mediaUrl: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85" },
  { id: "demo-2", title: "Tăng cường bảo vệ và phát triển rừng bền vững", content: "Các định hướng mới về quản lý, bảo vệ và phát triển tài nguyên rừng.", createdAt: new Date().toISOString(), mediaUrl: "https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=900&q=80" },
  { id: "demo-3", title: "Hướng dẫn tra cứu văn bản pháp luật lâm nghiệp", content: "Một số lưu ý giúp người dùng tìm kiếm và đọc văn bản pháp luật hiệu quả.", createdAt: new Date().toISOString() },
  { id: "demo-4", title: "Quản lý rừng và trách nhiệm của chủ rừng", content: "Thông tin tổng quan về trách nhiệm trong công tác quản lý và bảo vệ rừng.", createdAt: new Date().toISOString() },
  { id: "demo-5", title: "Một số điểm cần lưu ý khi khai thác lâm sản", content: "Các quy định cần tham khảo trước khi thực hiện hoạt động khai thác lâm sản.", createdAt: new Date().toISOString() },
  { id: "demo-6", title: "Phòng cháy, chữa cháy rừng trong mùa khô", content: "Khuyến nghị và quy định liên quan đến công tác phòng cháy, chữa cháy rừng.", createdAt: new Date().toISOString() },
  { id: "demo-7", title: "Chuyển đổi số trong quản lý tài nguyên rừng", content: "Ứng dụng dữ liệu và công nghệ trong quản lý, theo dõi tài nguyên rừng.", createdAt: new Date().toISOString() },
];

export default function NewsDetail() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shareMessage, setShareMessage] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([getNewsById(id), getNews()]).then(([detail, all]) => {
      if (detail.status === "fulfilled") setItem(detail.value?.data || detail.value);
      else if (String(id).startsWith("demo-")) { setItem(DEMO_NEWS.find((x) => x.id === id) || null); }
      else setError(detail.reason?.message || "Không thể tải bài viết.");
      if (all.status === "fulfilled") {
        const list = Array.isArray(all.value) ? all.value : all.value?.data || all.value?.items || all.value?.results || [];
        setRelated((list.length ? list : DEMO_NEWS).filter((x) => String(x.id) !== String(id)).slice(0, 3));
      }
    }).finally(() => setLoading(false));
  }, [id]);

  const printArticle = () => window.print();

  // Tải PDF dùng luồng in chuẩn của trình duyệt để giữ nguyên tiếng Việt, ảnh và bố cục.
  // Người dùng chọn “Save as PDF / Lưu dưới dạng PDF” trong hộp thoại in.
  const downloadArticle = () => {
    document.title = `${title(item)} - Lam Luat`;
    window.print();
  };

  const shareArticle = async () => {
    const shareData = { title: title(item), text: content(item).slice(0, 160), url: window.location.href };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setShareMessage("Đã sao chép liên kết bài viết.");
      window.setTimeout(() => setShareMessage(""), 2200);
    } catch {
      // Người dùng có thể đóng hộp thoại chia sẻ; không coi đó là lỗi.
    }
  };

  const paragraphs = useMemo(() => content(item).split(/\n+/).map((p) => p.trim()).filter(Boolean), [item]);

  if (loading) return <div className="page"><div className="container"><div className="loading-box">Đang tải bài viết...</div></div></div>;
  if (error || !item) return <div className="page"><div className="container"><div className="empty"><b>Không thể tải bài viết.</b><p>{error}</p><Link className="text-link" to="/news">← Quay lại tin tức</Link></div></div></div>;

  const image = imageOf(item);
  return (
    <div className="page article-page">
      <div className="container article-wrap">
        <Link to="/news" className="back-link print-hide"><Icon name="arrow" size={14} className="back-arrow" /> Tất cả tin tức</Link>
        <article className="article" id="printable-article">
          <div className="article-kicker">
            <span className="eyebrow dark">TIN TỨC LÂM NGHIỆP</span>
            <span className="article-date"><Icon name="calendar" size={14} /> {dateOf(item)}</span>
          </div>
          <h1>{title(item)}</h1>
          <div className="article-actions print-hide">
            <button type="button" className="article-action primary" onClick={downloadArticle} title="Mở hộp thoại in để lưu bài viết thành PDF">
              <Icon name="download" size={17} /> Tải bài viết PDF
            </button>
            <button type="button" className="article-action" onClick={printArticle}>
              <Icon name="printer" size={17} /> In bài viết
            </button>
            <button type="button" className="article-action" onClick={shareArticle}>
              <Icon name="share" size={17} /> Chia sẻ
            </button>
            {shareMessage && <span className="share-feedback">{shareMessage}</span>}
          </div>
          <div className="pdf-hint print-hide"><Icon name="download" size={14} /> Khi chọn “Tải PDF”, hãy chọn <b>Save as PDF / Lưu dưới dạng PDF</b> trong hộp thoại in.</div>
          {image && <img className="article-cover" src={image} alt={title(item)} />}
          <div className="article-content">
            {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          <div className="article-source"><span>Nguồn:</span> Cổng thông tin pháp luật lâm nghiệp</div>
        </article>

        {related.length > 0 && (
          <section className="related-news print-hide">
            <div className="section-head"><div><span className="eyebrow dark">ĐỌC THÊM</span><h2>Tin tức liên quan</h2></div></div>
            <div className="news-grid">
              {related.map((n, i) => (
                <Link className="news-card related-card" to={`/news/${n.id}`} key={n.id || i}>
                  {imageOf(n) && <div className="news-image" style={{ backgroundImage: `url(${imageOf(n)})` }} />}
                  <div className="news-body"><small>{dateOf(n)}</small><h3>{title(n)}</h3><span>Đọc bài viết →</span></div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
