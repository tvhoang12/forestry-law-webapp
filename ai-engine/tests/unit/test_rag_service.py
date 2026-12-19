"""rag_service với Milvus, Neo4j, mô hình embedding, LLM và config đều là bản giả (không kết nối gì)."""

import importlib
import json
import logging
import sys
import types
import unittest
from unittest import mock

import _support
from src.services.hybrid_ranker import CHUNK_FIELDS, EXAMPLE_MARKER, HISTORY_MARKER, OPTIONAL_CHUNK_FIELDS
from src.services.legal_text import CORPUS_SCHEMA

MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

SETTINGS = types.SimpleNamespace(
    MILVUS_URI="http://milvus:19530",
    MILVUS_COLLECTION="luat_lam_nghiep_v3",
    MODEL_NAME=MODEL,
    NEO4J_URI="bolt://neo4j:7687",
    NEO4J_USER="neo4j",
    NEO4J_PASSWORD="x",
    RAG_TOP_K_FREE=5,
    RAG_TOP_K_PAID=8,
    RAG_MIN_SIMILARITY=0.45,
    RAG_MIN_LEXICAL_COVERAGE=0.5,
    RAG_DENSE_CANDIDATES=40,
    RAG_LEXICAL_CANDIDATES=40,
    RAG_RRF_K=60,
    RAG_DEFAULT_DOCUMENT_ID="luat_16_2017_qh14",
    ACTIVE_MODEL_NAME="Qwen/Qwen3.5-4B",
)


class FakeMilvus:
    def __init__(self, rows, hits=(), manifest=None, fields=None):
        self.rows = []
        for row in rows:
            base = {name: row.get(name, "") for name in CHUNK_FIELDS + OPTIONAL_CHUNK_FIELDS}
            self.rows.append(dict(base, window_index=0, window_count=2))
            self.rows.append(dict(base, window_index=1, window_count=2))
        self.hits = list(hits)
        self.manifest = manifest if manifest is not None else {
            "schema": CORPUS_SCHEMA, "embedding_model": MODEL, "chunks": len(rows), "windows": 2 * len(rows),
            "corpus_sha256": "abc",
        }
        self.fields = fields if fields is not None else list(CHUNK_FIELDS) + ["window_index", "window_count", "window_text", "vector"]
        self.searches = []

    def has_collection(self, collection_name):
        return collection_name == SETTINGS.MILVUS_COLLECTION

    def describe_collection(self, collection_name):
        return {"fields": [{"name": n} for n in self.fields], "description": json.dumps(self.manifest)}

    def load_collection(self, collection_name, timeout=None):
        return None

    def query(self, collection_name, filter, output_fields, limit):
        prefix = filter.split('like "', 1)[1].split("%", 1)[0]
        assert filter.startswith("window_index == 0 and document_id like")
        return [{k: r[k] for k in output_fields} for r in self.rows
                if r["window_index"] == 0 and str(r["document_id"]).startswith(prefix)][:limit]

    def search(self, collection_name, data, limit, output_fields, search_params):
        self.searches.append({"limit": limit, "output_fields": output_fields, "params": search_params})
        return [[{"id": i, "distance": score, "entity": {"chunk_id": cid}} for i, (cid, score) in enumerate(self.hits[:limit])]]


