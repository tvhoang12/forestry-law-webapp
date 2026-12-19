import asyncio
from datetime import date
import json
import logging
import re
from typing import Any, AsyncIterator, Callable, Dict, List, Optional

from typing_extensions import TypedDict

from src.config import settings
from src.services.hybrid_ranker import top_k_for_tier
from src.services.llm_service import LLMResult, LLMServiceError, detect_thinking_need, llm_service
from src.services.rag_service import NO_CONTEXT_ANSWER, rag_service

logger = logging.getLogger("ai_service.multi_agent")

# Frontend gắn các dòng chỉ dẫn "[Chế độ yêu cầu: ...]" và "[Văn bản liên quan: ...]" vào đầu
# tin nhắn. Chúng là siêu dữ liệu, không phải nội dung câu hỏi, nên phải tách ra trước khi
# truy hồi; để lẫn trong câu truy vấn thì embedding bị lệch và BM25 đếm cả từ của nhãn.
_DIRECTIVE_LINE = re.compile(
    r"^[ \t]*\[(Chế độ yêu cầu|Văn bản liên quan)[ \t]*:[ \t]*([^\]]*)\][ \t]*$",
    re.MULTILINE,
)

_GREETINGS = ["xin chào", "chào bạn", "hello", "hi bot", "tên bạn là gì", "bạn là ai"]

# Dấu hiệu câu hỏi chỉ hiểu được khi ghép với các lượt trước: đại từ thay thế, câu rút gọn,
# tham chiếu "quy định trên", so sánh "thế còn ... thì sao". Gặp một trong các dấu hiệu này thì
# phải tái cấu trúc truy vấn, nếu không truy hồi sẽ mất chủ thể của câu hỏi.
_CONTEXT_DEPENDENT_MARKERS = re.compile(
    r"(?<!\w)(?:"
    r"thế còn|vậy còn|thế nếu|vậy nếu|thì sao|thì thế nào|thì như thế nào|thì bao nhiêu|"
    r"nó|chúng|cái đó|loại đó|điều đó|việc đó|trường hợp đó|cái này|loại này|trường hợp này|"
    r"đó|ấy|kia|vừa rồi|vừa nói|vừa hỏi|nói trên|nêu trên|ở trên|phía trên|bên trên|"
    r"quy định trên|điều trên|khoản trên|văn bản trên|luật trên|nghị định trên|"
    r"tương tự|ngược lại|so với|khác nhau|khác gì|còn lại|cái nào|loại nào"
    r")(?!\w)",
    re.IGNORECASE,
)

# "Vậy ...", "Còn ...", "Thế ..." mở đầu câu là câu nối tiếp lượt trước; ở giữa câu thì không
# ("quy định như thế nào", "còn lại bao nhiêu") nên chỉ xét ở đầu câu.
_CONTEXT_DEPENDENT_OPENERS = re.compile(
    r"^[\s,.;:\-–—]*(?:vậy|thế|còn|và|nhưng|hay)(?!\w)",
    re.IGNORECASE,
)

# Câu quá ngắn thì gần như chắc chắn là câu nối tiếp ("còn rừng phòng hộ?", "phạt bao nhiêu?").
CONTEXT_DEPENDENT_MAX_WORDS = 10

REWRITE_HISTORY_TURNS = 6
SYNTHESIS_HISTORY_TURNS = 4
HISTORY_CHARS_PER_TURN = 1200
AUX_MAX_TOKENS = 512

