import api from "../../services/api";
import { normalizeSearch } from "../documents/documentsModel";

const codePattern = /\b\d+\s*\/\s*\d{4}\s*\/\s*\p{L}[\p{L}\d]*(?:-[\p{L}\d]+)*/gu;
const validityQuestion = /\b(?:hieu luc|van ban (?:nao|gi|moi) thay the|bi thay the|da bi bai bo|van ban thay the|van ban hien hanh|van ban moi la gi|con ap dung|quy dinh nao thay the)\b/;
const datePattern = /\b(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[/.](\d{1,2})[/.](\d{4})|(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4}))\b/gi;
const vietnamDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

const formatDate = (date) => date.split("-").reverse().join("/");
const cleanText = (text) => String(text || "");
const emptyIndex = { documents: {}, changes: [] };

export const needsValidity = (text) => validityQuestion.test(normalizeSearch(text)) || [...cleanText(text).matchAll(codePattern)].length > 0;
export const dateInVietnam = (value) => vietnamDate.format(new Date(value));

let pendingIndex;
export function getValidityIndex() {
  pendingIndex ||= api.get("/chatbot/document-validity").catch(() => {
    pendingIndex = undefined;
    return emptyIndex;
  });
  return pendingIndex;
}

function requestedDate(question, today) {
  const dates = Array.from(question.matchAll(datePattern), ([, year, month, day, localDay, localMonth, localYear, writtenDay, writtenMonth, writtenYear]) => {
    const iso = [year || localYear || writtenYear, (month || localMonth || writtenMonth).padStart(2, "0"),
      (day || localDay || writtenDay).padStart(2, "0")].join("-");
    const parsed = new Date(iso);
    return Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== iso ? "" : iso;
  }).filter(Boolean);
  return new Set(dates).size > 1 ? null : dates[0] || today;
}

