import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getNews, getNewsById } from "../api/newsApi";
import { getSavedNews, saveNews, unsaveNews, recordNewsHistory, unwrapList } from "../../account/api/userDataApi";
import { useSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";

const title = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const content = (x) => x?.content || x?.description || x?.summary || "Nội dung bài viết đang được cập nhật.";
const dateOf = (x) => x?.createdAt ? new Date(x.createdAt).toLocaleDateString("vi-VN") : "Mới cập nhật";
const imageOf = (x) => x?.mediaUrl || x?.imageUrl || x?.image || "";
/** Ảnh của thẻ tin tức: ưu tiên thumbnail quản trị viên tải lên, sau đó mới tới ảnh bìa */
const cardImageOf = (x) => x?.thumbnailUrl || imageOf(x);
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
  if (raw == null || raw === "") return true;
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
  const sessionUserId = useSessionUser()?.id ?? null;

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([getNewsById(id), getNews()]).then(([detail, all]) => {
      if (detail.status === "fulfilled") {
        const record = detail.value?.data || detail.value;
        if (record && typeof record === "object" && Object.keys(record).length && (record.id || record._id || record.title || record.name) && isPublic(record)) {
          setItem(record);
        }
        else setError("Bài viết chưa có dữ liệu hoặc không còn được công khai.");
      } else setError(detail.reason?.message || "Không thể tải bài viết.");
      if (all.status === "fulfilled") {
        const list = Array.isArray(all.value) ? all.value : all.value?.data || all.value?.items || all.value?.results || [];
        setRelated(list.filter((x) => isPublic(x) && String(x.id || x._id) !== String(id)).slice(0, 3));
      }
    }).finally(() => setLoading(false));
  }, [id, reloadKey]);

  const recordId = String(item?.id || item?._id || "");

  // Trạng thái "đã lưu" và lịch sử xem nằm trong database của tài khoản đang đăng nhập
  useEffect(() => {
    setSaved(false);
    if (!sessionUserId || !recordId) return undefined;
    let alive = true;
    recordNewsHistory(recordId).catch(() => {});
    getSavedNews()
      .then((r) => {
        if (alive) setSaved(unwrapList(r).some((x) => String(x.id || x._id) === recordId));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sessionUserId, recordId]);

  const flash = (message) => {
    setShareMessage(message);
    window.setTimeout(() => setShareMessage(""), 2200);
  };

  const toggleSaved = async () => {
    if (!recordId) return;
    if (!sessionUserId) {
      flash("Vui lòng đăng nhập để lưu bài viết vào tài khoản.");
      return;
    }
    const exists = saved;
    try {
      if (exists) await unsaveNews(recordId);
      else await saveNews(recordId);
      setSaved(!exists);
      flash(exists ? "Đã bỏ lưu bài viết." : "Đã lưu bài viết vào hồ sơ cá nhân.");
    } catch (error) {
      flash(`Không cập nhật được bài viết đã lưu: ${apiErrorText(error, "Lỗi không rõ.")}`);
    }
  };

  const printArticle = () => window.print();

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
    }
  };

  const articleContent = useMemo(() => {
    const raw = content(item);
    const isHtml = /<\/?(p|h[1-4]|ul|ol|li|strong|b|em|i|blockquote|div|br|img|table|video)\b/i.test(raw);
    return isHtml ? { html: sanitizeArticleHtml(raw), paragraphs: [] } : { html: "", paragraphs: raw.split(/\n+/).map((p) => p.trim()).filter(Boolean) };
  }, [item]);

  if (loading) return <div className="page"><div className="container"><div className="loading-box font-mono">ĐANG TẢI BÀI VIẾT…</div></div></div>;
  if (error || !item) return <div className="page"><div className="container"><div className="empty font-mono"><b>KHÔNG THỂ TẢI BÀI VIẾT</b><p>{error}</p><div className="inline-actions"><button className="btn btn-primary font-mono" onClick={() => setReloadKey((v) => v + 1)}>THỬ LẠI</button> <Link className="text-link font-mono" to="/news">TRỞ LẠI: TIN TỨC</Link></div></div></div></div>;

  const image = imageOf(item);
  return (
    <div className="page article-page">
      <div className="container article-wrap">
        <Link to="/news" className="back-link print-hide font-mono">TRỞ LẠI: TẤT CẢ TIN TỨC</Link>
        <article className="article" id="printable-article">
          <div className="article-kicker font-mono">
            <span className="article-date">{dateOf(item)}</span>
          </div>
          <h1>{title(item)}</h1>
          <div className="article-actions print-hide font-mono">
            <button type="button" className="article-action primary font-mono" onClick={downloadArticle} title="Mở hộp thoại in để lưu bài viết thành PDF">
              TẢI BÀI VIẾT PDF
            </button>
            <button type="button" className="article-action font-mono" onClick={printArticle}>
              IN BÀI VIẾT
            </button>
            <button type="button" className="article-action font-mono" onClick={toggleSaved}>
              {saved ? "ĐÃ LƯU BÀI VIẾT" : "LƯU BÀI VIẾT"}
            </button>
            <button type="button" className="article-action font-mono" onClick={shareArticle}>
              CHIA SẺ LIÊN KẾT
            </button>
            {shareMessage && <span className="share-feedback font-mono">{shareMessage}</span>}
          </div>
          <div className="pdf-hint print-hide">Khi chọn “Tải PDF”, hãy chọn <b>Save as PDF / Lưu dưới dạng PDF</b> trong hộp thoại in.</div>
          {image && <img className="article-cover" src={image} alt={title(item)} />}
          <div className="article-content">
            {articleContent.html ? <div className="article-rich-content" dangerouslySetInnerHTML={{ __html: articleContent.html }} /> : articleContent.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
          <div className="article-source font-mono"><span>NGUỒN:</span> CỔNG THÔNG TIN PHÁP LUẬT LÂM NGHIỆP</div>
        </article>

        {related.length > 0 && (
          <section className="related-news print-hide">
            <div className="section-head"><div><h2>Tin tức liên quan</h2></div></div>
            <div className="news-grid">
              {related.map((n, i) => (
                <Link className="news-card related-card" to={`/news/${n.id || n._id}`} key={n.id || n._id || i}>
                  {cardImageOf(n) && <div className="news-image" style={{ backgroundImage: `url(${cardImageOf(n)})` }} />}
                  <div className="news-body"><small className="font-mono">{dateOf(n)}</small><h3>{title(n)}</h3><span className="font-mono">ĐỌC BÀI VIẾT</span></div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
