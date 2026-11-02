import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getDocuments } from "../api/documentsApi";
import Icon from "../../../components/Icon";
import {
  saveDocument as saveDocumentApi,
  unsaveDocument as unsaveDocumentApi,
  getSavedDocuments as getSavedDocumentsApi,
} from "../../account/api/userInfoApi";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";

const SAVED_KEY = STORAGE_KEYS.SAVED_DOCS;
const unwrap = r => Array.isArray(r) ? r : r?.data || r?.items || r?.results || [];
const title = x => x?.title || x?.name || x?.documentName || x?.tenVanBan || "Văn bản pháp luật";
const desc = x => x?.description || x?.summary || x?.content || "Thông tin văn bản pháp luật.";
export default function LegalDocuments() {
  const [params] = useSearchParams();
  const currentUserId = getCurrentUserId();
  const [items, setItems] = useState([]), [q, setQ] = useState(() => params.get("q") || ""), [type, setType] = useState("Tất cả"), [loading, setLoading] = useState(true), [err, setErr] = useState(""), [reloadKey, setReloadKey] = useState(0), [saved, setSaved] = useState(() => { return getUserItem(SAVED_KEY, currentUserId, []); });

  useEffect(() => {
    if (currentUserId === "guest") return;
    getSavedDocumentsApi()
      .then((res) => {
        const list = res?.data || res || [];
        if (Array.isArray(list)) {
          setSaved(list);
          setUserItem(SAVED_KEY, list, currentUserId);
        }
      })
      .catch(() => { });
  }, [currentUserId]);

  useEffect(() => { let alive = true; setLoading(true); setErr(""); getDocuments().then(r => { if (alive) setItems(unwrap(r)) }).catch(e => { if (alive) { setItems([]); setErr(e.message || "Không thể tải văn bản.") } }).finally(() => { if (alive) setLoading(false) }); return () => { alive = false } }, [reloadKey]);
  const types = ["Tất cả", "Luật", "Nghị định", "Thông tư", "Quyết định"];
  const toggleSaved = (id, doc) => setSaved(prev => {
    const key = String(id);
    const existing = (Array.isArray(prev) ? prev : []).map(x => typeof x === "object" ? x : { id: String(x), title: "Văn bản đã lưu" });
    const isSaved = existing.some(x => String(x.id) === key);
    const next = isSaved ? existing.filter(x => String(x.id) !== key) : [...existing, { ...doc, id: key, savedAt: new Date().toISOString() }];
    setUserItem(SAVED_KEY, next, currentUserId);
    if (currentUserId !== "guest") {
      if (isSaved) {
        unsaveDocumentApi(id).catch(() => { });
      } else {
        saveDocumentApi(id).catch(() => { });
      }
    }
    return next;
  });
  const filtered = useMemo(() => items.filter(x => { const text = (title(x) + " " + desc(x) + " " + (x.documentNumber || "")).toLowerCase(); const matches = text.includes(q.toLowerCase()); const raw = String(x.documentType || x.type || x.fileType || "").toLowerCase(); const t = type === "Tất cả" || raw.includes(type.toLowerCase()); return matches && t }), [items, q, type]);
  return <div className="page documents-redesign"><div className="container">
    <div className="page-hero"><span className="eyebrow dark">KHO VĂN BẢN</span><h1>Văn bản pháp luật</h1><p>Tra cứu các luật, nghị định, thông tư và tài liệu liên quan đến lĩnh vực lâm nghiệp.</p></div>
    <div className="documents-toolbar"><div className="searchbar"><Icon name="search" size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo tên, số hiệu hoặc nội dung..." /></div><div className="document-filters">{types.map(t => <button key={t} className={type === t ? "active" : ""} onClick={() => setType(t)}>{t}</button>)}</div></div>
    {err && <div className="alert error" role="alert">{err} <button type="button" className="text-link" onClick={() => setReloadKey(v => v + 1)}>Thử lại</button></div>}
    <div className="document-result-head"><b>{filtered.length}</b> văn bản <span>·</span> cập nhật theo dữ liệu hệ thống</div>
    {loading ? <div className="document-list-skeleton">{[1, 2, 3, 4].map(i => <div key={i} />)}</div> : filtered.length ? <div className="law-library">{filtered.map((d, i) => <article className="law-row" key={d.id || i}><div className="law-file-icon"><Icon name="document" size={21} /><small>{String(d.fileType || "PDF").toUpperCase()}</small></div><div className="law-main"><div className="law-meta"><span>{d.documentNumber || d.code || "Chưa có số hiệu"}</span><i /> <span>{d.issueDate ? new Date(d.issueDate).toLocaleDateString("vi-VN") : "Đang cập nhật"}</span></div><h3><Link to={`/documents/${d.id}`}>{title(d)}</Link></h3><p>{desc(d).slice(0, 170)}</p></div><button className={`law-save ${saved.some(x => String(typeof x === "object" ? x.id : x) === String(d.id)) ? "saved" : ""}`} onClick={() => toggleSaved(d.id, d)} title={saved.some(x => String(typeof x === "object" ? x.id : x) === String(d.id)) ? "Bỏ lưu" : "Lưu văn bản"}>☆</button><Link className="law-open" to={`/documents/${d.id}`} aria-label="Xem văn bản"><Icon name="arrow" size={17} /></Link></article>)}</div> : <div className="empty">{err ? "Không thể tải dữ liệu văn bản." : items.length ? "Không tìm thấy văn bản phù hợp." : "Chưa có dữ liệu văn bản được công khai."}</div>}
  </div></div>
}
