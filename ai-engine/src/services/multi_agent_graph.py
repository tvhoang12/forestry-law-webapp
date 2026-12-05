import json
import logging
import re
from typing import Any, Dict, List, Optional

from typing_extensions import TypedDict

from src.config import settings
from src.services.hybrid_ranker import top_k_for_tier
from src.services.llm_service import LLMResult, LLMServiceError, detect_thinking_need, llm_service
from src.services.rag_service import NO_CONTEXT_ANSWER, rag_service

logger = logging.getLogger("ai_service.multi_agent")

# The web client prepends "[Chế độ yêu cầu: ...]" to every question (frontend chatbotApi.js).
# It tells the synthesis agent how to present the answer but is noise for vector search.
_MODE_TAG_LINE = re.compile(r"^\s*\[Chế độ yêu cầu:[^\]]*\]\s*$", re.MULTILINE)

_GREETINGS = ["xin chào", "chào bạn", "hello", "hi bot", "tên bạn là gì", "bạn là ai"]

REWRITE_HISTORY_TURNS = 6
SYNTHESIS_HISTORY_TURNS = 4
HISTORY_CHARS_PER_TURN = 1200
AUX_MAX_TOKENS = 512  # router, rewriter, auditor, chitchat

SYNTHESIS_RULES = """Bạn là Chuyên gia Tư vấn Pháp lý Luật Lâm nghiệp Việt Nam.
Hãy giải đáp câu hỏi của người dùng một cách chuẩn xác, mạch lạc và tự nhiên dựa trên các Điều luật được cung cấp.

QUY TẮC BẮT BUỘC:
1. DẪN CHỨNG ĐIỀU KHOẢN LUẬT: Luôn trích dẫn rõ số Điều, Khoản và tên văn bản luật làm căn cứ pháp lý.
2. ĐỐI CHIẾU THỜI KỲ (BẮT BUỘC NẾU CÓ SỬA ĐỔI): Nếu câu hỏi liên quan đến Luật Lâm nghiệp 2017 hoặc các quy định có mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】:
   - Nêu rõ quy định gốc ban đầu của Luật Lâm nghiệp 2017.
   - Giải thích rõ sự chuyển giao thẩm quyền / sửa đổi bổ sung theo văn bản luật mới nhất (2024-2026).
   - Khẳng định rõ tình trạng áp dụng hiện nay để người dùng nắm vững bản chất.
3. NGUYÊN TẮC NULL-SAFETY: Chỉ sử dụng dữ liệu từ phần trích xuất bên dưới. Nếu văn bản không quy định về nội dung nào (thời hạn, thẩm quyền, thủ tục), hãy nêu rõ là pháp luật hiện hành không quy định, tuyệt đối không tự bịa đặt.
4. HÀNH VĂN TỰ NHIÊN: Viết liền mạch, chuẩn mực như luật sư tư vấn, không chia thành các gạch đầu dòng thô 5W1H (không viết What:, Who:, When:...).
5. NGỮ CẢNH HỘI THOẠI: Các lượt trao đổi trước chỉ dùng để hiểu câu hỏi hiện tại đang nói về điều gì, không phải căn cứ pháp lý. Nếu câu hỏi có dòng [Chế độ yêu cầu: ...] hoặc [Văn bản liên quan: ...], hãy trình bày theo chế độ đó nhưng vẫn chỉ dựa trên các Điều luật trích xuất.
"""


class MultiAgentState(TypedDict, total=False):
    session_id: str
    user_tier: str  # 'free' | 'paid'
    question: str
    history: List[Dict[str, str]]
    intent: str  # 'legal_qa' | 'chitchat'
    rewritten_query: str
    retrieved_context: str
    analyzed_context: str
    thinking_mode: bool
    references: List[str]
    draft_answer: str
    critique_feedback: str
    critique_passed: bool
    iteration_count: int
    final_answer: str
    model: str
    usage: Dict[str, int]


# ============================================================
# Helpers
# ============================================================

def _add_usage(usage: Optional[Dict[str, int]], result: LLMResult) -> Dict[str, int]:
    total = dict(usage or {})
    total["prompt_tokens"] = total.get("prompt_tokens", 0) + result.prompt_tokens
    total["completion_tokens"] = total.get("completion_tokens", 0) + result.completion_tokens
    total["total_tokens"] = total.get("total_tokens", 0) + result.total_tokens
    total["llm_calls"] = total.get("llm_calls", 0) + 1
    return total


