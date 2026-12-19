"""Kho dữ liệu RAG một file: ai-engine/corpus/rag_corpus.json (lược đồ rag_corpus_v3)."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional

from src.services.legal_text import (
    CORPUS_SCHEMA,
    MILVUS_VARCHAR_LIMITS,
    embedding_header,
    format_chunk_context,
    make_chunk_id,
    make_citation,
    text_bytes,
)

AI_ENGINE_DIR = Path(__file__).resolve().parents[2]
DEFAULT_CORPUS_PATH = AI_ENGINE_DIR / "corpus" / "rag_corpus.json"

DOCUMENT_REQUIRED = ("document_id", "document_type", "document_number", "document_label", "document_title")
DOCUMENT_FIELDS_ON_CHUNK = (
    "document_type", "document_number", "document_label", "document_title",
    "issuing_authority", "effective_date", "legal_status", "province", "content_kind",
)
CHUNK_STORED_FIELDS = (
    "chunk_id", "document_id", "chapter", "article_no", "article_key", "article_title", "article_source_doc",
    "clause_id", "clause_key", "position", "text", "amendment", "vbhn_footnotes",
)
CHUNK_REQUIRED = (
    "chunk_id", "document_id", "document_type", "document_number", "document_label", "document_title",
    "article_no", "article_key", "article_title", "clause_id", "clause_key", "citation",
    "text", "embedding_text", "context_text",
)
DOCUMENT_SOURCES = ("raw_markdown", "processed_json")
EXAMPLE_FIELDS = ("document_id", "article_key", "status", "text")
EXAMPLE_STATUSES = ("draft", "reviewed")
EXAMPLE_MAX_CHARS = 1500


class CorpusFileError(RuntimeError):
    """File kho không đọc được, sai lược đồ hoặc đã bị sửa sau khi dựng."""


def compact_chunk(chunk: Dict[str, Any]) -> Dict[str, Any]:
    """Chỉ giữ trường lưu trong file; bỏ trường rỗng (trừ position)."""
    return {
        name: chunk[name]
        for name in CHUNK_STORED_FIELDS
        if name in chunk and (name == "position" or chunk[name] not in ("", None, [], {}))
    }


def expand_chunk(chunk: Dict[str, Any], document: Dict[str, Any]) -> Dict[str, Any]:
    """Đoạn đủ trường như dòng Milvus: thêm thông tin văn bản, trích dẫn, embedding_text (đầu vào embedding) và context_text (ngữ cảnh đọc riêng cho LLM), cùng nguồn (origin) của văn bản."""
    full: Dict[str, Any] = dict(chunk)
    for name in DOCUMENT_FIELDS_ON_CHUNK:
        full[name] = document.get(name, "")
    full["content_kind"] = full["content_kind"] or "dieu_khoan"
    full.setdefault("chapter", "")
    full.setdefault("article_source_doc", "")
    label = document["document_label"]
    full["citation"] = make_citation(chunk["clause_id"], chunk["article_title"], label)
    full["embedding_text"] = f"{embedding_header(label, chunk['article_title'], chunk['clause_id'])}\n{chunk['text']}"
    full["context_text"] = format_chunk_context(
        label, full["chapter"], chunk["article_title"], chunk["clause_id"], chunk["text"]
    )
    full["origin"] = document.get("source", "")
    return full


def expand_chunks(documents: Iterable[Dict[str, Any]], chunks: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    by_id = {d["document_id"]: d for d in documents}
    out = []
    for chunk in chunks:
        document = by_id.get(chunk.get("document_id"))
        if document is None:
            raise CorpusFileError(f"{chunk.get('chunk_id')}: document_id '{chunk.get('document_id')}' không có trong documents.")
        out.append(expand_chunk(chunk, document))
    return out


def compact_example(example: Dict[str, Any]) -> Dict[str, Any]:
    return {name: example[name] for name in EXAMPLE_FIELDS if name in example}


def corpus_sha256(
    documents: List[Dict[str, Any]],
    chunks: List[Dict[str, Any]],
    examples: Optional[List[Dict[str, Any]]] = None,
) -> str:
    """sha256 của nội dung kho (văn bản và đoạn ở dạng gọn), không tính thời điểm dựng hay báo cáo."""
    content: Dict[str, Any] = {"documents": documents, "chunks": [compact_chunk(c) for c in chunks]}
    if examples:
        content["examples"] = [compact_example(e) for e in examples]
    canonical = json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def validate_corpus(corpus: Dict[str, Any]) -> List[str]:
    """Kiểm tra kho đã mở rộng (documents + chunks đủ trường); trả về danh sách lỗi, rỗng là hợp lệ: lược đồ, trường bắt buộc, chunk_id trùng hoặc không khớp khóa, văn bản không tồn tại, vị trí trùng trong một văn bản, giới hạn VARCHAR của Milvus."""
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
    for doc in documents:
        missing = [k for k in DOCUMENT_REQUIRED if not str(doc.get(k) or "").strip()]
        if missing:
            errors.append(f"Văn bản {doc.get('document_id')}: thiếu {missing}.")
        if "source" in doc and doc["source"] not in DOCUMENT_SOURCES:
            errors.append(f"Văn bản {doc.get('document_id')}: source '{doc['source']}' không hợp lệ.")
    doc_set = set(doc_ids)

    seen: Dict[str, int] = {}
    positions: Dict[tuple, str] = {}
    for i, chunk in enumerate(chunks):
        cid = chunk.get("chunk_id") or f"#{i}"
        for name in CHUNK_REQUIRED:
            if not str(chunk.get(name) or "").strip():
                errors.append(f"{cid}: thiếu hoặc rỗng trường '{name}'.")
        if not isinstance(chunk.get("position"), int):
            errors.append(f"{cid}: 'position' phải là số nguyên.")
        else:
            key = (chunk.get("document_id"), chunk["position"])
            if key in positions:
                errors.append(f"{cid}: position {chunk['position']} trùng với {positions[key]}.")
            positions[key] = cid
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
    errors.extend(validate_examples(corpus.get("examples") or [], chunks))
    return errors


def validate_examples(examples: List[Dict[str, Any]], chunks: Iterable[Dict[str, Any]]) -> List[str]:
    if not isinstance(examples, list):
        return ["examples phải là danh sách."]
    articles = {(c.get("document_id"), c.get("article_key")) for c in chunks}
    errors: List[str] = []
    seen = set()
    for i, example in enumerate(examples):
        if not isinstance(example, dict):
            errors.append(f"Ví dụ #{i}: phải là object.")
            continue
        key = (example.get("document_id"), example.get("article_key"))
        name = f"Ví dụ {key[0]}::D{key[1]}"
        missing = [f for f in EXAMPLE_FIELDS if not str(example.get(f) or "").strip()]
        if missing:
            errors.append(f"{name}: thiếu hoặc rỗng trường {missing}.")
        if example.get("status") and example["status"] not in EXAMPLE_STATUSES:
            errors.append(f"{name}: status '{example['status']}' không hợp lệ (chọn {list(EXAMPLE_STATUSES)}).")
        if len(str(example.get("text") or "")) > EXAMPLE_MAX_CHARS:
            errors.append(f"{name}: dài {len(example['text'])} ký tự, vượt {EXAMPLE_MAX_CHARS}.")
        if key in seen:
            errors.append(f"{name}: trùng, mỗi Điều chỉ có một ví dụ.")
        seen.add(key)
        if key not in articles:
            errors.append(f"{name}: Điều không có trong kho.")
    return errors


def load_corpus(path: Path = DEFAULT_CORPUS_PATH, verify_hash: bool = True) -> Dict[str, Any]:
    """Đọc file kho, trả về kho với `chunks` đã mở rộng đủ trường."""
    path = Path(path)
    if not path.is_file():
        raise CorpusFileError(f"Không tìm thấy file kho {path}.")
    try:
        with path.open(encoding="utf-8") as stream:
            data = json.load(stream)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise CorpusFileError(f"{path} không phải JSON UTF-8 hợp lệ: {exc}") from exc
    if data.get("schema") != CORPUS_SCHEMA:
        raise CorpusFileError(f"{path} có schema '{data.get('schema')}', cần '{CORPUS_SCHEMA}'.")
    documents = data.get("documents") or []
    chunks = data.get("chunks") or []
    if not chunks:
        raise CorpusFileError(f"{path} không có đoạn nào.")
    examples = data.get("examples") or []
    if verify_hash:
        actual = corpus_sha256(documents, chunks, examples)
        if actual != data.get("corpus_sha256"):
            raise CorpusFileError(
                f"corpus_sha256 của {path} không khớp nội dung (file đã bị sửa sau khi dựng); "
                "sửa dữ liệu nguồn rồi chạy lại scripts/build_rag_corpus.py."
            )
    corpus = dict(data)
    corpus["chunks"] = expand_chunks(documents, chunks)
    corpus["examples"] = examples
    return corpus


def _line(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def write_corpus(path: Path, corpus: Dict[str, Any]) -> None:
    """Ghi kho (chunks gọn hoặc đủ trường đều được, chỉ trường lưu trữ được ghi) theo thứ tự khóa cố định; ghi ra file tạm rồi đổi tên để không bao giờ để lại file ghi dở."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    head_keys = [k for k in ("schema", "generated_at", "corpus_sha256", "sources") if k in corpus]
    lines = ["{"]
    for key in head_keys:
        lines.append(f"{_line(key)}: {json.dumps(corpus[key], ensure_ascii=False, indent=1)},")
    sections = [("documents", corpus["documents"]), ("chunks", [compact_chunk(c) for c in corpus["chunks"]])]
    if corpus.get("examples"):
        sections.append(("examples", [compact_example(e) for e in corpus["examples"]]))
    for key, items in sections:
        lines.append(f"{_line(key)}: [")
        lines.extend(f"{_line(item)}{',' if i + 1 < len(items) else ''}" for i, item in enumerate(items))
        lines.append("],")
    lines.append(f"{_line('report')}: {json.dumps(corpus.get('report', {}), ensure_ascii=False, indent=1)}")
    lines.append("}")
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8", newline="\n") as stream:
        stream.write("\n".join(lines) + "\n")
    tmp.replace(path)
