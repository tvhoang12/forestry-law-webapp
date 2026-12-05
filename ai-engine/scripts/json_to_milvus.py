#!/usr/bin/env python3
"""
Nạp kho rag_corpus_v2 vào Milvus, chia cửa sổ theo token để không đoạn nào bị cắt khi nhúng (B16).

Mô hình embedding (EMBEDDING_MODEL_NAME, mặc định paraphrase-multilingual-MiniLM-L12-v2) chỉ đọc
max_seq_length token (128) và bỏ qua phần sau mà không báo. Script dùng chính tokenizer của mô hình:
- đoạn vừa giới hạn: một cửa sổ = tiêu đề ngữ cảnh + toàn bộ nội dung;
- đoạn dài: chia nội dung thành nhiều cửa sổ, cửa sổ nào cũng lặp lại tiêu đề (văn bản | Điều | Khoản),
  hai cửa sổ liền nhau gối lên nhau --overlap token; mỗi cửa sổ kiểm lại bằng tokenizer cho chắc vừa giới hạn.
Mỗi cửa sổ là một dòng Milvus mang chunk_id của đoạn cha và đủ các trường của đoạn (dịch vụ truy hồi
đọc các dòng window_index = 0 để dựng kho trong bộ nhớ cho BM25 và ghép ngữ cảnh).

Collection lấy tên từ MILVUS_COLLECTION (khuyến nghị tên mới, ví dụ luat_lam_nghiep_v2). Collection đã tồn tại
thì dừng với lỗi, trừ khi có --recreate. Chỉ mục HNSW, độ đo COSINE (M=8, efConstruction=64).
Mô tả collection chứa manifest JSON (schema, corpus_sha256, số đoạn, số cửa sổ, mô hình, max_seq_length)
để dịch vụ kiểm tra collection khớp kho và mô hình đang chạy.

Chạy:  python -X utf8 scripts/json_to_milvus.py [--corpus PATH] [--recreate] [--overlap 32]
       python -X utf8 scripts/json_to_milvus.py --count-only [--legacy-json data/processed/all_documents_5w1h.json]
Biến môi trường bắt buộc: MILVUS_URL, MILVUS_COLLECTION, EMBEDDING_MODEL_NAME (HF_HOME cho bộ đệm mô hình).
"""

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.services.legal_text import (  # noqa: E402
    CORPUS_SCHEMA,
    MILVUS_VARCHAR_LIMITS,
    embedding_header,
    text_bytes,
)

DEFAULT_CORPUS = BASE_DIR / "data" / "processed" / "rag_corpus_v2.json"
DEFAULT_OVERLAP = 32
MAX_HEADER_TOKENS = 48
INSERT_BATCH = 256
ENCODE_BATCH = 32
HNSW_PARAMS = {"M": 8, "efConstruction": 64}

# Trường cấp đoạn lưu ở mọi cửa sổ (VARCHAR trừ position). Thứ tự này là thứ tự cột khi insert.
CHUNK_VARCHAR_FIELDS = (
    "chunk_id", "document_id", "document_type", "document_number", "document_label", "document_title",
    "issuing_authority", "effective_date", "legal_status", "chapter",
    "article_no", "article_key", "article_title", "article_source_doc",
    "clause_id", "clause_key", "citation", "text",
)


class IngestError(RuntimeError):
    pass


# ------------------------------------------------------------
# Chia cửa sổ theo token (thuần Python, kiểm thử bằng tokenizer giả)
# ------------------------------------------------------------

class TokenizerAdapter:
    """Giao diện tokenizer tối thiểu: vị trí ký tự của từng token và số token kể cả token đặc biệt."""

    def spans(self, text: str) -> List[Tuple[int, int]]:
        raise NotImplementedError

    def count(self, text: str) -> int:
        raise NotImplementedError


class HFTokenizerAdapter(TokenizerAdapter):
    """Bọc tokenizer Hugging Face (fast) của mô hình sentence-transformers."""

    def __init__(self, tokenizer):
        if not getattr(tokenizer, "is_fast", False):
            raise IngestError("Cần tokenizer 'fast' của Hugging Face để lấy offset_mapping.")
        self._tok = tokenizer

    def spans(self, text: str) -> List[Tuple[int, int]]:
        encoded = self._tok(text, add_special_tokens=False, return_offsets_mapping=True)
        return [(int(a), int(b)) for a, b in encoded["offset_mapping"] if b > a]

    def count(self, text: str) -> int:
        return len(self._tok(text, add_special_tokens=True)["input_ids"])


