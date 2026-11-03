import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";

const SAVED_KEY = "lam-luat-saved-docs";
const HISTORY_KEY = "lam-luat-document-history";

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
};
const title = (x) =>
  x?.title || x?.name || x?.documentName || x?.tenVanBan || "Văn bản pháp luật";
const desc = (x) =>
  x?.description || x?.summary || x?.content || "Thông tin văn bản pháp luật.";
const date = (x) =>
  x?.issueDate ? new Date(x.issueDate).toLocaleDateString("vi-VN") : "Đang cập nhật";

function normalizeSaved(items) {
  return items.map((item) =>
    typeof item === "object" ? item : { id: String(item), title: "Văn bản đã lưu" }
  );
}

export default function PersonalLibrary() {
  const [tab, setTab] = useState("saved");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState(() => normalizeSaved(read(SAVED_KEY)));
  const [history, setHistory] = useState(() => read(HISTORY_KEY));

  const removeSaved = (id) => {
    const next = saved.filter((x) => String(x.id) !== String(id));
    setSaved(next);
    localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  };

  const clearHistory = () => {
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
  };

  const list = tab === "saved" ? saved : history;
  const filtered = useMemo(
    () =>
      list.filter((x) => {
        const text = `${title(x)} ${desc(x)} ${x.documentNumber || x.code || ""}`.toLowerCase();
        return text.includes(query.trim().toLowerCase());
      }),
    [list, query]
  );

  return (
    <div className="page personal-library-page">
      <div className="container">
        <div className="library-hero">
          <div>
            <span className="eyebrow dark">HỒ SƠ NGHIÊN CỨU</span>
            <h1>Tủ pháp luật cá nhân</h1>
            <p>
              Lưu giữ những văn bản trọng yếu, rà soát lịch sử tra cứu và tiếp tục đối chiếu quy định pháp luật.
            </p>
          </div>
        </div>

        <div className="library-stats">
          <div>
            <b>{saved.length}</b>
            <small>Văn bản đã đánh dấu lưu</small>
          </div>
          <div>
            <b>{history.length}</b>
            <small>Văn bản đã tra cứu gần đây</small>
          </div>
          <div>
            <b>Trợ lý AI</b>
            <small>Sẵn sàng giải đáp ngữ cảnh</small>
          </div>
        </div>

        <div className="library-toolbar">
          <div className="library-tabs">
            <button
              className={tab === "saved" ? "active" : ""}
              onClick={() => setTab("saved")}
            >
              Văn bản đã lưu ({saved.length})
            </button>
            <button
              className={tab === "history" ? "active" : ""}
              onClick={() => setTab("history")}
            >
              Lịch sử đã xem ({history.length})
            </button>
          </div>
          <div className="library-search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm kiếm trong tủ pháp luật cá nhân..."
            />
          </div>
        </div>

        {tab === "history" && history.length > 0 && (
          <div className="library-actions">
            <button onClick={clearHistory}>Xóa toàn bộ lịch sử xem</button>
          </div>
        )}

        {filtered.length ? (
          <div className="personal-library-list">
            {filtered.map((item, index) => (
              <article className="personal-law-card" key={`${item.id}-${index}`}>
                <div className="personal-law-icon">
                  <small>VB</small>
                </div>
                <div className="personal-law-main">
                  <div className="law-meta">
                    <span>{item.documentNumber || item.code || "Văn bản"}</span>
                    <span>/</span>
                    <span>{date(item)}</span>
                    {tab === "history" && item.viewedAt && (
                      <span>
                        · Đã xem {new Date(item.viewedAt).toLocaleDateString("vi-VN")}
                      </span>
                    )}
                  </div>
                  <h3>
                    <Link to={`/documents/${item.id}`}>{title(item)}</Link>
                  </h3>
                  <p>{desc(item).slice(0, 190)}...</p>
                  <div className="personal-law-actions">
                    <Link to={`/documents/${item.id}`} className="text-link">
                      Mở văn bản →
                    </Link>
                    <Link
                      to={`/chatbot?document=${encodeURIComponent(title(item))}`}
                      className="text-link"
                    >
                      Hỏi trợ lý AI →
                    </Link>
                  </div>
                </div>
                {tab === "saved" && (
                  <button
                    className="personal-remove"
                    onClick={() => removeSaved(item.id)}
                    title="Bỏ lưu"
                  >
                    Bỏ lưu ×
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="library-empty">
            <h2>
              {query
                ? "Không tìm thấy văn bản phù hợp"
                : tab === "saved"
                  ? "Tủ pháp luật cá nhân đang trống"
                  : "Chưa có lịch sử tra cứu"}
            </h2>
            <p>
              {query
                ? "Thử dùng từ khóa khác hoặc xóa ô tìm kiếm."
                : tab === "saved"
                  ? "Khi đọc một văn bản hữu ích trong kho pháp luật, bấm nút 'Lưu' để thuận tiện xem lại tại đây."
                  : "Mở một văn bản bất kỳ để hệ thống tự động ghi nhận vào lịch sử làm việc của bạn."}
            </p>
            <Link to="/documents" className="btn btn-primary">
              Khám phá kho văn bản quy phạm →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
