"""Hợp nhất nghị định, thông tư gốc với văn bản sửa đổi có trong kho: áp các lệnh "Sửa đổi, bổ sung", "Bổ sung", "Bãi bỏ", "Thay thế cụm từ" vào nội dung văn bản gốc, theo thứ tự ngày ban hành của văn bản sửa đổi."""

import re
from collections import Counter, OrderedDict
from typing import Any, Dict, List, Optional, Tuple

from src.services import corpus_store
from src.services.legal_text import (
    CONSOLIDATED_STATUS,
    LEAD_IN_CLAUSE,
    article_no_from_title,
    clause_key as make_clause_key,
    doc_number_key,
    find_doc_numbers,
    find_full_doc_numbers,
    full_doc_number,
    make_chunk_id,
)

POINT_ORDER = "a b c d đ e g h i k l m n o p q r s t u v x y".split()
_INSTRUCTION = re.compile(r"(sửa đổi|bổ sung|bãi bỏ|thay thế|thay cụm từ|bỏ cụm từ)", re.IGNORECASE)
_AS_FOLLOWS = re.compile(r"như sau\s*:?", re.IGNORECASE)
_ARTICLE_REF = re.compile(r"Điều\s+(\d+[a-zđ]?)(?![\w/])", re.IGNORECASE)
_CLAUSE_REF = re.compile(r"khoản\s+(\d+[a-zđ]?)(?![\w/])", re.IGNORECASE)
_POINT_REF = re.compile(r"điểm\s+([a-zđ]\d?)(?![\w/])", re.IGNORECASE)
_ARTICLE_HEAD = re.compile(r"^Điều\s+(\d+[a-zđ]?)[.,]\s*(.*)$")
_CLAUSE_HEAD = re.compile(r"^(\d+[a-zđ]?)\.\s")
_POINT_HEAD = re.compile(r"^([a-zđ]\d?)\)\s")
_PHRASE_PAIR = re.compile(r"(?:cụm từ|từ)?\s*“([^”]+)”\s*bằng\s*(?:cụm từ|từ)?\s*“([^”]*)”", re.IGNORECASE)
_PHRASE_ONLY = re.compile(r"“([^”]+)”")
_PHRASE_OP = re.compile(r"^\d*[a-zđ]?[.)]?\s*(thay thế|thay|bãi bỏ|bỏ)\s+(các\s+)?(cụm từ|từ)\s", re.IGNORECASE)
_PHRASE_SEGMENT = re.compile(r";\s*(?=(?:và\s+)?(?:thay thế\s+|bãi bỏ\s+|bỏ\s+)?(?:các\s+)?(?:cụm từ|từ)\s+“)", re.IGNORECASE)


def _strip_article_prefix(title: str) -> str:
    return re.sub(r"^\s*Điều\s+\S+?\.\s*", "", title or "")


def _num_key(no: str) -> Tuple[int, str]:
    m = re.match(r"(\d+)(.*)", no)
    return (int(m.group(1)), m.group(2)) if m else (10**6, no)


def _point_key(label: str) -> Tuple[int, str]:
    letter, digits = label[0], label[1:]
    return (POINT_ORDER.index(letter) if letter in POINT_ORDER else 99, digits)


def _date_key(doc: Dict[str, Any]) -> Tuple[str, Tuple[int, int]]:
    date = str(doc.get("issued_date") or doc.get("effective_date") or "")
    return (date.ljust(10, "0"), doc_number_key(str(doc.get("document_number") or "")) or (0, 0))


def _resolve_doc(text: str, by_number: Dict[Any, Optional[str]]) -> Optional[str]:
    for key, full in zip(find_doc_numbers(text or ""), find_full_doc_numbers(text or "")):
        if by_number.get(full):
            return by_number[full]
        if full.count("/") == 1 and by_number.get(key):
            return by_number[key]
    return None


