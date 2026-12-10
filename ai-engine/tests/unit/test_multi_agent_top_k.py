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

    def search_hybrid(self, question, top_k, document_hint=""):
        self.calls.append((question, top_k, document_hint))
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

    def test_document_tag_is_removed_from_retrieval_query(self):
        """Dòng [Văn bản liên quan: ...] là siêu dữ liệu, không được lẫn vào câu truy vấn."""
        graph.multi_agent_service._node_hybrid_retriever(
            {
                "question": "[Chế độ yêu cầu: Tra cứu pháp luật]\n\n"
                            "[Văn bản liên quan: Nghị định 156/2018/NĐ-CP]\n\n"
                            "Rừng phòng hộ là gì?",
                "user_tier": "free",
            }
        )
        self.assertEqual(RAG.calls[-1][0].strip(), "Rừng phòng hộ là gì?")

    def test_document_hint_is_passed_to_retrieval(self):
        """Văn bản người dùng đang mở được chuyển xuống tầng xếp hạng, không qua câu truy vấn."""
        state = graph.multi_agent_service._node_supervisor_router(
            {
                "question": "[Văn bản liên quan: Nghị định 156/2018/NĐ-CP]\n\nĐiều 12 quy định gì?",
                "user_tier": "free",
            }
        )
        self.assertEqual(state["document_hint"], "Nghị định 156/2018/NĐ-CP")
        self.assertEqual(state["clean_question"], "Điều 12 quy định gì?")

        graph.multi_agent_service._node_hybrid_retriever({**state, "user_tier": "free"})
        question, _, document_hint = RAG.calls[-1]
        self.assertEqual(question.strip(), "Điều 12 quy định gì?")
        self.assertEqual(document_hint, "Nghị định 156/2018/NĐ-CP")

    def test_parse_directives_leaves_inline_brackets_alone(self):
        parsed = graph.parse_directives("Điều 12 [theo bản hợp nhất] quy định gì?")
        self.assertEqual(parsed["question"], "Điều 12 [theo bản hợp nhất] quy định gì?")
        self.assertEqual(parsed["document"], "")
        self.assertEqual(parsed["mode"], "")


class RetrievalFallbackTest(unittest.TestCase):
    """Truy vấn tái cấu trúc không khớp gì thì phải thử lại bằng chính câu hỏi của người dùng."""

    def setUp(self):
        RAG.calls.clear()
        self._search = RAG.search_hybrid

    def tearDown(self):
        RAG.search_hybrid = self._search

    def test_empty_context_retries_with_the_original_question(self):
        def search(question, top_k, document_hint=""):
            RAG.calls.append((question, top_k, document_hint))
            if question == "truy vấn lệch":
                return {"context": "", "references": []}
            return {"context": "ngữ cảnh", "references": ["Điều 5"]}

        RAG.search_hybrid = search
        result = graph.multi_agent_service._node_hybrid_retriever(
            {
                "question": "Thế còn loại đó thì sao?",
                "clean_question": "Thế còn loại đó thì sao?",
                "rewritten_query": "truy vấn lệch",
                "user_tier": "free",
            }
        )
        self.assertEqual([c[0] for c in RAG.calls], ["truy vấn lệch", "Thế còn loại đó thì sao?"])
        self.assertEqual(result["retrieved_context"], "ngữ cảnh")

    def test_no_retry_when_the_rewritten_query_already_matched(self):
        graph.multi_agent_service._node_hybrid_retriever(
            {
                "question": "Thế còn loại đó thì sao?",
                "clean_question": "Thế còn loại đó thì sao?",
                "rewritten_query": "Mức phạt với rừng đặc dụng",
                "user_tier": "free",
            }
        )
        self.assertEqual([c[0] for c in RAG.calls], ["Mức phạt với rừng đặc dụng"])


class ContextDependenceTest(unittest.TestCase):
    """Nhận diện câu hỏi chỉ hiểu được khi ghép với các lượt trước của phiên."""

    HISTORY = [
        {"role": "user", "content": "Rừng đặc dụng được quy định thế nào?"},
        {"role": "assistant", "content": "Rừng đặc dụng dùng để bảo tồn hệ sinh thái rừng tự nhiên."},
    ]

    def test_no_history_means_nothing_to_resolve(self):
        self.assertFalse(graph.needs_context_rewrite("Thế còn loại đó thì sao?", []))

    def test_follow_up_questions_need_the_session_context(self):
        for question in [
            "Thế còn loại đó thì mức phạt bao nhiêu?",
            "Nếu nhà tôi trồng cây Keo thì sao",
            "Vậy cơ quan nào có thẩm quyền cấp phép khai thác loại rừng nêu trên?",
            "Còn rừng phòng hộ?",
            "Quy định trên áp dụng cho chủ rừng là hộ gia đình hay cả tổ chức kinh tế?",
        ]:
            with self.subTest(question=question):
                self.assertTrue(graph.needs_context_rewrite(question, self.HISTORY))

    def test_standalone_questions_do_not_need_a_rewrite(self):
        for question in [
            "Luật Lâm nghiệp 2017 quy định trình tự giao rừng cho hộ gia đình như thế nào?",
            "Chủ rừng phải xây dựng phương án phòng cháy và chữa cháy rừng theo quy định nào của pháp luật?",
        ]:
            with self.subTest(question=question):
                self.assertFalse(graph.needs_context_rewrite(question, self.HISTORY))


