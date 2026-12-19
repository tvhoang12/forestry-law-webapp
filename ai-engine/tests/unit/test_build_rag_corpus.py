import copy
import json
import re
import unittest
from collections import Counter
from pathlib import Path

import _support
import build_rag_corpus
import legal_parser
from src.services import corpus_store
from src.services.legal_text import CORPUS_SCHEMA, embedding_header, make_chunk_id

DROPPED_FIELDS = ("search_text", "parent_context", "explanation_5w1h", "explanation_metadata", "5w1h")
LAW = "luat_16_2017_qh14"


class CommittedCorpusTest(unittest.TestCase):
    """File kho corpus/rag_corpus.json trong repo (đọc qua corpus_store, đã kiểm sha256)."""

    @classmethod
    def setUpClass(cls):
        loaded = _support.real_corpus()
        cls.corpus = loaded["corpus"]
        cls.report = loaded["report"]
        cls.chunks = cls.corpus["chunks"]
        cls.by_id = {c["chunk_id"]: c for c in cls.chunks}
        cls.by_id_doc = {d["document_id"]: d for d in cls.corpus["documents"] if d.get("content_kind") != "lien_quan"}
        cls.related = {d["document_id"] for d in cls.corpus["documents"] if d.get("content_kind") == "lien_quan"}

    def test_counts_and_no_errors(self):
        self.assertEqual(self.report["errors"], [])
        self.assertEqual(self.corpus["schema"], CORPUS_SCHEMA)
        counts = self.report["counts"]
        self.assertEqual(counts["chunks"], len(self.chunks))
        self.assertEqual(counts["documents"], len(self.corpus["documents"]))
        self.assertEqual(counts["amendment_records_matched"], counts["amendment_file_records"])
        self.assertEqual(len(self.by_id_doc), 250)
        self.assertEqual(len(self.related), 20)
        self.assertGreaterEqual(counts["chunks"], 17500)

    def test_web_library_matches_corpus(self):
        seed = Path(__file__).resolve().parents[3] / "backend" / "src" / "data" / "legal-documents.json"
        if not seed.is_file():
            self.skipTest("Không có backend/src/data/legal-documents.json")
        web = [doc["corpusId"] for doc in json.loads(seed.read_text(encoding="utf-8"))]
        self.assertEqual(len(web), len(set(web)))
        self.assertEqual(set(web), set(self.by_id_doc))

    def test_validate(self):
        self.assertEqual(corpus_store.validate_corpus(self.corpus), [])

    def test_every_document_has_full_text(self):
        """Mọi văn bản có toàn văn: Điều liên tục từ 1, không chỉ vài Khoản mẫu như kho cũ."""
        sources = {d["document_id"]: d["source"] for d in self.corpus["documents"] if d["document_id"] not in self.related}
        self.assertEqual(sources[LAW], "processed_json")
        self.assertEqual(Counter(sources.values())["raw_markdown"], 249)
        rows = {row["document_id"]: row for row in self.report["raw_parse"]}
        self.assertEqual(set(rows), {d for d, s in sources.items() if s == "raw_markdown"})
        for doc_id, row in rows.items():
            self.assertGreater(row["articles"], 0, doc_id)
            numbers = {c["article_no"] for c in self.chunks if c["document_id"] == doc_id}
            self.assertIn("1", numbers, doc_id)
            added = sum(1 for log in self.report["consolidation"]["log"]
                        if log.get("op") == "bổ sung" and log["target"].startswith(f"{doc_id} "))
            self.assertEqual(len(numbers), row["articles"] + added, doc_id)

    def test_stable_unique_chunk_ids(self):
        ids = [c["chunk_id"] for c in self.chunks]
        self.assertEqual(len(ids), len(set(ids)))
        pattern = r"^[a-z0-9_]+::D[0-9]+[a-zđ]?(@[a-z0-9_]+)?::(PD|K[0-9]+[a-zđ]?(\.[a-zđ])?)(#\d+)?(\.p\d+)?$"
        for chunk in self.chunks:
            self.assertEqual(chunk["chunk_id"], make_chunk_id(chunk["document_id"], chunk["article_key"], chunk["clause_key"]))
            self.assertRegex(chunk["chunk_id"], pattern)
        self.assertIn(f"{LAW}::D75@luat_16_2023_qh15::K2", ids)
        self.assertIn(f"{LAW}::D75::K1", ids)

    def test_positions_follow_document_order(self):
        per_doc = {}
        for chunk in self.chunks:
            per_doc.setdefault(chunk["document_id"], []).append(chunk["position"])
        for doc_id, positions in per_doc.items():
            self.assertEqual(positions, list(range(len(positions))), doc_id)

    def test_schema_fields(self):
        for chunk in self.chunks:
            for name in DROPPED_FIELDS:
                self.assertNotIn(name, chunk)
            self.assertNotIn(None, chunk.values(), chunk["chunk_id"])
            header = embedding_header(chunk["document_label"], chunk["article_title"], chunk["clause_id"])
            self.assertEqual(chunk["embedding_text"], f"{header}\n{chunk['text']}")
            self.assertTrue(chunk["context_text"].startswith(f"[{chunk['document_label']}]"))

    def test_text_cleaning(self):
        self.assertEqual(self.by_id["nd_156_2018_nd_cp::D4::K2"]["text"], "2. Diện tích liền vùng từ 0,3 ha trở lên.")
        self.assertIn("Phát triển rừng là hoạt động", self.by_id["nd_156_2018_nd_cp::D3::K1"]["text"])
        for chunk in self.chunks:
            self.assertNotIn("Phát triển rùng", chunk["text"], chunk["chunk_id"])
            self.assertIsNone(re.search(r"\b\d+/\d{4}/QH(?!\d)", chunk["text"]), chunk["chunk_id"])
        pattern = re.compile(r"\snày\s+được\s+sửa đổi[^\n]*có hiệu lực kể từ ngày")
        for chunk in (c for c in self.chunks if c.get("vbhn_footnotes")):
            self.assertIsNone(pattern.search(chunk["text"]), chunk["chunk_id"])

    def test_amended_article_titles(self):
        """Tiêu đề Điều đã bị đổi tên lấy theo lệnh sửa đổi của Luật 146/2025 và Luật Đất đai 2024."""
        titles = {c["article_key"]: c["article_title"] for c in self.chunks if c["document_id"] == LAW}
        self.assertEqual(titles["19"], "Điều 19. Chuyển mục đích sử dụng rừng sang mục đích khác, tạm sử dụng rừng")
        self.assertEqual(titles["20"], "Điều 20. Chủ trương chuyển mục đích sử dụng rừng sang mục đích khác")
        self.assertEqual(titles["21"], "Điều 21. Trồng rừng thay thế")
        self.assertEqual(titles["44"], "Điều 44. Phát triển giống cây trồng lâm nghiệp")
        self.assertTrue(titles["53"].endswith("và nuôi, trồng phát triển, thu hoạch cây dược liệu trong rừng đặc dụng"))
        fixes = self.report["consolidated_law_fixes"]
        self.assertEqual(len(fixes["titles_updated"]), 8)

    def test_title_tail_lead_ins_became_clause_1(self):
        for key in ("19", "23", "25", "53", "56", "89", "253@luat_31_2024_qh15"):
            self.assertNotIn(f"{LAW}::D{key}::PD", self.by_id)
            self.assertTrue(self.by_id[f"{LAW}::D{key}::K1"]["text"].startswith("1. "), key)
        self.assertTrue(self.by_id[f"{LAW}::D19::K1"]["text"].startswith("1. Điều kiện chuyển mục đích sử dụng rừng"))

    def test_glued_embedded_article_split(self):
        """Điều 252 Luật Đất đai không còn nằm trong Điều 75 Luật Giá."""
        price = [c for c in self.chunks if c["article_key"] == "75@luat_16_2023_qh15"]
        self.assertEqual([c["clause_key"] for c in price], ["K1", "K2"])
        self.assertTrue(price[-1]["text"].endswith("theo quy định của Luật này."))
        land = [c for c in self.chunks if c["article_key"] == "252@luat_31_2024_qh15"]
        self.assertEqual([c["clause_key"] for c in land], ["K1", "K2", "K3", "K4"])
        self.assertTrue(all(c["article_source_doc"] == "luat_31_2024_qh15" for c in land))
        self.assertEqual(land[0]["article_title"], "Điều 252 (Luật Đất đai số 31/2024/QH15). Hiệu lực thi hành")
        self.assertEqual(land[1]["text"], "2. Điều 190 và Điều 248 của Luật này có hiệu lực thi hành từ ngày 01 tháng 4 năm 2024.")
        self.assertIn("quy định như sau:", land[0]["vbhn_footnotes"][0])
        self.assertFalse([c["chunk_id"] for c in self.chunks if "#" in c["clause_key"]])

    def test_related_documents_are_non_article_chunks(self):
        rel = [c for c in self.chunks if c["document_id"] in self.related]
        self.assertTrue(rel)
        self.assertTrue(all(c["article_key"] == "0" and c["clause_key"].startswith("PD.p") for c in rel))
        self.assertTrue(all(c["content_kind"] == "lien_quan" for c in rel))
        self.assertTrue(all(c["content_kind"] == "dieu_khoan" for c in self.chunks if c["document_id"] not in self.related))

    def test_local_documents_carry_province(self):
        local = [c for c in self.chunks if "HĐND" in c["document_number"] or "UBND" in c["document_number"]]
        self.assertTrue(local)
        self.assertGreater(sum(1 for c in local if c["province"]) / len(local), 0.9)

    def test_amendment_notes_attached(self):
        amended = [c for c in self.chunks if c.get("amendment")]
        law = [c for c in amended if c["document_id"] == LAW]
        self.assertEqual(len(law), self.report["counts"]["amended_chunks"])
        targets = set(self.report["consolidation"]["amended_documents"])
        for chunk in amended:
            self.assertIn(chunk["document_id"], targets | {LAW})
            self.assertTrue(chunk["amendment"]["note"].strip())

    def test_decrees_consolidated_with_amending_documents(self):
        text = lambda cid: self.by_id[cid]["text"]
        self.assertIn("Mẫu số 01", text("nd_102_2020_nd_cp::D7::K1"))
        self.assertFalse(any("Mẫu số 03" in c["text"] for c in self.chunks
                             if c["document_id"] == "nd_102_2020_nd_cp" and c["article_key"] == "7"))
        self.assertIn("1.000.000 đồng/ha/năm", text("nd_58_2024_nd_cp::D19::K3"))
        self.assertIn("bãi bỏ", text("nd_01_2019_nd_cp::D5::PD"))
        self.assertTrue(any("42/2026/NĐ-CP" in n for n in self.by_id["nd_58_2024_nd_cp::D19::K3"]["vbhn_footnotes"]))
        self.assertIn("83/2026/NĐ-CP", self.by_id_doc["nd_06_2022_nd_cp"]["document_title"])
        self.assertEqual(self.by_id_doc["tt_20_2023_tt_bnnptnt"]["legal_status"], "expired")
        self.assertIn("nd_156_2018_nd_cp::D34a::K1", self.by_id)

    def test_long_clauses_split_into_parts(self):
        self.assertLessEqual(max(len(c["text"]) for c in self.chunks), legal_parser.MAX_CHUNK_CHARS)
        parts = {}
        for chunk in self.chunks:
            match = re.match(r"^(.*)\.p(\d+)$", chunk["clause_key"])
            if match and chunk["document_id"] not in self.related:
                parts.setdefault((chunk["document_id"], chunk["article_key"], match.group(1)), []).append((int(match.group(2)), chunk))
        self.assertEqual(len(parts), self.report["counts"]["long_clauses_split"])
        for key, items in parts.items():
            self.assertEqual([n for n, _ in items], list(range(1, len(items) + 1)), key)
            for n, chunk in items[1:]:
                self.assertIn(legal_parser.OMISSION, chunk["text"], chunk["chunk_id"])
                self.assertNotIn("amendment", chunk)

    def test_consolidated_law_coverage(self):
        law = self.report["consolidated_law_coverage"]
        self.assertEqual(law["status"], "đầy đủ")
        self.assertEqual(law["articles_matched_in_raw"], law["raw_articles"])