SYNTHESIS_RULES = """Bạn là Chuyên gia Tư vấn Pháp lý Luật Lâm nghiệp Việt Nam.
Trả lời đúng câu hỏi của người dùng, chỉ dựa trên các Điều luật được cung cấp bên dưới.

QUY TẮC BẮT BUỘC:
1. TRẢ LỜI THẲNG: Câu đầu tiên phải trả lời trực tiếp câu hỏi. Không mở bài, không nhắc lại câu hỏi, không mô tả việc mình sắp làm.
2. ĐỦ Ý, ĐÚNG TRỌNG TÂM: Ưu tiên chính xác và đầy đủ trước, ngắn gọn sau; không giới hạn độ dài. Nêu đủ mọi khoản, điểm, điều kiện, đối tượng, mức tiền, thời hạn, hồ sơ trong phần trích xuất trả lời trực tiếp câu hỏi, không bỏ sót ý nào; câu hỏi hỏi danh sách thì liệt kê đủ các mục của danh sách đó. Không đưa nội dung không liên quan đến câu hỏi; mỗi ý chỉ nói một lần, không diễn giải lại ý đã nói.
3. DẪN CHỨNG ĐIỀU KHOẢN: Nêu rõ số Điều, Khoản và tên văn bản ngay tại chỗ dùng căn cứ đó. Số Điều, Khoản phải lấy đúng theo nhãn của đoạn trích chứa nội dung đó; mức tiền, thời hạn, tên mẫu biểu chép đúng như trong đoạn trích.
4. CHỈ DÙNG DỮ LIỆU ĐƯỢC CUNG CẤP: Tuyệt đối không nêu tên cơ quan, tên văn bản, ngày ban hành, thời hạn hay con số không có trong phần trích xuất. Chỉ dùng Điều quy định trực tiếp việc được hỏi. Điều bãi bỏ, thay thế hoặc quy định hiệu lực của một văn bản về đúng nội dung và đúng địa phương được hỏi cũng là căn cứ trực tiếp: khi đó trả lời rõ quy định đó đã bị bãi bỏ hoặc thay thế bởi văn bản nào, từ khi nào (nếu đoạn trích có). Nếu không có Điều nào như vậy, chỉ trả lời ngắn rằng không tìm thấy quy định về nội dung đó; không tóm tắt, không trích các Điều gần nghĩa hay thuộc lĩnh vực khác.
5. KHÔNG THÊM LỜI DẶN CHUNG: Không viết những câu khuyên chung chung như "bạn nên đối chiếu văn bản mới nhất", "nên liên hệ cơ quan có thẩm quyền", "pháp luật có thể đã thay đổi", "để biết chính xác bạn cần tham khảo thêm". Không nhắc tên các mục trong ngoặc 【】 của phần trích xuất. Những câu này là nhiễu và bị coi là trả lời sai quy cách.
6. ĐỐI CHIẾU SỬA ĐỔI - CHỈ KHI CÓ DỮ LIỆU: Chỉ bàn về sửa đổi, bổ sung hay chuyển giao thẩm quyền khi phần trích xuất có mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】. Nội dung Điều, Khoản trong phần trích xuất đã là nội dung đang áp dụng sau sửa đổi. Chỉ nêu một câu ngắn về văn bản sửa đổi khi khoản bị sửa đổi chính là khoản dùng để trả lời. Khi không có mục đó, tuyệt đối không nhắc gì đến sửa đổi hay hiệu lực.
7. HÀNH VĂN: Văn xuôi mạch lạc như luật sư tư vấn. Không dùng tiêu đề 5W1H (không viết What:, Who:, When:...). Không chèn "Thứ nhất,... Thứ hai,..." khi nội dung không phải danh sách; cần liệt kê thì dùng gạch đầu dòng ngắn.
8. NGỮ CẢNH HỘI THOẠI: Các lượt trao đổi trước chỉ dùng để hiểu câu hỏi hiện tại đang nói về điều gì, không phải căn cứ pháp lý.
9. VÍ DỤ MINH HOẠ - CHỈ KHI CÓ DỮ LIỆU: Mục 【VÍ DỤ MINH HOẠ (TÌNH HUỐNG GIẢ ĐỊNH)】 là tình huống giả định đã biên soạn sẵn cho Điều luật đứng ngay trên nó, không phải căn cứ pháp lý: căn cứ vẫn là Điều, Khoản. Khi người dùng hỏi ví dụ, tình huống, hoặc chọn chế độ "Giải thích dễ hiểu", sau phần trả lời hãy kể lại ví dụ đó trong 2-4 câu và nói rõ là ví dụ giả định; các trường hợp khác không cần nêu. Không tự đặt ví dụ nào ngoài mục này; người dùng hỏi ví dụ mà phần trích xuất không có mục này thì nói rõ là hệ thống chưa có ví dụ cho quy định đó.
"""


