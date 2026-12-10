import contextlib
import io
import re
import unittest
from collections import Counter

import _support
import corpus_to_neo4j
from corpus_to_neo4j import GraphLoadError, build_graph, write_graph


class BuildGraphTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        built = _support.real_corpus()
        cls.corpus = built["corpus"]
        cls.report = built["report"]
        cls.graph = build_graph(cls.corpus)

    def test_article_ids_include_document(self):
        ids = [a["id"] for a in self.graph["articles"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(ids), self.report["counts"]["articles"])
        for article in self.graph["articles"]:
            self.assertTrue(article["id"].startswith(f"{article['document_id']}::D"), article["id"])
            self.assertIsNone(re.match(r"^D\d", article["id"]), "không còn id Điều kiểu cũ 'D23'")
        self.assertIn("luat_16_2017_qh14::D5", ids)
        self.assertIn("nd_156_2018_nd_cp::D5", ids)
        self.assertIn("luat_16_2017_qh14::D75@luat_16_2023_qh15", ids)

    def test_clause_ids_are_chunk_ids(self):
        self.assertEqual([k["id"] for k in self.graph["clauses"]], [c["chunk_id"] for c in self.corpus["chunks"]])
        article_ids = {a["id"] for a in self.graph["articles"]}
        self.assertTrue(all(k["dieu_id"] in article_ids for k in self.graph["clauses"]))

    def test_historical_notes(self):
        amended_ids = {f"{c['document_id']}::D{c['article_key']}" for c in self.corpus["chunks"]
                       if c.get("amendment") or c.get("vbhn_footnotes")}
        for article in self.graph["articles"]:
            self.assertEqual(article["is_amended"], article["id"] in amended_ids, article["id"])
            self.assertEqual(bool(article["historical_note"]), article["is_amended"], article["id"])
        footnoted = [a for a in self.graph["articles"] if corpus_to_neo4j.VBHN_NOTE_PREFIX in a["historical_note"]]
        self.assertTrue(footnoted)

    def test_embedded_source_relations(self):
        sources = {(r["dieu_id"], r["document_id"]) for r in self.graph["embedded_sources"]}
        self.assertIn(("luat_16_2017_qh14::D75@luat_16_2023_qh15", "luat_16_2023_qh15"), sources)
        documents = {v["id"] for v in self.graph["vanban"]}
        self.assertTrue(all(doc in documents for _, doc in sources))

    def test_amendment_relations_point_to_known_documents(self):
        documents = {v["id"] for v in self.graph["vanban"]}
        self.assertTrue(self.graph["article_amendments"])
        for rel in self.graph["article_amendments"]:
            self.assertIn(rel["document_id"], documents)

    def test_examples_become_article_property(self):
        corpus = dict(self.corpus, examples=[
            {"document_id": "luat_16_2017_qh14", "article_key": "5", "status": "reviewed", "text": "Ví dụ Điều 5."}
        ])
        articles = {a["id"]: a for a in build_graph(corpus)["articles"]}
        self.assertEqual(articles["luat_16_2017_qh14::D5"]["vi_du"], "Ví dụ Điều 5.")
        self.assertEqual(articles["nd_156_2018_nd_cp::D5"]["vi_du"], "")
        bad = dict(self.corpus, examples=[{"document_id": "luat_16_2017_qh14", "article_key": "999", "text": "x"}])
        with self.assertRaises(GraphLoadError):
            build_graph(bad)

    def test_wrong_schema_rejected(self):
        with self.assertRaises(GraphLoadError):
            build_graph({"schema": "v1", "documents": [], "chunks": []})


class _Result:
    def __init__(self, count=0):
        self.count = count

    def single(self):
        return {"c": self.count}

    def consume(self):
        return None


class FakeSession:
    """Neo4j giả: nhớ số dòng đã MERGE theo nhãn để trả về khi đếm."""

    def __init__(self, existing):
        self.existing = existing
        self.written = Counter()
        self.deleted = False

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def run(self, query, **params):
        if "DETACH DELETE" in query:
            deleted, self.existing = self.existing, 0
            self.deleted = True
            return _Result(deleted)
        if "RETURN count(n) AS c" in query and "WHERE" in query:
            return _Result(self.existing)
        match = re.match(r"MATCH \(n:(\w+)\) RETURN count\(n\) AS c", query)
        if match:
            return _Result(self.written[match.group(1)])
        for label in ("VanBan", "Chuong", "Dieu", "Khoan"):
            if re.search(rf"MERGE \(\w+:{label} \{{id", query):
                self.written[label] += len(params["rows"])
        return _Result()


class FakeDriver:
    def __init__(self, existing=0):
        self.session_obj = FakeSession(existing)

    def session(self):
        return self.session_obj


class WriteGraphTest(unittest.TestCase):
    def setUp(self):
        self.graph = build_graph(_support.real_corpus()["corpus"])

    def test_refuses_existing_graph_without_recreate(self):
        with self.assertRaises(GraphLoadError):
            write_graph(FakeDriver(existing=12), self.graph, recreate=False)

    def test_recreate_deletes_then_writes_all_nodes(self):
        driver = FakeDriver(existing=12)
        with contextlib.redirect_stdout(io.StringIO()):
            counts = write_graph(driver, self.graph, recreate=True)
        self.assertTrue(driver.session_obj.deleted)
        self.assertEqual(counts["Dieu"], len(self.graph["articles"]))
        self.assertEqual(counts["Khoan"], len(self.graph["clauses"]))


if __name__ == "__main__":
    unittest.main()
