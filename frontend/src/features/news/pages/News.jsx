import React, { useEffect, useMemo, useState } from "react";
import { getNews } from "../api/newsApi";
import { Link } from "react-router-dom";
import React, { useEffect, useMemo, useState } from "react";
import { getNews } from "../api/newsApi";
import { Link } from "react-router-dom";

const unwrap = (r) =>
  Array.isArray(r) ? r : r?.data || r?.items || r?.results || [];
const title = (x) => x.title || x.name || x.subject || "Tin tức lâm nghiệp";
const desc = (x) =>
  x.summary ||
  x.description ||
  x.content ||
  "Thông tin cập nhật về pháp luật và hoạt động lâm nghiệp.";

export default function News() {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    getNews()
      .then((r) => setItems(unwrap(r)))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () =>
      items.filter((x) =>
        (title(x) + " " + desc(x)).toLowerCase().includes(q.toLowerCase()),
      ),
    [items, q],
  );

  return (
    <div className="page">
      <div className="container">
        <div className="page-hero">
          <span className="eyebrow dark">TIN TỨC & KIẾN THỨC</span>
          <h1>Góc nhìn pháp luật lâm nghiệp</h1>
          <p>
            Cập nhật thông tin, chính sách và kiến thức đáng chú ý trong lĩnh
            vực lâm nghiệp.
          </p>
        </div>

        <div className="searchbar">
          <span>⌕</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm kiếm tin tức..."
          />
        </div>

        {err && <div className="alert error">{err}</div>}

        {loading ? (
          <div className="loading-box">Đang tải dữ liệu...</div>
        ) : filtered.length ? (
          <div className="news-grid news-page-grid">
            {filtered.map((n, i) => (
              <article className="news-card" key={n.id || i}>
                <div
                  className="news-image"
                  style={{
                    backgroundImage: `url(${n.mediaUrl || n.imageUrl || n.image || "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=900&q=80"})`,
                  }}
                >
                  <span>PHÁP LUẬT</span>
                </div>
                <div className="news-body">
                  <small>
                    {n.createdAt
                      ? new Date(n.createdAt).toLocaleDateString("vi-VN")
                      : "Mới cập nhật"}
                  </small>
                  <h3>{title(n)}</h3>
                  <p>{desc(n).slice(0, 180)}</p>
                  <Link to={`/news/${n.id}`}>Xem chi tiết →</Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">
            {items.length
              ? "Không tìm thấy tin phù hợp."
              : "API chưa trả về dữ liệu tin tức."}
          </div>
        )}
      </div>
    </div>
  );
}
