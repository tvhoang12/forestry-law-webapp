import logging
import json
import re
from typing import Dict, Any, List, Optional, Sequence, Annotated
from typing_extensions import TypedDict
from pydantic import BaseModel, Field

from src.config import settings
from src.services.rag_service import rag_service
from src.services.local_qwen_service import local_qwen_service

logger = logging.getLogger("ai_service.multi_agent")

# ============================================================
# Multi-Agent State Definition
# ============================================================

class MultiAgentState(TypedDict, total=False):
    session_id: str
    user_tier: str  # 'free' | 'paid'
    question: str
    history: List[Dict[str, str]]
    intent: str  # 'legal_qa' | 'chitchat' | 'service_info'
    rewritten_query: str
    retrieved_context: str
    analyzed_context: str  # Context analyzed, filtered & 5W1H-structured by Qwen
    thinking_mode: bool    # Whether dynamic thinking is active
    references: List[str]
    draft_answer: str
    critique_feedback: str
    critique_passed: bool
    iteration_count: int
    final_answer: str
    model: str


# ============================================================
# Multi-Agent Orchestrator (LangGraph & Fallback Compatible)
# ============================================================

class MultiAgentGraphService:
    _instance = None
    _graph = None
    _llm = None
    _checkpointer = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(MultiAgentGraphService, cls).__new__(cls)
        return cls._instance

    def initialize(self):
        """Initializes LangGraph workflow and LLM agents."""
        try:
            from langgraph.graph import StateGraph, START, END
            from langgraph.checkpoint.memory import MemorySaver

            self._checkpointer = MemorySaver()
            logger.info("✅ LangGraph workflow dependencies initialized")

            # Build State Graph
            workflow = StateGraph(MultiAgentState)

            # Add Agent Nodes
            workflow.add_node("supervisor_router", self._node_supervisor_router)
            workflow.add_node("context_rewriter", self._node_context_rewriter)
            workflow.add_node("hybrid_retriever", self._node_hybrid_retriever)
            workflow.add_node("context_analyzer", self._node_context_analyzer)
            workflow.add_node("legal_synthesis", self._node_legal_synthesis)
            workflow.add_node("compliance_auditor", self._node_compliance_auditor)
            workflow.add_node("chitchat_service", self._node_chitchat_service)

            # Define Edges & Routing
            workflow.add_edge(START, "supervisor_router")

            def route_by_intent(state: MultiAgentState):
                intent = state.get("intent", "legal_qa")
                if intent == "legal_qa":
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
                user_tier = state.get("user_tier", "free")

                # Only paid tier does multi-round deep audit refinement to avoid extra latency on free tier
                if not passed and iteration < 2 and user_tier == "paid":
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

            self._graph = workflow.compile(checkpointer=self._checkpointer)
            logger.info("✅ Multi-Agent LangGraph compiled successfully with MemorySaver Checkpointer!")

        except Exception as e:
            logger.warning(f"LangGraph initialization deferred or fallback active: {e}")
            self._graph = None

    # ------------------------------------------------------------
    # Helper: In-Process Local Qwen LLM Caller
    # ------------------------------------------------------------
    def _call_local_qwen(
        self,
        prompt: str,
        system_instruction: str = "",
        enable_thinking: Optional[bool] = None,
        role: str = "synthesis"
    ) -> str:
        """Invokes in-process Local Qwen GGUF model via local_qwen_service."""
        return local_qwen_service.generate(
            prompt=prompt,
            system_instruction=system_instruction,
            enable_thinking=enable_thinking,
            role=role
        )

    # ============================================================
    # BACKUP: GOOGLE GEMINI RAW CALLER (COMMENTED OUT AS REQUESTED)
    # ============================================================
    # def _call_gemini_raw(self, prompt: str, system_instruction: str = "") -> str:
    #     """Invokes Gemini SDK as a resilient helper."""
    #     if self._llm:
    #         try:
    #             from langchain_core.messages import SystemMessage, HumanMessage
    #             messages = []
    #             if system_instruction:
    #                 messages.append(SystemMessage(content=system_instruction))
    #             messages.append(HumanMessage(content=prompt))
    #             resp = self._llm.invoke(messages)
    #             return resp.content if hasattr(resp, "content") else str(resp)
    #         except Exception as e:
    #             logger.warning(f"LangChain LLM invocation notice: {e}")
    #     try:
    #         if settings.GEMINI_API_KEY:
    #             from google import genai
    #             from google.genai import types
    #             client = genai.Client(api_key=settings.GEMINI_API_KEY)
    #             config = types.GenerateContentConfig(
    #                 system_instruction=system_instruction if system_instruction else None,
    #                 temperature=0.1,
    #             )
    #             response = client.models.generate_content(
    #                 model=settings.GEMINI_MODEL,
    #                 contents=prompt,
    #                 config=config,
    #             )
    #             return response.text or ""
    #     except Exception as e:
    #         logger.error(f"Raw Gemini invocation error: {e}")
    #     return ""

    # ------------------------------------------------------------
    # Node 1: Supervisor / Intent Router Agent
    # ------------------------------------------------------------
    def _node_supervisor_router(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("question", "").strip()
        history = state.get("history", [])

        # Quick heuristic for common greetings
        lower_q = question.lower()
        is_chitchat = any(greet in lower_q for greet in ["xin chào", "chào bạn", "hello", "hi bot", "tên bạn là gì", "bạn là ai"])
        if is_chitchat:
            return {"intent": "chitchat"}

        # Keep the free tier to one Gemini generation per request.
        if state.get("user_tier", "free") == "free":
            return {"intent": "legal_qa"}

        # Use Local Qwen to classify if necessary (Fast Non-thinking)
        system_prompt = (
            "Bạn là Supervisor Agent điều phối của hệ thống Trợ lý Pháp luật Lâm nghiệp Việt Nam.\n"
            "Hãy phân loại câu hỏi của người dùng vào 1 trong 2 nhóm:\n"
            "- 'legal_qa': Người dùng hỏi về luật lâm nghiệp, điều khoản, quyền lợi, nghĩa vụ, xử phạt, thủ tục, rừng, gỗ...\n"
            "- 'chitchat': Lời chào hỏi, cảm ơn, hỏi thăm, hoặc câu hỏi hoàn toàn phi pháp luật.\n"
            "Chỉ trả về đúng 1 từ: 'legal_qa' hoặc 'chitchat'."
        )
        classified = self._call_local_qwen(f"Câu hỏi: {question}", system_instruction=system_prompt, enable_thinking=False, role="router").strip().lower()
        intent = "legal_qa" if "legal_qa" in classified else ("chitchat" if "chitchat" in classified else "legal_qa")

        return {"intent": intent}

    # ------------------------------------------------------------
    # Node 2: Contextual Query Rewriter Agent
    # ------------------------------------------------------------
    def _node_context_rewriter(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("question", "").strip()
        history = state.get("history", [])

        # The free tier does not spend a second generation on query rewriting.
        if state.get("user_tier", "free") == "free" or not history:
            return {"rewritten_query": question}

        # Build recent conversation history snippet
        recent_history = history[-6:]
        history_text = "\n".join([f"{item.get('role', 'user')}: {item.get('content', '')}" for item in recent_history])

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

        prompt = f"[LỊCH SỬ TRÒ CHUYỆN]:\n{history_text}\n\n[CÂU HỎI MỚI CỦA NGƯỜI DÙNG]:\n{question}\n\n[CÂU TRUY VẤN ĐỘC LẬP TÁI CẤU TRÚC]:"
        rewritten = self._call_local_qwen(prompt, system_instruction=system_prompt, enable_thinking=False, role="rewriter").strip()

        if not rewritten or len(rewritten) < 3:
            rewritten = question

        logger.info(f"🔄 Context Rewriter: '{question}' -> '{rewritten}'")
        return {"rewritten_query": rewritten}

    # ------------------------------------------------------------
    # Node 3: Legal Search & Knowledge Graph Agent
    # ------------------------------------------------------------
    def _node_hybrid_retriever(self, state: MultiAgentState) -> Dict[str, Any]:
        query = state.get("rewritten_query") or state.get("question", "")
        top_k = 10 if state.get("user_tier") == "paid" else 8

        search_res = rag_service.search_hybrid(query, top_k=top_k)
        context = search_res.get("context", "")
        references = search_res.get("references", [])

        return {
            "retrieved_context": context,
            "references": references
        }

    # ------------------------------------------------------------
    # ------------------------------------------------------------
    # Node 4: Legal Context Analysis & Relevance Filter Agent (NEW)
    # ------------------------------------------------------------
    def _node_context_analyzer(self, state: MultiAgentState) -> Dict[str, Any]:
        """
        Uses Local Qwen to filter irrelevant legal chunks, extract key 5W1H entities,
        and prepare structured context before legal synthesis.
        """
        question = state.get("question", "")
        rewritten_query = state.get("rewritten_query") or question
        raw_context = state.get("retrieved_context", "")

        if not raw_context:
            return {"analyzed_context": "", "thinking_mode": False}

        # Check if dynamic thinking mode is required for this query
        thinking_needed = local_qwen_service.detect_thinking_need(question)

        system_instruction = """Bạn là Chuyên viên Phân tích & Lọc Ngữ cảnh Pháp lý (Legal Context Analyzer & Relevance Filter).
Nhiệm vụ của bạn là:
1. Đọc các Điều luật trích xuất từ hệ thống và đối chiếu với câu hỏi của người dùng.
2. Lọc bỏ các quy định không liên quan trực tiếp đến câu hỏi.
3. Trích xuất cấu trúc sự kiện pháp lý 5W1H trọng tâm:
   - Chủ thể (Who): Cơ quan có thẩm quyền, người có quyền hoặc nghĩa vụ.
   - Thẩm quyền / Nghĩa vụ (What): Nội dung điều luật quy định cụ thể.
   - Điều kiện & Phạm vi áp dụng (Where/Condition).
   - Mốc hiệu lực & Chuyển giao thẩm quyền (When/History: lưu ý điểm sửa đổi giữa Luật 2017 và văn bản mới nếu có).
   - Lưu ý Null-Safety: Ghi rõ nội dung nào các văn bản pháp luật trích dẫn KHÔNG quy định.
Hãy trình bày ngắn gọn, mạch lạc, giữ nguyên số Điều/Khoản luật để chuyển giao cho Chuyên gia Tư vấn tổng hợp."""

        prompt = (
            f"CÂU HỎI CẦN GIẢI ĐÁP:\n{rewritten_query}\n\n"
            f"[CÁC ĐIỀU LUẬT TRÍCH XUẤT THÔ TỪ HỆ THỐNG]:\n{raw_context}\n\n"
            f"[KẾT QUẢ PHÂN TÍCH NGỮ CẢNH CẤU TRÚC 5W1H]:"
        )

        try:
            analyzed = self._call_local_qwen(
                prompt,
                system_instruction=system_instruction,
                enable_thinking=False,
                role="analyzer"
            ).strip()
            if not analyzed or len(analyzed) < 20:
                analyzed = raw_context
        except Exception as e:
            logger.warning(f"Context analyzer notice: {e}")
            analyzed = raw_context

        return {
            "analyzed_context": analyzed,
            "thinking_mode": thinking_needed
        }

    # ------------------------------------------------------------
    # Node 5: Legal Reasoning & Synthesis Agent
    # ------------------------------------------------------------
    def _node_legal_synthesis(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("question", "")
        rewritten_query = state.get("rewritten_query", question)
        # Prioritize the analyzed & structured context from Context Analyzer Agent
        context = state.get("analyzed_context") or state.get("retrieved_context", "")
        critique_feedback = state.get("critique_feedback", "")
        iteration_count = state.get("iteration_count", 0) + 1
        thinking_mode = state.get("thinking_mode", False)

        if not context:
            no_data_msg = (
                "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này. "
                "Bạn vui lòng cung cấp thêm từ khóa hoặc liên hệ với luật sư để được hỗ trợ chuyên sâu."
            )
            return {
                "draft_answer": no_data_msg,
                "final_answer": no_data_msg,
                "iteration_count": iteration_count
            }

        system_instruction = f"""Bạn là Chuyên gia Tư vấn Pháp lý Cao cấp về Hệ thống Pháp luật Lâm nghiệp Việt Nam (bao gồm Luật Lâm nghiệp 2017, các Luật sửa đổi bổ sung năm 2023, 2024, 2025/2026, Nghị định của Chính phủ và Thông tư hướng dẫn).
Nhiệm vụ: Giải đáp câu hỏi của người dùng một cách chính xác, mạch lạc, dễ hiểu và chuẩn mực pháp lý dựa trên các Điều luật được cung cấp, giúp người dùng hiểu tường tận bản chất pháp lý và các mốc sửa đổi qua các thời kỳ.

NGUYÊN TẮC HÀNH VĂN & TỔNG HỢP THEO PHƯƠNG PHÁP 5W1H TRÒN VĂN:
1. DIỄN ĐẠT MƯỢT MÀ, TỰ NHIÊN: Lồng ghép đầy đủ các khía cạnh phân tích pháp lý nhưng TUYỆT ĐỐI KHÔNG viết thô kệch dưới dạng các tiêu đề rời rạc (KHÔNG viết kiểu: "What: ...", "When: ...", "Who: ...", "Why: ...", "How: ..."). Hãy hành văn liền mạch, chuẩn mực như một chuyên gia tư vấn pháp lý thực thụ.
2. TRUYỀN TẢI ĐẦY ĐỦ VÀ RÕ RÀNG CÁC KHÍA CẠNH:
   - Bản chất quy định (Nội dung chính): Hành vi, quyền lợi, trách nhiệm hoặc nghĩa vụ được quy định cụ thể là gì?
   - Chủ thể áp dụng: Cơ quan, tổ chức, cộng đồng dân cư hay cá nhân nào có thẩm quyền, nghĩa vụ hoặc chịu tác động?
   - Phạm vi & Thời hiệu: Áp dụng trên phạm vi/loại rừng nào? Có hiệu lực từ thời điểm nào theo văn bản quy phạm pháp luật?
   - Căn cứ & Điều kiện: Cơ sở pháp lý, mục tiêu hoặc điều kiện tiên quyết để được áp dụng quy định.
   - Trình tự & Thủ tục (nếu có): Các bước tiến hành, hồ sơ hoặc phương thức thực hiện cụ thể.

QUY TẮC BẮT BUỘC VỀ ĐỐI CHIẾU THỜI KỲ & LỊCH SỬ SỬA ĐỔI (BẮT BUỘC):
- Khi người dùng hỏi về quy định của "Luật Lâm nghiệp 2017" hoặc các thẩm quyền/quy định có sự thay đổi giữa các thời kỳ:
  1. TRẢ LỜI ĐẦY ĐỦ QUY ĐỊNH GỐC NĂM 2017: Nêu rõ quy định theo Luật Lâm nghiệp 2017 gốc (trước khi sửa đổi) dựa trên mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】 trong ngữ cảnh. Ví dụ: "Theo quy định tại Khoản 2 Điều 23 Luật Lâm nghiệp 2017 (số 16/2017/QH14), thẩm quyền giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng đối với hộ gia đình, cá nhân và cộng đồng dân cư thuộc về Ủy ban nhân dân cấp huyện."
  2. GIẢI THÍCH RÕ SỰ CHUYỂN GIAO THẨM QUYỀN / SỬA ĐỔI THEO LUẬT MỚI: Chỉ rõ căn cứ pháp lý sửa đổi (ví dụ: Khoản 7 Điều 8 Luật số 146/2025/QH15 có hiệu lực từ ngày 01/01/2026), giải thích rõ sự chuyển giao thẩm quyền (thẩm quyền này đã được phân cấp chuyển giao từ Ủy ban nhân dân cấp huyện cho Chủ tịch Ủy ban nhân dân cấp xã; Ủy ban nhân dân cấp huyện không còn thẩm quyền này kể từ ngày 01/01/2026).
  3. KẾT LUẬN MINH BẠCH: Khẳng định rõ tình trạng áp dụng hiện nay để người dùng nắm vững cả quy định của văn bản 2017 gốc và văn bản hiện hành đang có hiệu lực thi hành.

QUY TẮC BẮT BUỘC VỀ DỮ LIỆU & NGUYÊN TẮC NULL-SAFETY (GROUNDED 100%):
1. BẮT BUỘC TRÍCH DẪN NGUỒN CỤ THỂ theo cấu trúc: "Theo Khoản X, Điều Y [Tên văn bản]...", "Căn cứ Điều Z...".
2. QUY TẮC XỬ LÝ KHI DỮ LIỆU ĐỂ TRỐNG HOẶC NULL:
   - Nếu trong văn bản trích dẫn một trường/khía cạnh (như thời hạn, thẩm quyền xử lý, thủ tục chi tiết hay trường hợp ngoại lệ) mang giá trị null, để trống hoặc không được văn bản quy định, bạn BẮT BUỘC phải thông báo và giải thích minh bạch cho người dùng biết rằng: Pháp luật hiện hành / văn bản pháp luật trích dẫn không quy định về nội dung này.
   - TUYỆT ĐỐI KHÔNG BỊA ĐẶT, KHÔNG TỰ SUY DIỄN: Nghiêm cấm tự tạo ra quy trình ngoài thực tế, không phỏng đoán số ngày/thời hạn, không tự gán quyền cho cơ quan không được luật trao quyền.
3. PHẠM VI TRẢ LỜI: Chỉ sử dụng thông tin từ [CÁC ĐIỀU LUẬT TRÍCH XUẤT TỪ HỆ THỐNG TRI THỨC] bên dưới. Nếu dữ liệu hoàn toàn không có thông tin, trả lời trung thực: "Dữ liệu pháp luật hiện có chưa có quy định về vấn đề này".

[CÁC ĐIỀU LUẬT TRÍCH XUẤT TỪ HỆ THỐNG TRI THỨC]:
{context}
"""

        prompt = f"Câu hỏi của người dùng: {question}\n(Ngữ cảnh truy vấn: {rewritten_query})\n"
        if critique_feedback:
            prompt += f"\n[GÓP Ý HIỆU CHỈNH TỪ KIỂM TOÁN VIÊN PHÁP LÝ]:\n{critique_feedback}\nHãy hoàn thiện lại câu trả lời và khắc phục triệt để các góp ý trên.\n"

        draft_answer = self._call_local_qwen(
            prompt,
            system_instruction=system_instruction,
            enable_thinking=thinking_mode,
            role="synthesis"
        )
        if not draft_answer:
            draft_answer = (
                "Hệ thống đã nhận diện câu hỏi và trích xuất căn cứ pháp luật tương ứng:\n\n"
                f"{context}"
            )
        return {
            "draft_answer": draft_answer,
            "iteration_count": iteration_count
        }

    # ------------------------------------------------------------
    # Node 5: Compliance & Citation Auditor (Critic Agent)
    # ------------------------------------------------------------
    def _node_compliance_auditor(self, state: MultiAgentState) -> Dict[str, Any]:
        draft_answer = state.get("draft_answer", "")
        context = state.get("retrieved_context", "")
        user_tier = state.get("user_tier", "free")
        iteration_count = state.get("iteration_count", 1)

        # Free tier gets immediate pass to optimize latency
        if user_tier != "paid" or iteration_count >= 2 or not context:
            return {
                "critique_passed": True,
                "final_answer": draft_answer,
                "model": settings.GEMINI_MODEL
            }

        # Paid tier: Deep audit check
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
        critique_raw = self._call_local_qwen(prompt, system_instruction=system_instruction, enable_thinking=False, role="auditor")

        try:
            json_match = re.search(r'\{.*\}', critique_raw, re.DOTALL)
            if json_match:
                critique_data = json.loads(json_match.group(0))
                passed = bool(critique_data.get("passed", True))
                feedback = str(critique_data.get("feedback", ""))
            else:
                passed = True
                feedback = ""
        except Exception:
            passed = True
            feedback = ""

        if passed:
            return {
                "critique_passed": True,
                "critique_feedback": "",
                "final_answer": draft_answer,
                "model": settings.LOCAL_MODEL_NAME
            }
        else:
            logger.info(f"⚠️ Critic Agent rejected draft (iteration {iteration_count}): {feedback}")
            return {
                "critique_passed": False,
                "critique_feedback": feedback,
                "final_answer": draft_answer,
                "model": settings.LOCAL_MODEL_NAME
            }

    # ------------------------------------------------------------
    # Node 6: General ChitChat & Service Agent
    # ------------------------------------------------------------
    def _node_chitchat_service(self, state: MultiAgentState) -> Dict[str, Any]:
        question = state.get("question", "")
        system_instruction = (
            "Bạn là Trợ lý AI Pháp luật Lâm nghiệp Việt Nam. "
            "Hãy trả lời một cách lịch sự, thân thiện, ngắn gọn và giới thiệu bạn có thể giúp người dùng tra cứu các quy định, nghị định, thông tư của Luật Lâm nghiệp 2026."
        )
        answer = self._call_local_qwen(question, system_instruction=system_instruction, enable_thinking=False, role="chitchat")
        if not answer:
            answer = "Xin chào! Tôi là Trợ lý AI chuyên về Luật Lâm nghiệp Việt Nam. Bạn có thể hỏi tôi về quy định bảo vệ rừng, khai thác rừng, xử phạt vi phạm hoặc bất kỳ tình huống pháp lý lâm nghiệp nào!"

        return {
            "final_answer": answer,
            "references": [],
            "retrieved_context": "",
            "model": settings.LOCAL_MODEL_NAME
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
        Executes the Multi-Agent LangGraph Workflow for a conversational chat turn.
        """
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
            "draft_answer": "",
            "final_answer": "",
            "model": settings.LOCAL_MODEL_NAME,
        }

        # Execute through compiled LangGraph if available
        if self._graph is not None:
            try:
                config = {"configurable": {"thread_id": session_id}}
                final_state = await self._graph.ainvoke(initial_state, config=config)
                return {
                    "answer": final_state.get("final_answer", ""),
                    "context": final_state.get("analyzed_context") or final_state.get("retrieved_context", ""),
                    "references": final_state.get("references", []),
                    "rewritten_query": final_state.get("rewritten_query", question),
                    "model": final_state.get("model", settings.LOCAL_MODEL_NAME),
                    "session_id": session_id,
                    "user_tier": user_tier,
                    "agent_orchestrator": "LANGGRAPH_MULTI_AGENT"
                }
            except Exception as e:
                logger.error(f"LangGraph execution error: {e}, falling back to sequential Multi-Agent execution")

        # Resilient Sequential Multi-Agent Execution Fallback
        try:
            router_out = self._node_supervisor_router(initial_state)
            initial_state.update(router_out)

            if initial_state.get("intent") == "chitchat":
                chat_out = self._node_chitchat_service(initial_state)
                initial_state.update(chat_out)
            else:
                rewriter_out = self._node_context_rewriter(initial_state)
                initial_state.update(rewriter_out)

                retriever_out = self._node_hybrid_retriever(initial_state)
                initial_state.update(retriever_out)

                analyzer_out = self._node_context_analyzer(initial_state)
                initial_state.update(analyzer_out)

                synthesis_out = self._node_legal_synthesis(initial_state)
                initial_state.update(synthesis_out)

                auditor_out = self._node_compliance_auditor(initial_state)
                initial_state.update(auditor_out)

            return {
                "answer": initial_state.get("final_answer", ""),
                "context": initial_state.get("analyzed_context") or initial_state.get("retrieved_context", ""),
                "references": initial_state.get("references", []),
                "rewritten_query": initial_state.get("rewritten_query", question),
                "model": initial_state.get("model", settings.LOCAL_MODEL_NAME),
                "session_id": session_id,
                "user_tier": user_tier,
                "agent_orchestrator": "MULTI_AGENT_DIRECT_FALLBACK"
            }
        except Exception as e:
            logger.error(f"Multi-Agent fallback error: {e}")
            # Final fallback to standard RAG
            fallback_rag = rag_service.ask(question)
            return {
                "answer": fallback_rag.get("answer", ""),
                "context": fallback_rag.get("context", ""),
                "references": fallback_rag.get("references", []),
                "rewritten_query": question,
                "model": settings.LOCAL_MODEL_NAME,
                "session_id": session_id,
                "user_tier": user_tier,
                "agent_orchestrator": "SINGLE_AGENT_RAG_FALLBACK"
            }

multi_agent_service = MultiAgentGraphService()
