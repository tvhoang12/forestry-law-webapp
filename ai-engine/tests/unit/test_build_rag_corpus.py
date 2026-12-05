import copy
import re
import unittest

import _support
import build_rag_corpus
from src.services.legal_text import CORPUS_SCHEMA, embedding_header, make_chunk_id

DROPPED_FIELDS = ("search_text", "parent_context", "explanation_5w1h", "explanation_metadata", "5w1h")


class RealCorpusTest(unittest.TestCase):
    """Dựng kho từ data_RAG_new.zip thật (không ghi file)."""

    @classmethod
    def setUpClass(cls):
        built = _support.real_corpus()
        cls.corpus = built["corpus"]
        cls.report = built["report"]
        cls.chunks = cls.corpus["chunks"]

    def test_counts_and_no_errors(self):
        self.assertEqual(self.report["errors"], [])
        self.assertEqual(self.corpus["schema"], CORPUS_SCHEMA)
        counts = self.report["counts"]
        self.assertEqual(counts["chunks"], len(self.chunks))
        self.assertEqual(counts["source_records"], counts["chunks"], "không bỏ bản ghi nào")
        self.assertEqual(counts["documents"], len(self.corpus["documents"]))
        self.assertEqual(counts["amendment_records_matched"], counts["amendment_file_records"])

    def test_validate_and_hash(self):
        self.assertEqual(build_rag_corpus.validate_corpus(self.corpus), [])
        self.assertEqual(build_rag_corpus.corpus_sha256(self.chunks), self.corpus["corpus_sha256"])

    def test_stable_unique_chunk_ids(self):
        ids = [c["chunk_id"] for c in self.chunks]
        self.assertEqual(len(ids), len(set(ids)))
        for chunk in self.chunks:
            self.assertEqual(chunk["chunk_id"], make_chunk_id(chunk["document_id"], chunk["article_key"], chunk["clause_key"]))
            self.assertRegex(chunk["chunk_id"], r"^[a-z0-9_]+::D[0-9]+[a-zđ]?(@[a-z0-9_]+)?::(PD|K[0-9]+[a-zđ]?(\.[a-zđ])?)(#\d+)?$")
        # Điều của luật khác chép trong văn bản hợp nhất có khóa riêng, không trùng Điều cùng số của Luật Lâm nghiệp.
        self.assertIn("luat_16_2017_qh14::D75@luat_16_2023_qh15::K2", ids)
        self.assertIn("luat_16_2017_qh14::D75::K1", ids)

    def test_schema_fields(self):
        for chunk in self.chunks:
            for name in DROPPED_FIELDS:
                self.assertNotIn(name, chunk)
            self.assertNotIn(None, chunk.values(), chunk["chunk_id"])
            header = embedding_header(chunk["document_label"], chunk["article_title"], chunk["clause_id"])
            self.assertEqual(chunk["embedding_text"], f"{header}\n{chunk['text']}")
            self.assertTrue(chunk["context_text"].startswith(f"[{chunk['document_label']}]"))

    def test_text_cleaning(self):
        by_id = {c["chunk_id"]: c for c in self.chunks}
        self.assertEqual(by_id["nd_156_2018_nd_cp::D4::K2"]["text"], "2. Diện tích liền vùng từ 0,3 ha trở lên.")
        footnoted = [c for c in self.chunks if c.get("vbhn_footnotes")]
        self.assertEqual(len(footnoted), self.report["text_fixes"]["vbhn_footnotes_extracted"])
        pattern = re.compile(r"\snày\s+được\s+sửa đổi[^\n]*có hiệu lực kể từ ngày")
        for chunk in footnoted:
            self.assertIsNone(pattern.search(chunk["text"]), chunk["chunk_id"])

    def test_amendment_notes_attached(self):
        amended = [c for c in self.chunks if c.get("amendment")]
        self.assertEqual(len(amended), self.report["counts"]["amended_chunks"])
        for chunk in amended:
            self.assertEqual(chunk["document_id"], "luat_16_2017_qh14")
            self.assertTrue(chunk["amendment"]["note"].strip())

    def test_coverage_report(self):
        coverage = {c["document_id"]: c for c in self.report["coverage"]}
        self.assertEqual(set(coverage), {d["document_id"] for d in self.corpus["documents"]})
        law = coverage["luat_16_2017_qh14"]
        self.assertEqual(law["status"], "đầy đủ")
        self.assertEqual(law["articles_matched_in_raw"], law["raw_articles"])


class ValidateCorpusTest(unittest.TestCase):
    def setUp(self):
        rows = _support.sample_rows()
        documents = [
            {"document_id": d["document_id"], "document_type": d["document_type"], "document_number": d["document_number"],
             "document_title": d["document_title"], "document_label": d["document_label"]}
            for d in (_support.LAW, _support.DECREE, _support.PRICE_LAW)
        ]
        self.corpus = {"schema": CORPUS_SCHEMA, "documents": documents, "chunks": rows}

    def test_valid_sample(self):
        self.assertEqual(build_rag_corpus.validate_corpus(self.corpus), [])

    def test_detects_duplicate_empty_and_oversized(self):
        corpus = copy.deepcopy(self.corpus)
        corpus["chunks"].append(copy.deepcopy(corpus["chunks"][0]))
        corpus["chunks"][1]["text"] = "  "
        corpus["chunks"][2]["article_title"] = "Điều 5. " + "x" * 5000
        errors = "\n".join(build_rag_corpus.validate_corpus(corpus))
        self.assertIn("chunk_id trùng", errors)
        self.assertIn("rỗng trường 'text'", errors)
        self.assertIn("vượt giới hạn 4096", errors)

    def test_detects_chunk_id_mismatch_and_unknown_document(self):
        corpus = copy.deepcopy(self.corpus)
        corpus["chunks"][0]["chunk_id"] = "luat_16_2017_qh14::D4::K9"
        corpus["chunks"][1]["document_id"] = "khong_co"
        errors = "\n".join(build_rag_corpus.validate_corpus(corpus))
        self.assertIn("chunk_id không khớp", errors)
        self.assertIn("document_id không có trong documents", errors)

    def test_wrong_schema(self):
        corpus = dict(self.corpus, schema="v1")
        self.assertTrue(any("schema" in e for e in build_rag_corpus.validate_corpus(corpus)))


if __name__ == "__main__":
    unittest.main()