def _retrieval_query(text: str) -> str:
    """Drops the client's mode tag so it does not skew the embedding of the question."""
    cleaned = _MODE_TAG_LINE.sub("", text or "").strip()
    return cleaned or (text or "").strip()


def _recent_history(history: List[Dict[str, str]], question: str, turns: int) -> List[Dict[str, str]]:
    """Last `turns` user/assistant messages, without the current question if the caller included it."""
    items = [
        {"role": h.get("role", "user"), "content": str(h.get("content") or "").strip()}
        for h in (history or [])
        if h.get("role") in ("user", "assistant") and str(h.get("content") or "").strip()
    ]
    if items and items[-1]["role"] == "user" and items[-1]["content"] == (question or "").strip():
        items = items[:-1]
    clipped = []
    for item in items[-turns:]:
        content = item["content"]
        if len(content) > HISTORY_CHARS_PER_TURN:
            content = content[:HISTORY_CHARS_PER_TURN] + "…"
        clipped.append({"role": item["role"], "content": content})
    return clipped


# ============================================================
# Multi-Agent Orchestrator (LangGraph)
# ============================================================

class MultiAgentGraphService:
    _instance = None
    _graph = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(MultiAgentGraphService, cls).__new__(cls)
        return cls._instance

    def initialize(self):
        """Compiles the LangGraph workflow. Raises if it cannot be built."""
        from langgraph.graph import StateGraph, START, END

        workflow = StateGraph(MultiAgentState)

        workflow.add_node("supervisor_router", self._node_supervisor_router)
        workflow.add_node("context_rewriter", self._node_context_rewriter)
        workflow.add_node("hybrid_retriever", self._node_hybrid_retriever)
        workflow.add_node("context_analyzer", self._node_context_analyzer)
        workflow.add_node("legal_synthesis", self._node_legal_synthesis)
        workflow.add_node("compliance_auditor", self._node_compliance_auditor)
        workflow.add_node("chitchat_service", self._node_chitchat_service)

        workflow.add_edge(START, "supervisor_router")

        def route_by_intent(state: MultiAgentState):
            if state.get("intent", "legal_qa") == "legal_qa":
                return "context_rewriter"
            return "chitchat_service"

        workflow.add_conditional_edges(
            "supervisor_router",
            route_by_intent,
            {
                "context_rewriter": "context_rewriter",
                "chitchat_service": "chitchat_service",
            }
        )

        workflow.add_edge("context_rewriter", "hybrid_retriever")
        workflow.add_edge("hybrid_retriever", "context_analyzer")
        workflow.add_edge("context_analyzer", "legal_synthesis")
        workflow.add_edge("legal_synthesis", "compliance_auditor")

        def route_after_audit(state: MultiAgentState):
            passed = state.get("critique_passed", True)
            iteration = state.get("iteration_count", 1)
            # Only the paid tier gets a second synthesis round, to keep free-tier latency low.
            if not passed and iteration < 2 and state.get("user_tier", "free") == "paid":
                return "legal_synthesis"
            return END

        workflow.add_conditional_edges(
            "compliance_auditor",
            route_after_audit,
            {
                "legal_synthesis": "legal_synthesis",
                END: END
            }
        )

        workflow.add_edge("chitchat_service", END)

        # No checkpointer: the backend sends the conversation history with every request,
        # and a checkpointer would carry critique feedback from one turn into the next.
        self._graph = workflow.compile()
        logger.info("Multi-agent LangGraph compiled.")

    # ------------------------------------------------------------
    # Node 1: Supervisor / Intent Router Agent
    # ------------------------------------------------------------
    def _node_supervisor_router(self, state: MultiAgentState) -> Dict[str, Any]:
        question = _retrieval_query(state.get("question", ""))

        lower_q = question.lower()
        if any(greet in lower_q for greet in _GREETINGS):
            return {"intent": "chitchat"}

        # The free tier skips the classification call to keep one generation per request.
        if state.get("user_tier", "free") == "free":
            return {"intent": "legal_qa"}

        system_prompt = (
            "Bạn là Supervisor Agent điều phối của hệ thống Trợ lý Pháp luật Lâm nghiệp Việt Nam.\n"
            "Hãy phân loại câu hỏi của người dùng vào 1 trong 2 nhóm:\n"
            "- 'legal_qa': Người dùng hỏi về luật lâm nghiệp, điều khoản, quyền lợi, nghĩa vụ, xử phạt, thủ tục, rừng, gỗ...\n"
            "- 'chitchat': Lời chào hỏi, cảm ơn, hỏi thăm, hoặc câu hỏi hoàn toàn phi pháp luật.\n"
            "Chỉ trả về đúng 1 từ: 'legal_qa' hoặc 'chitchat'."
        )
        result = llm_service.generate(
            f"Câu hỏi: {question}",
            system_instruction=system_prompt,
            max_tokens=AUX_MAX_TOKENS,
            role="router",
        )
        classified = result.text.lower()
        intent = "chitchat" if "chitchat" in classified and "legal_qa" not in classified else "legal_qa"
        return {"intent": intent, "usage": _add_usage(state.get("usage"), result)}

    # ------------------------------------------------------------
    # Node 2: Contextual Query Rewriter Agent
    # ------------------------------------------------------------
    def _node_context_rewriter(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("question", "").strip()
        history = _recent_history(state.get("history", []), question, REWRITE_HISTORY_TURNS)

        # The free tier does not spend a second generation on query rewriting.
        if state.get("user_tier", "free") == "free" or not history:
            return {"rewritten_query": question}

        history_text = "\n".join(f"{item['role']}: {item['content']}" for item in history)
        system_prompt = (
            "Bạn là Chuyên gia Tái cấu trúc Truy vấn Pháp lý (Contextual Query Rewriter Agent).\n"
            "Nhiệm vụ: Dựa vào Lịch sử trò chuyện gần nhất và Câu hỏi mới của người dùng, "
            "hãy tạo ra MỘT câu truy vấn độc lập (Stand-alone search query) chứa đầy đủ chủ thể, đối tượng pháp lý "
            "để tra cứu chính xác trong Cơ sở dữ liệu Luật Lâm nghiệp.\n\n"
            "Quy tắc:\n"
            "1. Giải quyết tất cả các đại từ thay thế hoặc câu nói rút gọn (Ví dụ: 'nó', 'quy định trên', 'thế còn rừng đặc dụng thì sao?', 'nếu vi phạm thì phạt bao nhiêu?').\n"
            "2. Tuyệt đối không trả lời câu hỏi, CHỈ viết lại câu truy vấn tìm kiếm độc lập.\n"
            "3. Nếu câu hỏi đã đầy đủ nghĩa và không phụ thuộc ngữ cảnh trước, hãy giữ nguyên nội dung gốc."
        )
        prompt = (
            f"[LỊCH SỬ TRÒ CHUYỆN]:\n{history_text}\n\n"
            f"[CÂU HỎI MỚI CỦA NGƯỜI DÙNG]:\n{_retrieval_query(question)}\n\n"
            "[CÂU TRUY VẤN ĐỘC LẬP TÁI CẤU TRÚC]:"
        )
        result = llm_service.generate(
            prompt,
            system_instruction=system_prompt,
            max_tokens=AUX_MAX_TOKENS,
            role="rewriter",
        )
        rewritten = result.text.strip().strip('"').strip()
        if len(rewritten) < 3:
            logger.warning("Rewriter returned no usable query (finish_reason=%s); searching with the original question.", result.finish_reason)
            rewritten = question

        logger.info("Context Rewriter: '%s' -> '%s'", question, rewritten)
        return {"rewritten_query": rewritten, "usage": _add_usage(state.get("usage"), result)}

    # ------------------------------------------------------------
    # Node 3: Hybrid Retriever (Milvus + Neo4j)
    # ------------------------------------------------------------
    def _node_hybrid_retriever(self, state: MultiAgentState) -> Dict[str, Any]:
        query = _retrieval_query(state.get("rewritten_query") or state.get("question", ""))
        # Gói trả phí nhận nhiều đoạn ngữ cảnh hơn; search_hybrid giữ đúng top_k này (B14).
        top_k = top_k_for_tier(state.get("user_tier"), settings.RAG_TOP_K_FREE, settings.RAG_TOP_K_PAID)

        search_res = rag_service.search_hybrid(query, top_k=top_k)
        return {
            "retrieved_context": search_res.get("context", ""),
            "references": search_res.get("references", []),
        }

    # ------------------------------------------------------------
    # Node 4: Legal Context Analysis
    # ------------------------------------------------------------
    def _node_context_analyzer(self, state: MultiAgentState) -> Dict[str, Any]:
        """Passes the retrieved context on and turns thinking mode on for complex legal scenarios."""
        raw_context = state.get("retrieved_context", "")
        if not raw_context:
            return {"analyzed_context": "", "thinking_mode": False}
        return {
            "analyzed_context": raw_context,
            "thinking_mode": detect_thinking_need(state.get("question", "")),
        }

    # ------------------------------------------------------------
    # Node 5: Legal Reasoning & Synthesis Agent
    # ------------------------------------------------------------
    def _node_legal_synthesis(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("question", "")
        rewritten_query = state.get("rewritten_query", question)
        context = state.get("analyzed_context") or state.get("retrieved_context", "")
        critique_feedback = state.get("critique_feedback", "")
        iteration_count = state.get("iteration_count", 0) + 1

        if not context:
            return {
                "draft_answer": NO_CONTEXT_ANSWER,
                "final_answer": NO_CONTEXT_ANSWER,
                "iteration_count": iteration_count,
            }

        system_instruction = f"{SYNTHESIS_RULES}\n[CÁC ĐIỀU LUẬT TRÍCH XUẤT TỪ HỆ THỐNG TRI THỨC]:\n{context}\n"

        prompt = f"Câu hỏi của người dùng: {question}\n"
        if rewritten_query and rewritten_query.strip() != question.strip():
            prompt += f"(Ngữ cảnh truy vấn: {rewritten_query})\n"
        if critique_feedback:
            prompt += (
                f"\n[GÓP Ý HIỆU CHỈNH TỪ KIỂM TOÁN VIÊN PHÁP LÝ]:\n{critique_feedback}\n"
                "Hãy hoàn thiện lại câu trả lời và khắc phục triệt để các góp ý trên.\n"
            )

        result = llm_service.generate(
            prompt,
            system_instruction=system_instruction,
            history=_recent_history(state.get("history", []), question, SYNTHESIS_HISTORY_TURNS),
            enable_thinking=bool(state.get("thinking_mode")),
            role="synthesis",
        )
        if not result.text:
            raise LLMServiceError(
                "Mô hình không trả về nội dung câu trả lời "
                f"(finish_reason={result.finish_reason or 'unknown'}). "
                "Nếu finish_reason=length, hãy tăng LLM_MAX_TOKENS."
            )

        return {
            "draft_answer": result.text,
            "iteration_count": iteration_count,
            "model": result.model,
            "usage": _add_usage(state.get("usage"), result),
        }

    # ------------------------------------------------------------
    # Node 6: Compliance & Citation Auditor (Critic Agent)
    # ------------------------------------------------------------
    def _node_compliance_auditor(self, state: MultiAgentState) -> Dict[str, Any]:
        draft_answer = state.get("draft_answer", "")
        context = state.get("analyzed_context") or state.get("retrieved_context", "")
        iteration_count = state.get("iteration_count", 1)

        # The free tier is not audited, to keep latency low; the second paid round is final.
        if state.get("user_tier", "free") != "paid" or iteration_count >= 2 or not context:
            return {"critique_passed": True, "final_answer": draft_answer}

        system_instruction = """Bạn là Kiểm toán viên Pháp lý & Đánh giá Trích dẫn (Legal Compliance & Citation Auditor Critic).
Nhiệm vụ: Thẩm định xem bản thảo câu trả lời có đạt chuẩn pháp lý, có tuân thủ quy tắc 5W1H tự nhiên và nguyên tắc Null-Safety hay không.

TIÊU CHÍ ĐÁNH GIÁ:
1. Bản thảo có trích dẫn đúng Điều/Khoản luật có trong dữ liệu trích xuất không?
2. Có hiện tượng tự bịa số liệu, số điều luật hoặc suy diễn quy định không có trong văn bản không?
3. Nếu nội dung luật không quy định hoặc mang giá trị null/trống, bản thảo có nêu rõ điều đó với người dùng không (hay tự ý bịa đặt bổ sung)? Nếu tự bịa đặt -> passed: false.
4. Cách hành văn có tự nhiên, tròn văn (không viết thô kiểu tiêu đề What, When, Who...) không?

Hãy trả về định dạng JSON duy nhất:
{
  "passed": true / false,
  "feedback": "Góp ý cụ thể nếu chưa đạt hoặc 'Đạt chuẩn' nếu đã tốt"
}
"""
        prompt = f"[DỮ LIỆU LUẬT GỐC]:\n{context}\n\n[BẢN THẢO CÂU TRẢ LỜI]:\n{draft_answer}\n\n[KẾT QUẢ THẨM ĐỊNH JSON]:"
        result = llm_service.generate(
            prompt,
            system_instruction=system_instruction,
            max_tokens=AUX_MAX_TOKENS,
            role="auditor",
        )
        usage = _add_usage(state.get("usage"), result)

        passed, feedback = True, ""
        json_match = re.search(r"\{.*\}", result.text, re.DOTALL)
        try:
            critique = json.loads(json_match.group(0)) if json_match else None
        except ValueError:
            critique = None
        if isinstance(critique, dict):
            passed = bool(critique.get("passed", True))
            feedback = str(critique.get("feedback", ""))
        else:
            logger.warning("Auditor output is not valid JSON; the draft is kept unaudited: %r", result.text[:200])

        if passed:
            return {"critique_passed": True, "critique_feedback": "", "final_answer": draft_answer, "usage": usage}

        logger.info("Critic Agent rejected draft (iteration %d): %s", iteration_count, feedback)
        return {"critique_passed": False, "critique_feedback": feedback, "final_answer": draft_answer, "usage": usage}

    # ------------------------------------------------------------
    # Node 7: General ChitChat & Service Agent
    # ------------------------------------------------------------
    def _node_chitchat_service(self, state: MultiAgentState) -> Dict[str, Any]:
        question = _retrieval_query(state.get("question", ""))
        system_instruction = (
            "Bạn là Trợ lý AI Pháp luật Lâm nghiệp Việt Nam. "
            "Hãy trả lời một cách lịch sự, thân thiện, ngắn gọn và giới thiệu bạn có thể giúp người dùng tra cứu các quy định, nghị định, thông tư của Luật Lâm nghiệp 2026."
        )
        result = llm_service.generate(
            question,
            system_instruction=system_instruction,
            max_tokens=AUX_MAX_TOKENS,
            role="chitchat",
        )
        if not result.text:
            raise LLMServiceError(
                f"Mô hình không trả về nội dung (finish_reason={result.finish_reason or 'unknown'})."
            )
        return {
            "final_answer": result.text,
            "references": [],
            "retrieved_context": "",
            "model": result.model,
            "usage": _add_usage(state.get("usage"), result),
        }

    # ------------------------------------------------------------
    # Public Execution Entry Point
    # ------------------------------------------------------------
    async def chat(
        self,
        question: str,
        session_id: str = "default_session",
        user_tier: str = "free",
        history: Optional[List[Dict[str, str]]] = None,
    ) -> Dict[str, Any]:
        """
        Runs one conversational turn through the LangGraph workflow.
        Errors from retrieval or the LLM propagate to the caller; nothing else answers in their place.
        """
        if self._graph is None:
            raise RuntimeError("Multi-agent graph is not initialized.")

        initial_state: MultiAgentState = {
            "session_id": session_id,
            "user_tier": user_tier,
            "question": question,
            "history": history or [],
            "iteration_count": 0,
            "references": [],
            "retrieved_context": "",
            "analyzed_context": "",
            "thinking_mode": False,
            "critique_feedback": "",
            "draft_answer": "",
            "final_answer": "",
            "model": settings.ACTIVE_MODEL_NAME,
            "usage": {},
        }

        final_state = await self._graph.ainvoke(initial_state)
        usage = final_state.get("usage") or {}
        return {
            "answer": final_state.get("final_answer", ""),
            "context": final_state.get("analyzed_context") or final_state.get("retrieved_context", ""),
            "references": final_state.get("references", []),
            "rewritten_query": final_state.get("rewritten_query", question),
            "model": final_state.get("model", settings.ACTIVE_MODEL_NAME),
            "session_id": session_id,
            "user_tier": user_tier,
            "agent_orchestrator": "LANGGRAPH_MULTI_AGENT",
            "usage": {
                "prompt_tokens": usage.get("prompt_tokens", 0),
                "completion_tokens": usage.get("completion_tokens", 0),
                "total_tokens": usage.get("total_tokens", 0),
                "llm_calls": usage.get("llm_calls", 0),
            },
        }


multi_agent_service = MultiAgentGraphService()