def split_numbered(text: str, head: "re.Pattern[str]", order) -> List[Tuple[str, str]]:
    """Tách văn bản thành các phần mở đầu bằng 'N.' hoặc 'x)', nhãn tăng dần; phần trước nhãn đầu có nhãn ''."""
    parts: List[Tuple[str, List[str]]] = [("", [])]
    last = None
    for line in text.split("\n"):
        m = head.match(line.strip())
        label = m.group(1).lower() if m else None
        if label is not None and (last is None or order(label) > order(last)):
            parts.append((label, [line]))
            last = label
        else:
            parts[-1][1].append(line)
    return [(label, "\n".join(lines).strip()) for label, lines in parts if "\n".join(lines).strip() or label]


def parse_articles(payload: str) -> List[Tuple[str, str, List[Tuple[str, str]]]]:
    """Nội dung trong ngoặc kép gồm một hay nhiều Điều -> [(số Điều, tiêu đề, [(clause_id, text)])]."""
    out: List[Tuple[str, str, List[str]]] = []
    current: Optional[Tuple[str, str, List[str]]] = None
    for line in payload.split("\n"):
        m = _ARTICLE_HEAD.match(line.strip())
        if m:
            current = (m.group(1).lower(), line.strip(), [])
            out.append(current)
        elif current is not None:
            current[2].append(line)
    result = []
    for no, title, lines in out:
        clauses = []
        for label, text in split_numbered("\n".join(lines).strip(), _CLAUSE_HEAD, _num_key):
            if text:
                clauses.append((f"Khoản {label}" if label else LEAD_IN_CLAUSE, text))
        if not clauses:
            clauses = [(LEAD_IN_CLAUSE, title)]
        result.append((no, title, clauses))
    return result


def extract_ops(text: str, head_fallback: str) -> List[Tuple[str, Optional[str]]]:
    """Một đoạn của văn bản sửa đổi -> [(câu lệnh, nội dung trong ngoặc kép hoặc None)]."""
    text = text.strip()
    if text.startswith("“"):
        text = f"{head_fallback} như sau:\n{text}"
    anchors = []
    for m in _AS_FOLLOWS.finditer(text):
        q = text.find("“", m.end())
        if q != -1 and not text[m.end():q].strip():
            anchors.append((m, q))
    if not anchors:
        return [(text, None)]
    ops = []
    prev_end = 0
    for i, (m, q) in enumerate(anchors):
        line_start = text.rfind("\n", 0, m.start()) + 1
        instr = text[prev_end:m.start()] if i == 0 else text[line_start:m.start()]
        if i + 1 < len(anchors):
            limit = text.rfind("\n", 0, anchors[i + 1][0].start())
        else:
            limit = len(text)
        close = text.rfind("”", q, limit)
        if close == -1:
            close = limit
        ops.append((instr.strip(), text[q + 1:close].strip()))
        prev_end = close + 1
    return ops


