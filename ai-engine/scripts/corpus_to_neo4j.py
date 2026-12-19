#!/usr/bin/env python3
"""Nạp kho rag_corpus_v3 (corpus/rag_corpus.json) vào Neo4j (thay update_neo4j_comprehensive.py và json_to_neo4j.py, B13)."""

import argparse
import os
import re
import unicodedata
import sys
from collections import OrderedDict
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.services import corpus_store  # noqa: E402
from src.services.legal_text import CORPUS_SCHEMA, dieu_node_id, unique  # noqa: E402

DEFAULT_CORPUS = corpus_store.DEFAULT_CORPUS_PATH
MANAGED_LABELS = ("VanBan", "Chuong", "Dieu", "Khoan", "Luat", "VanBanSuaDoi", "CoQuan", "Tinh", "VanBanLienQuan", "DoanPhiDieu")
RELATED_KIND = "lien_quan"
_DOC_NUMBER = re.compile(r"\b\d{1,4}[A-Za-z]?/(?:\d{4}/)?(?:VBHN-)?[A-ZĐ]{1,6}(?:-[A-ZĐ]{1,10})*\d{0,2}\b")
_REPEAL = re.compile(r"bãi bỏ|thay thế|hết hiệu lực|ngưng hiệu lực", re.IGNORECASE)


def _number_key(number: str) -> str:
    return re.sub(r"[^0-9A-Z]", "", unicodedata.normalize("NFC", number).upper().replace("Đ", "D"))
WRITE_BATCH = 500
VBHN_NOTE_PREFIX = "Ghi chú văn bản hợp nhất: "


class GraphLoadError(RuntimeError):
    pass


def chapter_node_id(document_id: str, chapter: str) -> str:
    return f"{document_id}::C::{' '.join(chapter.split())}"


