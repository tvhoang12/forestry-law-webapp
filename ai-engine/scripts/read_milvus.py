#!/usr/bin/env python3
"""Đọc dữ liệu kho RAG trong Milvus.

    python scripts/read_milvus.py stats                         # số cửa sổ, số đoạn, lược đồ, manifest
    python scripts/read_milvus.py provinces                     # số đoạn theo tỉnh và theo loại nội dung
    python scripts/read_milvus.py list --province "Đồng Nai"    # liệt kê đoạn (lọc --province/--document/--kind)
    python scripts/read_milvus.py document nd_156_2018_nd_cp    # toàn bộ đoạn của một văn bản
    python scripts/read_milvus.py search "thẩm quyền giao rừng" # tìm theo vector (cần EMBEDDING_MODEL_NAME)

Kết nối: MILVUS_URL (mặc định http://localhost:19530), MILVUS_COLLECTION (mặc định luat_lam_nghiep_v3).
Trên server: docker compose exec ai-service python scripts/read_milvus.py stats
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter

FIELDS = ["chunk_id", "document_id", "document_number", "province", "content_kind", "legal_status",
          "article_title", "clause_id", "window_index", "window_count", "text"]
PREFIXES = "abcdefghijklmnopqrstuvwxyz0123456789"
LIMIT = 16384


def client():
    from pymilvus import MilvusClient

    return MilvusClient(uri=os.environ.get("MILVUS_URL", "http://localhost:19530")), \
        os.environ.get("MILVUS_COLLECTION", "luat_lam_nghiep_v3")


def quote(value: str) -> str:
    return json.dumps(value, ensure_ascii=False)


def build_filter(args, first_window: bool = True) -> str:
    parts = ["window_index == 0"] if first_window else []
    if getattr(args, "province", None):
        parts.append(f"province == {quote(args.province)}")
    if getattr(args, "document", None):
        parts.append(f"document_id == {quote(args.document)}")
    if getattr(args, "kind", None):
        parts.append(f"content_kind == {quote(args.kind)}")
    return " and ".join(parts) or "id >= 0"


def query_all(cli, name, expr, fields):
    rows = []
    for prefix in PREFIXES:
        rows += cli.query(collection_name=name, filter=f'{expr} and document_id like "{prefix}%"',
                          output_fields=fields, limit=LIMIT)
    return rows


def show(row, width):
    text = " ".join(str(row.get("text", "")).split())
    print(f"- {row['chunk_id']} | {row.get('province') or 'Trung ương'} | {row.get('content_kind')} | "
          f"{row.get('legal_status')}\n  {row.get('article_title')} — {row.get('clause_id')}\n  {text[:width]}")


def cmd_stats(cli, name, args):
    cli.load_collection(name)
    info = cli.describe_collection(name)
    windows = cli.get_collection_stats(name)["row_count"]
    chunks = len(query_all(cli, name, "window_index == 0", ["chunk_id"]))
    print(f"Collection: {name}\nSố cửa sổ (dòng): {windows}\nSố đoạn: {chunks}")
    try:
        manifest = json.loads(info.get("description") or "{}")
        print("Manifest:", json.dumps(manifest, ensure_ascii=False, indent=1))
    except ValueError:
        pass
    print("Trường:")
    for f in info["fields"]:
        print(f"  - {f['name']:<20} {f['type']} {f.get('params', {})}")


def cmd_provinces(cli, name, args):
    rows = query_all(cli, name, "window_index == 0", ["province", "content_kind", "document_id"])
    by_prov = Counter(r["province"] or "Trung ương" for r in rows)
    docs = {}
    for r in rows:
        docs.setdefault(r["province"] or "Trung ương", set()).add(r["document_id"])
    print("| Tỉnh, thành | Văn bản | Đoạn |\n|---|---|---|")
    for prov, n in by_prov.most_common():
        print(f"| {prov} | {len(docs[prov])} | {n} |")
    print("\nTheo loại nội dung:", dict(Counter(r["content_kind"] for r in rows)))


def cmd_list(cli, name, args):
    rows = query_all(cli, name, build_filter(args), FIELDS)
    rows.sort(key=lambda r: (r["document_id"], r["chunk_id"]))
    print(f"{len(rows)} đoạn")
    for row in rows[:args.limit]:
        show(row, args.width)


def cmd_document(cli, name, args):
    args.document = args.document_id
    args.limit = args.limit or 100000
    cmd_list(cli, name, args)


def cmd_search(cli, name, args):
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(os.environ["EMBEDDING_MODEL_NAME"], device="cpu")
    vector = model.encode([args.query], normalize_embeddings=True).tolist()
    cli.load_collection(name)
    expr = build_filter(args, first_window=False)
    hits = cli.search(collection_name=name, data=vector, limit=args.limit, output_fields=FIELDS,
                      filter=None if expr == "id >= 0" else expr, search_params={"metric_type": "COSINE"})[0]
    for hit in hits:
        entity = hit.get("entity", hit)
        print(f"[{hit['distance']:.3f}]", end=" ")
        show(entity, args.width)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="command", required=True)
    sub.add_parser("stats")
    sub.add_parser("provinces")
    for cmd in ("list", "document", "search"):
        p = sub.add_parser(cmd)
        if cmd == "document":
            p.add_argument("document_id")
        if cmd == "search":
            p.add_argument("query")
        p.add_argument("--province")
        p.add_argument("--kind", choices=["dieu_khoan", "lien_quan"])
        if cmd != "document":
            p.add_argument("--document")
        p.add_argument("--limit", type=int, default=0 if cmd == "document" else 20)
        p.add_argument("--width", type=int, default=300, help="Số ký tự nội dung hiển thị mỗi đoạn.")
    args = ap.parse_args()
    cli, name = client()
    {"stats": cmd_stats, "provinces": cmd_provinces, "list": cmd_list,
     "document": cmd_document, "search": cmd_search}[args.command](cli, name, args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
