"""Nút truy hồi của đồ thị đa tác tử dùng top_k theo gói (B14); config, LLM và rag_service là bản giả."""

import importlib
import sys
import types
import unittest
from unittest import mock

import _support  # noqa: F401  (đặt đường dẫn import)


class FakeRag:
    def __init__(self):
        self.calls = []

    def search_hybrid(self, question, top_k):
        self.calls.append((question, top_k))
        return {"context": "ngữ cảnh", "references": ["Điều 5. Phân loại rừng (Luật Lâm nghiệp số 16/2017/QH14)"]}


RAG = FakeRag()


def setUpModule():
    global graph
    config = types.ModuleType("src.config")
    config.settings = types.SimpleNamespace(RAG_TOP_K_FREE=5, RAG_TOP_K_PAID=8, ACTIVE_MODEL_NAME="qwen", LLM_MAX_TOKENS=2048)
    llm = types.ModuleType("src.services.llm_service")
    llm.LLMResult = object
    llm.LLMServiceError = RuntimeError
    llm.detect_thinking_need = lambda *args, **kwargs: False
    llm.llm_service = types.SimpleNamespace()
    rag = types.ModuleType("src.services.rag_service")
    rag.NO_CONTEXT_ANSWER = "không tìm thấy"
    rag.rag_service = RAG
    stubs = {"src.config": config, "src.services.llm_service": llm, "src.services.rag_service": rag}
    with mock.patch.dict(sys.modules, stubs):
        sys.modules.pop("src.services.multi_agent_graph", None)
        graph = importlib.import_module("src.services.multi_agent_graph")


class RetrieverTopKTest(unittest.TestCase):
    def setUp(self):
        RAG.calls.clear()

    def retrieve(self, **state):
        return graph.multi_agent_service._node_hybrid_retriever(dict(question="Rừng được phân thành mấy loại?", **state))

    def test_paid_tier_gets_paid_top_k(self):
        result = self.retrieve(user_tier="paid")
        self.assertEqual(RAG.calls[-1][1], 8)
        self.assertEqual(result["retrieved_context"], "ngữ cảnh")

    def test_free_and_missing_tier_get_free_top_k(self):
        self.retrieve(user_tier="free")
        self.retrieve()
        self.assertEqual([c[1] for c in RAG.calls], [5, 5])

    def test_mode_tag_is_removed_from_retrieval_query(self):
        graph.multi_agent_service._node_hybrid_retriever(
            {"question": "[Chế độ yêu cầu: Ngắn gọn]\nRừng phòng hộ là gì?", "user_tier": "free"}
        )
        self.assertEqual(RAG.calls[-1][0].strip(), "Rừng phòng hộ là gì?")


if __name__ == "__main__":
    unittest.main()