def build_graph(corpus: Dict[str, Any]) -> Dict[str, List[Dict[str, Any]]]:
    """Chuyển kho (chunks đã mở rộng đủ trường, như corpus_store.load_corpus trả về) thành danh sách nút và quan hệ (thuần Python, kiểm thử được không cần Neo4j)."""
    if corpus.get("schema") != CORPUS_SCHEMA:
        raise GraphLoadError(f"Kho không phải {CORPUS_SCHEMA}.")
    documents = {d["document_id"]: d for d in corpus["documents"]}

    vanban = [
        {
            "id": d["document_id"],
            "so_hieu": d["document_number"],
            "loai": d["document_type"],
            "ten": d["document_title"],
            "nhan": d["document_label"],
            "co_quan_ban_hanh": d.get("issuing_authority", ""),
            "ngay_ban_hanh": d.get("issued_date", ""),
            "ngay_hieu_luc": d.get("effective_date", ""),
            "tinh_trang": d.get("legal_status", ""),
            "tinh": d.get("province", ""),
            "pham_vi": "Địa phương" if d.get("province") else "Trung ương",
            "loai_noi_dung": d.get("content_kind") or "dieu_khoan",
        }
        for d in corpus["documents"]
    ]
    by_number = {_number_key(d["document_number"]): d["document_id"] for d in corpus["documents"] if d.get("document_number")}
    references: "OrderedDict[tuple, Dict[str, Any]]" = OrderedDict()
    for chunk in corpus["chunks"]:
        for m in _DOC_NUMBER.finditer(chunk["text"]):
            target = by_number.get(_number_key(m.group(0)))
            if not target or target == chunk["document_id"]:
                continue
            window = chunk["text"][max(0, m.start() - 120):m.start()]
            key = (chunk["document_id"], target)
            rel = references.setdefault(key, {"from": key[0], "to": target, "loai": "dẫn chiếu", "so_lan": 0})
            rel["so_lan"] += 1
            if _REPEAL.search(window):
                rel["loai"] = "bãi bỏ/thay thế"
    doc_amends = [
        {"from": d["document_id"], "to": d["amends_document_id"], "so_hieu_dich": d.get("amends_document_number", "")}
        for d in corpus["documents"]
        if d.get("amends_document_id")
    ]

    chapters: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
    articles: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
    clauses: List[Dict[str, Any]] = []
    amend_rels: "OrderedDict[tuple, Dict[str, Any]]" = OrderedDict()
    notes: Dict[str, List[str]] = {}

    for chunk in corpus["chunks"]:
        doc_id = chunk["document_id"]
        if doc_id not in documents:
            raise GraphLoadError(f"{chunk['chunk_id']}: văn bản {doc_id} không có trong documents.")
        dieu_id = dieu_node_id(doc_id, chunk["article_key"])
        chapter = (chunk.get("chapter") or "").strip()
        chapter_id = chapter_node_id(doc_id, chapter) if chapter else ""
        if chapter_id and chapter_id not in chapters:
            chapters[chapter_id] = {"id": chapter_id, "ten": chapter, "document_id": doc_id}

        article = articles.get(dieu_id)
        if article is None:
            article = articles[dieu_id] = {
                "id": dieu_id,
                "document_id": doc_id,
                "so_dieu": chunk["article_no"],
                "ten_dieu": chunk["article_title"],
                "chapter_id": chapter_id,
                "van_ban_nguon": chunk.get("article_source_doc", ""),
                "is_amended": False,
                "amended_by": [],
                "amendment_type": [],
                "effective_from": [],
            }
            notes[dieu_id] = []

        clauses.append({
            "id": chunk["chunk_id"],
            "dieu_id": dieu_id,
            "ten": chunk["clause_id"],
            "noi_dung": chunk["text"],
            "vi_tri": chunk["position"],
            "trich_dan": chunk["citation"],
        })

        amendment = chunk.get("amendment")
        if amendment:
            article["is_amended"] = True
            for key, target in (("amended_by", "amended_by"), ("amendment_type", "amendment_type"), ("effective_from", "effective_from")):
                if amendment.get(key):
                    article[target].append(amendment[key])
            notes[dieu_id].append(amendment["note"])
            for amending_id in amendment.get("amended_by_document_ids", []):
                if amending_id not in documents:
                    raise GraphLoadError(f"{chunk['chunk_id']}: văn bản sửa đổi {amending_id} không có trong documents.")
                key = (dieu_id, amending_id, amendment.get("amended_by", ""))
                amend_rels.setdefault(key, {
                    "dieu_id": dieu_id,
                    "document_id": amending_id,
                    "can_cu": amendment.get("amended_by", ""),
                    "hieu_luc": amendment.get("effective_from", ""),
                    "loai": amendment.get("amendment_type", ""),
                    "tom_tat": amendment.get("change_summary", ""),
                })
        for footnote in chunk.get("vbhn_footnotes", []):
            article["is_amended"] = True
            notes[dieu_id].append(f"{VBHN_NOTE_PREFIX}{footnote}")

    for example in corpus.get("examples") or []:
        dieu_id = dieu_node_id(example["document_id"], example["article_key"])
        if dieu_id not in articles:
            raise GraphLoadError(f"Ví dụ minh hoạ trỏ tới Điều {dieu_id} không có trong kho.")
        articles[dieu_id]["vi_du"] = example["text"]

    for dieu_id, article in articles.items():
        article.setdefault("vi_du", "")
        article["historical_note"] = "\n\n".join(unique(notes[dieu_id]))
        for key in ("amended_by", "amendment_type", "effective_from"):
            article[key] = ", ".join(unique(article[key]))

    return {
        "vanban": vanban,
        "provinces": [{"id": v["id"], "tinh": v["tinh"]} for v in vanban if v["tinh"]],
        "authorities": [{"id": v["id"], "co_quan": v["co_quan_ban_hanh"]} for v in vanban if v["co_quan_ban_hanh"]],
        "related_docs": [{"id": v["id"]} for v in vanban if v["loai_noi_dung"] == RELATED_KIND],
        "related_clauses": [{"id": c["id"]} for c in clauses if documents[c["id"].split("::", 1)[0]].get("content_kind") == RELATED_KIND],
        "references": list(references.values()),
        "doc_amends": doc_amends,
        "chapters": list(chapters.values()),
        "articles": list(articles.values()),
        "clauses": clauses,
        "article_amendments": list(amend_rels.values()),
        "embedded_sources": [
            {"dieu_id": a["id"], "document_id": a["van_ban_nguon"]} for a in articles.values() if a["van_ban_nguon"]
        ],
    }


