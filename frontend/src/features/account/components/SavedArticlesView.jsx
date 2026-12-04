import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { getNews } from "../../news/api/newsApi";
import { apiErrorText } from "../../../utils/apiErrors";

const SAVED_NEWS_KEY = "lamluat_saved_news";
const SAVED_DOCS_KEY = "lam-luat-saved-docs";

const readList = (key) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

const unwrap = (r) => {
  const d = r?.data ?? r;
  return Array.isArray(d) ? d : d?.items || d?.results || d?.news || [];
};

const newsTitle = (x) => x?.title || x?.name || x?.subject || "Tin tức lâm nghiệp";
const newsId = (x) => String(x?.id ?? x?._id ?? "");

const dateLabel = (value) => {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Chưa cập nhật" : date.toLocaleDateString("vi-VN");
};

export default function SavedArticlesView() {
  const [savedNews, setSavedNews] = useState(() => readList(SAVED_NEWS_KEY));
  const [savedDocs, setSavedDocs] = useState(() => readList(SAVED_DOCS_KEY));
  const [newsItems, setNewsItems] = useState([]);
  // Không tải được tin tức thì danh sách đã lưu vẫn hiện từ máy, kèm thông báo lỗi thật của máy chủ.
  const [newsError, setNewsError] = useState("");
  const [subTab, setSubTab] = useState("news");

  useEffect(() => {
    let alive = true;
    getNews()
      .then((response) => {
        if (alive) setNewsItems(unwrap(response));
      })
      .catch((error) => {
        if (alive) setNewsError(apiErrorText(error, "Không rõ nguyên nhân."));
      });
    return () => {
      alive = false;
    };
  }, []);

  const savedWithLinks = useMemo(
    () =>
      savedNews.map((saved) => {
        const found = newsItems.find((item) => newsId(item) === newsId(saved));
        return found ? { ...saved, ...found } : saved;
      }),
    [savedNews, newsItems]
  );

  const removeSavedNews = (id) => {
    const next = savedNews.filter((item) => newsId(item) !== String(id));
    setSavedNews(next);
    localStorage.setItem(SAVED_NEWS_KEY, JSON.stringify(next));
  };

  const removeSavedDoc = (docId) => {
    const next = savedDocs.filter((item) => String(item.id || item) !== String(docId));
    setSavedDocs(next);
    localStorage.setItem(SAVED_DOCS_KEY, JSON.stringify(next));
  };

  return (
    <div className="template-view saved-template-view">
      <div className="template-header">
        <div>
          <h3>Nội dung đã lưu</h3>
          <p>Xem lại các bài viết tin tức và văn bản pháp luật bạn đã đánh dấu để tra cứu nhanh.</p>
        </div>
      </div>

      <div className="saved-filter-strip">
        <button
          type="button"
          className={`filter-btn font-mono ${subTab === "news" ? "active" : ""}`}
          onClick={() => setSubTab("news")}
        >
          TIN TỨC ({savedWithLinks.length})
        </button>
        <button
          type="button"
          className={`filter-btn font-mono ${subTab === "docs" ? "active" : ""}`}
          onClick={() => setSubTab("docs")}
        >
          VĂN BẢN PHÁP LUẬT ({savedDocs.length})
        </button>
      </div>

      {subTab === "news" && newsError && (
        <div className="alert error">Không tải được dữ liệu tin tức mới nhất để cập nhật danh sách đã lưu: {newsError}</div>
      )}

      {subTab === "news" && (
        <div className="saved-list-wrapper">
          <div className="saved-list-meta font-mono">
            <span>Tổng cộng <b>{savedWithLinks.length}</b> bài viết tin tức</span>
            <Link to="/news" className="btn-link font-mono">
              KHÁM PHÁ TIN TỨC MỚI
            </Link>
          </div>

          {savedWithLinks.length > 0 ? (
            <div className="saved-cards-grid">
              {savedWithLinks.map((item, index) => (
                <article key={newsId(item) || index} className="saved-card">
                  <div className="saved-card-body">
                    <span className="saved-card-category font-mono">
                      {item.categoryName || item.category || "Tin tức lâm nghiệp"}
                    </span>
                    <h4 className="saved-card-title">{newsTitle(item)}</h4>
                    <small className="saved-card-date font-mono">
                      Đã lưu: {dateLabel(item.savedAt || item.publishedAt || item.createdAt)}
                    </small>
                  </div>
                  <div className="saved-card-footer">
                    {newsId(item) ? (
                      <Link to={`/news/${newsId(item)}`} className="btn-read font-mono">
                        ĐỌC BÀI VIẾT
                      </Link>
                    ) : (
                      <span className="btn-read disabled font-mono">KHÔNG CÓ LIÊN KẾT</span>
                    )}
                    <button
                      type="button"
                      className="btn-unsave font-mono"
                      onClick={() => removeSavedNews(newsId(item))}
                    >
                      BỎ LƯU
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="saved-empty-state">
              <h4>Chưa có bài viết nào được lưu</h4>
              <p>Khi đọc tin tức, bạn có thể bấm nút “Lưu bài viết” để lưu trữ và xem lại tại đây.</p>
              <Link to="/news" className="btn btn-primary font-mono whitespace-nowrap">
                XEM CHUYÊN MỤC TIN TỨC
              </Link>
            </div>
          )}
        </div>
      )}

      {subTab === "docs" && (
        <div className="saved-list-wrapper">
          <div className="saved-list-meta font-mono">
            <span>Tổng cộng <b>{savedDocs.length}</b> văn bản pháp luật</span>
            <Link to="/documents" className="btn-link font-mono">
              TRA CỨU VĂN BẢN PHÁP LUẬT
            </Link>
          </div>

          {savedDocs.length > 0 ? (
            <div className="saved-cards-grid">
              {savedDocs.map((doc, index) => {
                const id = doc.id || doc;
                const title = doc.title || `Văn bản pháp luật #${id}`;
                const number = doc.documentNumber || "Chưa có số hiệu";

                return (
                  <article key={id || index} className="saved-card">
                    <div className="saved-card-body">
                      <h4 className="saved-card-title">{title}</h4>
                      <span className="saved-card-category font-mono">VĂN BẢN PHÁP LUẬT</span>
                      <small className="saved-card-date font-mono">Số hiệu: {number}</small>
                    </div>
                    <div className="saved-card-footer">
                      <Link to={`/documents/${id}`} className="btn-read font-mono">
                        XEM CHI TIẾT VĂN BẢN
                      </Link>
                      <button
                        type="button"
                        className="btn-unsave font-mono"
                        onClick={() => removeSavedDoc(id)}
                      >
                        BỎ LƯU
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="saved-empty-state">
              <h4>Chưa có văn bản pháp luật nào được lưu</h4>
              <p>Dễ dàng đánh dấu các nghị định, thông tư hoặc điều luật quan trọng để tra cứu lại sau.</p>
              <Link to="/documents" className="btn btn-primary font-mono">
                TRA CỨU THƯ VIỆN VĂN BẢN
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