def split_windows(
    header: str,
    body: str,
    tokenizer: TokenizerAdapter,
    max_tokens: int,
    overlap: int = DEFAULT_OVERLAP,
    max_header_tokens: int = MAX_HEADER_TOKENS,
) -> List[str]:
    """
    Chia `body` thành các cửa sổ `header\\nphần nội dung` sao cho mỗi cửa sổ <= max_tokens token
    (đếm bằng tokenizer, gồm token đặc biệt). Hai cửa sổ liền nhau gối lên nhau `overlap` token.
    Tiêu đề quá max_header_tokens token thì rút ngắn (đủ trường đầy đủ vẫn nằm trong dòng Milvus).
    """
    body = body.strip()
    if not body:
        raise IngestError("Nội dung đoạn rỗng, không nhúng được.")
    whole = f"{header}\n{body}"
    if tokenizer.count(whole) <= max_tokens:
        return [whole]

    header_spans = tokenizer.spans(header)
    if len(header_spans) > max_header_tokens:
        header = header[: header_spans[max_header_tokens - 1][1]].rstrip() + "…"
    special = tokenizer.count("")
    header_tokens = tokenizer.count(f"{header}\n") - special
    budget = max_tokens - special - header_tokens
    if budget <= overlap:
        raise IngestError(
            f"Tiêu đề chiếm {header_tokens} token, chỉ còn {budget} token cho nội dung (overlap={overlap}); "
            "giảm --overlap hoặc rút ngắn tiêu đề."
        )

    spans = tokenizer.spans(body)
    windows: List[str] = []
    start = 0
    while start < len(spans):
        end = min(start + budget, len(spans))
        while True:
            text = f"{header}\n{body[spans[start][0]:spans[end - 1][1]]}"
            if tokenizer.count(text) <= max_tokens:
                break
            end -= 1  # tách từ ở chỗ nối có thể sinh thêm token; lùi đến khi vừa
            if end <= start:
                raise IngestError("Không tạo được cửa sổ vừa giới hạn token.")
        windows.append(text)
        if end >= len(spans):
            break
        start = max(end - overlap, start + 1)
    return windows


def chunk_windows(
    chunk: Dict[str, Any],
    tokenizer: TokenizerAdapter,
    max_tokens: int,
    overlap: int,
) -> List[str]:
    header = embedding_header(chunk["document_label"], chunk["article_title"], chunk["clause_id"])
    expected = f"{header}\n{chunk['text']}"
    if chunk.get("embedding_text") != expected:
        raise IngestError(f"{chunk['chunk_id']}: embedding_text không khớp tiêu đề + text; hãy dựng lại kho.")
    return split_windows(header, chunk["text"], tokenizer, max_tokens, overlap)


