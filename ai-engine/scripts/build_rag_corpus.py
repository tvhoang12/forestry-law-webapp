#!/usr/bin/env python3
"""
Dựng kho dữ liệu RAG phiên bản 2 (rag_corpus_v2) từ các file luật đã xử lý thành JSON.

Đầu vào
- `data/processed/all_documents_5w1h.json` (bắt buộc) và các file `data/processed/*_5w1h.json` theo
  từng văn bản (chỉ lấy bản ghi chưa có trong file tổng), đọc thẳng từ `data_RAG_new.zip`
  (--input-zip) hoặc từ thư mục đã giải nén (--input-dir, thư mục chứa `processed/`).
- `scripts/luatlamnghiep_2026.json`: ghi chú lịch sử sửa đổi của Luật Lâm nghiệp, ghép vào từng Khoản.
- `data/raw_crawled/**` trong cùng nguồn: chỉ dùng để đo độ phủ (số Điều trong bản thô).

Đầu ra
- `data/processed/rag_corpus_v2.json`: kho đoạn tinh gọn (lược đồ bên dưới).
- `data/processed/rag_corpus_v2.report.json`: thống kê, độ phủ theo văn bản, cảnh báo dữ liệu.
Có lỗi kiểm tra (thiếu trường bắt buộc, chunk_id trùng, nội dung rỗng, vượt giới hạn Milvus,
ghi chú sửa đổi không khớp đoạn nào) thì không ghi kho, ghi báo cáo kèm lỗi và thoát mã 1.

Lược đồ rag_corpus_v2
{
  "schema": "rag_corpus_v2",
  "generated_at": "<ISO-8601 UTC>",
  "corpus_sha256": "<sha256 của mảng chunks ở dạng JSON chuẩn>",
  "inputs": {...đường dẫn và sha256 của file nguồn...},
  "documents": [ {                          # một mục cho mỗi văn bản
      "document_id", "document_type", "document_number", "document_label", "document_title",
      "issuing_authority", "issued_date", "effective_date", "legal_status", "source_file",
      "amends_document_number"?, "amends_document_id"?     # văn bản mà văn bản này sửa đổi
  } ],
  "chunks": [ {                              # một đoạn = một Khoản (hoặc phần dẫn) của một Điều
      "chunk_id": "{document_id}::D{article_key}::{clause_key}",  # ví dụ luat_16_2017_qh14::D23::K2
      "document_id", "document_type", "document_number", "document_title",
      "document_label": "Luật Lâm nghiệp số 16/2017/QH14",       # nhãn trích dẫn ngắn
      "issuing_authority", "effective_date", "legal_status",
      "chapter"?,                            # Chương/Mục, bỏ khi không có
      "article_no": "23",                    # số Điều, chữ thường ('9a')
      "article_key": "23" | "75@luat_16_2023_qh15",  # thêm văn bản nguồn cho Điều của luật khác
                                             # được chép vào văn bản hợp nhất
      "article_title": "Điều 23. ...",
      "article_source_doc"?,                 # document_id của luật nguồn trong trường hợp trên
      "clause_id": "Phần dẫn" | "Khoản 2" | "Khoản 2 Điểm a",
      "clause_key": "PD" | "K2" | "K2.a" (thêm "#2", "#3" khi nguồn có hai Khoản cùng số mà nội dung khác),
      "position": 0..n-1,                    # thứ tự trong văn bản
      "citation": "Khoản 2 Điều 23 Luật Lâm nghiệp số 16/2017/QH14",
      "text": "<nội dung Khoản đã chuẩn hóa, giữ nguyên câu chữ>",
      "origin": "processed_json" | "raw_markdown",   # raw_markdown chỉ có khi bật --include-raw-full
      "embedding_text": "<nhãn văn bản | tiêu đề Điều | Khoản>\\n<text>",   # đầu vào embedding
      "context_text": "[nhãn văn bản] Chương - Điều\\n<Khoản>",          # ngữ cảnh cho LLM
      "amendment"?: {                        # chỉ có khi Khoản đã bị sửa đổi
          "amendment_type", "amended_by", "amended_by_document_ids", "effective_from",
          "change_summary", "original_text_2017"?, "note"
      },
      "vbhn_footnotes"?: ["<chú thích văn bản hợp nhất tách khỏi nội dung>"]
  } ]
}
Các trường của bản ghi nguồn không còn trong kho: search_text, parent_context, embedding_text cũ
(trùng hoặc bị cắt từ original_text), explanation_5w1h và explanation_metadata (bản nháp sinh bằng
regex, không phải câu chữ luật, nên không đưa vào embedding hay ngữ cảnh), các trường null.

Chuẩn hóa văn bản (src/services/legal_text.py): Unicode NFC, khoảng trắng đặc biệt và ký tự vô hình,
dấu nháy lạ, chữ dính trước Điều/Khoản ("bổ sungĐiều 4"), dấu cách trước dấu câu, bảng sửa lỗi đã biết
của normalize_rag_data.py ("0, ha" -> "0,3 ha"), tách chú thích văn bản hợp nhất bị chèn giữa câu.

Tùy chọn --include-raw-full (mặc định tắt) tách toàn văn văn bản từ bản Markdown thô bằng bộ tách
hiện có; chỉ nhận văn bản qua phép kiểm chất lượng ở expand_from_raw().
"""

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

