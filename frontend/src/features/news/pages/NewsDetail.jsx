import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getNews, getNewsById } from "../api/newsApi";
import { getSavedNews, saveNews, unsaveNews, recordNewsHistory, unwrapList } from "../../account/api/userDataApi";
import { useSessionUser } from "../../../services/session";
import { apiErrorText } from "../../../utils/apiErrors";
import ChatIcon from "../../chatbot/components/ChatIcon";
import { workspaceName } from "../../chatbot/workspaceBrand";
import { categoryOf, coverOf, dateOf, htmlToText, idOf, isPublic, readingTimeOf, titleOf, unwrapNews } from "../newsModel";
import { NewsThumb } from "./News";
import "./News.css";

const contentOf = (item) => item?.content || item?.description || item?.summary || "Nội dung bài viết đang được cập nhật.";
const allowedTags = new Set([
  "P", "BR", "H1", "H2", "H3", "H4", "STRONG", "B", "EM", "I", "U", "S",
  "UL", "OL", "LI", "BLOCKQUOTE", "A", "HR", "DIV", "SPAN",
  "IMG", "VIDEO", "SOURCE", "FIGURE", "FIGCAPTION",
  "TABLE", "THEAD", "TBODY", "TR", "TH", "TD",
]);

const sanitizeArticleHtml = (html) => {
  if (typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  doc.body.querySelectorAll("*").forEach((node) => {
    if (!allowedTags.has(node.tagName)) { node.replaceWith(...node.childNodes); return; }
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

export default function NewsDetail() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  const userId = useSessionUser()?.id ?? null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setItem(null);
    Promise.allSettled([getNewsById(id), getNews()]).then(([detail, all]) => {
      if (!active) return;
      if (detail.status === "fulfilled") {
        const record = detail.value?.data || detail.value;
        if (record && typeof record === "object" && (record.id || record._id || record.title || record.name) && isPublic(record)) setItem(record);
        else setError("Bài viết chưa có dữ liệu hoặc không còn được công khai.");
      } else setError(detail.reason?.message || "Không thể tải bài viết.");
      if (all.status === "fulfilled") {
        setRelated(unwrapNews(all.value).filter((entry) => isPublic(entry) && idOf(entry) !== String(id)).slice(0, 3));
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, reload]);

  const recordId = idOf(item);

  useEffect(() => {
    setSaved(false);
    if (!userId || !recordId) return undefined;
    let active = true;
    recordNewsHistory(recordId).catch(() => {});
    getSavedNews().then((response) => {
      if (active) setSaved(unwrapList(response).some((entry) => idOf(entry) === recordId));
    }).catch(() => {});
    return () => { active = false; };
  }, [userId, recordId]);

  const article = useMemo(() => {
    const raw = contentOf(item);
    const isHtml = /<\/?(p|h[1-4]|ul|ol|li|strong|b|em|i|blockquote|div|br|img|table|video)\b/i.test(raw);
    return isHtml ? { html: sanitizeArticleHtml(raw), paragraphs: [] } : { html: "", paragraphs: raw.split(/\n+/).map((line) => line.trim()).filter(Boolean) };
  }, [item]);

  const toggleSaved = async () => {
    if (!recordId) return;
    if (!userId) { setNotice("login"); return; }
    try {
      if (saved) await unsaveNews(recordId);
      else await saveNews(recordId);
      setNotice(saved ? "Đã bỏ lưu bài viết." : "Đã lưu bài viết vào tài khoản.");
      setSaved(!saved);
    } catch (reason) {
      setNotice(`Không cập nhật được bài viết đã lưu: ${apiErrorText(reason, "Lỗi không rõ.")}`);
    }
  };

  const printArticle = () => {
    const previous = document.title;
    document.title = `${titleOf(item)} - ${workspaceName}`;
    window.print();
    document.title = previous;
  };

  const shareArticle = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: titleOf(item), text: htmlToText(contentOf(item)).slice(0, 160), url: window.location.href });
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setNotice("Đã sao chép liên kết bài viết.");
    } catch { /* Người dùng đóng hộp thoại chia sẻ. */ }
  };

  const back = <Link className="moc-back-link" to="/news"><ChatIcon name="arrowLeft" size={16} /> Tin tức</Link>;

  if (loading) return <div className="moc-library">{back}<div className="moc-skeleton" role="status" aria-label="Đang tải bài viết"><i /><i /><i /></div></div>;
  if (error || !item) return (
    <div className="moc-library">{back}
      <div className="moc-library-empty">
        <ChatIcon name="news" size={24} />
        <h1>Không mở được bài viết</h1>
        <p>{error || "Bài viết không tồn tại."}</p>
        <button type="button" className="moc-secondary-action" onClick={() => setReload((value) => value + 1)}>Thử lại</button>
      </div>
    </div>
  );

  const cover = coverOf(item);
  return (
    <section className="moc-library moc-news-article" aria-labelledby="moc-news-article-title">
      <div className="moc-reader-nav moc-print-hide">{back}
        <button type="button" className="moc-secondary-action" aria-pressed={saved} onClick={toggleSaved}>
          <ChatIcon name="bookmark" size={16} /> {saved ? "Đã lưu" : "Lưu bài viết"}
        </button>
      </div>

      <header className="moc-page-heading moc-document-heading">
        <div className="moc-doc-meta"><span>{categoryOf(item)}</span><b>{dateOf(item)}</b><b>{readingTimeOf(item)}</b></div>
        <h1 id="moc-news-article-title">{titleOf(item)}</h1>
      </header>

      <div className="moc-news-actions moc-print-hide">
        <button type="button" className="moc-secondary-action" onClick={printArticle} title="Chọn Lưu dưới dạng PDF trong hộp thoại in để tải bài viết">
          <ChatIcon name="print" size={16} /> In hoặc lưu PDF
        </button>
        <button type="button" className="moc-secondary-action" onClick={shareArticle}>
          <ChatIcon name="share" size={16} /> Chia sẻ
        </button>
      </div>
      {notice === "login" ? (
        <p className="moc-library-notice moc-print-hide" role="status">
          <ChatIcon name="user" size={20} />
          <span><Link to="/login?next=chatbot" state={{ workspaceReturn: `/news/${recordId}` }}>Đăng nhập</Link> để lưu bài viết vào tài khoản.</span>
        </p>
      ) : notice && <p className="moc-library-notice moc-print-hide" role="status"><ChatIcon name="check" size={20} /><span>{notice}</span></p>}

      <article className="moc-news-body">
        {cover && <img className="moc-news-cover" src={cover} alt="" />}
        {article.html
          ? <div className="moc-news-rich" dangerouslySetInnerHTML={{ __html: article.html }} />
          : <div className="moc-news-rich">{article.paragraphs.map((text, index) => <p key={index}>{text}</p>)}</div>}
      </article>

      {related.length > 0 && (
        <section className="moc-news-related moc-print-hide" aria-labelledby="moc-news-related-title">
          <h2 id="moc-news-related-title">Tin liên quan</h2>
          <ul>
            {related.map((entry) => (
              <li key={idOf(entry)}>
                <Link to={`/news/${encodeURIComponent(idOf(entry))}`}>
                  <NewsThumb item={entry} />
                  <span><small>{dateOf(entry)}</small><strong>{titleOf(entry)}</strong></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
