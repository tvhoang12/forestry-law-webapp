#!/usr/bin/env python3
"""Dựng kho RAG một file ai-engine/corpus/rag_corpus.json (lược đồ rag_corpus_v3, xem src/services/corpus_store.py) từ dữ liệu nguồn trong data_RAG_new.zip (--input-zip, mặc định) hoặc thư mục đã giải nén (--input-dir, thư mục chứa processed/ và raw_crawled/)."""

import argparse
import hashlib
import json
import re
import statistics
import sys
import zipfile
from collections import Counter, OrderedDict
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any, Dict, Iterable, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = Path(__file__).resolve().parent
for _path in (str(BASE_DIR), str(SCRIPTS_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

import legal_parser  # noqa: E402
from consolidate_amendments import consolidate  # noqa: E402
from normalize_rag_data import normalize_value as apply_known_text_fixes  # noqa: E402
from src.services import corpus_store  # noqa: E402
from src.services.legal_text import (  # noqa: E402
    CONSOLIDATED_STATUS,
    CORPUS_SCHEMA,
    LEAD_IN_CLAUSE,
    article_key as make_article_key,
    article_no_from_title,
    clause_key as make_clause_key,
    doc_number_key,
    document_label as make_document_label,
    embedded_article_source,
    extract_vbhn_footnotes,
    find_doc_numbers,
    full_doc_number,
    make_chunk_id,
    normalize_legal_text,
)

DEFAULT_ZIP = BASE_DIR / "data_RAG_new.zip"
DEFAULT_AMENDMENTS = SCRIPTS_DIR / "luatlamnghiep_2026.json"
DEFAULT_EXAMPLES = SCRIPTS_DIR / "article_examples.json"
EXAMPLES_SCHEMA = "article_examples_v1"
DEFAULT_OUTPUT = corpus_store.DEFAULT_CORPUS_PATH

MAIN_FILE = "processed/all_documents_5w1h.json"
PER_DOCUMENT_SUFFIX = "_5w1h.json"
RAW_INDEX = "raw_crawled/documents_index.json"
CONSOLIDATED_LAW_ID = "luat_16_2017_qh14"
PARTIAL_COVERAGE_RATIO = 0.9
SAMPLE_EXAMPLES = 3

REQUIRED_META = ("document_id", "document_type", "document_number", "document_title")
DEFAULT_STATUS = SCRIPTS_DIR / "corpus_status.json"
STATUS_SCHEMA = "corpus_status_v1"
NOT_YET_IN_FORCE = "not_yet_in_force"
EXPIRED = "expired"
REFERENCE = "reference"
YEARLESS_TYPES = ("Quyết định", "Văn bản hợp nhất", "Văn bản quốc tế")

_RAW_ARTICLE_HEADING = re.compile(r"^\s*(?:#{1,6}\s*)?(?:\*\*\s*)?Điều\s+(\d+[a-zđ]?)\s*[.:]", re.IGNORECASE)


class CorpusBuildError(RuntimeError):
    pass


class ZipSource:
    """Đọc trong zip; mọi đường dẫn tương đối so với thư mục 'data/' trong zip."""

    def __init__(self, path: Path):
        if not path.is_file():
            raise CorpusBuildError(f"Không tìm thấy file zip dữ liệu: {path}")
        self.path = path
        self._zip = zipfile.ZipFile(path)
        self._names = {n[len("data/"):]: n for n in self._zip.namelist() if n.startswith("data/") and not n.endswith("/")}

    def describe(self) -> str:
        return f"zip:{self.path.name}"

    def exists(self, rel: str) -> bool:
        return rel in self._names

    def read_bytes(self, rel: str) -> bytes:
        if rel not in self._names:
            raise CorpusBuildError(f"Thiếu '{rel}' trong {self.path}")
        return self._zip.read(self._names[rel])

    def list(self, prefix: str) -> List[str]:
        return sorted(n for n in self._names if n.startswith(prefix))


class DirSource:
    """Đọc trong thư mục dữ liệu (thư mục chứa processed/ và raw_crawled/)."""

    def __init__(self, root: Path):
        if not (root / MAIN_FILE).is_file():
            raise CorpusBuildError(f"Không tìm thấy {root / MAIN_FILE}. Chạy bước extract trước.")
        self.root = root

    def describe(self) -> str:
        return f"dir:{self.root.name}"

    def exists(self, rel: str) -> bool:
        return (self.root / rel).is_file()

    def read_bytes(self, rel: str) -> bytes:
        path = self.root / rel
        if not path.is_file():
            raise CorpusBuildError(f"Thiếu file {path}")
        return path.read_bytes()

    def list(self, prefix: str) -> List[str]:
        return sorted(
            p.relative_to(self.root).as_posix()
            for p in self.root.rglob("*")
            if p.is_file() and p.relative_to(self.root).as_posix().startswith(prefix)
        )


def _read_json(source, rel: str) -> Any:
    try:
        return json.loads(source.read_bytes(rel).decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise CorpusBuildError(f"'{rel}' không phải JSON UTF-8 hợp lệ: {exc}") from exc


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _record_key(record: Dict[str, Any]) -> Tuple[str, str, str, str]:
    meta = record.get("document_metadata") or {}
    return (
        str(meta.get("document_id") or ""),
        str(record.get("article") or ""),
        str(record.get("clause_id") or ""),
        str(record.get("original_text") or ""),
    )


def load_source_records(source, counts: Counter, inputs: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Bản ghi của file tổng, thêm bản ghi chỉ có trong file theo văn bản (đứng sau bản ghi cùng văn bản)."""
    raw = source.read_bytes(MAIN_FILE)
    inputs["main_file"] = {"path": MAIN_FILE, "sha256": _sha256(raw)}
    records = json.loads(raw.decode("utf-8"))
    if not isinstance(records, list):
        raise CorpusBuildError(f"{MAIN_FILE} phải là mảng JSON các bản ghi.")
    counts["processed_main_records"] = len(records)

    known = {_record_key(r) for r in records}
    per_doc_files = [
        rel for rel in source.list("processed/")
        if rel.endswith(PER_DOCUMENT_SUFFIX) and rel != MAIN_FILE and rel.count("/") == 1
    ]
    inputs["per_document_files"] = len(per_doc_files)
    added_by_doc: Dict[str, List[Dict[str, Any]]] = OrderedDict()
    for rel in per_doc_files:
        data = _read_json(source, rel)
        if not isinstance(data, list):
            raise CorpusBuildError(f"{rel} phải là mảng JSON các bản ghi.")
        for record in data:
            key = _record_key(record)
            if key in known:
                continue
            known.add(key)
            added_by_doc.setdefault(key[0], []).append(record)
            counts["processed_per_document_added"] += 1

    if not added_by_doc:
        return records
    merged: List[Dict[str, Any]] = []
    for idx, record in enumerate(records):
        merged.append(record)
        doc_id = _record_key(record)[0]
        is_last_of_doc = idx + 1 == len(records) or _record_key(records[idx + 1])[0] != doc_id
        if is_last_of_doc and doc_id in added_by_doc:
            merged.extend(added_by_doc.pop(doc_id))
    for extra in added_by_doc.values():
        merged.extend(extra)
    return merged


def _group_by_document(records: Iterable[Dict[str, Any]]) -> "OrderedDict[str, List[Dict[str, Any]]]":
    groups: "OrderedDict[str, List[Dict[str, Any]]]" = OrderedDict()
    for record in records:
        groups.setdefault(_record_key(record)[0], []).append(record)
    return groups


def load_raw_index(source) -> Dict[str, str]:
    """document_id -> đường dẫn bản thô (tương đối so với thư mục dữ liệu), theo raw_crawled/documents_index.json."""
    index: Dict[str, str] = {}
    if source.exists(RAW_INDEX):
        for item in _read_json(source, RAW_INDEX).get("documents", []):
            md_path = str(item.get("md_path") or "")
            if item.get("id") and md_path.startswith("data/"):
                index[item["id"]] = md_path[len("data/"):]
    return index


def _raw_file_for(source, doc_id: str, raw_index: Dict[str, str], suffixes=(".md",)) -> Optional[str]:
    rel = raw_index.get(doc_id)
    if rel and source.exists(rel) and rel.endswith(suffixes):
        return rel
    candidates = [
        p for p in source.list("raw_crawled/")
        if PurePosixPath(p).name.startswith(doc_id) and p.endswith(suffixes)
    ]
    return candidates[0] if len(candidates) == 1 else None


def parse_raw_document(
    source,
    doc_id: str,
    meta: Dict[str, Any],
    raw_index: Dict[str, str],
    errors: List[str],
    inputs: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Tách bản thô của một văn bản thành bản ghi (cùng dạng bản ghi processed) và dòng báo cáo."""
    row: Dict[str, Any] = {"document_id": doc_id}
    rel = _raw_file_for(source, doc_id, raw_index)
    if not rel:
        errors.append(f"Văn bản {doc_id}: không có bản thô Markdown trong raw_crawled/.")
        return [], row
    raw = source.read_bytes(rel)
    inputs.setdefault("raw_files", {})[rel] = _sha256(raw)
    row["raw_file"] = rel
    try:
        parsed = legal_parser.parse_document(raw.decode("utf-8"))
    except legal_parser.LegalParseError as exc:
        errors.append(f"Văn bản {doc_id} ({rel}): {exc}")
        return [], row
    front_id = str(parsed.meta.get("document_id") or "")
    front_number = str(parsed.meta.get("document_number") or "")
    if front_id and front_id != doc_id:
        errors.append(f"Văn bản {doc_id}: bản thô {rel} ghi document_id '{front_id}'.")
    if front_number and doc_number_key(front_number) != doc_number_key(str(meta.get("document_number") or "")):
        errors.append(f"Văn bản {doc_id}: số hiệu bản thô '{front_number}' khác '{meta.get('document_number')}'.")
    records = [
        {
            "document_metadata": meta,
            "chapter": article.chapter,
            "article": article.title,
            "clause_id": clause.clause_id,
            "original_text": clause.text,
        }
        for article in parsed.articles
        for clause in article.clauses
    ]
    row.update({
        "hard_wrapped": parsed.hard_wrapped,
        "articles": len(parsed.articles),
        "last_article": parsed.articles[-1].number,
        "clauses": len(records),
        "tail_cut_at": parsed.tail_marker,
        "tail_paragraphs_cut": parsed.tail_paragraphs,
    })
    if parsed.warnings:
        row["warnings"] = parsed.warnings
    return records, row


def load_status(path: Path) -> Dict[str, Any]:
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("schema") != STATUS_SCHEMA:
        raise CorpusBuildError(f"{path.name}: schema phải là '{STATUS_SCHEMA}'.")
    return data


def _number_kind(number: str) -> Tuple[str, str]:
    """('Luật', 'luat') / ('Nghị định', 'nd') / ('Thông tư', 'tt') / ('Quyết định', 'qd') theo ký hiệu số hiệu."""
    suffix = number.split("/")[-1].upper()
    if suffix.startswith("QH"):
        return "Luật", "luat"
    if suffix.startswith("NĐ"):
        return "Nghị định", "nd"
    if suffix.startswith("TT"):
        return "Thông tư", "tt"
    if suffix.startswith("QĐ"):
        return "Quyết định", "qd"
    if suffix.startswith("NQ"):
        return "Nghị quyết", "nq"
    if suffix.startswith("VBHN"):
        return "Văn bản hợp nhất", "vbhn"
    raise CorpusBuildError(f"Không xác định được loại văn bản của số hiệu '{number}'.")


_AUTHORITY_BY_SUFFIX = (
    ("QH", "Quốc hội"), ("NĐ-CP", "Chính phủ"), ("QĐ-TTG", "Thủ tướng Chính phủ"),
    ("TT-BNNMT", "Bộ Nông nghiệp và Môi trường"), ("TT-BNNPTNT", "Bộ Nông nghiệp và Phát triển nông thôn"),
    ("TT-BTNMT", "Bộ Tài nguyên và Môi trường"), ("TT-BCT", "Bộ Công Thương"),
)


def authority_from_number(number: str) -> str:
    suffix = number.split("/")[-1].upper()
    return next((name for key, name in _AUTHORITY_BY_SUFFIX if suffix.startswith(key)), "")


def issued_date_in_text(number: str, text: str) -> str:
    num, year = number.split("/")[:2]
    head = rf"0*{int(num)}/{year}/[^\s,;]+\s+ngày\s+"
    m = re.search(head + r"(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})", text) or \
        re.search(head + r"(\d{1,2})/(\d{1,2})/(\d{4})", text)
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else ""


def base_document_id(number: str) -> str:
    """'156/2018/NĐ-CP' -> 'nd_156_2018_nd_cp', cùng quy ước với document_id trong kho."""
    _, prefix = _number_kind(number)
    slug = number.lower().replace("đ", "d")
    return prefix + "_" + "_".join(p for p in re.split(r"[^a-z0-9]+", slug) if p)


def _iso_to_vn(value: str) -> str:
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", value or "")
    return f"{m.group(3)}/{m.group(2)}/{m.group(1)}" if m else value


def plan_official_documents(
    source,
    status: Dict[str, Any],
    processed_meta: Dict[str, Dict[str, Any]],
    warnings: List[str],
    inputs: Dict[str, Any],
) -> "OrderedDict[str, Dict[str, Any]]":
    """document_id trong kho -> {meta, raw_file, official_id}: văn bản thu thập từ nguồn chính thức (đã duyệt).
    Văn bản hợp nhất mang số hiệu và document_id của văn bản gốc, nên thay bản gốc cùng id đang có trong kho."""
    rel_index = status.get("official_index")
    plan: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
    if not rel_index or not source.exists(rel_index):
        return plan
    inputs["official_index"] = {"path": rel_index, "sha256": _sha256(source.read_bytes(rel_index))}
    skipped = status.get("official_skip") or {}
    standalone = set(status.get("official_standalone") or [])
    for item in _read_json(source, rel_index).get("documents", []):
        official_id = str(item.get("id") or "")
        if item.get("crawl_status") != "success" or official_id in skipped:
            continue
        rel = str(item.get("md_path") or "")
        rel = rel[len("data/"):] if rel.startswith("data/") else rel
        raw_text = source.read_bytes(rel).decode("utf-8")
        front = legal_parser.parse_document(raw_text).meta
        title = " ".join(str(front.get("document_title") or item.get("title") or "").split())
        if item.get("type") == "vbhn" and not item.get("standalone") and official_id not in standalone:
            number = str(item.get("consolidates") or "")
            doc_type, _ = _number_kind(number)
            doc_id = base_document_id(number)
            note = f"văn bản hợp nhất số {item['number']} ngày {_iso_to_vn(str(front.get('issued_date') or ''))}"
            base = processed_meta.get(doc_id, {})
            title = re.sub(r"\s*\(.*\)\s*$", "", title)
            meta = {
                "document_id": doc_id,
                "document_type": doc_type,
                "document_number": number,
                "document_title": f"{title} ({note})",
                "issuing_authority": base.get("issuing_authority") or authority_from_number(number),
                "issued_date": base.get("issued_date") or issued_date_in_text(number, raw_text),
                "effective_date": base.get("effective_date") or "",
                "legal_status": "in_force",
            }
        else:
            number = str(item.get("number") or "")
            doc_id = official_id
            meta = {
                "document_id": doc_id,
                "document_type": str(item.get("document_type") or "") or _number_kind(number)[0],
                "document_number": number,
                "document_title": title,
                "issuing_authority": str(front.get("issuing_authority") or item.get("issuing_authority") or ""),
                "issued_date": str(front.get("issued_date") or item.get("issued_date") or ""),
                "effective_date": str(front.get("effective_date") or item.get("effective_date") or ""),
                "legal_status": "in_force",
            }
            m = re.match(r"^sửa đổi, bổ sung một số điều của (?:nghị định|thông tư|luật|quyết định) số (\d{1,4}/\d{4}/[^\s,;]+)",
                         title, re.IGNORECASE)
            if m:
                meta["target_amended_doc"] = m.group(1)
            if front.get("province"):
                meta["province"] = str(front["province"])
        meta["source_file"] = rel
        if doc_id in plan:
            warnings.append(f"Văn bản chính thức {official_id} trùng document_id {doc_id} với {plan[doc_id]['official_id']}; bỏ qua.")
            continue
        plan[doc_id] = {"meta": meta, "raw_file": rel, "official_id": official_id}
    return plan


_FOOTNOTE_REF = re.compile(r"\s?\[(\d{1,3})\]")
_NOTES_HEADING = re.compile(r"^##\s+CHÚ THÍCH CỦA VĂN BẢN(?: HỢP NHẤT)?\s*$", re.MULTILINE)
FOOTNOTE_MAX_CHARS = 600


def parse_official_document(
    source, doc_id: str, plan_item: Dict[str, Any], errors: List[str], inputs: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Như parse_raw_document cho bản .md của crawl_official_documents.py: bỏ dấu chú thích [n] khỏi nội dung
    và gắn lời chú thích (của văn bản hợp nhất) vào bản ghi của Khoản có dấu đó."""
    rel = plan_item["raw_file"]
    raw = source.read_bytes(rel)
    inputs.setdefault("raw_files", {})[rel] = _sha256(raw)
    row: Dict[str, Any] = {"document_id": doc_id, "raw_file": rel, "official_id": plan_item["official_id"]}
    text = raw.decode("utf-8")
    notes: Dict[str, str] = {}
    m = _NOTES_HEADING.search(text)
    if m:
        for line in text[m.end():].splitlines():
            nm = re.match(r"^\[(\d{1,3})\]\s+(.*)$", line.strip())
            if nm:
                body = nm.group(2).strip()
                notes[nm.group(1)] = body if len(body) <= FOOTNOTE_MAX_CHARS else body[:FOOTNOTE_MAX_CHARS - 1] + "…"
    try:
        parsed = legal_parser.parse_document(text)
    except legal_parser.LegalParseError as exc:
        errors.append(f"Văn bản {doc_id} ({rel}): {exc}")
        return [], row
    records = []
    for article in parsed.articles:
        title_refs = _FOOTNOTE_REF.findall(article.title)
        title = _FOOTNOTE_REF.sub("", article.title).strip()
        for i, clause in enumerate(article.clauses):
            refs = (title_refs if i == 0 else []) + _FOOTNOTE_REF.findall(clause.text)
            record = {
                "document_metadata": plan_item["meta"],
                "chapter": _FOOTNOTE_REF.sub("", article.chapter or "").strip(),
                "article": title,
                "clause_id": clause.clause_id,
                "original_text": _FOOTNOTE_REF.sub("", clause.text).strip(),
            }
            footnotes = [notes[r] for r in dict.fromkeys(refs) if r in notes]
            if footnotes:
                record["vbhn_footnotes"] = footnotes
            records.append(record)
    row.update({"articles": len(parsed.articles), "last_article": parsed.articles[-1].number, "clauses": len(records)})
    if parsed.warnings:
        row["warnings"] = parsed.warnings
    return records, row


RELATED_SKIP_PREFIX = "không tách được Điều"
RELATED_KIND = "lien_quan"
RELATED_ARTICLE_TITLE = "Nội dung văn bản (không chia Điều)"


def _related_parts(body: str, limit: int) -> List[str]:
    parts: List[str] = []
    buf = ""
    for para in (p.strip() for p in re.split(r"\n\s*\n|\n(?=[-+*•]|\d+[.)] |[a-zđ]\) )", body)):
        if not para:
            continue
        while len(para) > limit:
            cut = para.rfind(". ", 0, limit)
            cut = cut + 1 if cut > limit // 3 else limit
            if buf:
                parts.append(buf)
                buf = ""
            parts.append(para[:cut].strip())
            para = para[cut:].strip()
        if buf and len(buf) + len(para) + 1 > limit:
            parts.append(buf)
            buf = ""
        buf = f"{buf}\n{para}" if buf else para
    if buf:
        parts.append(buf)
    return [p for p in parts if len(p) >= 20]


def add_related_documents(source, status: Dict[str, Any], documents: Dict[str, Dict[str, Any]],
                          chunks: List[Dict[str, Any]], counts: Counter, inputs: Dict[str, Any], warnings: List[str]) -> None:
    """Văn bản liên quan không chia Điều (công văn, kế hoạch...): lưu thành đoạn 'phi điều' (content_kind lien_quan), Điều 0, khoản PD.pN."""
    rel_index = status.get("official_index")
    wanted = {k for k, v in (status.get("official_skip") or {}).items() if str(v).startswith(RELATED_SKIP_PREFIX)}
    if not rel_index or not wanted or not source.exists(rel_index):
        return
    limit = legal_parser.TARGET_PART_CHARS
    for item in _read_json(source, rel_index).get("documents", []):
        doc_id = str(item.get("id") or "")
        if doc_id not in wanted or item.get("crawl_status") != "success" or doc_id in documents:
            continue
        rel = str(item.get("md_path") or "")
        rel = rel[len("data/"):] if rel.startswith("data/") else rel
        raw = source.read_bytes(rel)
        inputs.setdefault("raw_files", {})[rel] = _sha256(raw)
        text = raw.decode("utf-8")
        text = text.split("## TOÀN VĂN NỘI DUNG", 1)[-1] if "## TOÀN VĂN NỘI DUNG" in text else text.split("---", 2)[-1]
        text = _NOTES_HEADING.split(text)[0]
        parts = _related_parts(normalize_legal_text(text), limit)
        if not parts:
            warnings.append(f"Văn bản liên quan {doc_id}: không có nội dung.")
            continue
        number = str(item.get("number") or "").replace("Ð", "Đ")
        if any(d.get("document_number") == number for d in documents.values()):
            continue
        doc_type = {"luat": "Luật", "nghi_dinh": "Nghị định", "thong_tu": "Thông tư", "quyet_dinh": "Quyết định",
                    "nghi_quyet": "Nghị quyết", "vbhn": "Văn bản hợp nhất"}.get(str(item.get("type")), "Văn bản")
        title = " ".join(str(item.get("title") or number).split())
        validity = str(item.get("validity_on_source") or "")
        doc = {
            "document_id": doc_id, "document_type": doc_type, "document_number": number,
            "document_title": title, "document_label": make_document_label(doc_type, number, title),
            "issuing_authority": str(item.get("issuing_authority") or ""), "issued_date": str(item.get("issued_date") or ""),
            "effective_date": str(item.get("effective_date") or ""),
            "legal_status": EXPIRED if validity.startswith(("Hết hiệu lực toàn bộ", "Ngưng hiệu lực")) else "in_force",
            "source": "raw_markdown", "raw_file": rel, "source_file": rel, "content_kind": RELATED_KIND,
        }
        if item.get("province"):
            doc["province"] = str(item["province"])
        documents[doc_id] = doc
        for i, part in enumerate(parts, 1):
            chunks.append({
                "chunk_id": make_chunk_id(doc_id, "0", f"PD.p{i}"), "document_id": doc_id, "chapter": "",
                "article_no": "0", "article_key": "0", "article_title": RELATED_ARTICLE_TITLE,
                "clause_id": f"Đoạn {i}", "clause_key": f"PD.p{i}", "position": i - 1, "text": part,
            })
        counts["related_documents"] += 1
        counts["related_chunks"] += len(parts)


def apply_status(documents: Dict[str, Dict[str, Any]], status: Dict[str, Any], warnings: List[str]) -> None:
    """Văn bản chưa có hiệu lực và văn bản sắp hết hiệu lực: ghi vào nhãn trích dẫn để LLM thấy trong ngữ cảnh."""
    as_of = str(status.get("as_of") or "")
    notes = dict(status.get("label_notes") or {})
    for key, value in (("expired", EXPIRED), ("reference", REFERENCE)):
        for doc_id, note in (status.get(key) or {}).items():
            if doc_id in documents:
                documents[doc_id]["legal_status"] = value
            notes[doc_id] = note
    for doc_id, doc in documents.items():
        effective = str(doc.get("effective_date") or "")
        if as_of and re.match(r"^\d{4}-\d{2}-\d{2}$", effective) and effective > as_of:
            doc["legal_status"] = NOT_YET_IN_FORCE
            notes.setdefault(doc_id, f"chưa có hiệu lực, áp dụng từ {_iso_to_vn(effective)}")
    for doc_id, note in notes.items():
        if doc_id not in documents:
            warnings.append(f"corpus_status: ghi chú cho văn bản {doc_id} không có trong kho.")
            continue
        documents[doc_id]["document_label"] = f"{documents[doc_id]['document_label']} ({note})"


def _sample_norm(text: Optional[str]) -> str:
    value = normalize_legal_text(apply_known_text_fixes(text or ""))
    value = re.sub(r"^\d{1,3}\.\s*", "", value.strip())
    return re.sub(r"\s+", " ", value).strip()


def sample_check(samples: List[Dict[str, Any]], raw_records: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Đối chiếu bản ghi mẫu của processed với kết quả tách: 'exact' cùng Điều, Khoản và câu chữ; 'contained' câu chữ nằm trong Điều cùng số; 'missing' không tìm thấy (ghi ví dụ để người đọc xem bên nào sai)."""
    clauses: Dict[Tuple[str, str], str] = {}
    articles: Dict[str, List[str]] = {}
    for record in raw_records:
        number = article_no_from_title(record["article"])
        text = _sample_norm(record["original_text"])
        clauses[(number, record["clause_id"])] = text
        articles.setdefault(number, []).append(text)
    full = {k: " ".join(v) for k, v in articles.items()}
    result: Dict[str, Any] = {"exact": 0, "contained": 0, "missing": 0, "missing_examples": []}
    for record in samples:
        try:
            number = article_no_from_title(normalize_legal_text(record.get("article")))
        except ValueError:
            number = ""
        text = _sample_norm(record.get("original_text"))
        if clauses.get((number, str(record.get("clause_id") or ""))) == text:
            result["exact"] += 1
        elif text and text in full.get(number, ""):
            result["contained"] += 1
        else:
            result["missing"] += 1
            if len(result["missing_examples"]) < SAMPLE_EXAMPLES:
                result["missing_examples"].append(
                    f"{str(record.get('article') or '')[:60]} | {record.get('clause_id')} | {text[:120]}"
                )
    if not result["missing_examples"]:
        del result["missing_examples"]
    return result


def build_documents(records: List[Dict[str, Any]], errors: List[str], warnings: List[str], stats: Counter) -> "OrderedDict[str, Dict[str, Any]]":
    documents: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
    for i, record in enumerate(records):
        meta = record.get("document_metadata")
        if not isinstance(meta, dict):
            errors.append(f"Bản ghi #{i}: thiếu document_metadata.")
            continue
        missing = [k for k in REQUIRED_META if not str(meta.get(k) or "").strip()]
        if missing:
            errors.append(f"Bản ghi #{i}: document_metadata thiếu {missing}.")
            continue
        doc_id = meta["document_id"].strip()
        doc = {
            "document_id": doc_id,
            "document_type": normalize_legal_text(meta["document_type"], stats),
            "document_number": normalize_legal_text(meta["document_number"], stats),
            "document_title": normalize_legal_text(meta["document_title"], stats),
            "issuing_authority": normalize_legal_text(meta.get("issuing_authority"), stats),
            "issued_date": str(meta.get("issued_date") or "").strip(),
            "effective_date": str(meta.get("effective_date") or "").strip(),
            "legal_status": str(meta.get("legal_status") or "").strip(),
            "source_file": str(meta.get("source_file") or "").strip(),
        }
        target = str(meta.get("target_amended_doc") or "").strip()
        if target:
            doc["amends_document_number"] = target
        doc["document_label"] = make_document_label(doc["document_type"], doc["document_number"], doc["document_title"])
        if meta.get("province"):
            doc["province"] = normalize_legal_text(meta["province"], stats)
            doc["document_label"] += f" của {doc['issuing_authority']}"
        doc = {k: v for k, v in doc.items() if v not in ("", None)}
        if doc_id not in documents:
            documents[doc_id] = doc
        elif documents[doc_id] != doc:
            errors.append(f"Văn bản {doc_id}: các bản ghi có document_metadata khác nhau.")

    number_index: Dict[Tuple[int, int], List[str]] = {}
    for doc_id, doc in documents.items():
        key = doc_number_key(doc["document_number"])
        if key is None:
            if doc["document_type"] in YEARLESS_TYPES:
                continue
            errors.append(f"Văn bản {doc_id}: số hiệu '{doc['document_number']}' không có dạng N/YYYY.")
            continue
        number_index.setdefault(key, []).append(doc_id)
    for key, ids in number_index.items():
        fulls = {full_doc_number(documents[i]["document_number"]) for i in ids}
        issuers = {(full_doc_number(documents[i]["document_number"]), documents[i].get("issuing_authority")) for i in ids}
        if len(ids) > 1 and len(issuers) < len(ids):
            errors.append(f"Nhiều văn bản cùng số hiệu {key}: {ids}.")
        elif len(ids) > 1 and len(fulls) < len(ids):
            warnings.append(f"Cùng số hiệu {key}, khác cơ quan ban hành: {ids}.")
        elif len(ids) > 1:
            warnings.append(f"Cùng số và năm {key}, khác ký hiệu: {ids}; trích dẫn chỉ có số/năm sẽ khớp cả hai.")

    for doc_id, doc in documents.items():
        target = doc.get("amends_document_number")
        if not target:
            continue
        resolved = number_index.get(doc_number_key(target) or (-1, -1), [])
        if len(resolved) > 1:
            resolved = [i for i in resolved if full_doc_number(documents[i]["document_number"]) == full_doc_number(target)]
        if len(resolved) > 1 and doc.get("province"):
            resolved = [i for i in resolved if documents[i].get("issuing_authority") == doc.get("issuing_authority")]
        if len(resolved) == 1:
            doc["amends_document_id"] = resolved[0]
        else:
            warnings.append(f"Văn bản {doc_id} sửa đổi '{target}' nhưng văn bản này không có trong kho; quan hệ sửa đổi không được tạo.")
    return documents


def resolve_document_ids(text: str, documents: Dict[str, Dict[str, Any]]) -> List[str]:
    keys = set(find_doc_numbers(text))
    return [doc_id for doc_id, doc in documents.items() if doc_number_key(doc["document_number"]) in keys]


_QH_TERM_BY_YEAR = {
    **{y: 10 for y in range(1997, 2002)},
    **{y: 11 for y in range(2003, 2007)},
    **{y: 12 for y in range(2008, 2011)},
    **{y: 13 for y in range(2012, 2016)},
    **{y: 14 for y in range(2017, 2021)},
    **{y: 15 for y in range(2022, 2026)},
}
_TRUNCATED_QH_NUMBER = re.compile(r"\b(\d{1,4})/(\d{4})/QH(?![\dA-Za-z])")


def restore_qh_numbers(text: str, stats: Counter) -> str:
    """Bản processed của Luật Lâm nghiệp mất số khóa ở cuối số hiệu ("Luật Giá số 11/2012/QH" thay vì ".../QH13"), có lẽ do bước bỏ số chú thích dính sau chữ."""
    def _fix(match: "re.Match[str]") -> str:
        term = _QH_TERM_BY_YEAR.get(int(match.group(2)))
        if term is None:
            stats["qh_numbers_left_truncated"] += 1
            return match.group(0)
        stats["qh_numbers_restored"] += 1
        return f"{match.group(1)}/{match.group(2)}/QH{term}"

    return _TRUNCATED_QH_NUMBER.sub(_fix, text)


def clean_text(value: Optional[str], stats: Counter) -> Tuple[str, List[str]]:
    original = value or ""
    fixed = apply_known_text_fixes(original)
    if fixed != original:
        stats["known_text_fixes"] += 1
    text = restore_qh_numbers(normalize_legal_text(fixed, stats), stats)
    text, footnotes = extract_vbhn_footnotes(text)
    if footnotes:
        stats["vbhn_footnotes_extracted"] += len(footnotes)
    return text, footnotes


def build_chunks(
    records: List[Dict[str, Any]],
    documents: Dict[str, Dict[str, Any]],
    errors: List[str],
    warnings: List[str],
    stats: Counter,
    counts: Counter,
) -> List[Dict[str, Any]]:
    """Một đoạn (dạng gọn của corpus_store) cho mỗi bản ghi Khoản; vị trí đánh lại sau khi chia phần."""
    chunks: List[Dict[str, Any]] = []
    seen_exact: set = set()
    key_texts: Dict[str, List[str]] = {}

    for i, record in enumerate(records):
        meta = record.get("document_metadata") or {}
        doc_id = str(meta.get("document_id") or "").strip()
        if doc_id not in documents:
            continue
        article_title = normalize_legal_text(record.get("article"), stats)
        clause_id = normalize_legal_text(record.get("clause_id"), stats)
        if not article_title:
            errors.append(f"Bản ghi #{i} ({doc_id}): thiếu 'article'.")
            continue
        if not clause_id:
            errors.append(f"Bản ghi #{i} ({doc_id}, {article_title[:40]}): thiếu 'clause_id'.")
            continue
        text, footnotes = clean_text(record.get("original_text"), stats)
        footnotes = footnotes + list(record.get("vbhn_footnotes") or [])
        if not text:
            errors.append(f"Bản ghi #{i} ({doc_id}, {article_title[:40]}, {clause_id}): nội dung rỗng.")
            continue
        try:
            article_no = article_no_from_title(article_title)
            base_clause_key = make_clause_key(clause_id)
        except ValueError as exc:
            errors.append(f"Bản ghi #{i} ({doc_id}): {exc}")
            continue

        source_doc_id = ""
        embedded = embedded_article_source(article_title)
        if embedded:
            resolved = resolve_document_ids(embedded, documents)
            if len(resolved) != 1:
                errors.append(f"Bản ghi #{i} ({doc_id}): không xác định được văn bản nguồn của '{article_title[:60]}'.")
                continue
            source_doc_id = resolved[0]
        art_key = make_article_key(article_no, source_doc_id or None)

        exact = (doc_id, art_key, clause_id, text)
        if exact in seen_exact:
            counts["exact_duplicates_dropped"] += 1
            continue
        seen_exact.add(exact)

        base_id = make_chunk_id(doc_id, art_key, base_clause_key)
        variants = key_texts.setdefault(base_id, [])
        variants.append(text)
        cl_key = base_clause_key if len(variants) == 1 else f"{base_clause_key}#{len(variants)}"
        if len(variants) > 1:
            counts["duplicate_keys_disambiguated"] += 1

        chunk: Dict[str, Any] = {
            "chunk_id": make_chunk_id(doc_id, art_key, cl_key),
            "document_id": doc_id,
            "chapter": normalize_legal_text(record.get("chapter"), stats),
            "article_no": article_no,
            "article_key": art_key,
            "article_title": article_title,
            "article_source_doc": source_doc_id,
            "clause_id": clause_id,
            "clause_key": cl_key,
            "position": 0,
            "text": text,
        }
        if footnotes:
            chunk["vbhn_footnotes"] = footnotes
        chunks.append(corpus_store.compact_chunk(chunk))
    return chunks


def split_long_chunks(chunks: List[Dict[str, Any]], counts: Counter) -> List[Dict[str, Any]]:
    """Khoản dài hơn legal_parser.MAX_CHUNK_CHARS ký tự thành nhiều đoạn (legal_parser.split_long_clause), khóa '{clause_key}.p{n}'; ghi chú sửa đổi và chú thích VBHN chỉ gắn ở phần đầu."""
    out: List[Dict[str, Any]] = []
    for chunk in chunks:
        parts = legal_parser.split_long_clause(chunk["text"], legal_parser.MAX_CHUNK_CHARS, legal_parser.TARGET_PART_CHARS)
        if len(parts) == 1:
            out.append(chunk)
            continue
        counts["long_clauses_split"] += 1
        counts["parts_from_long_clauses"] += len(parts)
        for n, part in enumerate(parts, start=1):
            piece = dict(chunk)
            piece["clause_key"] = f"{chunk['clause_key']}.p{n}"
            piece["chunk_id"] = make_chunk_id(chunk["document_id"], chunk["article_key"], piece["clause_key"])
            piece["text"] = part
            if n > 1:
                piece.pop("amendment", None)
                piece.pop("vbhn_footnotes", None)
            out.append(piece)
    positions: Counter = Counter()
    for chunk in out:
        chunk["position"] = positions[chunk["document_id"]]
        positions[chunk["document_id"]] += 1
    return out


def merge_amendments(
    chunks: List[Dict[str, Any]],
    documents: Dict[str, Dict[str, Any]],
    notes_records: List[Dict[str, Any]],
    errors: List[str],
    warnings: List[str],
    stats: Counter,
    counts: Counter,
) -> None:
    """Mỗi bản ghi của luatlamnghiep_2026.json phải khớp đúng một đoạn của Luật Lâm nghiệp theo (tiêu đề Điều, Khoản, nội dung đã chuẩn hóa); bản ghi không khớp là lỗi để ghi chú không bị mất lặng lẽ."""
    index: Dict[Tuple[str, str, str], List[Dict[str, Any]]] = {}
    for chunk in chunks:
        if chunk["document_id"] == CONSOLIDATED_LAW_ID:
            index.setdefault((chunk["article_title"], chunk["clause_id"], chunk["text"]), []).append(chunk)

    seen: set = set()
    for i, record in enumerate(notes_records):
        meta = record.get("document_metadata") or {}
        if meta.get("document_id") != CONSOLIDATED_LAW_ID:
            errors.append(f"Ghi chú sửa đổi #{i}: document_id '{meta.get('document_id')}' không phải {CONSOLIDATED_LAW_ID}.")
            continue
        title = normalize_legal_text(record.get("article"))
        clause_id = normalize_legal_text(record.get("clause_id"))
        text, _ = clean_text(record.get("original_text"), Counter())
        key = (title, clause_id, text)
        if key in seen:
            continue
        seen.add(key)
        matched = index.get(key, [])
        if len(matched) != 1:
            errors.append(f"Ghi chú sửa đổi #{i} ({title[:50]}, {clause_id}) khớp {len(matched)} đoạn thay vì 1.")
            continue
        counts["amendment_records_matched"] += 1
        hist = record.get("historical_amendment") or {}
        if not hist.get("is_amended"):
            continue
        amended_by = normalize_legal_text(hist.get("amended_by"), stats)
        by_ids = resolve_document_ids(amended_by, documents)
        if amended_by and not by_ids:
            warnings.append(f"{matched[0]['chunk_id']}: không xác định được văn bản sửa đổi trong '{amended_by}'.")
        amendment = {
            "amendment_type": str(hist.get("amendment_type") or "").strip(),
            "amended_by": amended_by,
            "amended_by_document_ids": by_ids,
            "effective_from": str(hist.get("effective_from") or "").strip(),
            "change_summary": normalize_legal_text(hist.get("change_summary"), stats),
            "original_text_2017": normalize_legal_text(hist.get("original_text_2017"), stats),
            "note": normalize_legal_text(hist.get("historical_note"), stats),
        }
        if not amendment["note"]:
            errors.append(f"{matched[0]['chunk_id']}: is_amended=true nhưng historical_note rỗng.")
            continue
        matched[0]["amendment"] = {k: v for k, v in amendment.items() if v not in ("", None)}
        counts["amended_chunks"] += 1

    law_chunks = sum(len(v) for v in index.values())
    counts["consolidated_law_chunks"] = law_chunks
    if counts["amendment_records_matched"] != law_chunks:
        warnings.append(
            f"File ghi chú sửa đổi phủ {counts['amendment_records_matched']}/{law_chunks} đoạn của {CONSOLIDATED_LAW_ID}; "
            "các đoạn còn lại không có thông tin sửa đổi."
        )


_EMBEDDED_INTRO = re.compile(
    r"\n(?P<intro>Điều\s+\d+[a-zđ]?(?:\s+và\s+Điều\s+\d+[a-zđ]?)?\s+của\s+(?P<law>Luật[^\n]*?\d+/\d{4}/QH\d*)"
    r"[^\n]*?quy định như sau:)\s*\n[“\"]Điều\s+(?P<no>\d+[a-zđ]?)\.\s*(?P<title>[^\n]+?)\s+(?P<rest>1\.\s.*)$",
    re.DOTALL,
)


def split_glued_embedded_articles(
    chunks: List[Dict[str, Any]],
    documents: Dict[str, Dict[str, Any]],
    warnings: List[str],
    counts: Counter,
) -> List[str]:
    """Trong bản processed, phần cuối Khoản 2 Điều 75 (Luật Giá) dính dòng dẫn "Điều 252 và Điều 253 của Luật Đất đai."""
    done: List[str] = []
    i = 0
    while i < len(chunks):
        chunk = chunks[i]
        match = _EMBEDDED_INTRO.search(chunk["text"]) if chunk["document_id"] == CONSOLIDATED_LAW_ID else None
        if not match:
            i += 1
            continue
        src_ids = resolve_document_ids(match.group("law"), documents)
        old_key = chunk["article_key"]
        following = []
        j = i + 1
        while j < len(chunks) and chunks[j]["document_id"] == CONSOLIDATED_LAW_ID and chunks[j]["article_key"] == old_key:
            following.append(chunks[j])
            j += 1
        numbers = [re.sub(r"\D", "", c["clause_key"].split("#")[0]) for c in following]
        if len(src_ids) != 1 or numbers != [str(n) for n in range(2, 2 + len(following))]:
            warnings.append(
                f"{chunk['chunk_id']}: có Điều của luật khác dính vào nội dung ('{match.group('intro')[:60]}') nhưng "
                "không tách được (không xác định được văn bản nguồn hoặc Khoản sau không liền nhau); giữ nguyên."
            )
            i += 1
            continue
        src = documents[src_ids[0]]
        new_key = make_article_key(match.group("no"), src_ids[0])
        new_title = f"Điều {match.group('no')} ({src['document_label']}). {match.group('title').strip()}"
        if any(c["document_id"] == CONSOLIDATED_LAW_ID and c["article_key"] == new_key for c in chunks):
            warnings.append(f"{chunk['chunk_id']}: Điều {new_key} đã có trong kho; không tách phần dính vào.")
            i += 1
            continue

        chunk["text"] = re.sub(r"\.?”\.?$", ".", chunk["text"][: match.start()].rstrip())
        first = {
            k: v for k, v in chunk.items() if k not in ("amendment", "vbhn_footnotes")
        }
        first.update({
            "article_no": match.group("no"),
            "article_key": new_key,
            "article_title": new_title,
            "article_source_doc": src_ids[0],
            "clause_id": "Khoản 1",
            "clause_key": make_clause_key("Khoản 1"),
            "text": match.group("rest").strip(),
            "vbhn_footnotes": [match.group("intro")],
        })
        first["chunk_id"] = make_chunk_id(first["document_id"], new_key, first["clause_key"])
        moved = [first["chunk_id"]]
        for c, number in zip(following, numbers):
            c.update({
                "article_no": first["article_no"],
                "article_key": new_key,
                "article_title": new_title,
                "article_source_doc": src_ids[0],
                "clause_id": f"Khoản {number}",
                "clause_key": make_clause_key(f"Khoản {number}"),
            })
            c["chunk_id"] = make_chunk_id(c["document_id"], new_key, c["clause_key"])
            moved.append(c["chunk_id"])
        chunks.insert(i + 1, corpus_store.compact_chunk(first))
        counts["glued_embedded_articles_split"] += 1
        done.append(f"{chunk['chunk_id']} -> {', '.join(moved)}")
        i = j + 1
    return done


def duplicate_key_warnings(chunks: List[Dict[str, Any]], warnings: List[str]) -> None:
    """Đoạn còn mang khóa 'K2#2' sau các bước sửa: nguồn có hai bản ghi cùng Điều/Khoản với nội dung khác."""
    for chunk in chunks:
        if "#" in chunk["clause_key"]:
            warnings.append(
                f"{chunk['chunk_id']}: nguồn có nhiều bản ghi cùng Điều/Khoản nhưng nội dung khác; bản ghi sau mang "
                f"khóa '{chunk['clause_key']}'. Nên kiểm tra lại bước tách Khoản của văn bản này."
            )


_AMENDING_ARTICLE = re.compile(r"Sửa đổi, bổ sung một số điều của Luật Lâm nghiệp", re.IGNORECASE)
_TITLE_INSTRUCTION = re.compile(
    r"(?:Sửa đổi, bổ sung|Bổ sung)\s+(?:tên\s+)?Điều\s+(\d+[a-zđ]?)\b[^“\"\n]{0,80}?như sau:\s*[“\"]"
    r"Điều\s+\1\.\s*([^\n“”\"]+)"
)
_ARTICLE_TITLE_PREFIX = re.compile(r"^Điều\s+\S+?(?:\s*\([^)]*\))?\.\s*")
_TITLE_TAIL_LEAD_IN = re.compile(r"^([,;]?\s*[a-zà-ỹđ][^\n]*?)\s+(1\.\s.*)$", re.DOTALL)


def amended_article_titles(
    chunks: List[Dict[str, Any]], documents: Dict[str, Dict[str, Any]]
) -> Dict[str, Tuple[str, str]]:
    """Tiêu đề hiện hành của các Điều Luật Lâm nghiệp bị sửa tên, đọc từ chính lệnh sửa đổi trong bản thô của văn bản sửa đổi; văn bản có hiệu lực sau ghi đè văn bản trước."""
    sources = [
        c for c in chunks
        if c["document_id"] != CONSOLIDATED_LAW_ID
        and documents.get(c["document_id"], {}).get("document_type") == "Luật"
        and _AMENDING_ARTICLE.search(c["article_title"])
    ]
    sources.sort(key=lambda c: documents[c["document_id"]].get("effective_date") or "")
    titles: Dict[str, Tuple[str, str]] = {}
    for chunk in sources:
        for match in _TITLE_INSTRUCTION.finditer(chunk["text"]):
            title = match.group(2).strip().rstrip(".;").strip()
            if title:
                titles[match.group(1).lower()] = (title, chunk["chunk_id"])
    return titles


def fix_consolidated_titles(
    chunks: List[Dict[str, Any]],
    documents: Dict[str, Dict[str, Any]],
    warnings: List[str],
    counts: Counter,
) -> Dict[str, List[Any]]:
    """Bản processed của Luật Lâm nghiệp giữ tiêu đề năm 2017 cho các Điều đã bị đổi tên, và ở vài Điều phần đuôi của tiêu đề (dòng tiêu đề bị ngắt trong bản hợp nhất) nằm ở đầu "Phần dẫn" trước Khoản 1."""
    titles = amended_article_titles(chunks, documents)
    changed: Dict[str, Dict[str, str]] = {}
    for chunk in chunks:
        if chunk["document_id"] != CONSOLIDATED_LAW_ID or chunk.get("article_source_doc"):
            continue
        found = titles.get(chunk["article_no"].lower())
        if not found:
            continue
        new_title = f"Điều {chunk['article_no']}. {found[0]}"
        if chunk["article_title"] != new_title:
            changed.setdefault(chunk["article_key"], {"from": chunk["article_title"], "to": new_title, "source": found[1]})
            chunk["article_title"] = new_title
    counts["consolidated_titles_updated"] = len(changed)

    has_k1 = {(c["document_id"], c["article_key"]) for c in chunks if c["clause_key"] == "K1"}
    repaired: List[str] = []
    for chunk in chunks:
        if chunk["document_id"] != CONSOLIDATED_LAW_ID or chunk["clause_id"] != LEAD_IN_CLAUSE:
            continue
        match = _TITLE_TAIL_LEAD_IN.match(chunk["text"])
        if not match:
            continue
        tail = match.group(1).strip(" ,;")
        body = _ARTICLE_TITLE_PREFIX.sub("", chunk["article_title"])
        key = (chunk["document_id"], chunk["article_key"])
        if not body.endswith(tail) or key in has_k1:
            warnings.append(
                f"{chunk['chunk_id']}: phần dẫn bắt đầu bằng '{tail[:40]}' rồi đến Khoản 1 nhưng không khớp đuôi tiêu đề "
                "Điều (hoặc Điều đã có Khoản 1); giữ nguyên, nên sửa trong file JSON nguồn."
            )
            continue
        old_id = chunk["chunk_id"]
        chunk["text"] = match.group(2)
        chunk["clause_id"] = "Khoản 1"
        chunk["clause_key"] = make_clause_key("Khoản 1")
        chunk["chunk_id"] = make_chunk_id(chunk["document_id"], chunk["article_key"], chunk["clause_key"])
        has_k1.add(key)
        repaired.append(f"{old_id} -> {chunk['chunk_id']}")
    counts["title_tail_lead_ins_repaired"] = len(repaired)
    return {
        "titles_updated": [{"article_key": k, **v} for k, v in changed.items()],
        "lead_ins_to_clause_1": repaired,
    }


def raw_article_numbers(text: str) -> List[str]:
    return [m.group(1).lower() for m in (_RAW_ARTICLE_HEADING.match(line) for line in text.splitlines()) if m]


def sequential_article_numbers(numbers: List[str]) -> List[str]:
    """Điều của chính văn bản xuất hiện theo thứ tự 1, 2, 3."""
    accepted: List[str] = []
    last = 0
    for value in numbers:
        match = re.match(r"^(\d+)([a-zđ]?)$", value)
        if not match:
            continue
        number, suffix = int(match.group(1)), match.group(2)
        if (not suffix and number == last + 1) or (suffix and number == last and accepted):
            accepted.append(value)
            if not suffix:
                last = number
    return accepted


def consolidated_coverage(source, chunks: List[Dict[str, Any]], raw_index: Dict[str, str]) -> Dict[str, Any]:
    """Độ phủ Luật Lâm nghiệp hợp nhất so với các Điều 1, 2, 3... của bản thô (bản gốc 2017)."""
    own = {c["article_no"] for c in chunks if c["document_id"] == CONSOLIDATED_LAW_ID and not c.get("article_source_doc")}
    rel = _raw_file_for(source, CONSOLIDATED_LAW_ID, raw_index, suffixes=(".md", ".txt"))
    row: Dict[str, Any] = {"raw_file": rel}
    if not rel:
        row["status"] = "không có bản thô để đối chiếu"
        return row
    raw = set(sequential_article_numbers(raw_article_numbers(source.read_bytes(rel).decode("utf-8", errors="replace"))))
    covered = own & raw
    ratio = len(covered) / len(raw) if raw else 0.0
    row.update({
        "raw_articles": len(raw),
        "articles_matched_in_raw": len(covered),
        "coverage_ratio": round(ratio, 3),
        "status": "đầy đủ" if ratio >= PARTIAL_COVERAGE_RATIO else "một phần",
    })
    return row


def select_examples(
    examples_path: Path,
    chunks: List[Dict[str, Any]],
    include_draft: bool,
    errors: List[str],
    counts: Counter,
    inputs: Dict[str, Any],
) -> List[Dict[str, Any]]:
    if not examples_path.is_file():
        raise CorpusBuildError(f"Không tìm thấy file ví dụ minh hoạ: {examples_path}")
    raw = examples_path.read_bytes()
    inputs["examples_file"] = {"path": examples_path.name, "sha256": _sha256(raw)}
    try:
        data = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise CorpusBuildError(f"{examples_path} không phải JSON UTF-8 hợp lệ: {exc}") from exc
    if not isinstance(data, dict) or data.get("schema") != EXAMPLES_SCHEMA or not isinstance(data.get("examples"), list):
        raise CorpusBuildError(f"{examples_path} phải là object có schema '{EXAMPLES_SCHEMA}' và danh sách examples.")

    entries = data["examples"]
    counts["examples_in_file"] = len(entries)
    counts["examples_reviewed"] = sum(1 for e in entries if isinstance(e, dict) and e.get("status") == "reviewed")
    errors.extend(corpus_store.validate_examples(entries, chunks))

    titles: Dict[Tuple[str, str], str] = {}
    order: Dict[Tuple[str, str], int] = {}
    for i, chunk in enumerate(chunks):
        key = (chunk["document_id"], chunk["article_key"])
        titles.setdefault(key, chunk["article_title"])
        order.setdefault(key, i)
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        key = (entry.get("document_id"), entry.get("article_key"))
        if key in titles and entry.get("article_title") != titles[key]:
            errors.append(
                f"Ví dụ {key[0]}::D{key[1]}: article_title {entry.get('article_title')!r} khác tiêu đề trong kho "
                f"{titles[key]!r}; kiểm tra lại ví dụ còn đúng với Điều này không."
            )

    allowed = ("reviewed", "draft") if include_draft else ("reviewed",)
    selected = [
        corpus_store.compact_example({**e, "text": e["text"].strip()})
        for e in entries
        if isinstance(e, dict) and e.get("status") in allowed and (e.get("document_id"), e.get("article_key")) in order
        and str(e.get("text") or "").strip()
    ]
    selected.sort(key=lambda e: order[(e["document_id"], e["article_key"])])
    counts["examples_used"] = len(selected)
    return selected


def _length_stats(values: Iterable[int]) -> Dict[str, Any]:
    data = sorted(values)
    if not data:
        return {}
    return {
        "min": data[0],
        "p50": int(statistics.median(data)),
        "p90": data[min(len(data) - 1, int(round(0.9 * (len(data) - 1))))],
        "max": data[-1],
        "mean": round(statistics.fmean(data), 1),
    }


def build_corpus(
    source,
    amendments_path: Path,
    examples_path: Path = DEFAULT_EXAMPLES,
    include_draft_examples: bool = False,
    status_path: Path = DEFAULT_STATUS,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    """Dựng kho từ nguồn; trả về (kho dạng gọn hoặc None nếu có lỗi, báo cáo)."""
    errors: List[str] = []
    warnings: List[str] = []
    stats: Counter = Counter()
    counts: Counter = Counter()
    inputs: Dict[str, Any] = {"source": source.describe()}
    status = load_status(status_path)
    if status:
        inputs["status_file"] = {"path": status_path.name, "sha256": _sha256(status_path.read_bytes())}

    processed = load_source_records(source, counts, inputs)
    raw_index = load_raw_index(source)
    if source.exists(RAW_INDEX):
        inputs["raw_index"] = {"path": RAW_INDEX, "sha256": _sha256(source.read_bytes(RAW_INDEX))}

    records: List[Dict[str, Any]] = []
    parse_rows: List[Dict[str, Any]] = []
    samples: Dict[str, Any] = OrderedDict()
    doc_sources: Dict[str, Dict[str, Any]] = {}
    groups = _group_by_document(processed)
    dropped = dict(status.get("drop") or {})
    official = plan_official_documents(
        source, status, {d: (g[0].get("document_metadata") or {}) for d, g in groups.items()}, warnings, inputs
    )
    for doc_id in dropped:
        if doc_id not in groups:
            warnings.append(f"corpus_status: văn bản cần bỏ {doc_id} không có trong dữ liệu nguồn.")
    for doc_id in official:
        if doc_id in dropped:
            errors.append(f"Văn bản chính thức {doc_id} nằm trong danh sách bỏ của corpus_status.")
        if doc_id == CONSOLIDATED_LAW_ID:
            errors.append(f"Văn bản chính thức trùng {CONSOLIDATED_LAW_ID}; thêm vào official_skip nếu giữ bản processed.")
    replaced = tuple(d for d in official if d in groups)
    consolidated = tuple(d for d, item in official.items() if item["official_id"].startswith("vbhn_") and d != item["official_id"])

    def add_official(doc_id: str) -> None:
        raw_records, row = parse_official_document(source, doc_id, official[doc_id], errors, inputs)
        if doc_id in groups:
            row["replaces_existing"] = True
        parse_rows.append(row)
        records.extend(raw_records)
        doc_sources[doc_id] = {"source": "raw_markdown", "raw_file": row.get("raw_file", "")}
        counts["official_clauses"] += len(raw_records)
        counts["official_documents"] += 1

    for doc_id, group in groups.items():
        meta = group[0].get("document_metadata") or {}
        if doc_id in dropped:
            counts["documents_dropped"] += 1
            continue
        if doc_id in official:
            add_official(doc_id)
            counts["documents_replaced_by_official"] += 1
            continue
        if doc_id == CONSOLIDATED_LAW_ID:
            records.extend(group)
            doc_sources[doc_id] = {"source": "processed_json"}
            counts["processed_records_used"] += len(group)
            continue
        raw_records, row = parse_raw_document(source, doc_id, meta, raw_index, errors, inputs)
        parse_rows.append(row)
        records.extend(raw_records)
        doc_sources[doc_id] = {"source": "raw_markdown", "raw_file": row.get("raw_file", "")}
        counts["raw_clauses"] += len(raw_records)
        counts["processed_samples_not_used"] += len(group)
        if raw_records:
            samples[doc_id] = sample_check(group, raw_records)
    for doc_id in official:
        if doc_id not in groups:
            add_official(doc_id)

    documents = build_documents(records, errors, warnings, stats)
    apply_status(documents, status, warnings)
    for doc_id, doc in documents.items():
        doc.update({k: v for k, v in doc_sources.get(doc_id, {}).items() if v})
    chunks = build_chunks(records, documents, errors, warnings, stats, counts)

    if not amendments_path.is_file():
        raise CorpusBuildError(f"Không tìm thấy file ghi chú sửa đổi: {amendments_path}")
    amend_raw = amendments_path.read_bytes()
    inputs["amendments_file"] = {"path": amendments_path.name, "sha256": _sha256(amend_raw)}
    notes_records = json.loads(amend_raw.decode("utf-8"))
    if not isinstance(notes_records, list):
        raise CorpusBuildError(f"{amendments_path} phải là mảng JSON các bản ghi.")
    counts["amendment_file_records"] = len(notes_records)
    merge_amendments(chunks, documents, notes_records, errors, warnings, stats, counts)
    embedded_split = split_glued_embedded_articles(chunks, documents, warnings, counts)
    law_fixes = fix_consolidated_titles(chunks, documents, warnings, counts)
    law_fixes["embedded_articles_split"] = embedded_split
    chunks, consolidation = consolidate(chunks, documents, (CONSOLIDATED_LAW_ID,) + consolidated, counts)
    for doc in documents.values():
        if doc.get("amends_document_id") in (CONSOLIDATED_LAW_ID,) + consolidated:
            doc["legal_status"] = CONSOLIDATED_STATUS
    duplicate_key_warnings(chunks, warnings)

    chunks = split_long_chunks(chunks, counts)
    for doc in documents.values():
        doc.setdefault("content_kind", "dieu_khoan")
    add_related_documents(source, status, documents, chunks, counts, inputs, warnings)
    counts["source_records"] = len(records)
    counts["chunks"] = len(chunks)
    counts["documents"] = len(documents)
    counts["articles"] = len({(c["document_id"], c["article_key"]) for c in chunks})
    examples = select_examples(examples_path, chunks, include_draft_examples, errors, counts, inputs)

    document_list = list(documents.values())
    expanded = corpus_store.expand_chunks(document_list, chunks) if not errors else []
    if expanded:
        errors.extend(corpus_store.validate_corpus(
            {"schema": CORPUS_SCHEMA, "documents": document_list, "chunks": expanded, "examples": examples}
        ))

    missing_samples = sum(v["missing"] for v in samples.values())
    if missing_samples:
        warnings.append(
            f"{missing_samples} bản ghi mẫu của processed không có trong bản thô đã tách (xem report.sample_check); "
            "các trường hợp đã kiểm tra đều do bản ghi mẫu sai, kho dùng câu chữ của bản thô."
        )
    articles_per_doc = Counter(c["document_id"] for c in {(c["document_id"], c["article_key"]): c for c in chunks}.values())
    report = {
        "counts": dict(counts),
        "text_fixes": dict(stats),
        "length_stats_chars": {
            "text": _length_stats(len(c["text"]) for c in chunks),
            "embedding_text": _length_stats(len(c["embedding_text"]) for c in expanded),
            "context_text": _length_stats(len(c["context_text"]) for c in expanded),
        },
        "documents": [
            {
                "document_id": doc_id,
                "source": doc_sources.get(doc_id, {}).get("source"),
                "articles": articles_per_doc.get(doc_id, 0),
                "chunks": sum(1 for c in chunks if c["document_id"] == doc_id),
            }
            for doc_id in documents
        ],
        "raw_parse": parse_rows,
        "consolidated_law_coverage": consolidated_coverage(source, chunks, raw_index),
        "consolidated_law_fixes": law_fixes,
        "consolidation": consolidation,
        "sample_check": samples,
        "warnings": warnings,
        "errors": errors,
    }
    if errors:
        return None, report
    corpus = {
        "schema": CORPUS_SCHEMA,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "corpus_sha256": corpus_store.corpus_sha256(document_list, chunks, examples),
        "sources": inputs,
        "documents": document_list,
        "chunks": chunks,
        "examples": examples,
        "report": report,
    }
    return corpus, report


def print_summary(report: Dict[str, Any]) -> None:
    counts = report["counts"]
    print(
        f"Văn bản: {counts.get('documents', 0)} | Điều: {counts.get('articles', 0)} | Đoạn: {counts.get('chunks', 0)} "
        f"(Khoản dài chia phần: {counts.get('long_clauses_split', 0)} -> {counts.get('parts_from_long_clauses', 0)} phần)"
    )
    print(
        f"Nguồn: {counts.get('raw_clauses', 0)} Khoản tách từ bản thô, {counts.get('processed_records_used', 0)} Khoản "
        f"Luật Lâm nghiệp hợp nhất từ processed; ghi chú sửa đổi khớp {counts.get('amendment_records_matched', 0)}/"
        f"{counts.get('amendment_file_records', 0)}, {counts.get('amended_chunks', 0)} đoạn có sửa đổi"
    )
    for row in report.get("raw_parse", []):
        if "articles" in row:
            print(
                f"  {row['document_id']:24s} {row['articles']:4d} Điều {row['clauses']:5d} Khoản"
                f"{' (ngắt dòng cứng)' if row.get('hard_wrapped') else ''}; cắt từ: {str(row.get('tail_cut_at'))[:40]}"
            )
    fixes = report.get("consolidated_law_fixes") or {}
    for row in fixes.get("titles_updated", []):
        print(f"  Sửa tiêu đề {row['from'][:50]!r} -> {row['to'][:70]!r} (theo {row['source']})")
    for row in fixes.get("lead_ins_to_clause_1", []):
        print(f"  Phần dẫn dính đuôi tiêu đề thành Khoản 1: {row}")
    for row in fixes.get("embedded_articles_split", []):
        print(f"  Tách Điều của luật khác bị dính: {row}")
    print(
        f"Ví dụ minh hoạ: {counts.get('examples_used', 0)} vào kho / {counts.get('examples_reviewed', 0)} đã duyệt / "
        f"{counts.get('examples_in_file', 0)} trong file"
    )
    checked = report.get("sample_check", {})
    totals = Counter()
    for value in checked.values():
        totals.update({k: v for k, v in value.items() if isinstance(v, int)})
    print(f"Đối chiếu bản ghi mẫu processed: {dict(totals)}")
    print(f"Độ dài text (ký tự): {json.dumps(report['length_stats_chars']['text'], ensure_ascii=False)}")
    for warning in report["warnings"]:
        print(f"CẢNH BÁO: {warning}")
    for error in report["errors"]:
        print(f"LỖI: {error}", file=sys.stderr)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Dựng kho RAG một file (rag_corpus_v3) từ dữ liệu luật thô và đã xử lý.")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--input-zip", type=Path, help=f"File zip dữ liệu (mặc định {DEFAULT_ZIP.name} khi không chọn --input-dir).")
    group.add_argument("--input-dir", type=Path, help="Thư mục dữ liệu đã giải nén (chứa processed/ và raw_crawled/).")
    parser.add_argument("--amendments", type=Path, default=DEFAULT_AMENDMENTS, help="File ghi chú sửa đổi của Luật Lâm nghiệp.")
    parser.add_argument("--examples", type=Path, default=DEFAULT_EXAMPLES, help="File ví dụ minh hoạ theo Điều.")
    parser.add_argument("--include-draft-examples", action="store_true", help="Đưa cả ví dụ chưa duyệt (draft) vào kho.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--max-chunk-chars", type=int, default=legal_parser.MAX_CHUNK_CHARS, help="Khoản dài hơn số ký tự này bị chia phần.")
    parser.add_argument("--part-chars", type=int, default=legal_parser.TARGET_PART_CHARS, help="Độ dài mục tiêu của mỗi phần khi chia Khoản dài.")
    parser.add_argument("--report", type=Path, help="Tùy chọn: ghi riêng báo cáo (kể cả khi dựng lỗi) ra file JSON này.")
    args = parser.parse_args(argv)

    try:
        legal_parser.MAX_CHUNK_CHARS, legal_parser.TARGET_PART_CHARS = args.max_chunk_chars, args.part_chars
        source = DirSource(args.input_dir) if args.input_dir else ZipSource(args.input_zip or DEFAULT_ZIP)
        corpus, report = build_corpus(source, args.amendments, args.examples, args.include_draft_examples)
    except CorpusBuildError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1

    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print_summary(report)
    if corpus is None:
        print(f"Kho KHÔNG được ghi vì có {len(report['errors'])} lỗi.", file=sys.stderr)
        return 1
    corpus_store.write_corpus(args.output, corpus)
    print(f"Đã ghi kho: {args.output} ({args.output.stat().st_size // 1024} KB, sha256 {corpus['corpus_sha256'][:12]}…)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