class RebuildTest(unittest.TestCase):
    """Dựng lại từ data_RAG_new.zip phải ra đúng nội dung file kho trong repo (chậm: tách toàn văn 75 văn bản)."""

    def test_rebuild_matches_committed_file(self):
        rebuilt = _support.rebuilt_corpus()
        committed = _support.real_corpus()["corpus"]
        self.assertEqual(rebuilt["report"]["errors"], [])
        self.assertEqual(
            rebuilt["corpus"]["corpus_sha256"], committed["corpus_sha256"],
            "corpus/rag_corpus.json lệch với mã dựng hiện tại: chạy lại scripts/build_rag_corpus.py",
        )


class ConsolidatedFixesTest(unittest.TestCase):
    """Các bước sửa bản processed trên dữ liệu nhỏ tự dựng."""

    def _documents(self):
        return {
            LAW: {"document_id": LAW, "document_type": "Luật", "document_number": "16/2017/QH14",
                  "document_label": "Luật Lâm nghiệp số 16/2017/QH14"},
            "luat_146_2025_qh15": {"document_id": "luat_146_2025_qh15", "document_type": "Luật",
                                   "document_number": "146/2025/QH15", "effective_date": "2026-01-01",
                                   "document_label": "Luật số 146/2025/QH15"},
            "luat_31_2024_qh15": {"document_id": "luat_31_2024_qh15", "document_type": "Luật",
                                  "document_number": "31/2024/QH15", "effective_date": "2024-08-01",
                                  "document_label": "Luật Đất đai số 31/2024/QH15"},
        }

    def _chunk(self, doc_id, article_key, title, clause_id, clause_key, text, source=""):
        return {
            "chunk_id": make_chunk_id(doc_id, article_key, clause_key), "document_id": doc_id,
            "article_no": article_key.split("@")[0], "article_key": article_key, "article_title": title,
            "article_source_doc": source, "clause_id": clause_id, "clause_key": clause_key, "position": 0, "text": text,
        }

    def test_titles_follow_latest_amendment_and_tail_moves_to_clause_1(self):
        chunks = [
            self._chunk(LAW, "20", "Điều 20. Tên năm 2017", "Phần dẫn", "PD", "mục đích khác 1. Nội dung khoản một."),
            self._chunk(LAW, "20", "Điều 20. Tên năm 2017", "Khoản 2", "K2", "2. Nội dung khoản hai."),
            self._chunk("luat_31_2024_qh15", "248", "Điều 248. Sửa đổi, bổ sung một số điều của Luật Lâm nghiệp",
                        "Khoản 5", "K5", "5. Sửa đổi, bổ sung Điều 20 như sau:\n“Điều 20. Tên năm 2024\n1. ..."),
            self._chunk("luat_146_2025_qh15", "8", "Điều 8. Sửa đổi, bổ sung một số điều của Luật Lâm nghiệp",
                        "Khoản 5", "K5", "5. Sửa đổi, bổ sung Điều 20 như sau:\n“Điều 20. Chủ trương chuyển sang mục đích khác\n1. ..."),
        ]
        warnings, counts = [], Counter()
        fixes = build_rag_corpus.fix_consolidated_titles(chunks, self._documents(), warnings, counts)
        self.assertEqual(warnings, [])
        self.assertEqual(chunks[0]["article_title"], "Điều 20. Chủ trương chuyển sang mục đích khác")
        self.assertEqual(chunks[1]["article_title"], chunks[0]["article_title"])
        self.assertEqual(fixes["titles_updated"][0]["source"], "luat_146_2025_qh15::D8::K5")
        self.assertEqual((chunks[0]["clause_id"], chunks[0]["clause_key"]), ("Khoản 1", "K1"))
        self.assertEqual(chunks[0]["chunk_id"], f"{LAW}::D20::K1")
        self.assertEqual(chunks[0]["text"], "1. Nội dung khoản một.")

    def test_unmatched_tail_is_kept_with_warning(self):
        chunks = [self._chunk(LAW, "7", "Điều 7. Tên Điều", "Phần dẫn", "PD", "đuôi khác 1. Nội dung.")]
        warnings = []
        build_rag_corpus.fix_consolidated_titles(chunks, self._documents(), warnings, Counter())
        self.assertEqual(chunks[0]["clause_key"], "PD")
        self.assertEqual(len(warnings), 1)

    def test_glued_embedded_article_is_split(self):
        title = "Điều 75 (Luật Giá số 16/2023/QH15). Quy định chuyển tiếp"
        chunks = [
            self._chunk(LAW, "75@luat_16_2023_qh15", title, "Khoản 1", "K1", "1. Khoản một Luật Giá.", "luat_16_2023_qh15"),
            self._chunk(LAW, "75@luat_16_2023_qh15", title, "Khoản 2", "K2",
                        "2. Khoản hai Luật Giá.”.\nĐiều 252 và Điều 253 của Luật Đất đai số 31/2024/QH15, có hiệu lực "
                        "kể từ ngày 01 tháng 8 năm 2024 quy định như sau:\n“Điều 252. Hiệu lực thi hành 1. Luật này có hiệu lực.",
                        "luat_16_2023_qh15"),
            self._chunk(LAW, "75@luat_16_2023_qh15", title, "Khoản 2", "K2#2", "2. Điều 190 có hiệu lực sớm.", "luat_16_2023_qh15"),
        ]
        counts = Counter()
        done = build_rag_corpus.split_glued_embedded_articles(chunks, self._documents(), [], counts)
        self.assertEqual(len(done), 1)
        self.assertEqual([c["chunk_id"] for c in chunks], [
            f"{LAW}::D75@luat_16_2023_qh15::K1", f"{LAW}::D75@luat_16_2023_qh15::K2",
            f"{LAW}::D252@luat_31_2024_qh15::K1", f"{LAW}::D252@luat_31_2024_qh15::K2",
        ])
        self.assertEqual(chunks[1]["text"], "2. Khoản hai Luật Giá.")
        self.assertEqual(chunks[2]["text"], "1. Luật này có hiệu lực.")
        self.assertEqual(chunks[2]["article_title"], "Điều 252 (Luật Đất đai số 31/2024/QH15). Hiệu lực thi hành")
        self.assertEqual(chunks[3]["clause_id"], "Khoản 2")

    def test_restore_qh_numbers(self):
        stats = Counter()
        text = build_rag_corpus.restore_qh_numbers("Luật Giá số 11/2012/QH, Luật số 35/2018/QH và 99/2016/QH; 16/2017/QH14.", stats)
        self.assertEqual(text, "Luật Giá số 11/2012/QH13, Luật số 35/2018/QH14 và 99/2016/QH; 16/2017/QH14.")
        self.assertEqual(stats["qh_numbers_restored"], 2)
        self.assertEqual(stats["qh_numbers_left_truncated"], 1)