def plan_windows(
    chunks: Sequence[Dict[str, Any]],
    tokenizer: TokenizerAdapter,
    max_tokens: int,
    overlap: int,
) -> Tuple[List[Tuple[Dict[str, Any], int, int, str]], Dict[str, Any]]:
    """Trả về [(đoạn, window_index, window_count, window_text)] và thống kê token."""
    plan: List[Tuple[Dict[str, Any], int, int, str]] = []
    over_limit = 0
    window_counts: Dict[int, int] = {}
    token_lengths: List[int] = []
    for chunk in chunks:
        length = tokenizer.count(chunk["embedding_text"])
        token_lengths.append(length)
        if length > max_tokens:
            over_limit += 1
        windows = chunk_windows(chunk, tokenizer, max_tokens, overlap)
        window_counts[len(windows)] = window_counts.get(len(windows), 0) + 1
        for idx, text in enumerate(windows):
            if text_bytes(text) > MILVUS_VARCHAR_LIMITS["window_text"]:
                raise IngestError(f"{chunk['chunk_id']}: cửa sổ {idx} vượt giới hạn byte của window_text.")
            plan.append((chunk, idx, len(windows), text))
    token_lengths.sort()
    stats = {
        "chunks": len(chunks),
        "windows": len(plan),
        "max_seq_length": max_tokens,
        "overlap": overlap,
        "chunks_over_limit": over_limit,
        "windows_per_chunk": dict(sorted(window_counts.items())),
        "embedding_text_tokens": {
            "p50": token_lengths[len(token_lengths) // 2] if token_lengths else 0,
            "max": token_lengths[-1] if token_lengths else 0,
        },
    }
    return plan, stats


# ------------------------------------------------------------
# Kho
# ------------------------------------------------------------

def load_corpus(path: Path) -> Dict[str, Any]:
    if not path.is_file():
        raise IngestError(f"Không tìm thấy kho {path}. Chạy bước build trước.")
    with path.open(encoding="utf-8") as stream:
        corpus = json.load(stream)
    if corpus.get("schema") != CORPUS_SCHEMA or not corpus.get("chunks"):
        raise IngestError(f"{path} không phải kho {CORPUS_SCHEMA} hợp lệ.")
    return corpus


def row_values(chunk: Dict[str, Any], window_index: int, window_count: int, window_text: str) -> Dict[str, Any]:
    row: Dict[str, Any] = {}
    for name in CHUNK_VARCHAR_FIELDS:
        value = str(chunk.get(name) or "")
        if text_bytes(value) > MILVUS_VARCHAR_LIMITS[name]:
            raise IngestError(f"{chunk['chunk_id']}: trường '{name}' vượt {MILVUS_VARCHAR_LIMITS[name]} byte.")
        row[name] = value
    row["position"] = int(chunk["position"])
    row["window_index"] = window_index
    row["window_count"] = window_count
    row["window_text"] = window_text
    return row


def _require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise IngestError(f"Thiếu biến môi trường {name}.")
    return value


def load_embedding_model():
    from sentence_transformers import SentenceTransformer

    model_name = _require_env("EMBEDDING_MODEL_NAME")
    cache_dir = os.environ.get("HF_HOME") or None
    print(f"⏳ Nạp mô hình embedding {model_name} (bộ đệm: {cache_dir or 'mặc định'})...")
    model = SentenceTransformer(model_name, cache_folder=cache_dir, device="cpu")
    max_tokens = getattr(model, "max_seq_length", None)
    if not isinstance(max_tokens, int) or max_tokens <= 0:
        raise IngestError("Mô hình không khai báo max_seq_length.")
    dimension = model.get_sentence_embedding_dimension()
    if not dimension:
        raise IngestError("Mô hình không khai báo số chiều vector.")
    return model_name, model, HFTokenizerAdapter(model.tokenizer), max_tokens, int(dimension)


def count_legacy(path: Path, tokenizer: TokenizerAdapter, max_tokens: int) -> Dict[str, Any]:
    """Số bản ghi của kho cũ có embedding_text (đã cắt 2.000 ký tự như script cũ) dài hơn giới hạn token."""
    with path.open(encoding="utf-8") as stream:
        records = json.load(stream)
    over = sum(1 for r in records if tokenizer.count(str(r.get("embedding_text") or r.get("search_text") or "")[:2000]) > max_tokens)
    return {"legacy_file": str(path), "records": len(records), "embedding_text_over_limit": over}


# ------------------------------------------------------------
# Milvus
# ------------------------------------------------------------

def build_schema(dimension: int, manifest: Dict[str, Any]):
    from pymilvus import CollectionSchema, DataType, FieldSchema

    fields = [FieldSchema(name="id", dtype=DataType.INT64, is_primary=True, auto_id=True)]
    for name in CHUNK_VARCHAR_FIELDS:
        fields.append(FieldSchema(name=name, dtype=DataType.VARCHAR, max_length=MILVUS_VARCHAR_LIMITS[name]))
    fields += [
        FieldSchema(name="position", dtype=DataType.INT64),
        FieldSchema(name="window_index", dtype=DataType.INT64),
        FieldSchema(name="window_count", dtype=DataType.INT64),
        FieldSchema(name="window_text", dtype=DataType.VARCHAR, max_length=MILVUS_VARCHAR_LIMITS["window_text"]),
        FieldSchema(name="vector", dtype=DataType.FLOAT_VECTOR, dim=dimension),
    ]
    return CollectionSchema(fields, description=json.dumps(manifest, ensure_ascii=False, separators=(",", ":")))


def ingest(corpus_path: Path, recreate: bool, overlap: int) -> Dict[str, Any]:
    from pymilvus import Collection, connections, utility

    corpus = load_corpus(corpus_path)
    chunks = corpus["chunks"]
    milvus_url = _require_env("MILVUS_URL")
    collection_name = _require_env("MILVUS_COLLECTION")

    model_name, model, tokenizer, max_tokens, dimension = load_embedding_model()
    plan, stats = plan_windows(chunks, tokenizer, max_tokens, overlap)
    print(
        f"   => {stats['chunks']} đoạn, {stats['chunks_over_limit']} đoạn dài hơn {max_tokens} token, "
        f"chia thành {stats['windows']} cửa sổ (overlap {overlap}); phân bố số cửa sổ/đoạn: {stats['windows_per_chunk']}"
    )

    print(f"⏳ Kết nối Milvus {milvus_url}...")
    connections.connect(alias="default", uri=milvus_url)
    if utility.has_collection(collection_name):
        if not recreate:
            raise IngestError(
                f"Collection '{collection_name}' đã tồn tại. Thêm --recreate để xóa và nạp lại, "
                "hoặc đặt MILVUS_COLLECTION sang tên mới."
            )
        print(f"   => Xóa collection '{collection_name}' (--recreate)...")
        utility.drop_collection(collection_name)

    manifest = {
        "schema": CORPUS_SCHEMA,
        "corpus_sha256": corpus["corpus_sha256"],
        "chunks": stats["chunks"],
        "windows": stats["windows"],
        "embedding_model": model_name,
        "max_seq_length": max_tokens,
        "window_overlap": overlap,
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    collection = Collection(collection_name, build_schema(dimension, manifest))
    print(f"   => Đã tạo collection '{collection_name}'.")

    print("⏳ Nhúng và nạp các cửa sổ...")
    column_names = list(CHUNK_VARCHAR_FIELDS) + ["position", "window_index", "window_count", "window_text"]
    for start in range(0, len(plan), INSERT_BATCH):
        batch = plan[start:start + INSERT_BATCH]
        rows = [row_values(chunk, idx, count, text) for chunk, idx, count, text in batch]
        vectors = model.encode(
            [r["window_text"] for r in rows],
            batch_size=ENCODE_BATCH,
            normalize_embeddings=True,
            show_progress_bar=False,
        ).tolist()
        columns = [[r[name] for r in rows] for name in column_names] + [vectors]
        collection.insert(columns)
        print(f"   => {min(start + len(batch), len(plan))}/{len(plan)} cửa sổ")

    collection.flush()
    if collection.num_entities != len(plan):
        raise IngestError(f"Milvus báo {collection.num_entities} dòng, mong đợi {len(plan)}.")
    collection.create_index(
        field_name="vector",
        index_params={"metric_type": "COSINE", "index_type": "HNSW", "params": HNSW_PARAMS},
    )
    collection.load()
    print(f"✅ Đã nạp {len(plan)} cửa sổ của {len(chunks)} đoạn vào '{collection_name}'.")
    return {"collection": collection_name, **stats}


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Nạp kho rag_corpus_v2 vào Milvus theo cửa sổ token.")
    parser.add_argument("--corpus", type=Path, default=DEFAULT_CORPUS)
    parser.add_argument("--recreate", action="store_true", help="Xóa collection cùng tên nếu đã có rồi nạp lại.")
    parser.add_argument("--overlap", type=int, default=DEFAULT_OVERLAP, help="Số token gối giữa hai cửa sổ liền nhau.")
    parser.add_argument("--count-only", action="store_true", help="Chỉ đếm token và cửa sổ, không ghi Milvus.")
    parser.add_argument("--legacy-json", type=Path, help="Kèm --count-only: đếm bản ghi kho cũ có embedding_text vượt giới hạn token.")
    args = parser.parse_args(argv)
    if args.overlap < 0:
        parser.error("--overlap phải >= 0")

    try:
        if args.count_only:
            corpus = load_corpus(args.corpus)
            _, _, tokenizer, max_tokens, _ = load_embedding_model()
            _, stats = plan_windows(corpus["chunks"], tokenizer, max_tokens, args.overlap)
            if args.legacy_json:
                stats["legacy"] = count_legacy(args.legacy_json, tokenizer, max_tokens)
            print(json.dumps(stats, ensure_ascii=False, indent=1))
            return 0
        ingest(args.corpus, args.recreate, args.overlap)
        return 0
    except IngestError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