export function validityAnswer(index = emptyIndex, question, context, excerpt, today = dateInVietnam(Date.now()), previous = "") {
  const { documents, changes, verifiedOn } = index;
  const keys = new Map(Object.keys(documents).map((code) => [normalizeSearch(code), code]));
  const find = (text) => Array.from(cleanText(text).matchAll(codePattern), ([code]) => keys.get(normalizeSearch(code)) || code);
  const query = normalizeSearch(question);
  const wantsStatus = validityQuestion.test(query);
  const typed = find(question);
  const aliases = Object.entries(documents).filter(([, doc]) => doc.aliases?.some((alias) => ` ${query} `.includes(` ${normalizeSearch(alias)} `)));
  const mentioned = typed.length ? typed : aliases.length ? aliases.map(([code]) => code) : find(context).slice(0, 1);
  const fileCode = find(excerpt).slice(0, 1);
  const fallback = fileCode.length ? fileCode : wantsStatus ? find(previous).slice(0, 1) : [];
  const roots = [...new Set(mentioned.length ? mentioned : fallback)].slice(0, 3);
  if (!roots.length) return wantsStatus ? { text: "Bạn cho Mộc số hiệu hoặc tên đầy đủ của văn bản cần kiểm tra hiệu lực.", sources: [], limited: true } : null;
  if (!wantsStatus && !roots.some((code) => documents[code])) return null;
  const date = requestedDate(question, today);
  if (date === null) return { text: "Bạn muốn tra hiệu lực ở mốc nào? Hãy chọn một ngày để Mộc lần đúng văn bản áp dụng.", sources: [], limited: true };

  const sources = [];
  const cite = (code, basis) => {
    const doc = documents[code];
    if (!doc) return "";
    const title = basis ? `${basis.charAt(0).toUpperCase()}${basis.slice(1)} · ${doc.name}` : doc.name;
    let position = sources.findIndex((source) => source.title === title && source.documentTitle === code);
    if (position === -1) {
      position = sources.push({ title, documentTitle: code, documentId: doc.id, url: doc.url, page: doc.page, kind: "Hiệu lực văn bản" }) - 1;
    }
    return ` [${position + 1}]`;
  };
  const sections = [];
  for (const root of roots) {
    const doc = documents[root];
    if (!doc) {
      if (wantsStatus) sections.push(`**${root}** · Chưa xác minh được tình trạng hiệu lực hoặc văn bản thay thế trong dữ liệu đã đối chiếu.`);
      continue;
    }
    const trail = [];
    const related = [];
    const seen = new Set();
    let code = root;
    while (code && !seen.has(code)) {
      seen.add(code);
      const rows = changes.filter((row) => row.old === code).sort((a, b) => a.from.localeCompare(b.from));
      const replacement = rows.find((row) => row.kind === "replacement" || row.kind === "repeal");
      related.push(...rows.filter((row) => row.kind === "partial" || row.kind === "amendment"));
      if (!replacement) break;
      trail.push(replacement);
      if (replacement.from > date) break;
      code = replacement.kind === "repeal" ? null : replacement.target || replacement.by;
    }
    const active = trail.filter((row) => row.from <= date);
    const upcoming = trail.find((row) => row.from > date);
    const applied = related.filter((row) => row.from <= date);
    const notEffective = doc.from && doc.from > date;
    if (!wantsStatus && !trail.length && !applied.length && !notEffective) continue;

    if (notEffective) {
      const incoming = changes.filter((row) => (row.target || row.by) === root && row.kind === "replacement" && row.from === doc.from);
      sections.push(`**${root} chưa có hiệu lực vào ${formatDate(date)}**, có hiệu lực từ **${formatDate(doc.from)}**.${cite(root)}`
        + (incoming.length ? ` Trong phạm vi tương ứng, đối chiếu ${incoming.map(({ old }) => `**${old}**${cite(old)}`).join(", ")} tại mốc đang tra.` : ""));
      continue;
    }

    const first = active[0];
    if (first) {
      const current = active.at(-1);
      const end = code
        ? `Văn bản áp dụng theo chuỗi đã đối chiếu là **${code}** · ${current.scope || documents[code].name}.${cite(current.by, current.basis)}${code === current.by ? "" : cite(code)}`
        : "Mộc chưa xác minh được văn bản thay thế trực tiếp.";
      sections.push(`**${root} hết hiệu lực toàn bộ từ ${formatDate(first.from)}** theo ${first.basis} của ${first.by}.${cite(first.by, first.basis)} ${end}`);
      if (current.related) sections.push(`**Văn bản liên quan.** ${current.related} · ${documents[current.related].name}.${cite(current.related)}`);
    } else if (upcoming) {
      const partial = applied.some((row) => row.kind === "partial");
      sections.push(`**${root} ${partial ? "đã hết hiệu lực một phần" : "chưa hết hiệu lực toàn bộ"}** tại mốc đang tra. ${upcoming.kind === "repeal" ? "Văn bản bị bãi bỏ theo" : "Văn bản kế tiếp là"} **${upcoming.by}** từ **${formatDate(upcoming.from)}**.${cite(upcoming.by, upcoming.basis)}`);
    } else if (applied.length) {
      sections.push(`**${root} ${applied.some((row) => row.kind === "partial") ? "đã hết hiệu lực một phần" : "được áp dụng với các nội dung đã sửa đổi"}**.`);
    } else {
      sections.push(`**${root}**${doc.from ? ` có hiệu lực từ **${formatDate(doc.from)}** theo nguồn đã đối chiếu.` : " chưa có đủ thông tin hiệu lực."}${cite(root)}`);
    }

    const events = [...applied, ...active, ...(first && upcoming ? [upcoming] : [])].sort((a, b) => a.from.localeCompare(b.from));
    if (events.length && (events.length !== 1 || !first)) sections.push(events.map((row) => {
      const target = row.kind === "partial" ? `${row.scope} của ${row.old} hết hiệu lực theo ${row.by}`
        : row.kind === "amendment" ? `${row.old} được sửa đổi bởi ${row.by}`
        : row.kind === "repeal" ? `${row.old} bị bãi bỏ theo ${row.by}`
        : `${row.old} → **${row.target || row.by}**${row.from > date ? " (chưa áp dụng tại mốc đang tra)" : ""}`;
      return `- ${formatDate(row.from)} · ${target}, căn cứ ${row.basis}${row.target ? ` của ${row.by}` : ""}.${cite(row.by, row.basis)}`;
    }).join("\n"));
    const latest = active.at(-1) || (wantsStatus ? upcoming : undefined);
    if (latest?.transition) sections.push(`**Chuyển tiếp.** ${latest.transition}${cite(latest.by, latest.transitionBasis || latest.basis)}`);
    if (!wantsStatus && first) sections.push("Nếu bạn đang hỏi một điều cụ thể trong bản cũ, hãy đối chiếu nội dung trong văn bản mới vì số điều có thể đã thay đổi.");
  }
  if (!sections.length) return null;
  if (date > today && verifiedOn) sections.push(`Mốc tương lai được đối chiếu theo văn bản đã công bố đến ${formatDate(verifiedOn)}.`);
  return {
    text: [`### Hiệu lực tại ${formatDate(date)}`, ...sections].join("\n\n"),
    sources,
    limited: true,
  };
}
