import logging
import re
from typing import Dict, Any, List, Optional
from pymilvus import MilvusClient
from neo4j import GraphDatabase
from src.config import settings
from src.services.embedding_service import embedding_service

logger = logging.getLogger("ai_service.rag")

class RAGService:
    _instance = None
    _milvus_client: Optional[MilvusClient] = None
    _neo4j_driver = None
    _gemini_client = None
    _milvus_ready = False
    _neo4j_ready = False
    _gemini_ready = False

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(RAGService, cls).__new__(cls)
        return cls._instance

    def initialize(self):
        """Initializes database connections and LLM client."""
        # 1. Connect to Milvus
        try:
            logger.info(f"⏳ Connecting to Milvus at {settings.MILVUS_URI}...")
            self._milvus_client = MilvusClient(uri=settings.MILVUS_URI)
            try:
                self._milvus_client.load_collection(collection_name=settings.MILVUS_COLLECTION)
                self._milvus_ready = True
                logger.info(f"✅ Loaded Milvus collection: {settings.MILVUS_COLLECTION}")
            except Exception as e:
                self._milvus_ready = False
                logger.warning(f"Milvus collection load notice: {e}")
        except Exception as e:
            self._milvus_ready = False
            logger.error(f"❌ Failed to connect to Milvus: {e}")

        # 2. Connect to Neo4j
        try:
            logger.info(f"⏳ Connecting to Neo4j at {settings.NEO4J_URI}...")
            self._neo4j_driver = GraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD)
            )
            self._neo4j_driver.verify_connectivity()
            self._neo4j_ready = True
            logger.info("✅ Neo4j connection established!")
        except Exception as e:
            self._neo4j_ready = False
            logger.error(f"❌ Failed to connect to Neo4j: {e}")

        # 3. Initialize Gemini Client
        if settings.GEMINI_API_KEY:
            try:
                from google import genai
                self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
                self._gemini_ready = True
                logger.info("✅ Google Gemini client initialized!")
            except Exception as e:
                self._gemini_ready = False
                logger.warning(f"Gemini client initialization notice: {e}")

    @property
    def health(self) -> Dict[str, bool]:
        return {
            "milvus": self._milvus_ready,
            "neo4j": self._neo4j_ready,
            "gemini": self._gemini_ready,
        }

    def search_hybrid(self, question: str, top_k: int = 4) -> Dict[str, Any]:
        """
        Executes Phase 1 (Vector Search) + Phase 2 (Graph Traversal).
        Returns aggregated legal context and matched article references.
        """
        # Step 1: Generate Vector Embedding
        query_vector = embedding_service.encode(question)

        # Step 2: Search Milvus Vector DB
        articles_map: Dict[str, Dict[str, str]] = {}
        milvus_matches: List[Dict[str, Any]] = []

        if self._milvus_client:
            try:
                results = self._milvus_client.search(
                    collection_name=settings.MILVUS_COLLECTION,
                    data=[query_vector],
                    limit=top_k,
                    output_fields=["search_text", "chapter", "article", "parent_context", "document_id", "document_title"],
                    search_params={"metric_type": "COSINE", "params": {"ef": 64}}
                )

                if results and len(results) > 0 and len(results[0]) > 0:
                    for match in results[0]:
                        entity = match.get("entity", {}) if isinstance(match, dict) and "entity" in match else match
                        search_text = entity.get("search_text", "")
                        article = entity.get("article", "")
                        chapter = entity.get("chapter", "")
                        context = entity.get("parent_context", "")
                        doc_id = entity.get("document_id", "")
                        doc_title = entity.get("document_title", "")

                        match_dieu = re.search(r'\[(.*?)\]', search_text)
                        article_name = match_dieu.group(1).strip() if match_dieu else (article or "").strip()

                        if article_name:
                            articles_map[article_name] = {
                                "article": article_name,
                                "chapter": chapter,
                                "context": context,
                                "document_id": doc_id,
                                "document_title": doc_title
                            }

                        milvus_matches.append({
                            "article": article_name or article,
                            "chapter": chapter,
                            "document_id": doc_id,
                            "document_title": doc_title,
                            "score": float(match.get("distance", 0.0) if isinstance(match, dict) else getattr(match, "distance", 0.0))
                        })
            except Exception as e:
                logger.error(f"Milvus search error: {e}")

        # Step 3: Graph Traversal in Neo4j to retrieve full article context
        full_context = ""
        references: List[str] = []

        if self._neo4j_driver:
            try:
                with self._neo4j_driver.session() as session:
                    cypher = """
                    MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
                    WHERE any(article_name IN $article_names WHERE d.ten_dieu CONTAINS article_name)
                    RETURN d.parent_context AS context, c.ten_chuong AS chuong, d.ten_dieu AS full_dieu
                    """
                    records = list(session.run(cypher, article_names=list(articles_map)))
                    for ten_dieu, item in articles_map.items():
                        record = next(
                            (
                                candidate
                                for candidate in records
                                if ten_dieu in (candidate["full_dieu"] or "")
                            ),
                            None,
                        )
                        if record and record["context"]:
                            chuong_text = record["chuong"] or item.get("chapter", "")
                            full_dieu = record["full_dieu"] or ten_dieu
                            full_context += f"📌 {chuong_text} - {full_dieu}:\n{record['context']}\n{'-'*40}\n"
                            references.append(f"{full_dieu} ({chuong_text})")
                        elif item.get("context"):
                            doc_title = item.get("document_title", "")
                            doc_tag = f"[{doc_title}] " if doc_title else ""
                            chuong_str = f"{item.get('chapter')} - " if item.get("chapter") else ""
                            full_context += f"📌 {doc_tag}{chuong_str}{ten_dieu}:\n{item['context']}\n{'-'*40}\n"
                            references.append(f"{ten_dieu} ({doc_title})" if doc_title else ten_dieu)
            except Exception as e:
                logger.error(f"Neo4j graph traversal error: {e}")
                # Fallback to Milvus payload context
                for ten_dieu, item in articles_map.items():
                    if item.get("context"):
                        doc_title = item.get("document_title", "")
                        doc_tag = f"[{doc_title}] " if doc_title else ""
                        chuong_str = f"{item.get('chapter')} - " if item.get("chapter") else ""
                        full_context += f"📌 {doc_tag}{chuong_str}{ten_dieu}:\n{item['context']}\n{'-'*40}\n"
                        references.append(f"{ten_dieu} ({doc_title})" if doc_title else ten_dieu)
        else:
            # Fallback if Neo4j is not connected
            for ten_dieu, item in articles_map.items():
                if item.get("context"):
                    doc_title = item.get("document_title", "")
                    doc_tag = f"[{doc_title}] " if doc_title else ""
                    chuong_str = f"{item.get('chapter')} - " if item.get("chapter") else ""
                    full_context += f"📌 {doc_tag}{chuong_str}{ten_dieu}:\n{item['context']}\n{'-'*40}\n"
                    references.append(f"{ten_dieu} ({doc_title})" if doc_title else ten_dieu)

        return {
            "context": full_context.strip(),
            "references": list(dict.fromkeys(references)),
            "matches": milvus_matches
        }

    def ask(self, question: str, top_k: int = 4) -> Dict[str, Any]:
        """
        Full End-to-End Hybrid RAG:
        1. Retrieves legal context via Vector + Graph.
        2. Synthesizes legal answer with Gemini LLM.
        """
        hybrid_data = self.search_hybrid(question, top_k=top_k)
        full_context = hybrid_data.get("context", "")
        references = hybrid_data.get("references", [])

        if not full_context:
            return {
                "answer": "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này.",
                "context": "",
                "references": [],
                "model": settings.GEMINI_MODEL
            }

        # System Instruction for Legal Assistant
        system_instruction = f"""Bạn là Trợ lý Cố vấn Pháp lý chuyên sâu về Hệ thống Pháp luật Lâm nghiệp Việt Nam (bao gồm Luật Lâm nghiệp, các Luật chuyên ngành liên quan, Nghị định của Chính phủ và Thông tư hướng dẫn).
Nhiệm vụ của bạn là giải đáp thắc mắc của người dùng dựa trên các Điều khoản quy phạm pháp luật được trích xuất từ cơ sở dữ liệu tri thức bên dưới, giúp người dùng hiểu tường tận, chính xác bản chất pháp lý của vấn đề.

NGUYÊN TẮC HÀNH VĂN & TỔNG HỢP THEO PHƯƠNG PHÁP 5W1H TRÒN VĂN:
1. DIỄN ĐẠT MƯỢT MÀ, TỰ NHIÊN: Lồng ghép đầy đủ các khía cạnh phân tích pháp lý nhưng TUYỆT ĐỐI KHÔNG viết thô kệch dưới dạng các tiêu đề rời rạc (KHÔNG viết kiểu: "What: ...", "When: ...", "Who: ...", "Why: ...", "How: ..."). Hãy hành văn liền mạch, chuẩn mực như một chuyên gia tư vấn pháp lý thực thụ.
2. TRUYỀN TẢI ĐẦY ĐỦ VÀ RÕ RÀNG CÁC KHÍA CẠNH:
   - Bản chất quy định (Nội dung chính): Hành vi, quyền lợi, trách nhiệm hoặc nghĩa vụ được quy định cụ thể là gì?
   - Chủ thể áp dụng: Cơ quan, tổ chức, cộng đồng dân cư hay cá nhân nào có thẩm quyền, nghĩa vụ hoặc chịu tác động?
   - Phạm vi & Thời hiệu: Áp dụng trên phạm vi/loại rừng nào? Có hiệu lực từ thời điểm nào theo văn bản quy phạm pháp luật?
   - Căn cứ & Điều kiện: Cơ sở pháp lý, mục tiêu hoặc điều kiện tiên quyết để được áp dụng quy định.
   - Trình tự & Thủ tục (nếu có): Các bước tiến hành, hồ sơ hoặc phương thức thực hiện cụ thể.

QUY TẮC BẮT BUỘC VỀ DỮ LIỆU & NGUYÊN TẮC NULL-SAFETY (GROUNDED 100%):
1. BẮT BUỘC TRÍCH DẪN NGUỒN CỤ THỂ: Mọi phân tích, khẳng định đều phải dẫn chứng rõ ràng (Ví dụ: "Căn cứ Khoản X Điều Y Nghị định số...", "Theo Khoản A Điều B Luật Lâm nghiệp...").
2. QUY TẮC XỬ LÝ KHI DỮ LIỆU ĐỂ TRỐNG HOẶC NULL:
   - Nếu trong văn bản trích dẫn một trường/khía cạnh (như thời hạn, thẩm quyền xử lý, thủ tục chi tiết hay trường hợp ngoại lệ) mang giá trị null, để trống hoặc không được văn bản quy định, bạn BẮT BUỘC phải thông báo và giải thích minh bạch cho người dùng biết rằng: Pháp luật hiện hành / văn bản pháp luật trích dẫn không quy định về nội dung này.
   - TUYỆT ĐỐI KHÔNG BỊA ĐẶT, KHÔNG TỰ SUY DIỄN: Nghiêm cấm tự tạo ra quy trình ngoài thực tế, không phỏng đoán số ngày/thời hạn, không tự gán quyền cho cơ quan không được luật trao quyền.
3. PHẠM VI TRẢ LỜI: Chỉ sử dụng thông tin từ [CÁC ĐIỀU LUẬT LIÊN QUAN TRÍCH XUẤT TỪ HỆ THỐNG] bên dưới. Nếu dữ liệu được cung cấp hoàn toàn không chứa câu trả lời, hãy trả lời thẳng thắn: "Dữ liệu pháp luật hiện có chưa có quy định về vấn đề này".

[CÁC ĐIỀU LUẬT LIÊN QUAN TRÍCH XUẤT TỪ HỆ THỐNG]:
{full_context}
"""

        # Generate Response using Gemini
        try:
            if not self._gemini_client and settings.GEMINI_API_KEY:
                from google import genai
                self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)

            if self._gemini_client:
                from google.genai import types
                response = self._gemini_client.models.generate_content(
                    model=settings.GEMINI_MODEL,
                    contents=question,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0.1,
                    )
                )
                answer_text = response.text or ""
            else:
                answer_text = f"Đã tìm thấy thông tin liên quan nhưng chưa cấu hình GEMINI_API_KEY.\n\n[Trích dẫn nội dung luật]:\n{full_context}"
        except Exception as e:
            logger.error(f"Gemini API invocation error: {e}")
            answer_text = f"Trích xuất thông tin luật thành công từ cơ sở dữ liệu:\n\n{full_context}"

        return {
            "answer": answer_text,
            "context": full_context,
            "references": references,
            "model": settings.GEMINI_MODEL
        }

rag_service = RAGService()