_CONSTRAINTS = [
    "CREATE CONSTRAINT vanban_id IF NOT EXISTS FOR (n:VanBan) REQUIRE n.id IS UNIQUE",
    "CREATE CONSTRAINT chuong_id IF NOT EXISTS FOR (n:Chuong) REQUIRE n.id IS UNIQUE",
    "CREATE CONSTRAINT dieu_id IF NOT EXISTS FOR (n:Dieu) REQUIRE n.id IS UNIQUE",
    "CREATE CONSTRAINT khoan_id IF NOT EXISTS FOR (n:Khoan) REQUIRE n.id IS UNIQUE",
    "CREATE CONSTRAINT tinh_ten IF NOT EXISTS FOR (n:Tinh) REQUIRE n.ten IS UNIQUE",
    "CREATE CONSTRAINT coquan_ten IF NOT EXISTS FOR (n:CoQuan) REQUIRE n.ten IS UNIQUE",
]

_WRITES = [
    ("vanban", """
        UNWIND $rows AS r
        MERGE (v:VanBan {id: r.id})
        SET v.so_hieu = r.so_hieu, v.loai = r.loai, v.ten = r.ten, v.nhan = r.nhan,
            v.co_quan_ban_hanh = r.co_quan_ban_hanh, v.ngay_ban_hanh = r.ngay_ban_hanh,
            v.ngay_hieu_luc = r.ngay_hieu_luc, v.tinh_trang = r.tinh_trang,
            v.tinh = r.tinh, v.pham_vi = r.pham_vi, v.loai_noi_dung = r.loai_noi_dung
    """),
    ("provinces", """
        UNWIND $rows AS r
        MATCH (v:VanBan {id: r.id})
        MERGE (t:Tinh {ten: r.tinh})
        MERGE (v)-[:AP_DUNG_TAI]->(t)
    """),
    ("authorities", """
        UNWIND $rows AS r
        MATCH (v:VanBan {id: r.id})
        MERGE (c:CoQuan {ten: r.co_quan})
        MERGE (v)-[:BAN_HANH_BOI]->(c)
    """),
    ("related_docs", """
        UNWIND $rows AS r
        MATCH (v:VanBan {id: r.id})
        SET v:VanBanLienQuan
    """),
    ("references", """
        UNWIND $rows AS r
        MATCH (a:VanBan {id: r.from}), (b:VanBan {id: r.to})
        MERGE (a)-[rel:THAM_CHIEU]->(b)
        SET rel.loai = r.loai, rel.so_lan = r.so_lan
    """),
    ("doc_amends", """
        UNWIND $rows AS r
        MATCH (a:VanBan {id: r.from}), (b:VanBan {id: r.to})
        MERGE (a)-[rel:SUA_DOI_VAN_BAN]->(b)
        SET rel.so_hieu_dich = r.so_hieu_dich
    """),
    ("chapters", """
        UNWIND $rows AS r
        MATCH (v:VanBan {id: r.document_id})
        MERGE (c:Chuong {id: r.id})
        SET c.ten = r.ten
        MERGE (c)-[:THUOC_VAN_BAN]->(v)
    """),
    ("articles", """
        UNWIND $rows AS r
        MATCH (v:VanBan {id: r.document_id})
        MERGE (d:Dieu {id: r.id})
        SET d.so_dieu = r.so_dieu, d.ten_dieu = r.ten_dieu, d.document_id = r.document_id,
            d.van_ban_nguon = r.van_ban_nguon, d.historical_note = r.historical_note,
            d.is_amended = r.is_amended, d.amended_by = r.amended_by,
            d.amendment_type = r.amendment_type, d.effective_from = r.effective_from, d.vi_du = r.vi_du
        MERGE (d)-[:THUOC_VAN_BAN]->(v)
        WITH d, r WHERE r.chapter_id <> ''
        MATCH (c:Chuong {id: r.chapter_id})
        MERGE (d)-[:THUOC_CHUONG]->(c)
    """),
    ("clauses", """
        UNWIND $rows AS r
        MATCH (d:Dieu {id: r.dieu_id})
        MERGE (k:Khoan {id: r.id})
        SET k.ten = r.ten, k.noi_dung = r.noi_dung, k.vi_tri = r.vi_tri, k.trich_dan = r.trich_dan
        MERGE (k)-[:THUOC_DIEU]->(d)
    """),
    ("article_amendments", """
        UNWIND $rows AS r
        MATCH (d:Dieu {id: r.dieu_id}), (v:VanBan {id: r.document_id})
        MERGE (d)-[rel:SUA_DOI_BOI {can_cu: r.can_cu}]->(v)
        SET rel.hieu_luc = r.hieu_luc, rel.loai = r.loai, rel.tom_tat = r.tom_tat
    """),
    ("embedded_sources", """
        UNWIND $rows AS r
        MATCH (d:Dieu {id: r.dieu_id}), (v:VanBan {id: r.document_id})
        MERGE (d)-[:TRICH_TU]->(v)
    """),
    ("related_clauses", """
        UNWIND $rows AS r
        MATCH (k:Khoan {id: r.id})
        SET k:DoanPhiDieu
    """),
]