class RecentHistoryTest(unittest.TestCase):
    """Lịch sử đưa cho LLM phải sạch dòng chỉ dẫn của frontend."""

    def test_directive_lines_are_stripped_from_history(self):
        history = [
            {"role": "user", "content": "[Chế độ yêu cầu: Tra cứu pháp luật]\n\nRừng đặc dụng là gì?"},
            {"role": "assistant", "content": "Là rừng dùng để bảo tồn hệ sinh thái."},
        ]
        items = graph._recent_history(history, "Thế còn rừng phòng hộ?", 6)
        self.assertEqual(
            items,
            [
                {"role": "user", "content": "Rừng đặc dụng là gì?"},
                {"role": "assistant", "content": "Là rừng dùng để bảo tồn hệ sinh thái."},
            ],
        )

    def test_current_question_is_not_repeated_even_with_directive_lines(self):
        history = [
            {"role": "user", "content": "[Chế độ yêu cầu: Tra cứu pháp luật]\n\nRừng đặc dụng là gì?"},
        ]
        items = graph._recent_history(
            history, "[Chế độ yêu cầu: Tra cứu pháp luật]\n\nRừng đặc dụng là gì?", 6
        )
        self.assertEqual(items, [])

    def test_system_and_blank_turns_are_dropped(self):
        history = [
            {"role": "system", "content": "bỏ qua"},
            {"role": "user", "content": "   "},
            {"role": "assistant", "content": "Giữ lại."},
        ]
        self.assertEqual(
            graph._recent_history(history, "Câu hỏi mới", 6),
            [{"role": "assistant", "content": "Giữ lại."}],
        )


class ContextRewriterTierTest(unittest.TestCase):
    """Gói free cũng phải tái cấu trúc truy vấn khi câu hỏi phụ thuộc lượt trước."""

    HISTORY = [
        {"role": "user", "content": "[Chế độ yêu cầu: Tra cứu pháp luật]\n\nRừng đặc dụng được quy định thế nào?"},
        {"role": "assistant", "content": "Rừng đặc dụng dùng để bảo tồn hệ sinh thái rừng tự nhiên."},
    ]

    def setUp(self):
        self.prompts = []

        class Result:
            text = "Mức phạt đối với hành vi phá rừng đặc dụng"
            finish_reason = "stop"
            prompt_tokens = 10
            completion_tokens = 5
            total_tokens = 15
            model = "qwen"

        def generate(prompt, system_instruction="", **kwargs):
            self.prompts.append(prompt)
            return Result()

        graph.llm_service.generate = generate

    def tearDown(self):
        if hasattr(graph.llm_service, "generate"):
            del graph.llm_service.generate

    def rewrite(self, question, tier, history=None):
        return graph.multi_agent_service._node_context_rewriter(
            {
                "question": question,
                "clean_question": graph.parse_directives(question)["question"],
                "user_tier": tier,
                "history": self.HISTORY if history is None else history,
            }
        )

    def test_free_tier_follow_up_is_rewritten(self):
        state = self.rewrite("Thế còn loại đó thì mức phạt bao nhiêu?", "free")
        self.assertEqual(state["rewritten_query"], "Mức phạt đối với hành vi phá rừng đặc dụng")
        self.assertEqual(len(self.prompts), 1)

    def test_free_tier_history_in_the_prompt_has_no_directive_lines(self):
        self.rewrite("Thế còn loại đó thì mức phạt bao nhiêu?", "free")
        self.assertNotIn("Chế độ yêu cầu", self.prompts[0])
        self.assertIn("Rừng đặc dụng được quy định thế nào?", self.prompts[0])

    def test_free_tier_standalone_question_skips_the_llm_call(self):
        question = "Luật Lâm nghiệp 2017 quy định trình tự giao rừng cho hộ gia đình như thế nào?"
        state = self.rewrite(question, "free")
        self.assertEqual(state["rewritten_query"], question)
        self.assertEqual(self.prompts, [])

    def test_no_history_skips_the_llm_call_for_both_tiers(self):
        for tier in ("free", "paid"):
            with self.subTest(tier=tier):
                state = self.rewrite("Thế còn loại đó thì sao?", tier, history=[])
                self.assertEqual(state["rewritten_query"], "Thế còn loại đó thì sao?")
        self.assertEqual(self.prompts, [])

    def test_paid_tier_always_rewrites_when_there_is_history(self):
        state = self.rewrite(
            "Luật Lâm nghiệp 2017 quy định trình tự giao rừng cho hộ gia đình như thế nào?", "paid"
        )
        self.assertEqual(state["rewritten_query"], "Mức phạt đối với hành vi phá rừng đặc dụng")
        self.assertEqual(len(self.prompts), 1)


if __name__ == "__main__":
    unittest.main()