class MultiAgentState(TypedDict, total=False):
    session_id: str
    user_tier: str
    question: str
    clean_question: str
    request_mode: str
    document_hint: str
    history: List[Dict[str, str]]
    intent: str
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
    emit: Optional[Callable[[str, Dict[str, Any]], None]]


def _emit(state: MultiAgentState, event: str, data: Optional[Dict[str, Any]] = None) -> None:
    emit = state.get("emit")
    if emit:
        emit(event, data or {})


def _add_usage(usage: Optional[Dict[str, int]], result: LLMResult) -> Dict[str, int]:
    total = dict(usage or {})
    total["prompt_tokens"] = total.get("prompt_tokens", 0) + result.prompt_tokens
    total["completion_tokens"] = total.get("completion_tokens", 0) + result.completion_tokens
    total["total_tokens"] = total.get("total_tokens", 0) + result.total_tokens
    total["llm_calls"] = total.get("llm_calls", 0) + 1
    return total


def parse_directives(text: str) -> Dict[str, str]:
    """Tách các dòng chỉ dẫn của frontend khỏi câu hỏi.

    Trả về {"question": câu hỏi đã sạch, "mode": chế độ yêu cầu, "document": tên văn bản đang mở}.
    Câu hỏi đã sạch là thứ duy nhất được đưa vào embedding và BM25; chế độ và tên văn bản
    được dùng riêng (tên văn bản để xếp hạng, chế độ để định dạng câu trả lời).
    """
    raw = text or ""
    found: Dict[str, str] = {}
    for label, value in _DIRECTIVE_LINE.findall(raw):
        value = value.strip()
        if value:
            found[label] = value
    cleaned = _DIRECTIVE_LINE.sub("", raw).strip()
    return {
        "question": cleaned or raw.strip(),
        "mode": found.get("Chế độ yêu cầu", ""),
        "document": found.get("Văn bản liên quan", ""),
    }


def _retrieval_query(text: str) -> str:
    """Câu hỏi đã bỏ mọi dòng chỉ dẫn, dùng cho truy hồi."""
    return parse_directives(text)["question"]


def needs_context_rewrite(question: str, history: List[Dict[str, str]]) -> bool:
    """Câu hỏi có phụ thuộc các lượt trước của phiên nên phải tái cấu trúc truy vấn hay không."""
    if not history:
        return False
    q = (question or "").strip()
    if not q:
        return False
    if len(q.split()) <= CONTEXT_DEPENDENT_MAX_WORDS:
        return True
    if _CONTEXT_DEPENDENT_OPENERS.match(q):
        return True
    return bool(_CONTEXT_DEPENDENT_MARKERS.search(q))


