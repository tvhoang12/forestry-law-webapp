#!/usr/bin/env python3
"""Đọc graph RAG trong Neo4j.

    python scripts/read_neo4j.py stats                          # số nút theo nhãn, số quan hệ theo loại
    python scripts/read_neo4j.py provinces                      # văn bản theo tỉnh (nút Tinh)
    python scripts/read_neo4j.py province "Lâm Đồng"            # văn bản của một tỉnh
    python scripts/read_neo4j.py document nd_156_2018_nd_cp     # thông tin, Điều, quan hệ của một văn bản
    python scripts/read_neo4j.py neighbors nd_156_2018_nd_cp    # văn bản kề (sửa đổi, tham chiếu, bãi bỏ)
    python scripts/read_neo4j.py related                        # văn bản liên quan không chia Điều
    python scripts/read_neo4j.py cypher "MATCH (n:Tinh) RETURN n.ten LIMIT 5"

Kết nối: NEO4J_URI (mặc định bolt://localhost:7687), NEO4J_USER (neo4j), NEO4J_PASSWORD.
Trên server: docker compose exec ai-service python scripts/read_neo4j.py stats
"""

from __future__ import annotations

import argparse
import json
import os
import sys


def run(session, query, **params):
    return [r.data() for r in session.run(query, **params)]


def table(rows):
    if not rows:
        print("(không có kết quả)")
        return
    keys = list(rows[0])
    print("| " + " | ".join(keys) + " |\n|" + "---|" * len(keys))
    for r in rows:
        print("| " + " | ".join(str(r[k] if r[k] is not None else "")[:120] for k in keys) + " |")


def cmd_stats(s, args):
    table(run(s, "MATCH (n) UNWIND labels(n) AS nhan RETURN nhan, count(*) AS so_nut ORDER BY so_nut DESC"))
    print()
    table(run(s, "MATCH ()-[r]->() RETURN type(r) AS quan_he, count(*) AS so_luong ORDER BY so_luong DESC"))


def cmd_provinces(s, args):
    table(run(s, """MATCH (t:Tinh)<-[:AP_DUNG_TAI]-(v:VanBan)
                    RETURN t.ten AS tinh, count(v) AS so_van_ban,
                           sum(CASE WHEN v.tinh_trang = 'expired' THEN 1 ELSE 0 END) AS het_hieu_luc
                    ORDER BY so_van_ban DESC"""))


def cmd_province(s, args):
    table(run(s, """MATCH (t:Tinh {ten: $ten})<-[:AP_DUNG_TAI]-(v:VanBan)
                    RETURN v.id AS id, v.so_hieu AS so_hieu, v.loai AS loai, v.tinh_trang AS tinh_trang, v.ten AS ten
                    ORDER BY v.ngay_ban_hanh DESC""", ten=args.name))


def cmd_document(s, args):
    doc = run(s, "MATCH (v:VanBan {id: $id}) RETURN v{.*} AS v, labels(v) AS nhan", id=args.id)
    if not doc:
        print("Không có văn bản", args.id)
        return
    print(json.dumps(doc[0], ensure_ascii=False, indent=1))
    print("\nĐiều:")
    table(run(s, """MATCH (d:Dieu)-[:THUOC_VAN_BAN]->(:VanBan {id: $id})
                    OPTIONAL MATCH (k:Khoan)-[:THUOC_DIEU]->(d)
                    RETURN d.so_dieu AS so_dieu, d.ten_dieu AS ten_dieu, count(k) AS so_doan, d.is_amended AS sua_doi
                    ORDER BY toInteger(d.so_dieu)""", id=args.id))
    cmd_neighbors(s, args)


def cmd_neighbors(s, args):
    print("\nQuan hệ với văn bản khác:")
    table(run(s, """MATCH (v:VanBan {id: $id})-[r]-(o)
                    WHERE o:VanBan OR o:Tinh OR o:CoQuan OR (o:Dieu AND type(r) = 'SUA_DOI_BOI')
                    RETURN type(r) AS quan_he, CASE WHEN startNode(r) = v THEN '->' ELSE '<-' END AS chieu,
                           coalesce(o.id, o.ten) AS doi_tuong, coalesce(o.so_hieu, '') AS so_hieu,
                           coalesce(r.loai, '') AS loai
                    ORDER BY quan_he""", id=args.id))


def cmd_related(s, args):
    table(run(s, """MATCH (v:VanBanLienQuan) OPTIONAL MATCH (k:DoanPhiDieu)-[:THUOC_DIEU]->(:Dieu)-[:THUOC_VAN_BAN]->(v)
                    RETURN v.id AS id, v.so_hieu AS so_hieu, v.tinh AS tinh, v.tinh_trang AS tinh_trang,
                           count(k) AS so_doan ORDER BY v.ngay_ban_hanh"""))


def cmd_cypher(s, args):
    table(run(s, args.query))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="command", required=True)
    sub.add_parser("stats")
    sub.add_parser("provinces")
    sub.add_parser("related")
    sub.add_parser("province").add_argument("name")
    sub.add_parser("document").add_argument("id")
    sub.add_parser("neighbors").add_argument("id")
    sub.add_parser("cypher").add_argument("query")
    args = ap.parse_args()
    from neo4j import GraphDatabase

    driver = GraphDatabase.driver(os.environ.get("NEO4J_URI", "bolt://localhost:7687"),
                                  auth=(os.environ.get("NEO4J_USER", "neo4j"), os.environ["NEO4J_PASSWORD"]))
    try:
        with driver.session() as session:
            globals()[f"cmd_{args.command}"](session, args)
    finally:
        driver.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