_LABEL_FILTER = " OR ".join(f"n:{label}" for label in MANAGED_LABELS)


def _require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise GraphLoadError(f"Thiếu biến môi trường {name}.")
    return value


def write_graph(driver, graph: Dict[str, List[Dict[str, Any]]], recreate: bool) -> Dict[str, int]:
    with driver.session() as session:
        existing = session.run(f"MATCH (n) WHERE {_LABEL_FILTER} RETURN count(n) AS c").single()["c"]
        if existing and not recreate:
            raise GraphLoadError(
                f"Neo4j đã có {existing} nút thuộc nhãn {list(MANAGED_LABELS)}. "
                "Thêm --recreate để xóa các nút này rồi nạp lại."
            )
        if existing:
            print(f"   => Xóa {existing} nút cũ (--recreate)...")
            while True:
                deleted = session.run(
                    f"MATCH (n) WHERE {_LABEL_FILTER} WITH n LIMIT 5000 DETACH DELETE n RETURN count(n) AS c"
                ).single()["c"]
                if not deleted:
                    break
        for statement in _CONSTRAINTS:
            session.run(statement)
        for key, cypher in _WRITES:
            rows = graph[key]
            for start in range(0, len(rows), WRITE_BATCH):
                session.run(cypher, rows=rows[start:start + WRITE_BATCH]).consume()
            print(f"   => {key}: {len(rows)}")

        counts = {
            label: session.run(f"MATCH (n:{label}) RETURN count(n) AS c").single()["c"]
            for label in ("VanBan", "Chuong", "Dieu", "Khoan")
        }
        extra = {
            label: session.run(f"MATCH (n:{label}) RETURN count(n) AS c").single()["c"]
            for label in ("Tinh", "CoQuan", "VanBanLienQuan", "DoanPhiDieu")
        }
        extra["THAM_CHIEU"] = session.run("MATCH ()-[r:THAM_CHIEU]->() RETURN count(r) AS c").single()["c"]
        print(f"   => graph mở rộng: {extra}")
    expected = {
        "VanBan": len(graph["vanban"]),
        "Chuong": len(graph["chapters"]),
        "Dieu": len(graph["articles"]),
        "Khoan": len(graph["clauses"]),
    }
    if counts != expected:
        raise GraphLoadError(f"Số nút sau khi nạp {counts} khác số mong đợi {expected}.")
    return counts


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Nạp kho rag_corpus_v3 vào Neo4j.")
    parser.add_argument("--corpus", type=Path, default=DEFAULT_CORPUS)
    parser.add_argument("--recreate", action="store_true", help="Xóa các nút do script quản lý (kể cả lược đồ cũ) rồi nạp lại.")
    args = parser.parse_args(argv)

    try:
        try:
            corpus = corpus_store.load_corpus(args.corpus)
        except corpus_store.CorpusFileError as exc:
            raise GraphLoadError(str(exc)) from exc
        graph = build_graph(corpus)
        from neo4j import GraphDatabase

        uri = _require_env("NEO4J_URI")
        driver = GraphDatabase.driver(uri, auth=(_require_env("NEO4J_USER"), _require_env("NEO4J_PASSWORD")))
        try:
            driver.verify_connectivity()
            print(f"⏳ Nạp đồ thị vào {uri}...")
            counts = write_graph(driver, graph, args.recreate)
        finally:
            driver.close()
        amended = sum(1 for a in graph["articles"] if a["is_amended"])
        with_examples = sum(1 for a in graph["articles"] if a["vi_du"])
        print(
            f"✅ Neo4j: {counts}; {amended} Điều có ghi chú sửa đổi; {with_examples} Điều có ví dụ minh hoạ; "
            f"{len(graph['article_amendments'])} quan hệ SUA_DOI_BOI."
        )
        return 0
    except GraphLoadError as exc:
        print(f"LỖI: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