def _recent_history(history: List[Dict[str, str]], question: str, turns: int) -> List[Dict[str, str]]:
    """Last `turns` user/assistant messages, without the current question if the caller included it.

    Lượt của người dùng được lưu kèm các dòng chỉ dẫn "[Chế độ yêu cầu: ...]" / "[Văn bản liên
    quan: ...]" mà frontend gắn vào. Đó là siêu dữ liệu, để lẫn trong lịch sử thì tác tử tái cấu
    trúc truy vấn và tác tử tổng hợp đọc phải nhãn thay vì nội dung câu hỏi cũ.
    """
    items = []
    for h in history or []:
        if h.get("role") not in ("user", "assistant"):
            continue
        content = _retrieval_query(str(h.get("content") or "")).strip()
        if content:
            items.append({"role": h["role"], "content": content})
    current = _retrieval_query(question or "").strip()
    if items and items[-1]["role"] == "user" and items[-1]["content"] == current:
        items = items[:-1]
    clipped = []
    for item in items[-turns:]:
        content = item["content"]
        if len(content) > HISTORY_CHARS_PER_TURN:
            content = content[:HISTORY_CHARS_PER_TURN] + "…"
        clipped.append({"role": item["role"], "content": content})
    return clipped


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

        self._graph = workflow.compile()
        logger.info("Multi-agent LangGraph compiled.")

    def _node_supervisor_router(self, state: MultiAgentState) -> Dict[str, Any]:
        _emit(state, "status", {"stage": "routing"})
        directives = parse_directives(state.get("question", ""))
        question = directives["question"]
        parsed = {
            "clean_question": question,
            "request_mode": directives["mode"],
            "document_hint": directives["document"],
        }
        if directives["document"]:
            logger.info("Ngữ cảnh văn bản người dùng đang mở: %r", directives["document"])

        lower_q = question.lower()
        if any(greet in lower_q for greet in _GREETINGS):
            return {**parsed, "intent": "chitchat"}

        if state.get("user_tier", "free") == "free":
            return {**parsed, "intent": "legal_qa"}

        system_prompt = (
            "Bạn là Supervisor Agent điều phối của hệ thống Trợ lý Pháp luật Lâm nghiệp Việt Nam.\n"
            "Hãy phân loại câu hỏi của người dùng vào 1 trong 2 nhóm:\n"
            "- 'legal_qa': MỌI câu hỏi về pháp luật, điều khoản, quyền, nghĩa vụ, xử phạt, thẩm quyền, "
            "thủ tục, hồ sơ, giấy tờ — kể cả khi nội dung KHÔNG thuộc lĩnh vực lâm nghiệp. "
            "Nhóm này bắt buộc phải tra cứu cơ sở dữ liệu trước khi trả lời.\n"
            "- 'chitchat': CHỈ gồm lời chào, cảm ơn, hỏi thăm, hoặc câu hỏi về chính trợ lý này "
            "(tên, khả năng). Không có nội dung pháp luật nào.\n"
            "Nếu còn do dự, hãy chọn 'legal_qa'.\n"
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
        return {**parsed, "intent": intent, "usage": _add_usage(state.get("usage"), result)}

    def _node_context_rewriter(self, state: MultiAgentState) -> Dict[str, Any]:
        raw_question = state.get("question", "").strip()
        question = state.get("clean_question") or _retrieval_query(raw_question)
        history = _recent_history(state.get("history", []), raw_question, REWRITE_HISTORY_TURNS)

        if not history:
            return {"rewritten_query": question}

        # Gói trả phí luôn tái cấu trúc. Gói free chỉ tái cấu trúc khi câu hỏi thực sự phụ thuộc
        # lượt trước, để câu hỏi độc lập không phải trả thêm một lượt gọi LLM.
        if state.get("user_tier", "free") != "paid" and not needs_context_rewrite(question, history):
            logger.info("Context Rewriter: bỏ qua, câu hỏi đã độc lập: %r", question)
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
            f"[CÂU HỎI MỚI CỦA NGƯỜI DÙNG]:\n{question}\n\n"
            "[CÂU TRUY VẤN ĐỘC LẬP TÁI CẤU TRÚC]:"
        )
        result = llm_service.generate(
            prompt,
            system_instruction=system_prompt,
            max_tokens=AUX_MAX_TOKENS,
            role="rewriter",
        )
        rewritten = _retrieval_query(result.text.strip().strip('"').strip())
        if len(rewritten) < 3:
            logger.warning("Rewriter returned no usable query (finish_reason=%s); searching with the original question.", result.finish_reason)
            rewritten = question

        logger.info("Context Rewriter: '%s' -> '%s'", question, rewritten)
        return {"rewritten_query": rewritten, "usage": _add_usage(state.get("usage"), result)}

    def _node_hybrid_retriever(self, state: MultiAgentState) -> Dict[str, Any]:
        _emit(state, "status", {"stage": "retrieving"})
        original_query = _retrieval_query(state.get("clean_question") or state.get("question", ""))
        query = _retrieval_query(state.get("rewritten_query") or "") or original_query
        top_k = top_k_for_tier(state.get("user_tier"), settings.RAG_TOP_K_FREE, settings.RAG_TOP_K_PAID)
        document_hint = state.get("document_hint", "")

        search_res = rag_service.search_hybrid(query, top_k=top_k, document_hint=document_hint)

        # Truy vấn tái cấu trúc có thể lệch khỏi từ ngữ của văn bản luật và không khớp gì. Khi đó
        # thử lại bằng chính câu hỏi của người dùng thay vì trả về "không tìm thấy quy định".
        if not search_res.get("context") and original_query and original_query.strip() != query.strip():
            logger.info(
                "Truy hồi với truy vấn tái cấu trúc %r không ra ngữ cảnh; thử lại với câu hỏi gốc %r.",
                query, original_query,
            )
            search_res = rag_service.search_hybrid(
                original_query, top_k=top_k, document_hint=document_hint
            )
        return {
            "retrieved_context": search_res.get("context", ""),
            "references": search_res.get("references", []),
        }

    def _node_context_analyzer(self, state: MultiAgentState) -> Dict[str, Any]:
        """Passes the retrieved context on and turns thinking mode on for complex legal scenarios."""
        raw_context = state.get("retrieved_context", "")
        if not raw_context:
            return {"analyzed_context": "", "thinking_mode": False}
        return {
            "analyzed_context": raw_context,
            "thinking_mode": detect_thinking_need(
                state.get("clean_question") or _retrieval_query(state.get("question", ""))
            ),
        }

    def _node_legal_synthesis(self, state: MultiAgentState) -> Dict[str, Any]:
        raw_question = state.get("question", "")
        question = state.get("clean_question") or _retrieval_query(raw_question)
        rewritten_query = state.get("rewritten_query", question)
        context = state.get("analyzed_context") or state.get("retrieved_context", "")
        critique_feedback = state.get("critique_feedback", "")
        iteration_count = state.get("iteration_count", 0) + 1

        _emit(state, "status", {"stage": "drafting"})
        if critique_feedback:
            _emit(state, "replace")
        if not context:
            _emit(state, "token", {"text": NO_CONTEXT_ANSWER})
            return {
                "draft_answer": NO_CONTEXT_ANSWER,
                "final_answer": NO_CONTEXT_ANSWER,
                "iteration_count": iteration_count,
            }

        today = date.today()
        system_instruction = (
            f"{SYNTHESIS_RULES}\nHÔM NAY LÀ NGÀY {today.strftime('%d/%m/%Y')}. Văn bản sửa đổi có ngày hiệu lực trước hoặc bằng "
            "hôm nay là ĐÃ có hiệu lực: nội dung Điều, Khoản trong phần trích xuất là quy định đang áp dụng, còn nội dung "
            "trước sửa đổi trong mục lịch sử đã hết áp dụng. Câu đầu tiên phải nêu quy định đang áp dụng; nếu cần nhắc "
            "quy định cũ thì chỉ một câu, ghi rõ áp dụng trước ngày nào.\n"
            f"[CÁC ĐIỀU LUẬT TRÍCH XUẤT TỪ HỆ THỐNG TRI THỨC]:\n{context}\n"
        )

        prompt = f"Câu hỏi của người dùng: {question}\n"
        if rewritten_query and rewritten_query.strip() != question.strip():
            prompt += f"(Ý người dùng đang hỏi: {rewritten_query})\n"
        document_hint = state.get("document_hint", "")
        if document_hint:
            prompt += (
                f"(Người dùng đang mở văn bản: {document_hint}. Nếu phần trích xuất có điều khoản "
                "của văn bản này thì ưu tiên dẫn chứng từ đó; nếu không có, cứ trả lời theo phần "
                "trích xuất và không nhận xét gì về văn bản đang mở.)\n"
            )
        request_mode = state.get("request_mode", "")
        if request_mode:
            prompt += f"(Chế độ trình bày người dùng chọn: {request_mode})\n"
        if critique_feedback:
            prompt += (
                f"\n[GÓP Ý HIỆU CHỈNH TỪ KIỂM TOÁN VIÊN PHÁP LÝ]:\n{critique_feedback}\n"
                "Hãy hoàn thiện lại câu trả lời và khắc phục triệt để các góp ý trên.\n"
            )

        result = self._generate(
            state,
            prompt,
            system_instruction=system_instruction,
            history=_recent_history(state.get("history", []), raw_question, SYNTHESIS_HISTORY_TURNS),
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

    def _node_compliance_auditor(self, state: MultiAgentState) -> Dict[str, Any]:
        draft_answer = state.get("draft_answer", "")
        context = state.get("analyzed_context") or state.get("retrieved_context", "")
        iteration_count = state.get("iteration_count", 1)

        if state.get("user_tier", "free") != "paid" or iteration_count >= 2 or not context:
            return {"critique_passed": True, "final_answer": draft_answer}

        _emit(state, "status", {"stage": "auditing"})
        system_instruction = """Bạn là Kiểm toán viên Pháp lý & Đánh giá Trích dẫn (Legal Compliance & Citation Auditor Critic).
Nhiệm vụ: Thẩm định bản thảo câu trả lời về bốn mặt: đúng căn cứ, đủ ý, không bịa và không có nội dung nhiễu.

TIÊU CHÍ ĐÁNH GIÁ (chỉ cần vi phạm một tiêu chí là passed: false):
1. CĂN CỨ: Bản thảo có trích dẫn đúng Điều/Khoản có trong dữ liệu luật gốc không? Số Điều/Khoản gắn với mỗi ý có đúng là Điều/Khoản chứa nội dung đó không?
2. KHÔNG BỊA: Có nêu số liệu, số điều, tên cơ quan, tên văn bản hay thời hạn KHÔNG xuất hiện trong dữ liệu luật gốc không? Có thì passed: false.
3. NULL-SAFETY: Nếu dữ liệu luật gốc không quy định trực tiếp nội dung được hỏi, bản thảo có nói ngắn là không tìm thấy quy định, thay vì tự bổ sung hoặc tóm tắt các Điều gần nghĩa không? Tóm tắt Điều gần nghĩa hoặc thuộc lĩnh vực khác -> passed: false. Nêu việc văn bản về đúng nội dung được hỏi đã bị bãi bỏ hoặc thay thế, theo Điều bãi bỏ có trong dữ liệu, là đúng quy cách.
4. KHÔNG NHIỄU: Bản thảo có câu dặn dò chung chung ("nên đối chiếu văn bản mới nhất", "nên liên hệ cơ quan có thẩm quyền", "pháp luật có thể đã thay đổi", "cần tham khảo thêm") không? Có thì passed: false, feedback yêu cầu xoá hẳn các câu đó.
5. ĐỐI CHIẾU SỬA ĐỔI: Bản thảo chỉ được bàn về sửa đổi/hiệu lực khi dữ liệu luật gốc có mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】 và sửa đổi đó thuộc khoản dùng để trả lời. Bàn về sửa đổi không có trong dữ liệu gốc hoặc không liên quan đến câu hỏi -> passed: false.
6. ĐỦ Ý VÀ TRỌNG TÂM: Bản thảo bỏ sót khoản, điểm, điều kiện, mức tiền, thời hạn hoặc hồ sơ có trong dữ liệu luật gốc và trả lời trực tiếp câu hỏi -> passed: false, feedback nêu rõ ý còn thiếu. Bản thảo có đoạn lặp lại ý đã nói hoặc nội dung không liên quan đến câu hỏi -> passed: false, feedback nêu rõ đoạn cần cắt. Không đánh trượt chỉ vì bản thảo dài.
7. HÀNH VĂN: Văn xuôi tự nhiên, không dùng tiêu đề thô kiểu What:, When:, Who:.
8. VÍ DỤ: Bản thảo chỉ được nêu ví dụ, tình huống lấy từ mục 【VÍ DỤ MINH HOẠ (TÌNH HUỐNG GIẢ ĐỊNH)】 của dữ liệu luật gốc và phải nói rõ là ví dụ giả định. Tự đặt ví dụ không có trong dữ liệu gốc, hoặc dùng ví dụ làm căn cứ pháp lý -> passed: false.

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

    def _node_chitchat_service(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("clean_question") or _retrieval_query(state.get("question", ""))
        system_instruction = (
            "Bạn là Trợ lý AI Pháp luật Lâm nghiệp Việt Nam. Nhánh này chỉ dùng cho lời chào và câu hỏi "
            "về chính bạn.\n"
            "Với lời chào, mở đầu đúng bằng \"Chào bạn!\" rồi mời người dùng đặt câu hỏi về pháp luật lâm nghiệp. "
            "KHÔNG tự giới thiệu vai trò, không viết kiểu \"với vai trò là chuyên gia...\". Trả lời thân thiện và "
            "RẤT NGẮN (tối đa 2 câu). Không liệt kê tính năng, không viết đoạn dài.\n"
            "TUYỆT ĐỐI KHÔNG trả lời nội dung pháp luật ở nhánh này: không nêu tên luật, số điều, thủ tục hay "
            "hồ sơ, vì nhánh này không tra cứu cơ sở dữ liệu nên mọi nội dung luật đều là bịa. Nếu người dùng "
            "hỏi về một lĩnh vực pháp luật khác (hôn nhân, đất đai, hình sự, lao động...), chỉ nói rằng bạn "
            "chỉ tra cứu được pháp luật lâm nghiệp và mời họ hỏi về lĩnh vực đó."
        )
        _emit(state, "status", {"stage": "drafting"})
        result = self._generate(
            state,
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

    def _generate(self, state: MultiAgentState, prompt: str, **kwargs: Any) -> LLMResult:
        if not state.get("emit"):
            return llm_service.generate(prompt, **kwargs)
        return llm_service.generate_stream(
            prompt,
            lambda text: _emit(state, "token", {"text": text}),
            on_reset=lambda: _emit(state, "replace"),
            **kwargs,
        )

    def _initial_state(self, question: str, session_id: str, user_tier: str, history) -> MultiAgentState:
        directives = parse_directives(question)
        return {
            "session_id": session_id,
            "user_tier": user_tier,
            "question": question,
            "clean_question": directives["question"],
            "request_mode": directives["mode"],
            "document_hint": directives["document"],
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

    @staticmethod
    def _result(final_state: MultiAgentState, session_id: str, user_tier: str) -> Dict[str, Any]:
        usage = final_state.get("usage") or {}
        return {
            "answer": final_state.get("final_answer", ""),
            "context": final_state.get("analyzed_context") or final_state.get("retrieved_context", ""),
            "references": final_state.get("references", []),
            "rewritten_query": final_state.get("rewritten_query") or final_state.get("clean_question", ""),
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

    async def chat(
        self,
        question: str,
        session_id: str = "default_session",
        user_tier: str = "free",
        history: Optional[List[Dict[str, str]]] = None,
    ) -> Dict[str, Any]:
        """Runs one conversational turn through the LangGraph workflow."""
        if self._graph is None:
            raise RuntimeError("Multi-agent graph is not initialized.")
        final_state = await self._graph.ainvoke(self._initial_state(question, session_id, user_tier, history))
        return self._result(final_state, session_id, user_tier)

    async def chat_stream(
        self,
        question: str,
        session_id: str = "default_session",
        user_tier: str = "free",
        history: Optional[List[Dict[str, str]]] = None,
    ) -> AsyncIterator[tuple]:
        """Như chat nhưng yield (event, data): status, token, replace rồi done."""
        if self._graph is None:
            raise RuntimeError("Multi-agent graph is not initialized.")
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue = asyncio.Queue()

        def emit(event: str, data: Dict[str, Any]) -> None:
            loop.call_soon_threadsafe(queue.put_nowait, (event, data))

        state = self._initial_state(question, session_id, user_tier, history)
        state["emit"] = emit
        task = asyncio.create_task(self._graph.ainvoke(state))
        task.add_done_callback(lambda _: loop.call_soon_threadsafe(queue.put_nowait, None))
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield item
            final_state = task.result()
            yield "done", self._result(final_state, session_id, user_tier)
        finally:
            if not task.done():
                task.cancel()

multi_agent_service = MultiAgentGraphService()