class CorpusStoreTest(unittest.TestCase):
    def setUp(self):
        rows = _support.sample_rows()
        self.documents = [
            {"document_id": d["document_id"], "document_type": d["document_type"], "document_number": d["document_number"],
             "document_title": d["document_title"], "document_label": d["document_label"], "source": "raw_markdown"}
            for d in (_support.LAW, _support.DECREE, _support.PRICE_LAW)
        ]
        self.corpus = {"schema": CORPUS_SCHEMA, "documents": self.documents, "chunks": rows}

    def test_valid_sample(self):
        self.assertEqual(corpus_store.validate_corpus(self.corpus), [])

    def test_expand_matches_full_rows(self):
        """Trường suy ra lúc đọc (trích dẫn, embedding_text, context_text) giống hệt đoạn đủ trường."""
        compact = [corpus_store.compact_chunk(c) for c in self.corpus["chunks"]]
        expanded = corpus_store.expand_chunks(self.documents, compact)
        for full, again in zip(self.corpus["chunks"], expanded):
            for name in ("citation", "embedding_text", "context_text", "document_label", "text"):
                self.assertEqual(again[name], full[name], (full["chunk_id"], name))

    def test_write_load_round_trip_and_tamper_detection(self):
        import tempfile
        from pathlib import Path

        compact = [corpus_store.compact_chunk(c) for c in self.corpus["chunks"]]
        corpus = {
            "schema": CORPUS_SCHEMA, "generated_at": "2026-01-01T00:00:00+00:00",
            "corpus_sha256": corpus_store.corpus_sha256(self.documents, compact),
            "documents": self.documents, "chunks": compact, "report": {"errors": []},
        }
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "rag_corpus.json"
            corpus_store.write_corpus(path, corpus)
            lines = path.read_text(encoding="utf-8").splitlines()
            self.assertEqual(sum(1 for line in lines if line.startswith('{"chunk_id"')), len(compact), "mỗi đoạn một dòng")
            loaded = corpus_store.load_corpus(path)
            self.assertEqual([c["chunk_id"] for c in loaded["chunks"]], [c["chunk_id"] for c in compact])
            self.assertEqual(loaded["chunks"][0]["citation"], self.corpus["chunks"][0]["citation"])

            path.write_text(path.read_text(encoding="utf-8").replace("Rừng phòng hộ;", "Rừng phòng hộ đã sửa;"), encoding="utf-8")
            with self.assertRaisesRegex(corpus_store.CorpusFileError, "sha256"):
                corpus_store.load_corpus(path)
            corpus_store.load_corpus(path, verify_hash=False)

    def test_detects_duplicate_empty_and_oversized(self):
        corpus = copy.deepcopy(self.corpus)
        corpus["chunks"].append(copy.deepcopy(corpus["chunks"][0]))
        corpus["chunks"][1]["text"] = "  "
        corpus["chunks"][2]["article_title"] = "Điều 5. " + "x" * 5000
        errors = "\n".join(corpus_store.validate_corpus(corpus))
        self.assertIn("chunk_id trùng", errors)
        self.assertIn("rỗng trường 'text'", errors)
        self.assertIn("vượt giới hạn 4096", errors)

    def test_detects_chunk_id_mismatch_and_unknown_document(self):
        corpus = copy.deepcopy(self.corpus)
        corpus["chunks"][0]["chunk_id"] = "luat_16_2017_qh14::D4::K9"
        corpus["chunks"][1]["document_id"] = "khong_co"
        errors = "\n".join(corpus_store.validate_corpus(corpus))
        self.assertIn("chunk_id không khớp", errors)
        self.assertIn("document_id không có trong documents", errors)

    def test_examples_round_trip_and_hash(self):
        import tempfile
        from pathlib import Path

        compact = [corpus_store.compact_chunk(c) for c in self.corpus["chunks"]]
        head = self.corpus["chunks"][0]
        examples = [{"document_id": head["document_id"], "article_key": head["article_key"], "status": "reviewed",
                     "text": "Ông A là ví dụ."}]
        self.assertEqual(corpus_store.corpus_sha256(self.documents, compact, []),
                         corpus_store.corpus_sha256(self.documents, compact))
        sha = corpus_store.corpus_sha256(self.documents, compact, examples)
        self.assertNotEqual(sha, corpus_store.corpus_sha256(self.documents, compact))
        corpus = {"schema": CORPUS_SCHEMA, "corpus_sha256": sha, "documents": self.documents, "chunks": compact,
                  "examples": examples, "report": {}}
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "rag_corpus.json"
            corpus_store.write_corpus(path, corpus)
            loaded = corpus_store.load_corpus(path)
            self.assertEqual(loaded["examples"], examples)
            self.assertEqual(corpus_store.validate_corpus(loaded), [])
            path.write_text(path.read_text(encoding="utf-8").replace("Ông A", "Ông B"), encoding="utf-8")
            with self.assertRaisesRegex(corpus_store.CorpusFileError, "sha256"):
                corpus_store.load_corpus(path)

    def test_detects_bad_examples(self):
        head = self.corpus["chunks"][0]
        good = {"document_id": head["document_id"], "article_key": head["article_key"], "status": "reviewed", "text": "x"}
        examples = [
            good, dict(good),
            dict(good, article_key="999"),
            dict(good, article_key=self.corpus["chunks"][-1]["article_key"],
                 document_id=self.corpus["chunks"][-1]["document_id"], status="ok"),
            dict(good, document_id=_support.DECREE["document_id"], article_key="4", text=" "),
        ]
        errors = "\n".join(corpus_store.validate_corpus(dict(self.corpus, examples=examples)))
        self.assertIn("trùng", errors)
        self.assertIn("Điều không có trong kho", errors)
        self.assertIn("status 'ok'", errors)
        self.assertIn("rỗng trường ['text']", errors)

    def test_wrong_schema(self):
        corpus = dict(self.corpus, schema="v1")
        self.assertTrue(any("schema" in e for e in corpus_store.validate_corpus(corpus)))