from normalize_rag_data import normalize_value as apply_known_text_fixes  # noqa: E402
from src.services.legal_text import (  # noqa: E402
    CORPUS_SCHEMA,
    LEAD_IN_CLAUSE,
    MILVUS_VARCHAR_LIMITS,
    article_key as make_article_key,
    article_no_from_title,
    clause_key as make_clause_key,
    doc_number_key,
    document_label as make_document_label,
    embedded_article_source,
    embedding_header,
    extract_vbhn_footnotes,
    find_doc_numbers,
    format_chunk_context,
    make_chunk_id,
    make_citation,
    normalize_legal_text,
    text_bytes,
)

DEFAULT_ZIP = BASE_DIR / "data_RAG_new.zip"
DEFAULT_DATA_DIR = BASE_DIR / "data"
DEFAULT_AMENDMENTS = SCRIPTS_DIR / "luatlamnghiep_2026.json"
DEFAULT_OUTPUT = BASE_DIR / "data" / "processed" / "rag_corpus_v2.json"
DEFAULT_REPORT = BASE_DIR / "data" / "processed" / "rag_corpus_v2.report.json"

MAIN_FILE = "processed/all_documents_5w1h.json"
PER_DOCUMENT_SUFFIX = "_5w1h.json"
RAW_INDEX = "raw_crawled/documents_index.json"
CONSOLIDATED_LAW_ID = "luat_16_2017_qh14"
PARTIAL_COVERAGE_RATIO = 0.9

REQUIRED_META = ("document_id", "document_type", "document_number", "document_title")
REQUIRED_CHUNK_FIELDS = (
    "chunk_id", "document_id", "document_type", "document_number", "document_label", "document_title",
    "article_no", "article_key", "article_title", "clause_id", "clause_key", "citation",
    "text", "embedding_text", "context_text",
)

# Dòng tiêu đề Điều trong bản thô; dòng bắt đầu bằng dấu nháy là Điều được trích trong văn bản sửa đổi.
_RAW_ARTICLE_HEADING = re.compile(r"^\s*(?:#{1,6}\s*)?(?:\*\*\s*)?Điều\s+(\d+[a-zđ]?)\s*[.:]", re.IGNORECASE)


class CorpusBuildError(RuntimeError):
    pass


# ------------------------------------------------------------
# Nguồn dữ liệu: file zip hoặc thư mục đã giải nén
# ------------------------------------------------------------

class ZipSource:
    """Đọc trong zip; mọi đường dẫn tương đối so với thư mục 'data/' trong zip."""

    def __init__(self, path: Path):
        if not path.is_file():
            raise CorpusBuildError(f"Không tìm thấy file zip dữ liệu: {path}")
        self.path = path
        self._zip = zipfile.ZipFile(path)
        self._names = {n[len("data/"):]: n for n in self._zip.namelist() if n.startswith("data/") and not n.endswith("/")}

    def describe(self) -> str:
        return f"zip:{self.path}"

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
        return f"dir:{self.root}"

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


# ------------------------------------------------------------
# Đọc và gộp bản ghi nguồn
# ------------------------------------------------------------

def _record_key(record: Dict[str, Any]) -> Tuple[str, str, str, str]:
    meta = record.get("document_metadata") or {}
    return (
        str(meta.get("document_id") or ""),
        str(record.get("article") or ""),
        str(record.get("clause_id") or ""),
        str(record.get("original_text") or ""),
    )


