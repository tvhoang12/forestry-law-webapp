import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../../../components/Icon";
import {
  getSavedDocuments,
  unsaveDocument,
  getDocumentHistory,
  clearDocumentHistory,
} from "../../account/api/userInfoApi";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  removeUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";

const SAVED_KEY = STORAGE_KEYS.SAVED_DOCS;
const HISTORY_KEY = STORAGE_KEYS.DOC_HISTORY;

const title = (x) => x?.title || x?.name || x?.documentName || x?.tenVanBan || "Văn bản pháp luật";
const desc = (x) => x?.description || x?.summary || x?.content || "Thông tin văn bản pháp luật.";
const date = (x) => x?.issueDate ? new Date(x.issueDate).toLocaleDateString("vi-VN") : "Đang cập nhật";

function normalizeSaved(items) {
  return (Array.isArray(items) ? items : []).map((item) => typeof item === "object" ? item : ({ id: String(item), title: "Văn bản đã lưu" }));
}

export default function PersonalLibrary() {
  const currentUserId = getCurrentUserId();
  const [tab, setTab] = useState("saved");
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState(() => normalizeSaved(getUserItem(SAVED_KEY, currentUserId, [])));
  const [history, setHistory] = useState(() => getUserItem(HISTORY_KEY, currentUserId, []));

  useEffect(() => {
    if (currentUserId === "guest") return;
    getSavedDocuments()
      .then((res) => {
        const list = res?.data || res || [];
        if (Array.isArray(list)) {
          setSaved(normalizeSaved(list));
          setUserItem(SAVED_KEY, list, currentUserId);
        }
      })
      .catch(() => { });

    getDocumentHistory()
      .then((res) => {
        const list = res?.data || res || [];
        if (Array.isArray(list)) {
          setHistory(list);
          setUserItem(HISTORY_KEY, list, currentUserId);
        }
      })
      .catch(() => { });
  }, [currentUserId]);

  const removeSaved = async (id) => {
    const next = saved.filter((x) => String(x.id) !== String(id));
    setSaved(next);
    setUserItem(SAVED_KEY, next, currentUserId);
    if (currentUserId !== "guest") {
      try { await unsaveDocument(id); } catch { }
    }
  };

  const clearHistory = async () => {
    setHistory([]);
    removeUserItem(HISTORY_KEY, currentUserId);
    if (currentUserId !== "guest") {
      try { await clearDocumentHistory(); } catch { }
    }
  };

  const list = tab === "saved" ? saved : history;
  const filtered = useMemo(() => list.filter((x) => {
    const text = `${title(x)} ${desc(x)} ${x.documentNumber || x.code || ""}`.toLowerCase();
    return text.includes(query.trim().toLowerCase());
  }), [list, query]);

  return (
    <div className="page personal-library-page">
      <div className="container">
        <div className="library-hero">
          <div>
            <span className="eyebrow dark">KHÔNG GIAN CÁ NHÂN</span>
            <h1>Tủ pháp luật của tôi</h1>
            <p>Lưu lại những văn bản quan trọng, xem lại nội dung đã tra cứu và tiếp tục công việc pháp lý của bạn từ một nơi.</p>
          </div>
          <div className="library-hero-mark"><Icon name="book" size={34} /><span>Tra cứu<br />có hệ thống</span></div>
        </div>

        <div className="library-stats">
          <div><span><Icon name="book" size={16} /></span><b>{saved.length}</b><small>Văn bản đã lưu</small></div>
          <div><span><Icon name="document" size={16} /></span><b>{history.length}</b><small>Lịch sử tra cứu</small></div>
          <div><span><Icon name="spark" size={16} /></span><b>AI</b><small>Sẵn sàng giải thích</small></div>
        </div>

        <div className="library-toolbar">
          <div className="library-tabs">
            <button className={tab === "saved" ? "active" : ""} onClick={() => setTab("saved")}><Icon name="book" size={16} /> Đã lưu <b>{saved.length}</b></button>
            <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}><Icon name="clock" size={16} /> Đã xem <b>{history.length}</b></button>
          </div>
          <div className="library-search"><Icon name="search" size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm trong tủ pháp luật..." /></div>
        </div>

        {tab === "history" && history.length > 0 && <div className="library-actions"><button onClick={clearHistory}>Xóa lịch sử tra cứu</button></div>}

        {filtered.length ? (
          <div className="personal-library-list">
            {filtered.map((item, index) => (
              <article className="personal-law-card" key={`${item.id}-${index}`}>
                <div className="personal-law-icon"><Icon name="document" size={21} /><small>VB</small></div>
                <div className="personal-law-main">
                  <div className="law-meta"><span>{item.documentNumber || item.code || "Văn bản pháp luật"}</span><i /><span>{date(item)}</span>{tab === "history" && item.viewedAt && <><i /><span>Đã xem {new Date(item.viewedAt).toLocaleDateString("vi-VN")}</span></>}</div>
                  <h3><Link to={`/documents/${item.id}`}>{title(item)}</Link></h3>
                  <p>{desc(item).slice(0, 190)}</p>
                  <div className="personal-law-actions"><Link to={`/documents/${item.id}`} className="text-link">Mở văn bản <Icon name="arrow" size={14} /></Link><Link to={`/chatbot?document=${encodeURIComponent(title(item))}`} className="text-link">Hỏi AI <Icon name="spark" size={13} /></Link></div>
                </div>
                {tab === "saved" && <button className="personal-remove" onClick={() => removeSaved(item.id)} title="Bỏ lưu"><Icon name="close" size={16} /></button>}
              </article>
            ))}
          </div>
        ) : (
          <div className="library-empty">
            <div><Icon name={tab === "saved" ? "book" : "clock"} size={27} /></div>
            <h2>{query ? "Không tìm thấy kết quả" : tab === "saved" ? "Tủ pháp luật đang trống" : "Chưa có lịch sử tra cứu"}</h2>
            <p>{query ? "Thử một từ khóa khác để tìm lại văn bản." : tab === "saved" ? "Khi bạn thấy một văn bản hữu ích, hãy bấm biểu tượng ☆ để lưu lại tại đây." : "Mở một văn bản trong kho pháp luật để hệ thống ghi nhớ lịch sử tra cứu."}</p>
            <Link to="/documents" className="btn btn-primary">Khám phá kho văn bản <Icon name="arrow" size={15} /></Link>
          </div>
        )}
      </div>
    </div>
  );
}
