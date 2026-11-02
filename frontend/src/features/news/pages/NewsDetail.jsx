import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getNews, getNewsById } from "../api/newsApi";
import Icon from "../../../components/Icon";
import {
  saveNews as saveNewsApi,
  unsaveNews as unsaveNewsApi,
  recordNewsHistory as recordNewsHistoryApi,
  getSavedNews as getSavedNewsApi,
} from "../../account/api/userInfoApi";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";

const title = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const content = (x) => x?.content || x?.description || x?.summary || "Nội dung bài viết đang được cập nhật.";
const dateOf = (x) => x?.createdAt ? new Date(x.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật";
const imageOf = (x) => x?.mediaUrl || x?.imageUrl || x?.image || "";
const sanitizeArticleHtml = (html) => {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const allowed = new Set([
    "P", "BR", "H1", "H2", "H3", "H4", "STRONG", "B", "EM", "I", "U", "S",
    "UL", "OL", "LI", "BLOCKQUOTE", "A", "HR", "DIV", "SPAN",
    "IMG", "VIDEO", "SOURCE", "FIGURE", "FIGCAPTION",
    "TABLE", "THEAD", "TBODY", "TR", "TH", "TD",
  ]);
  doc.body.querySelectorAll("*").forEach((node) => {
    if (!allowed.has(node.tagName)) { node.replaceWith(...node.childNodes); return; }
    [...node.attributes].forEach((attr) => {
      if (node.tagName === "A" && attr.name === "href" && /^https?:\/\//i.test(attr.value)) return;
      if (node.tagName === "IMG" && ["src", "alt", "title", "class", "width", "height"].includes(attr.name)) return;
      if (node.tagName === "VIDEO" && ["src", "controls", "poster", "width", "height"].includes(attr.name)) return;
      if (node.tagName === "SOURCE" && ["src", "type"].includes(attr.name)) return;
      if (["TABLE", "TH", "TD"].includes(node.tagName) && ["colspan", "rowspan", "class"].includes(attr.name)) return;
      node.removeAttribute(attr.name);
    });
    if (node.tagName === "A") { node.setAttribute("rel", "noopener noreferrer"); node.setAttribute("target", "_blank"); }
  });
  return doc.body.innerHTML;
};
const plainText = (value) => String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const isPublic = (x) => {
  const raw = x?.status ?? x?.publicationStatus ?? x?.publishStatus ?? x?.state;
  if (x?.published === false || x?.isPublished === false) return false;
  if (raw == null || raw === "") return true; // API cũ có thể không trả trạng thái; BE vẫn phải lọc quyền truy cập.
  return ["published", "public", "approved", "đã duyệt", "đã công khai", "active"].includes(String(raw).toLowerCase()) || x?.published === true || x?.isPublished === true;
};
export default function NewsDetail() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([getNewsById(id), getNews()]).then(([detail, all]) => {
      if (detail.status === "fulfilled") {
        const record = detail.value?.data || detail.value;
        if (record && typeof record === "object" && Object.keys(record).length && (record.id || record._id || record.title || record.name) && isPublic(record)) {
          setItem(record);
          const recordId = String(record.id || record._id || "");
          try {
            const currentUserId = getCurrentUserId();
            const savedItems = getUserItem(STORAGE_KEYS.SAVED_NEWS, currentUserId, []);
            setSaved(Array.isArray(savedItems) && savedItems.some((x) => String(x.id || x._id) === recordId));
            const history = getUserItem(STORAGE_KEYS.NEWS_HISTORY, currentUserId, []);
            const next = [{ ...record, viewedAt: new Date().toISOString() }, ...(Array.isArray(history) ? history.filter((x) => String(x.id || x._id) !== recordId) : [])].slice(0, 30);
            setUserItem(STORAGE_KEYS.NEWS_HISTORY, next, currentUserId);

            // Đồng bộ lịch sử xem bài viết lên Database nếu người dùng đã đăng nhập
            if (currentUserId !== "guest" && record.id) {
              recordNewsHistoryApi(record.id).catch(() => {});
              getSavedNewsApi()
                .then((res) => {
                  const dbList = res?.data || res || [];
                  if (Array.isArray(dbList)) {
                    setUserItem(STORAGE_KEYS.SAVED_NEWS, dbList, currentUserId);
                    setSaved(dbList.some((x) => String(x.id || x._id) === recordId));
                  }
                })
                .catch(() => {});
            }
          } catch {}
        }
        else setError("Bài viết chưa có dữ liệu hoặc không còn được công khai.");
      } else setError(detail.reason?.message || "Không thể tải bài viết.");
      if (all.status === "fulfilled") {
        const list = Array.isArray(all.value) ? all.value : all.value?.data || all.value?.items || all.value?.results || [];
        setRelated(list.filter((x) => isPublic(x) && String(x.id || x._id) !== String(id)).slice(0, 3));
      }
    }).finally(() => setLoading(false));
  }, [id, reloadKey]);

  const toggleSaved = () => {
    const recordId = String(item?.id || item?._id || "");
    if (!recordId) return;
    try {
      const currentUserId = getCurrentUserId();
      const list = getUserItem(STORAGE_KEYS.SAVED_NEWS, currentUserId, []);
      const current = Array.isArray(list) ? list : [];
      const exists = current.some((x) => String(x.id || x._id) === recordId);
      const next = exists ? current.filter((x) => String(x.id || x._id) !== recordId) : [{ ...item, savedAt: new Date().toISOString() }, ...current];
      setUserItem(STORAGE_KEYS.SAVED_NEWS, next, currentUserId);
      setSaved(!exists);
      setShareMessage(exists ? "Đã bỏ lưu bài viết." : "Đã lưu bài viết vào hồ sơ cá nhân.");
      window.setTimeout(() => setShareMessage(""), 2200);

      // Đồng bộ thao tác Lưu / Bỏ lưu lên Database nếu đã đăng nhập
      if (currentUserId !== "guest" && item?.id) {
        if (exists) {
          unsaveNewsApi(item.id).catch(() => {});
        } else {
          saveNewsApi(item.id).catch(() => {});
        }
      }
    } catch { setShareMessage("Không thể lưu bài viết trên trình duyệt này."); }
  };

  const printArticle = () => window.print();

  // Tải PDF dùng luồng in chuẩn của trình duyệt để giữ nguyên tiếng Việt, ảnh và bố cục.
  // Người dùng chọn “Save as PDF / Lưu dưới dạng PDF” trong hộp thoại in.
  const downloadArticle = () => {
    document.title = `${title(item)} - Lam Luat`;
    window.print();
  };

  const shareArticle = async () => {
    const shareData = { title: title(item), text: plainText(content(item)).slice(0, 160), url: window.location.href };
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

  const articleContent = useMemo(() => {
    const raw = content(item);
    const isHtml = /<\/?(p|h[1-4]|ul|ol|li|strong|b|em|i|blockquote|div|br|img|table|video)\b/i.test(raw);
    return isHtml ? { html: sanitizeArticleHtml(raw), paragraphs: [] } : { html: "", paragraphs: raw.split(/\n+/).map((p) => p.trim()).filter(Boolean) };
  }, [item]);

  if (loading) return <div className="page"><div className="container"><div className="loading-box">Đang tải bài viết...</div></div></div>;
  if (error || !item) return <div className="page"><div className="container"><div className="empty"><b>Không thể tải bài viết.</b><p>{error}</p><div className="inline-actions"><button className="btn btn-primary" onClick={() => setReloadKey((v) => v + 1)}>Thử lại</button> <Link className="text-link" to="/news">← Quay lại tin tức</Link></div></div></div></div>;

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
            <button type="button" className="article-action" onClick={toggleSaved}>
              <Icon name={saved ? "check" : "book"} size={17} /> {saved ? "Đã lưu bài viết" : "Lưu bài viết"}
            </button>
            <button type="button" className="article-action" onClick={shareArticle}>
              <Icon name="share" size={17} /> Chia sẻ
            </button>
            {shareMessage && <span className="share-feedback">{shareMessage}</span>}
          </div>
          <div className="pdf-hint print-hide"><Icon name="download" size={14} /> Khi chọn “Tải PDF”, hãy chọn <b>Save as PDF / Lưu dưới dạng PDF</b> trong hộp thoại in.</div>
          {image && <img className="article-cover" src={image} alt={title(item)} />}
          <div className="article-content">
            {articleContent.html ? <div className="article-rich-content" dangerouslySetInnerHTML={{ __html: articleContent.html }} /> : articleContent.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          <div className="article-source"><span>Nguồn:</span> Cổng thông tin pháp luật lâm nghiệp</div>
        </article>

        {related.length > 0 && (
          <section className="related-news print-hide">
            <div className="section-head"><div><span className="eyebrow dark">ĐỌC THÊM</span><h2>Tin tức liên quan</h2></div></div>
            <div className="news-grid">
              {related.map((n, i) => (
                <Link className="news-card related-card" to={`/news/${n.id || n._id}`} key={n.id || n._id || i}>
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
