import { useEffect, useState } from "react";
import { getDocuments, unwrapDocuments } from "./api/documentsApi";

export const toLibraryDocument = (row) => ({
  ...row,
  id: row.slug || String(row.id),
  dbId: row.id,
  code: row.documentNumber || row.code,
  files: Array.isArray(row.files) ? row.files : [],
});

let libraryDocuments = [];
let libraryRequest = null;
const listeners = new Set();

export const getLibraryDocuments = () => libraryDocuments;

export function loadLibraryDocuments({ force = false } = {}) {
  if (libraryRequest && !force) return libraryRequest;
  libraryRequest = getDocuments()
    .then((response) => {
      libraryDocuments = unwrapDocuments(response).filter((doc) => doc?.id != null).map(toLibraryDocument);
      listeners.forEach((listener) => listener());
      return libraryDocuments;
    })
    .catch((error) => {
      libraryRequest = null;
      throw error;
    });
  return libraryRequest;
}

export function useLibraryDocuments() {
  const [state, setState] = useState(() => ({ documents: libraryDocuments, status: libraryDocuments.length ? "ready" : "loading" }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const sync = () => { if (active) setState({ documents: libraryDocuments, status: "ready" }); };
    listeners.add(sync);
    loadLibraryDocuments({ force: attempt > 0 })
      .then(sync)
      .catch(() => { if (active) setState((current) => ({ ...current, status: "unavailable" })); });
    return () => {
      active = false;
      listeners.delete(sync);
    };
  }, [attempt]);
  return { ...state, reload: () => { setState((current) => ({ ...current, status: "loading" })); setAttempt((value) => value + 1); } };
}

export function documentFiles(doc) {
  const rawUrl = doc.fileUrl || doc.pdfUrl || doc.url;
  const files = doc.files;
  if (files?.length) {
    const base = `${import.meta.env.BASE_URL}legal-pdfs/`;
    return files.map((file) => ({
      ...file,
      url: `${base}${file.filename}`,
      searchIndexUrl: file.searchIndexFilename ? `${base}${file.searchIndexFilename}` : undefined,
    }));
  }
  if (typeof rawUrl !== "string" || !/^(https?:\/\/[^\s]+|\/(?!\/)[^\s]+)$/i.test(rawUrl)) return [];
  const isPdf = /\.pdf(?:[?#]|$)/i.test(rawUrl) || /^(?:application\/)?pdf$/i.test(doc.fileType);
  return [{ id: "van-ban", label: "Văn bản chính", url: rawUrl, sourceUrl: rawUrl, isPdf }];
}

export const documentTitle = (doc) => doc.title || doc.name || doc.documentName || doc.tenVanBan || "Văn bản pháp luật";
export const documentDescription = (doc) => doc.description || doc.summary || doc.content || "";
export const documentCode = (doc) => doc.documentNumber || doc.code || doc.documentCode ||
  documentTitle(doc).match(/\d+(?:\/\d{4})?\/[\p{L}\d]+(?:-[\p{L}\d]+)*/u)?.[0] || "";

export function normalizeSearch(text = "") {
  return String(text).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^\p{L}\d]+/gu, " ").trim();
}

export function documentType(doc) {
  const name = normalizeSearch(doc.documentType || doc.type || documentTitle(doc));
  const code = normalizeSearch(documentCode(doc));
  if (name.startsWith("van ban hop nhat") || code.includes("vbhn")) return "Văn bản hợp nhất";
  if (name.startsWith("nghi dinh") || code.includes("nd cp")) return "Nghị định";
  if (name.startsWith("thong tu") || /\btt\b/.test(code)) return "Thông tư";
  if (name.startsWith("quyet dinh") || /\bqd\b/.test(code)) return "Quyết định";
  if (name.startsWith("luat") || doc.type === "law" || /qh\d+$/.test(code)) return "Luật";
  return doc.documentType || doc.type || "Văn bản";
}

export function documentDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export const documentIssuer = (doc) => doc.issuer || doc.issuedBy || doc.authority || "";

export function searchDocuments(items, query, type, filters = {}, pageIndex = {}) {
  const normalizedQuery = normalizeSearch(query);
  const words = normalizedQuery.split(" ").filter(Boolean);
  return items.flatMap((doc) => {
    if (type === "Quốc tế" && doc.scope !== type) return [];
    if (type && type !== "Đã lưu" && type !== "Quốc tế" && documentType(doc) !== type) return [];
    const parsedDate = doc.issueDate ? new Date(doc.issueDate) : null;
    const date = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString().slice(0, 10) : "";
    if (filters.from && date < filters.from) return [];
    if (filters.to && (!date || date > filters.to)) return [];
    if (filters.issuer && documentIssuer(doc) !== filters.issuer) return [];
    if (filters.province && doc.province !== filters.province) return [];
    if (filters.scope && doc.scope !== filters.scope) return [];
    if (filters.topic && doc.topic !== filters.topic) return [];

    const code = normalizeSearch(documentCode(doc));
    const title = normalizeSearch(documentTitle(doc));
    const text = normalizeSearch([code, title, documentDescription(doc), documentType(doc),
      documentIssuer(doc), doc.province, doc.scope, doc.topic, doc.jurisdiction, doc.issueDate].filter(Boolean).join(" "));
    const metadataMatch = words.every((word) => text.includes(word));
    const pages = normalizedQuery ? pageIndex[doc.id] : undefined;
    const match = pages?.find((page) => page.text.includes(normalizedQuery)) ||
      pages?.find((page) => words.every((word) => page.text.includes(word)));
    if (!metadataMatch && !match) return [];
    const priority = !normalizedQuery ? 0 : code === normalizedQuery ? 5 : code.startsWith(normalizedQuery) ? 4 :
      title.includes(normalizedQuery) ? 3 : words.every((word) => title.includes(word)) ? 2 : metadataMatch ? 1 : 0;
    return [{ doc, priority, date, match }];
  }).sort((a, b) => {
    const dates = a.date && b.date ? b.date.localeCompare(a.date) : Number(Boolean(b.date)) - Number(Boolean(a.date));
    if (filters.sort === "oldest" && a.date && b.date) return -dates || b.priority - a.priority;
    if (filters.sort === "oldest" || filters.sort === "newest") return dates || b.priority - a.priority;
    return b.priority - a.priority || dates;
  });
}
