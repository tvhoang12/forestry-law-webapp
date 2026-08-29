import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getNewsById } from "../api/newsApi";
const title = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const content = (x) =>
  x?.content ||
  x?.description ||
  x?.summary ||
  "Nội dung bài viết đang được cập nhật.";
export default function NewsDetail() {
  const { id } = useParams();
  const [item, setItem] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    getNewsById(id)
      .then((r) => setItem(r?.data || r))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);
  if (loading)
    return (
      <div className="page">
        <div className="container">
          <div className="loading-box">Đang tải bài viết...</div>
        </div>
      </div>
    );
  if (error || !item)
    return (
      <div className="page">
        <div className="container">
          <div className="empty">
            <b>Không thể tải bài viết.</b>
            <p>{error}</p>
            <Link className="text-link" to="/news">
              ← Quay lại tin tức
            </Link>
          </div>
        </div>
      </div>
    );
  return (
    <div className="page">
      <div className="container article-wrap">
        <Link to="/news" className="back-link">
          ← Tất cả tin tức
        </Link>
        <article className="article">
          <span className="eyebrow dark">TIN TỨC LÂM NGHIỆP</span>
          <h1>{title(item)}</h1>
          <div className="article-meta">
            {item.createdAt
              ? new Date(item.createdAt).toLocaleDateString("vi-VN")
              : "Mới cập nhật"}
          </div>
          {(item.mediaUrl || item.imageUrl || item.image) && (
            <img
              className="article-cover"
              src={item.mediaUrl || item.imageUrl || item.image}
              alt={title(item)}
            />
          )}
          <div className="article-content">
            {content(item)
              .split("\n")
              .map((p, i) => (
                <p key={i}>{p}</p>
              ))}
          </div>
        </article>
      </div>
    </div>
  );
}