class FakeNeo4j:
    def __init__(self, notes=None, reachable=True, examples=None):
        self.notes = notes or {}
        self.examples = examples or {}
        self.reachable = reachable
        self.queried_ids = []
        self.neighbors = {}

    def verify_connectivity(self):
        if not self.reachable:
            raise ConnectionError("neo4j down")

    def session(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def run(self, query, ids):
        if "THAM_CHIEU" in query:
            return [{"id": i} for i in self.neighbors.get(tuple(ids), [])]
        self.queried_ids.extend(ids)
        return [
            {"id": i, "note": self.notes.get(i, ""), "example": self.examples.get(i, "")}
            for i in ids if i in self.notes or i in self.examples
        ]


class FakeLLM:
    def __init__(self):
        self.calls = []

    def generate(self, prompt, system_instruction, role):
        self.calls.append({"prompt": prompt, "system": system_instruction, "role": role})
        return types.SimpleNamespace(text="Trả lời có căn cứ.", finish_reason="stop", model="qwen",
                                     prompt_tokens=10, completion_tokens=5, total_tokens=15)


class _State:
    milvus = None
    neo4j = None


def _stub_modules(llm):
    pymilvus = types.ModuleType("pymilvus")
    pymilvus.MilvusClient = lambda uri, timeout=None: _State.milvus
    neo4j = types.ModuleType("neo4j")
    neo4j.GraphDatabase = types.SimpleNamespace(driver=lambda uri, auth=None: _State.neo4j)
    config = types.ModuleType("src.config")
    config.settings = SETTINGS
    embedding = types.ModuleType("src.services.embedding_service")
    embedding.embedding_service = types.SimpleNamespace(encode=lambda text: [0.1] * 384)
    llm_module = types.ModuleType("src.services.llm_service")

    class LLMServiceError(RuntimeError):
        pass

    llm_module.LLMServiceError = LLMServiceError
    llm_module.llm_service = llm
    return {
        "pymilvus": pymilvus,
        "neo4j": neo4j,
        "src.config": config,
        "src.services.embedding_service": embedding,
        "src.services.llm_service": llm_module,
    }


LLM = FakeLLM()


def setUpModule():
    global rag
    logging.getLogger("ai_service.rag").setLevel(logging.ERROR)
    with mock.patch.dict(sys.modules, _stub_modules(LLM)):
        sys.modules.pop("src.services.rag_service", None)
        rag = importlib.import_module("src.services.rag_service")


class RagServiceTest(unittest.TestCase):
    def setUp(self):
        self.rows = _support.sample_rows()
        LLM.calls.clear()
        rag.RAGService._instance = None
        self.service = rag.RAGService()

    def connect(self, milvus, neo4j=None):
        _State.milvus = milvus
        _State.neo4j = neo4j or FakeNeo4j()
        return self.service

    def test_health_after_loading_collection(self):
        service = self.connect(FakeMilvus(self.rows))
        health = service.health
        self.assertTrue(health["milvus"] and health["milvus_collection_loaded"] and health["corpus_index"])
        self.assertEqual(health["corpus_chunks"], len(self.rows))
        self.assertIsNone(health["corpus_error"])
        self.assertTrue(health["neo4j"])

    def test_paid_top_k_is_not_capped_and_notes_use_document_ids(self):
        hits = [(r["chunk_id"], 0.9) for r in self.rows]
        notes = {"luat_16_2017_qh14::D5": "Điều này được sửa đổi."}
        neo4j = FakeNeo4j(notes)
        milvus = FakeMilvus(self.rows, hits=hits)
        service = self.connect(milvus, neo4j)
        result = service.search_hybrid("Phân loại rừng như thế nào?", top_k=8)
        self.assertEqual(len(result["matches"]), 8)
        self.assertTrue(neo4j.queried_ids)
        for dieu_id in neo4j.queried_ids:
            self.assertRegex(dieu_id, r"^[a-z0-9_]+::D\w")
        self.assertIn(HISTORY_MARKER, result["context"])
        self.assertEqual(milvus.searches[0]["limit"], SETTINGS.RAG_DENSE_CANDIDATES)
        self.assertEqual(milvus.searches[0]["output_fields"], ["chunk_id"])
        self.assertEqual(len(service.search_hybrid("Phân loại rừng như thế nào?", top_k=5)["matches"]), 5)

    def test_article_examples_reach_the_context(self):
        hits = [(r["chunk_id"], 0.9) for r in self.rows]
        neo4j = FakeNeo4j(examples={"luat_16_2017_qh14::D5": "Ông A trồng keo để bán gỗ."})
        service = self.connect(FakeMilvus(self.rows, hits=hits), neo4j)
        result = service.search_hybrid("Phân loại rừng như thế nào?", top_k=8)
        self.assertIn(f"{EXAMPLE_MARKER}:\nÔng A trồng keo để bán gỗ.", result["context"])
        self.assertNotIn(HISTORY_MARKER, result["context"])

    def test_out_of_scope_question_answers_not_found_without_llm(self):
        hits = [(r["chunk_id"], 0.12) for r in self.rows]
        service = self.connect(FakeMilvus(self.rows, hits=hits))
        result = service.ask("Thủ tục đăng ký kết hôn với người nước ngoài?", top_k=5)
        self.assertEqual(result["answer"], rag.NO_CONTEXT_ANSWER)
        self.assertEqual((result["context"], result["references"]), ("", []))
        self.assertEqual(LLM.calls, [])

    def test_grounded_answer_uses_retrieved_context(self):
        hits = [(self.rows[0]["chunk_id"], 0.8)]
        service = self.connect(FakeMilvus(self.rows, hits=hits))
        result = service.ask("Nhà nước có chính sách đầu tư bảo vệ rừng đặc dụng không?", top_k=5)
        self.assertEqual(result["answer"], "Trả lời có căn cứ.")
        self.assertIn("Luật Lâm nghiệp số 16/2017/QH14", result["context"])
        self.assertIn(result["context"], LLM.calls[0]["system"])
        self.assertEqual(result["usage"]["total_tokens"], 15)

    def test_collection_embedded_with_other_model_is_rejected(self):
        manifest = {"schema": CORPUS_SCHEMA, "embedding_model": "other-model", "chunks": len(self.rows)}
        service = self.connect(FakeMilvus(self.rows, manifest=manifest))
        health = service.health
        self.assertFalse(health["corpus_index"])
        self.assertIn("other-model", health["corpus_error"])
        with self.assertRaises(rag.RetrievalUnavailableError):
            service.search_hybrid("rừng", top_k=5)

    def test_partially_loaded_collection_is_rejected(self):
        manifest = {"schema": CORPUS_SCHEMA, "embedding_model": MODEL, "chunks": len(self.rows) + 1}
        service = self.connect(FakeMilvus(self.rows, manifest=manifest))
        self.assertFalse(service.ensure_collection_loaded())
        self.assertIn("dở dang", service.health["corpus_error"])

    def test_legacy_collection_schema_is_rejected(self):
        legacy_fields = ["id", "vector", "embedding_text", "article", "clause_id", "document_id"]
        service = self.connect(FakeMilvus(self.rows, fields=legacy_fields))
        self.assertFalse(service.ensure_collection_loaded())
        self.assertIn(CORPUS_SCHEMA, service.health["corpus_error"])

    def test_neo4j_down_is_an_error_not_a_fallback(self):
        hits = [(r["chunk_id"], 0.9) for r in self.rows]
        service = self.connect(FakeMilvus(self.rows, hits=hits), FakeNeo4j(reachable=False))
        with self.assertRaises(rag.RetrievalUnavailableError):
            service.search_hybrid("rừng", top_k=5)


if __name__ == "__main__":
    unittest.main()