def load_source_records(source, counts: Counter, inputs: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw = source.read_bytes(MAIN_FILE)
    inputs["main_file"] = {"path": MAIN_FILE, "sha256": _sha256(raw)}
    records = json.loads(raw.decode("utf-8"))
    if not isinstance(records, list):
        raise CorpusBuildError(f"{MAIN_FILE} phải là mảng JSON các bản ghi.")
    counts["main_file_records"] = len(records)

    known = {_record_key(r) for r in records}
    per_doc_files = [
        rel for rel in source.list("processed/")
        if rel.endswith(PER_DOCUMENT_SUFFIX) and rel != MAIN_FILE and rel.count("/") == 1
    ]
    inputs["per_document_files"] = per_doc_files
    added_by_doc: Dict[str, List[Dict[str, Any]]] = OrderedDict()
    for rel in per_doc_files:
        data = _read_json(source, rel)
        if not isinstance(data, list):
            raise CorpusBuildError(f"{rel} phải là mảng JSON các bản ghi.")
        counts["per_document_file_records"] += len(data)
        for record in data:
            key = _record_key(record)
            if key in known:
                continue
            known.add(key)
            added_by_doc.setdefault(key[0], []).append(record)
            counts["per_document_file_added"] += 1

    if not added_by_doc:
        return records
    # Bản ghi bổ sung đứng ngay sau các bản ghi cùng văn bản trong file tổng.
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


# ------------------------------------------------------------
# Văn bản
# ------------------------------------------------------------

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
        doc = {k: v for k, v in doc.items() if v not in ("", None)}
        if doc_id not in documents:
            documents[doc_id] = doc
        elif documents[doc_id] != doc:
            errors.append(f"Văn bản {doc_id}: các bản ghi có document_metadata khác nhau.")

    number_index: Dict[Tuple[int, int], List[str]] = {}
    for doc_id, doc in documents.items():
        key = doc_number_key(doc["document_number"])
        if key is None:
            errors.append(f"Văn bản {doc_id}: số hiệu '{doc['document_number']}' không có dạng N/YYYY.")
            continue
        number_index.setdefault(key, []).append(doc_id)
    for key, ids in number_index.items():
        if len(ids) > 1:
            errors.append(f"Nhiều văn bản cùng số hiệu {key}: {ids}.")

    for doc_id, doc in documents.items():
        target = doc.get("amends_document_number")
        if not target:
            continue
        resolved = number_index.get(doc_number_key(target) or (-1, -1), [])
        if len(resolved) == 1:
            doc["amends_document_id"] = resolved[0]
        else:
            warnings.append(f"Văn bản {doc_id} sửa đổi '{target}' nhưng văn bản này không có trong kho; quan hệ sửa đổi không được tạo.")
    return documents


def resolve_document_ids(text: str, documents: Dict[str, Dict[str, Any]]) -> List[str]:
    keys = set(find_doc_numbers(text))
    return [doc_id for doc_id, doc in documents.items() if doc_number_key(doc["document_number"]) in keys]


# ------------------------------------------------------------
# Đoạn
# ------------------------------------------------------------

def clean_text(value: Optional[str], stats: Counter) -> Tuple[str, List[str]]:
    original = value or ""
    fixed = apply_known_text_fixes(original)
    if fixed != original:
        stats["known_text_fixes"] += 1
    text = normalize_legal_text(fixed, stats)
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
    chunks: List[Dict[str, Any]] = []
    seen_exact: set = set()
    key_texts: Dict[str, List[str]] = {}
    positions: Counter = Counter()

    for i, record in enumerate(records):
        meta = record.get("document_metadata") or {}
        doc_id = str(meta.get("document_id") or "").strip()
        if doc_id not in documents:
            continue  # lỗi metadata đã ghi ở build_documents
        doc = documents[doc_id]
        article_title = normalize_legal_text(record.get("article"), stats)
        clause_id = normalize_legal_text(record.get("clause_id"), stats)
        if not article_title:
            errors.append(f"Bản ghi #{i} ({doc_id}): thiếu 'article'.")
            continue
        if not clause_id:
            errors.append(f"Bản ghi #{i} ({doc_id}, {article_title[:40]}): thiếu 'clause_id'.")
            continue
        text, footnotes = clean_text(record.get("original_text"), stats)
        if not text:
            errors.append(f"Bản ghi #{i} ({doc_id}, {article_title[:40]}, {clause_id}): original_text rỗng.")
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
            warnings.append(
                f"{base_id}: nguồn có {len(variants)} bản ghi cùng Điều/Khoản nhưng nội dung khác; "
                f"bản ghi sau mang khóa '{cl_key}'. Nên kiểm tra lại bước tách Khoản của văn bản này."
            )

        chunk: Dict[str, Any] = {
            "chunk_id": make_chunk_id(doc_id, art_key, cl_key),
            "document_id": doc_id,
            "document_type": doc["document_type"],
            "document_number": doc["document_number"],
            "document_label": doc["document_label"],
            "document_title": doc["document_title"],
            "issuing_authority": doc.get("issuing_authority", ""),
            "effective_date": doc.get("effective_date", ""),
            "legal_status": doc.get("legal_status", ""),
            "chapter": normalize_legal_text(record.get("chapter"), stats),
            "article_no": article_no,
            "article_key": art_key,
            "article_title": article_title,
            "article_source_doc": source_doc_id,
            "clause_id": clause_id,
            "clause_key": cl_key,
            "position": positions[doc_id],
            "citation": make_citation(clause_id, article_title, doc["document_label"]),
            "text": text,
            "origin": record.get("_origin", "processed_json"),
        }
        positions[doc_id] += 1
        chunk["embedding_text"] = f"{embedding_header(doc['document_label'], article_title, clause_id)}\n{text}"
        chunk["context_text"] = format_chunk_context(doc["document_label"], chunk["chapter"], article_title, clause_id, text)
        if footnotes:
            chunk["vbhn_footnotes"] = footnotes
        if clause_id == LEAD_IN_CLAUSE and re.match(r"^[,;)]|^[a-zà-ỹđ]", text) and re.search(r"(?:^|\s)1\.\s", text):
            warnings.append(
                f"{chunk['chunk_id']}: phần dẫn bắt đầu bằng phần đuôi của tiêu đề Điều và chứa Khoản 1 "
                "(lỗi tách tiêu đề ở bản nguồn); giữ nguyên, nên sửa trong file JSON nguồn."
            )
        chunks.append({k: v for k, v in chunk.items() if v not in ("", None) or k == "position"})
    return chunks


# ------------------------------------------------------------
# Ghi chú sửa đổi của Luật Lâm nghiệp
# ------------------------------------------------------------

def merge_amendments(
    chunks: List[Dict[str, Any]],
    documents: Dict[str, Dict[str, Any]],
    notes_records: List[Dict[str, Any]],
    errors: List[str],
    warnings: List[str],
    stats: Counter,
    counts: Counter,
) -> None:
    """
    Mỗi bản ghi của luatlamnghiep_2026.json phải khớp đúng một đoạn của Luật Lâm nghiệp theo
    (tiêu đề Điều, Khoản, nội dung đã chuẩn hóa); bản ghi không khớp là lỗi để ghi chú không bị mất lặng lẽ.
    """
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
            continue  # bản ghi trùng hệt nhau trong file ghi chú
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


# ------------------------------------------------------------
# Kiểm tra kho
# ------------------------------------------------------------

def validate_corpus(corpus: Dict[str, Any]) -> List[str]:
    """Kiểm tra kho rag_corpus_v2; trả về danh sách lỗi (rỗng là hợp lệ). Dùng chung cho bước validate."""
    errors: List[str] = []
    if corpus.get("schema") != CORPUS_SCHEMA:
        errors.append(f"schema phải là '{CORPUS_SCHEMA}', nhận '{corpus.get('schema')}'.")
    documents = corpus.get("documents")
    chunks = corpus.get("chunks")
    if not isinstance(documents, list) or not documents:
        errors.append("Thiếu danh sách documents.")
        documents = []
    if not isinstance(chunks, list) or not chunks:
        errors.append("Thiếu danh sách chunks hoặc kho rỗng.")
        return errors

    doc_ids = [d.get("document_id") for d in documents]
    if len(doc_ids) != len(set(doc_ids)):
        errors.append("documents có document_id trùng.")
    doc_set = set(doc_ids)

    seen: Dict[str, int] = {}
    for i, chunk in enumerate(chunks):
        cid = chunk.get("chunk_id") or f"#{i}"
        for name in REQUIRED_CHUNK_FIELDS:
            if not str(chunk.get(name) or "").strip():
                errors.append(f"{cid}: thiếu hoặc rỗng trường '{name}'.")
        if not isinstance(chunk.get("position"), int):
            errors.append(f"{cid}: 'position' phải là số nguyên.")
        if cid in seen:
            errors.append(f"chunk_id trùng: {cid} (vị trí {seen[cid]} và {i}).")
        seen[cid] = i
        if chunk.get("document_id") not in doc_set:
            errors.append(f"{cid}: document_id không có trong documents.")
        expected = make_chunk_id(str(chunk.get("document_id")), str(chunk.get("article_key")), str(chunk.get("clause_key")))
        if chunk.get("chunk_id") and chunk["chunk_id"] != expected:
            errors.append(f"{cid}: chunk_id không khớp document_id/article_key/clause_key (mong đợi {expected}).")
        for name, limit in MILVUS_VARCHAR_LIMITS.items():
            if name in chunk and text_bytes(str(chunk[name])) > limit:
                errors.append(f"{cid}: trường '{name}' dài {text_bytes(str(chunk[name]))} byte, vượt giới hạn {limit} của Milvus.")
    return errors


def corpus_sha256(chunks: List[Dict[str, Any]]) -> str:
    canonical = json.dumps(chunks, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# ------------------------------------------------------------
# Độ phủ so với bản thô
# ------------------------------------------------------------

def _raw_file_for(source, doc_id: str, raw_index: Dict[str, str]) -> Optional[str]:
    rel = raw_index.get(doc_id)
    if rel and source.exists(rel):
        return rel
    candidates = [
        p for p in source.list("raw_crawled/")
        if PurePosixPath(p).name.startswith(doc_id) and p.endswith((".md", ".txt"))
    ]
    return candidates[0] if len(candidates) == 1 else None


def raw_article_numbers(text: str) -> List[str]:
    return [m.group(1).lower() for m in (_RAW_ARTICLE_HEADING.match(line) for line in text.splitlines()) if m]


def sequential_article_numbers(numbers: List[str]) -> List[str]:
    """
    Điều của chính văn bản xuất hiện theo thứ tự 1, 2, 3... (cho phép 9a sau 9). Điều được trích trong
    nội dung sửa đổi hoặc phụ lục làm đứt dãy nên bị bỏ qua; đây là ước lượng số Điều của văn bản.
    """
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


def coverage_report(source, chunks: List[Dict[str, Any]], documents: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    raw_index: Dict[str, str] = {}
    if source.exists(RAW_INDEX):
        for item in _read_json(source, RAW_INDEX).get("documents", []):
            md_path = str(item.get("md_path") or "")
            if item.get("id") and md_path.startswith("data/"):
                raw_index[item["id"]] = md_path[len("data/"):]

    per_doc: Dict[str, Dict[str, Any]] = OrderedDict()
    for doc_id in documents:
        per_doc[doc_id] = {"chunks": 0, "articles": set(), "own_articles": set()}
    for chunk in chunks:
        entry = per_doc[chunk["document_id"]]
        entry["chunks"] += 1
        entry["articles"].add(chunk["article_key"])
        if not chunk.get("article_source_doc"):
            entry["own_articles"].add(chunk["article_no"])

    report = []
    for doc_id, entry in per_doc.items():
        doc = documents[doc_id]
        row: Dict[str, Any] = {
            "document_id": doc_id,
            "document_label": doc["document_label"],
            "chunks": entry["chunks"],
            "articles_in_corpus": len(entry["articles"]),
        }
        rel = _raw_file_for(source, doc_id, raw_index)
        if not rel:
            row.update({"raw_file": None, "status": "không có bản thô để đối chiếu"})
            report.append(row)
            continue
        numbers = raw_article_numbers(source.read_bytes(rel).decode("utf-8", errors="replace"))
        own = set(sequential_article_numbers(numbers))
        covered = entry["own_articles"] & own
        row.update({
            "raw_file": rel,
            "raw_heading_lines": len(numbers),
            "raw_distinct_articles": len(set(numbers)),
            "raw_articles": len(own),
            "articles_matched_in_raw": len(covered),
        })
        if not own:
            row["status"] = "bản thô không có dòng 'Điều N.' ở đầu dòng (định dạng khác), không đo được"
        else:
            ratio = len(covered) / len(own)
            row["coverage_ratio"] = round(ratio, 3)
            row["status"] = "đầy đủ" if ratio >= PARTIAL_COVERAGE_RATIO else "một phần"
            if len(numbers) != len(own):
                row["note"] = (
                    "bản thô có dòng 'Điều N.' của Điều được trích trong nội dung sửa đổi hoặc phụ lục; "
                    "raw_articles chỉ đếm dãy Điều 1, 2, 3... của chính văn bản"
                )
        report.append(row)
    return report


# ------------------------------------------------------------
# Tùy chọn (không mặc định): tách toàn văn từ bản thô
# ------------------------------------------------------------

# Dòng mở đầu phần ký ban hành hoặc phụ lục sau Điều cuối cùng.
_DOCUMENT_TAIL = re.compile(r"^\**\s*(?:Nơi nhận\s*:|TM\.|KT\.|PHỤ LỤC|Phụ lục\b)")
RAW_MAX_CLAUSE_CHARS = 6000


def _cut_document_tail(content: str) -> str:
    lines = content.splitlines()
    for i, line in enumerate(lines):
        if _DOCUMENT_TAIL.match(line.strip()):
            return "\n".join(lines[:i]).strip()
    return content


def expand_from_raw(
    source,
    records: List[Dict[str, Any]],
    requested: List[str],
    warnings: List[str],
    counts: Counter,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Tách toàn bộ Điều/Khoản của văn bản từ bản Markdown thô bằng chính bộ tách đã sinh dữ liệu mẫu
    (batch_generate_all_5w1h.parse_articles/parse_clauses), chỉ cho văn bản qua đủ ba phép kiểm:
    1. Dãy Điều tách được trùng đúng dãy Điều 1, 2, 3... của bản thô (không lẫn Điều được trích dẫn).
    2. Mọi bản ghi JSON sẵn có của văn bản được bộ tách tái tạo y hệt (cùng Điều, Khoản, nội dung).
    3. Không Khoản nào dài quá RAW_MAX_CLAUSE_CHARS ký tự (dấu hiệu lẫn phụ lục, biểu mẫu).
    Trả về (toàn bộ bản ghi sau khi thay văn bản đạt bằng bản tách toàn văn, kết quả kiểm theo văn bản).
    """
    import batch_generate_all_5w1h as chunker  # bộ tách hiện có của dự án

    raw_index: Dict[str, str] = {}
    if source.exists(RAW_INDEX):
        for item in _read_json(source, RAW_INDEX).get("documents", []):
            md_path = str(item.get("md_path") or "")
            if item.get("id") and md_path.startswith("data/"):
                raw_index[item["id"]] = md_path[len("data/"):]

    by_doc: Dict[str, List[Dict[str, Any]]] = OrderedDict()
    for record in records:
        by_doc.setdefault(_record_key(record)[0], []).append(record)
    targets = list(by_doc) if requested == ["all"] else requested
    unknown = [d for d in targets if d not in by_doc]
    if unknown:
        raise CorpusBuildError(f"--include-raw-full: văn bản không có trong dữ liệu đã xử lý: {unknown}")

    replaced: Dict[str, List[Dict[str, Any]]] = {}
    results: List[Dict[str, Any]] = []
    for doc_id in targets:
        result: Dict[str, Any] = {"document_id": doc_id, "accepted": False}
        results.append(result)
        rel = _raw_file_for(source, doc_id, raw_index)
        if not rel or not rel.endswith(".md"):
            result["reason"] = "không có bản Markdown thô"
            continue
        text = source.read_bytes(rel).decode("utf-8")
        _, body = chunker.extract_frontmatter(text)
        articles = chunker.parse_articles(body)
        if articles:
            articles[-1]["content"] = _cut_document_tail(articles[-1]["content"])
        parsed = [article_no_from_title(a["title"]) for a in articles]
        expected = sequential_article_numbers(raw_article_numbers(text))
        if not parsed or parsed != expected:
            result["reason"] = (
                f"dãy Điều tách được ({len(parsed)}) khác dãy Điều của văn bản ({len(expected)}): "
                "có Điều được trích trong nội dung sửa đổi hoặc định dạng tiêu đề khác"
            )
            continue
        produced: List[Tuple[Optional[str], str, str, str]] = []
        for article in articles:
            clauses = chunker.parse_clauses(article["content"]) or [("Phần dẫn", article["content"])]
            for clause_id, clause_text in clauses:
                cleaned = chunker.clean_text_block(clause_text)
                if cleaned:
                    produced.append((article["chapter"], article["title"], clause_id, cleaned))
        produced_keys = {(t, c, x) for _, t, c, x in produced}
        existing = by_doc[doc_id]
        missing = [r for r in existing if (r.get("article"), r.get("clause_id"), r.get("original_text")) not in produced_keys]
        if missing:
            result["reason"] = (
                f"{len(missing)}/{len(existing)} bản ghi JSON không tái tạo được từ bản thô "
                "(dữ liệu đã được chỉnh tay hoặc tách bằng cách khác), giữ nguyên dữ liệu JSON"
            )
            continue
        too_long = [x for _, _, _, x in produced if len(x) > RAW_MAX_CLAUSE_CHARS]
        if too_long:
            result["reason"] = f"{len(too_long)} Khoản dài hơn {RAW_MAX_CLAUSE_CHARS} ký tự (nghi lẫn phụ lục, biểu mẫu)"
            continue
        # Văn bản đạt: dùng thứ tự của bản thô; Khoản đã có trong JSON giữ bản ghi JSON.
        existing_by_key = {(r.get("article"), r.get("clause_id"), r.get("original_text")): r for r in existing}
        meta = existing[0]["document_metadata"]
        ordered: List[Dict[str, Any]] = []
        added = 0
        for chapter, title, clause_id, cleaned in produced:
            record = existing_by_key.get((title, clause_id, cleaned))
            if record is None:
                record = {
                    "document_metadata": meta,
                    "chapter": chapter,
                    "article": title,
                    "clause_id": clause_id,
                    "original_text": cleaned,
                    "_origin": "raw_markdown",
                }
                added += 1
            ordered.append(record)
        replaced[doc_id] = ordered
        result.update({"accepted": True, "raw_file": rel, "articles": len(articles), "records_added": added})
        counts["raw_full_records_added"] += added
    for result in results:
        if not result["accepted"]:
            warnings.append(f"--include-raw-full bỏ qua {result['document_id']}: {result['reason']}.")
    merged = [r for doc_id, group in by_doc.items() for r in replaced.get(doc_id, group)]
    return merged, results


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


# ------------------------------------------------------------
# Chương trình chính
# ------------------------------------------------------------

def build_corpus(
    source,
    amendments_path: Path,
    include_raw_full: Optional[List[str]] = None,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    """Dựng kho từ nguồn; trả về (kho hoặc None nếu có lỗi, báo cáo)."""
    errors: List[str] = []
    warnings: List[str] = []
    stats: Counter = Counter()
    counts: Counter = Counter()
    inputs: Dict[str, Any] = {"source": source.describe()}

    records = load_source_records(source, counts, inputs)
    raw_full_results: List[Dict[str, Any]] = []
    if include_raw_full:
        records, raw_full_results = expand_from_raw(source, records, include_raw_full, warnings, counts)
    documents = build_documents(records, errors, warnings, stats)
    chunks = build_chunks(records, documents, errors, warnings, stats, counts)

    if not amendments_path.is_file():
        raise CorpusBuildError(f"Không tìm thấy file ghi chú sửa đổi: {amendments_path}")
    amend_raw = amendments_path.read_bytes()
    inputs["amendments_file"] = {"path": str(amendments_path), "sha256": _sha256(amend_raw)}
    notes_records = json.loads(amend_raw.decode("utf-8"))
    if not isinstance(notes_records, list):
        raise CorpusBuildError(f"{amendments_path} phải là mảng JSON các bản ghi.")
    counts["amendment_file_records"] = len(notes_records)
    merge_amendments(chunks, documents, notes_records, errors, warnings, stats, counts)

    counts["source_records"] = len(records)
    counts["chunks"] = len(chunks)
    counts["documents"] = len(documents)
    counts["articles"] = len({(c["document_id"], c["article_key"]) for c in chunks})

    corpus = {
        "schema": CORPUS_SCHEMA,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "corpus_sha256": corpus_sha256(chunks),
        "inputs": inputs,
        "documents": list(documents.values()),
        "chunks": chunks,
    }
    errors.extend(validate_corpus(corpus))

    per_document_counts = Counter(c["document_id"] for c in chunks)
    report = {
        "schema": CORPUS_SCHEMA,
        "generated_at": corpus["generated_at"],
        "corpus_sha256": corpus["corpus_sha256"],
        "inputs": inputs,
        "counts": dict(counts),
        "text_fixes": dict(stats),
        "length_stats_chars": {
            "text": _length_stats(len(c["text"]) for c in chunks),
            "embedding_text": _length_stats(len(c["embedding_text"]) for c in chunks),
            "context_text": _length_stats(len(c["context_text"]) for c in chunks),
        },
        "chunks_per_document": dict(per_document_counts),
        "coverage": coverage_report(source, chunks, documents),
        "raw_full": raw_full_results,
        "warnings": warnings,
        "errors": errors,
    }
    return (None if errors else corpus), report


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8", newline="\n") as stream:
        json.dump(data, stream, ensure_ascii=False, indent=1)
        stream.write("\n")
    tmp.replace(path)


def print_summary(report: Dict[str, Any]) -> None:
    counts = report["counts"]
    print(f"Nguồn: {report['inputs']['source']}")
    print(
        f"Bản ghi nguồn: {counts.get('source_records', 0)} (file tổng {counts.get('main_file_records', 0)}, "
        f"thêm từ file theo văn bản {counts.get('per_document_file_added', 0)}/{counts.get('per_document_file_records', 0)})"
    )
    print(
        f"Đoạn trong kho: {counts.get('chunks', 0)} | Điều: {counts.get('articles', 0)} | Văn bản: {counts.get('documents', 0)} | "
        f"bỏ trùng hệt nhau: {counts.get('exact_duplicates_dropped', 0)} | khóa trùng nội dung khác: {counts.get('duplicate_keys_disambiguated', 0)}"
    )
    print(
        f"Ghi chú sửa đổi: khớp {counts.get('amendment_records_matched', 0)}/{counts.get('amendment_file_records', 0)} bản ghi, "
        f"{counts.get('amended_chunks', 0)} đoạn có sửa đổi; chú thích VBHN tách ra: {report['text_fixes'].get('vbhn_footnotes_extracted', 0)}"
    )
    print(f"Độ dài (ký tự): {json.dumps(report['length_stats_chars'], ensure_ascii=False)}")
    for row in report.get("raw_full", []):
        if row["accepted"]:
            print(f"Toàn văn từ bản thô: {row['document_id']} ({row['articles']} Điều, thêm {row['records_added']} đoạn)")
    partial = [r for r in report["coverage"] if r.get("status") == "một phần"]
    print(f"Văn bản chỉ phủ một phần so với bản thô: {len(partial)}/{len(report['coverage'])}")
    for row in partial:
        print(f"  - {row['document_id']}: {row['articles_matched_in_raw']}/{row['raw_articles']} Điều")
    for warning in report["warnings"]:
        print(f"CẢNH BÁO: {warning}")
    for error in report["errors"]:
        print(f"LỖI: {error}", file=sys.stderr)


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Dựng kho rag_corpus_v2 từ dữ liệu luật đã xử lý thành JSON.")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--input-zip", type=Path, help=f"File zip dữ liệu (mặc định {DEFAULT_ZIP} khi không chọn --input-dir).")
    group.add_argument("--input-dir", type=Path, help="Thư mục dữ liệu đã giải nén (chứa processed/ và raw_crawled/).")
    parser.add_argument("--amendments", type=Path, default=DEFAULT_AMENDMENTS, help="File ghi chú sửa đổi của Luật Lâm nghiệp.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument(
        "--include-raw-full",
        nargs="+",
        metavar="DOCUMENT_ID",
        help=(
            "Tùy chọn, mặc định tắt: tách toàn văn các văn bản này từ bản Markdown thô ('all' cho mọi văn bản). "
            "Văn bản không qua phép kiểm chất lượng thì giữ dữ liệu JSON và được ghi trong báo cáo."
        ),
    )
    args = parser.parse_args(argv)

    try:
        source = DirSource(args.input_dir) if args.input_dir else ZipSource(args.input_zip or DEFAULT_ZIP)
        corpus, report = build_corpus(source, args.amendments, args.include_raw_full)
    except CorpusBuildError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1

    _write_json(args.report, report)
    print_summary(report)
    if corpus is None:
        print(f"Kho KHÔNG được ghi vì có {len(report['errors'])} lỗi. Báo cáo: {args.report}", file=sys.stderr)
        return 1
    _write_json(args.output, corpus)
    print(f"Đã ghi kho: {args.output}")
    print(f"Báo cáo: {args.report}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