class Consolidator:
    def __init__(self, chunks: List[Dict[str, Any]], documents: Dict[str, Dict[str, Any]], skip_targets: Tuple[str, ...]):
        self.documents = documents
        self.skip_targets = set(skip_targets)
        self.by_number: Dict[Any, Optional[str]] = {}
        for doc_id, doc in documents.items():
            number = str(doc.get("document_number") or "")
            key = doc_number_key(number)
            if key:
                self.by_number[key] = None if key in self.by_number else doc_id
                self.by_number[full_doc_number(number)] = doc_id
        self.doc_order: List[str] = []
        self.articles: Dict[str, "OrderedDict[str, List[Dict[str, Any]]]"] = {}
        for chunk in chunks:
            doc_id = chunk["document_id"]
            if doc_id not in self.articles:
                self.articles[doc_id] = OrderedDict()
                self.doc_order.append(doc_id)
            self.articles[doc_id].setdefault(chunk["article_key"], []).append(chunk)
        self.counts: Counter = Counter()
        self.log: List[Dict[str, Any]] = []
        self.amended_docs: Dict[str, List[str]] = OrderedDict()

    def amending_documents(self) -> List[str]:
        def amends(title: str) -> bool:
            title = title.lower().strip()
            return title.startswith("sửa đổi") or ("sửa đổi" in title and "sửa đổi, bổ sung bởi" not in title)
        docs = [d for d in self.doc_order if d not in self.skip_targets
                and amends(str(self.documents[d].get("document_title", "")))]
        return sorted(docs, key=lambda d: _date_key(self.documents[d]))

    def run(self) -> List[Dict[str, Any]]:
        for amending in self.amending_documents():
            self.apply_document(amending)
        for target, sources in self.amended_docs.items():
            for source in sources:
                self.documents[source]["legal_status"] = CONSOLIDATED_STATUS
            doc = self.documents[target]
            labels = ", ".join(self.documents[s]["document_label"] for s in sources)
            if "sửa đổi, bổ sung bởi" not in doc["document_title"]:
                doc["document_title"] = f"{doc['document_title']} (sửa đổi, bổ sung bởi {labels})"
        out = []
        for doc_id in self.doc_order:
            for chunks in self.articles[doc_id].values():
                out.extend(chunks)
        return out

    def apply_document(self, amending: str) -> None:
        default_target = self.documents[amending].get("amends_document_id")
        for art_key, chunks in list(self.articles[amending].items()):
            title = chunks[0]["article_title"]
            title_rest = _strip_article_prefix(title)
            target = (_resolve_doc(chunks[0].get("chapter", ""), self.by_number)
                      or _resolve_doc(title_rest, self.by_number)
                      or default_target)
            if target in (None, amending) or target in self.skip_targets or target not in self.articles:
                continue
            title_is_instruction = bool(_INSTRUCTION.match(title_rest))
            ctx_article = _last(_ARTICLE_REF, title_rest) if title_is_instruction and not find_doc_numbers(title_rest) else None
            units = [c for c in chunks if c["clause_id"] != LEAD_IN_CLAUSE or title_is_instruction]
            phrase_units = [c for c in units if _PHRASE_OP.match(c["text"].strip())]
            phrase_units.sort(key=lambda c: -max((len(p) for p in _PHRASE_ONLY.findall(c["text"])), default=0))
            for chunk in [c for c in units if c not in phrase_units] + phrase_units:
                text = chunk["text"]
                ref = self.reference(amending, chunk)
                self.apply_unit(target, amending, ref, text, title_rest, ctx_article)

    def reference(self, amending: str, chunk: Dict[str, Any]) -> str:
        label = self.documents[amending]["document_label"]
        art = f"Điều {chunk['article_no']}"
        if chunk["clause_id"].startswith("Khoản"):
            return f"{chunk['clause_id'].lower()} {art} {label}"
        return f"{art} {label}"

    def apply_unit(self, target, amending, ref, text, title_rest, ctx_article) -> None:
        first_line = text.strip().split("\n", 1)[0]
        head = re.sub(r"^\d+[a-zđ]?\.\s*", "", first_line)
        unit_article = _last(_ARTICLE_REF, _cut_doc_tail(head)) or ctx_article
        lowered = head.lower()
        if not _INSTRUCTION.search(head) and not _INSTRUCTION.match(title_rest) and not text.strip().startswith("“"):
            return
        if re.match(r"(thay thế|thay)\s+(cụm từ|từ)", lowered) or re.match(r"(bãi bỏ|bỏ)\s+(cụm từ|từ)\s", lowered):
            self.replace_phrases(target, amending, ref, text)
            return
        if re.match(r"(thay thế|bổ sung)\s+(mẫu|phụ lục|các phụ lục)", lowered) or re.match(r"bãi bỏ\s+(mẫu|phụ lục)", lowered):
            self.counts["skipped_forms"] += 1
            return
        if lowered.startswith("bãi bỏ"):
            self.repeal(target, amending, ref, _cut_doc_tail(head), unit_article)
            return
        unit_clause = _last(_CLAUSE_REF, _cut_doc_tail(head)) or _last(_CLAUSE_REF, title_rest)
        for instr, payload in extract_ops(text, title_rest):
            if payload is None:
                self.skip(ref, "không có nội dung thay thế", instr)
                continue
            line = instr.split("\n")[-1]
            line_clean = _cut_doc_tail(line)
            article = _last(_ARTICLE_REF, line_clean) or unit_article
            adds_section = re.search(r"\bmục\s+\d", line_clean, re.IGNORECASE) and not _ARTICLE_REF.search(line_clean)
            if adds_section and not re.search(r"tên (chương|mục)", line, re.IGNORECASE):
                self.replace_articles(target, amending, ref, payload, None)
                continue
            if not article:
                self.skip(ref, "không xác định được Điều", instr)
                continue
            if re.search(r"tên (chương|mục)", line, re.IGNORECASE):
                self.counts["skipped_headings"] += 1
                continue
            if _ARTICLE_HEAD.match(payload.strip().split("\n")[0].strip()) or re.search(r"\bmục\s+\d", line, re.IGNORECASE):
                self.replace_articles(target, amending, ref, payload, article)
            elif _POINT_REF.search(line_clean) or (_POINT_HEAD.match(payload.strip()) and not _CLAUSE_HEAD.match(payload.strip())):
                clause = _last(_CLAUSE_REF, line_clean) or unit_clause
                if not clause:
                    self.skip(ref, "sửa điểm nhưng không rõ khoản", instr)
                    continue
                self.replace_points(target, amending, ref, payload, article, clause, line)
            elif "đoạn mở đầu" in line.lower():
                clause = _last(_CLAUSE_REF, line_clean)
                self.replace_lead_in(target, amending, ref, payload, article, clause)
            elif _CLAUSE_HEAD.match(payload.strip()):
                self.replace_clauses(target, amending, ref, payload, article)
            else:
                self.skip(ref, "không nhận ra dạng lệnh", instr)

    def skip(self, ref: str, reason: str, instr: str) -> None:
        self.counts["skipped_instructions"] += 1
        self.log.append({"ref": ref, "status": "skipped", "reason": reason, "instruction": instr[:200]})

    def mark(self, chunk: Dict[str, Any], amending: str, ref: str, kind: str, target: str, whole: bool = False) -> None:
        doc = self.documents[amending]
        effective = str(doc.get("effective_date") or "")
        when = f", có hiệu lực từ {_vn_date(effective)}" if len(effective) == 10 else ""
        clause = chunk["clause_id"]
        subject = "Điều này" if whole or not clause.startswith("Khoản") else f"{clause} Điều {chunk['article_no']}"
        note = f"{subject} đã được {kind} theo {ref}{when}; nội dung trích dẫn là nội dung sau sửa đổi."
        old = chunk.get("amendment") or {}
        if ref in old.get("amended_by", "").split("; "):
            return
        merged = {
            "amendment_type": "; ".join(filter(None, [old.get("amendment_type"), kind])),
            "amended_by": "; ".join(filter(None, [old.get("amended_by"), ref])),
            "amended_by_document_ids": sorted(set(old.get("amended_by_document_ids", [])) | {amending}),
            "effective_from": effective if len(effective) == 10 else old.get("effective_from", ""),
            "note": " ".join(filter(None, [old.get("note"), note])),
        }
        chunk["amendment"] = {k: v for k, v in merged.items() if v not in ("", None, [])}
        self.touch(target, amending)

    def touch(self, target: str, amending: str) -> None:
        self.amended_docs.setdefault(target, [])
        if amending not in self.amended_docs[target]:
            self.amended_docs[target].append(amending)

    def new_chunk(self, target: str, art_key: str, title: str, chapter: str, clause_id: str, text: str) -> Dict[str, Any]:
        cl_key = make_clause_key(clause_id)
        chunk = {
            "chunk_id": make_chunk_id(target, art_key, cl_key),
            "document_id": target,
            "chapter": chapter,
            "article_no": article_no_from_title(title),
            "article_key": art_key,
            "article_title": title,
            "clause_id": clause_id,
            "clause_key": cl_key,
            "position": 0,
            "text": text,
        }
        return corpus_store.compact_chunk(chunk)

    def insert_article(self, target: str, art_key: str, chunks: List[Dict[str, Any]], after: Optional[str]) -> None:
        arts = self.articles[target]
        items = list(arts.items())
        if art_key in arts:
            arts[art_key] = chunks
            return
        pos = len(items)
        if after and after in arts:
            pos = [k for k, _ in items].index(after) + 1
        else:
            for i, (k, _) in enumerate(items):
                if _num_key(k) > _num_key(art_key):
                    pos = i
                    break
        items.insert(pos, (art_key, chunks))
        arts.clear()
        arts.update(items)

    def replace_articles(self, target, amending, ref, payload, article) -> None:
        parsed = parse_articles(payload)
        if not parsed:
            self.skip(ref, "không tách được Điều trong nội dung", payload[:120])
            return
        section = re.match(r"\s*Mục\s+(\S+)\s*\n\s*([^\n]+)", payload)
        previous = None
        for no, title, clauses in parsed:
            old = self.articles[target].get(no)
            chapter = (old or [{}])[0].get("chapter") or self._chapter_near(target, previous or article, no)
            if section and not old:
                chapter = f"{chapter.split(' - Mục')[0]} - Mục {section.group(1)}. {section.group(2).strip()}"
            kind = "sửa đổi, bổ sung" if old else "bổ sung"
            chunks = []
            for clause_id, text in clauses:
                c = self.new_chunk(target, no, title, chapter, clause_id, text)
                self.mark(c, amending, ref, kind, target, whole=True)
                chunks.append(c)
            self.insert_article(target, no, chunks, previous or (article if not old and article != no else None))
            previous = no
            self.counts["articles_replaced" if old else "articles_added"] += 1
            self.log.append({"ref": ref, "status": "applied", "op": kind, "target": f"{target} Điều {no}"})

    def _chapter_near(self, target: str, art_key: Optional[str], new_key: str) -> str:
        arts = self.articles[target]
        if art_key and art_key in arts:
            return arts[art_key][0].get("chapter", "")
        lower = [k for k in arts if _num_key(k) < _num_key(new_key)]
        key = lower[-1] if lower else next(iter(arts), None)
        return arts[key][0].get("chapter", "") if key else ""

    def _article(self, target, article, ref) -> Optional[List[Dict[str, Any]]]:
        chunks = self.articles[target].get(article)
        if not chunks:
            self.skip(ref, f"{target} không có Điều {article}", "")
        return chunks

    def replace_clauses(self, target, amending, ref, payload, article) -> None:
        chunks = self._article(target, article, ref)
        if chunks is None:
            return
        for label, text in split_numbered(payload, _CLAUSE_HEAD, _num_key):
            if not label:
                if text:
                    self.skip(ref, "nội dung khoản có phần thừa trước số khoản", text[:120])
                continue
            clause_id = f"Khoản {label}"
            existing = [c for c in chunks if c["clause_id"] == clause_id]
            if existing:
                existing[0]["text"] = text
                for extra in existing[1:]:
                    chunks.remove(extra)
                self.mark(existing[0], amending, ref, "sửa đổi, bổ sung", target)
                self.counts["clauses_replaced"] += 1
            else:
                c = self.new_chunk(target, article, chunks[0]["article_title"], chunks[0].get("chapter", ""), clause_id, text)
                self.mark(c, amending, ref, "bổ sung", target)
                pos = len(chunks)
                for i, other in enumerate(chunks):
                    num = other["clause_id"].replace("Khoản ", "")
                    if other["clause_id"] != LEAD_IN_CLAUSE and _num_key(num) > _num_key(label):
                        pos = i
                        break
                chunks.insert(pos, c)
                self.counts["clauses_added"] += 1
            self.log.append({"ref": ref, "status": "applied", "op": "khoản", "target": f"{target} Điều {article} khoản {label}"})

    def replace_points(self, target, amending, ref, payload, article, clause, line) -> None:
        chunks = self._article(target, article, ref)
        if chunks is None:
            return
        found = [c for c in chunks if c["clause_id"] == f"Khoản {clause}"]
        if not found:
            self.skip(ref, f"{target} Điều {article} không có khoản {clause}", line)
            return
        chunk = found[0]
        parts = split_numbered(chunk["text"], _POINT_HEAD, _point_key)
        new_points = [(label, text) for label, text in split_numbered(payload, _POINT_HEAD, _point_key) if label]
        if not new_points:
            self.skip(ref, "không tách được điểm trong nội dung", payload[:120])
            return
        labels = [label for label, _ in parts]
        for label, text in new_points:
            if label in labels:
                parts[labels.index(label)] = (label, text)
                self.counts["points_replaced"] += 1
            else:
                pos = len(parts)
                for i, (other, _) in enumerate(parts):
                    if other and _point_key(other) > _point_key(label):
                        pos = i
                        break
                parts.insert(pos, (label, text))
                labels.insert(pos, label)
                self.counts["points_added"] += 1
            self.log.append({"ref": ref, "status": "applied", "op": "điểm", "target": f"{target} Điều {article} khoản {clause} điểm {label}"})
        chunk["text"] = "\n".join(text for _, text in parts if text)
        self.mark(chunk, amending, ref, "sửa đổi, bổ sung", target)

    def replace_lead_in(self, target, amending, ref, payload, article, clause) -> None:
        chunks = self._article(target, article, ref)
        if chunks is None:
            return
        if clause:
            found = [c for c in chunks if c["clause_id"] == f"Khoản {clause}"]
            if not found:
                self.skip(ref, f"không có khoản {clause}", "")
                return
            parts = split_numbered(found[0]["text"], _POINT_HEAD, _point_key)
            body = [t for label, t in parts if label]
            found[0]["text"] = "\n".join([payload] + body)
            self.mark(found[0], amending, ref, "sửa đổi, bổ sung", target)
        else:
            lead = [c for c in chunks if c["clause_id"] == LEAD_IN_CLAUSE]
            if lead:
                lead[0]["text"] = payload
                self.mark(lead[0], amending, ref, "sửa đổi, bổ sung", target)
            else:
                c = self.new_chunk(target, article, chunks[0]["article_title"], chunks[0].get("chapter", ""), LEAD_IN_CLAUSE, payload)
                self.mark(c, amending, ref, "sửa đổi, bổ sung", target)
                chunks.insert(0, c)
        self.counts["lead_ins_replaced"] += 1
        self.log.append({"ref": ref, "status": "applied", "op": "đoạn mở đầu", "target": f"{target} Điều {article}"})

    def repeal(self, target, amending, ref, head, unit_article) -> None:
        articles = _ARTICLE_REF.findall(head)
        clauses = _CLAUSE_REF.findall(head)
        points = _POINT_REF.findall(head)
        if points:
            self.skip(ref, "bãi bỏ điểm chưa hỗ trợ", head)
            return
        if clauses:
            article = (articles[-1] if articles else unit_article)
            chunks = self._article(target, article.lower() if article else None, ref) if article else None
            if not chunks:
                return
            for label in clauses:
                for c in chunks:
                    if c["clause_id"] == f"Khoản {label.lower()}":
                        c["text"] = f"{label}. Khoản này đã bị bãi bỏ theo {ref}."
                        self.mark(c, amending, ref, "bãi bỏ", target)
                        self.counts["clauses_repealed"] += 1
                        self.log.append({"ref": ref, "status": "applied", "op": "bãi bỏ khoản", "target": f"{target} Điều {article} khoản {label}"})
            return
        for article in articles:
            article = article.lower()
            old = self.articles[target].get(article)
            if not old:
                self.skip(ref, f"{target} không có Điều {article}", head)
                continue
            c = self.new_chunk(target, article, old[0]["article_title"], old[0].get("chapter", ""), LEAD_IN_CLAUSE,
                               f"{old[0]['article_title']} đã bị bãi bỏ theo {ref}.")
            self.mark(c, amending, ref, "bãi bỏ", target, whole=True)
            self.articles[target][article] = [c]
            self.counts["articles_repealed"] += 1
            self.log.append({"ref": ref, "status": "applied", "op": "bãi bỏ Điều", "target": f"{target} Điều {article}"})

    def replace_phrases(self, target, amending, ref, text) -> None:
        body = re.sub(r"^\d+[a-zđ]?[.)]\s*", "", text.strip())
        removing = bool(re.match(r"(bãi bỏ|bỏ)\s", body, re.IGNORECASE))
        for segment in _PHRASE_SEGMENT.split(body):
            pairs = _PHRASE_PAIR.findall(segment)
            if not pairs:
                if not removing:
                    self.skip(ref, "không tách được cụm từ", segment)
                    continue
                pairs = [(p, "") for p in _PHRASE_ONLY.findall(segment.split(" tại ", 1)[0])]
            where = _cut_doc_tail(segment.rsplit("”", 1)[-1])
            articles = {a.lower() for a in _ARTICLE_REF.findall(where)}
            if not articles and re.search(r"(phụ lục|mẫu số)", where, re.IGNORECASE):
                self.counts["skipped_forms"] += 1
                continue
            if not articles and re.search(r"nghị định|thông tư", segment.rsplit("”", 1)[-1], re.IGNORECASE):
                self.counts["skipped_other_documents"] += 1
                continue
            scope = [k for k in self.articles[target] if not articles or k in articles]
            changed = 0
            for art_key in scope:
                for c in self.articles[target][art_key]:
                    new = c["text"]
                    for old_phrase, new_phrase in pairs:
                        new = new.replace(old_phrase, new_phrase)
                    new = re.sub(r" +([,.;:)])", r"\1", re.sub(r"[ ]{2,}", " ", new))
                    if new != c["text"]:
                        c["text"] = new
                        self.touch(target, amending)
                        changed += 1
            self.counts["phrase_replacements"] += changed
            self.log.append({"ref": ref, "status": "applied" if changed else "no_match", "op": "cụm từ",
                             "target": f"{target} ({len(scope)} Điều)", "changed_chunks": changed,
                             "phrase": pairs[0][0][:80]})


def _cut_doc_tail(text: str) -> str:
    """Bỏ phần "... Nghị định số 102/2020/NĐ-CP ngày ..." để số Điều của văn bản khác không lẫn vào."""
    m = re.search(r"\b(Nghị định|Thông tư|Luật)\s+(số\s+)?\d+/\d{4}", text or "")
    return text[:m.start()] if m else (text or "")


def _last(pattern: "re.Pattern[str]", text: str) -> Optional[str]:
    found = [x for x in pattern.findall(text or "")]
    found = [x for x in found if x.lower() != "này"]
    return found[-1].lower() if found else None


def _vn_date(iso: str) -> str:
    y, m, d = iso.split("-")
    return f"{d}/{m}/{y}"


def consolidate(chunks: List[Dict[str, Any]], documents: Dict[str, Dict[str, Any]], skip_targets: Tuple[str, ...],
                counts: Counter) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    worker = Consolidator(chunks, documents, skip_targets)
    out = worker.run()
    counts.update({f"consolidation_{k}": v for k, v in worker.counts.items()})
    report = {
        "amended_documents": {k: v for k, v in worker.amended_docs.items()},
        "counts": dict(worker.counts),
        "log": worker.log,
    }
    return out, report