class SelectExamplesTest(unittest.TestCase):
    def setUp(self):
        import tempfile
        from pathlib import Path

        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name) / "article_examples.json"
        self.chunks = [
            {"document_id": LAW, "article_key": "5", "article_title": "Điều 5. Phân loại rừng"},
            {"document_id": LAW, "article_key": "4", "article_title": "Điều 4. Chính sách"},
        ]

    def tearDown(self):
        self.tmp.cleanup()

    def _select(self, entries, include_draft=False):
        import json

        self.path.write_text(json.dumps({"schema": build_rag_corpus.EXAMPLES_SCHEMA, "examples": entries}), encoding="utf-8")
        errors, counts, inputs = [], Counter(), {}
        selected = build_rag_corpus.select_examples(self.path, self.chunks, include_draft, errors, counts, inputs)
        return selected, errors, counts

    def _entry(self, key, title, status):
        return {"document_id": LAW, "article_key": key, "article_title": title, "status": status, "text": f"Ví dụ {key} "}

    def test_only_reviewed_by_default_in_corpus_order(self):
        entries = [self._entry("5", "Điều 5. Phân loại rừng", "draft"), self._entry("4", "Điều 4. Chính sách", "reviewed")]
        selected, errors, counts = self._select(entries)
        self.assertEqual(errors, [])
        self.assertEqual(selected, [{"document_id": LAW, "article_key": "4", "status": "reviewed", "text": "Ví dụ 4"}])
        self.assertEqual((counts["examples_in_file"], counts["examples_reviewed"], counts["examples_used"]), (2, 1, 1))
        selected, _, _ = self._select(entries, include_draft=True)
        self.assertEqual([e["article_key"] for e in selected], ["5", "4"])

    def test_title_mismatch_is_an_error(self):
        _, errors, _ = self._select([self._entry("5", "Điều 5. Tên cũ", "reviewed")])
        self.assertTrue(any("khác tiêu đề trong kho" in e for e in errors), errors)

    def test_wrong_schema_rejected(self):
        self.path.write_text('{"examples": []}', encoding="utf-8")
        with self.assertRaises(build_rag_corpus.CorpusBuildError):
            build_rag_corpus.select_examples(self.path, self.chunks, False, [], Counter(), {})


class CommittedExamplesTest(unittest.TestCase):
    def test_every_example_matches_the_committed_corpus(self):
        chunks = [corpus_store.compact_chunk(c) for c in _support.real_corpus()["corpus"]["chunks"]]
        errors, counts = [], Counter()
        selected = build_rag_corpus.select_examples(build_rag_corpus.DEFAULT_EXAMPLES, chunks, True, errors, counts, {})
        self.assertEqual(errors, [])
        self.assertEqual(len(selected), counts["examples_in_file"])


if __name__ == "__main__":
    unittest.main()
