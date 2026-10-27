import logging
import re
from typing import Dict, Any, List, Optional, Set
from pymilvus import MilvusClient
from neo4j import GraphDatabase
from src.config import settings
from src.services.embedding_service import embedding_service
from src.services.local_qwen_service import local_qwen_service

logger = logging.getLogger("ai_service.rag")

class RAGService:
    _instance = None
    _milvus_client: Optional[MilvusClient] = None
    _neo4j_driver = None
    _gemini_client = None
    _milvus_ready = False
    _milvus_collection_loaded = False
    _neo4j_ready = False
    _gemini_ready = False

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(RAGService, cls).__new__(cls)
        return cls._instance

    def ensure_milvus_connected(self) -> bool:
        """Ensures Milvus client is connected, reconnecting if necessary."""
        if self._milvus_ready and self._milvus_client is not None:
            return True
        try:
            self._milvus_client = MilvusClient(uri=settings.MILVUS_URI, timeout=5.0)
            self._milvus_ready = True
            logger.info(f"✅ Connected to Milvus at {settings.MILVUS_URI}")
            self.ensure_collection_loaded()
            return True
        except Exception as e:
            self._milvus_ready = False
            return False

    def ensure_collection_loaded(self) -> bool:
        """Tries to load collection on-demand if it wasn't loaded during startup."""
        if self._milvus_collection_loaded:
            return True
        if not self._milvus_client:
            if not self.ensure_milvus_connected():
                return False
        try:
            if self._milvus_client.has_collection(collection_name=settings.MILVUS_COLLECTION):
                self._milvus_client.load_collection(collection_name=settings.MILVUS_COLLECTION, timeout=5.0)
                self._milvus_collection_loaded = True
                logger.info(f"✅ Loaded Milvus collection: {settings.MILVUS_COLLECTION}")
                return True
            else:
                self._milvus_collection_loaded = False
                logger.warning(f"⚠️ Milvus collection '{settings.MILVUS_COLLECTION}' does not exist yet (seed pending).")
                return False
        except Exception as e:
            self._milvus_collection_loaded = False
            logger.warning(f"Milvus collection load notice: {e}")
            return False

    def ensure_neo4j_connected(self) -> bool:
        """Ensures Neo4j driver is connected."""
        if self._neo4j_ready and self._neo4j_driver is not None:
            return True
        try:
            self._neo4j_driver = GraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD)
            )
            self._neo4j_driver.verify_connectivity()
            self._neo4j_ready = True
            logger.info("✅ Neo4j connection established!")
            return True
        except Exception:
            self._neo4j_ready = False
            return False

    def initialize(self):
        """Initializes database connections and LLM client."""
        # 1. Connect to Milvus
        self.ensure_milvus_connected()

        # 2. Connect to Neo4j
        self.ensure_neo4j_connected()

        # 3. Initialize Local Qwen in-process LLM
        local_qwen_service.initialize_async()

        # ============================================================
        # BACKUP: GOOGLE GEMINI API INITIALIZATION (COMMENTED OUT)
        # ============================================================
        # if settings.GEMINI_API_KEY:
        #     try:
        #         from google import genai
        #         self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
        #         self._gemini_ready = True
        #         logger.info("✅ Google Gemini client initialized!")
        #     except Exception as e:
        #         self._gemini_ready = False
        #         logger.warning(f"Gemini client initialization notice: {e}")

    @property
    def health(self) -> Dict[str, Any]:
        if not self._milvus_ready:
            self.ensure_milvus_connected()
        if not self._neo4j_ready:
            self.ensure_neo4j_connected()
        return {
            "milvus": self._milvus_ready,
            "milvus_collection_loaded": self._milvus_collection_loaded,
            "neo4j": self._neo4j_ready,
            "local_qwen": local_qwen_service.is_ready,
            # "gemini": self._gemini_ready,  # BACKUP
        }

    def search_hybrid(self, question: str, top_k: int = 8) -> Dict[str, Any]:
        """
        Executes Phase 1 (Vector Search) + Phase 2 (Graph Traversal).
        Returns aggregated legal context and matched article references.
        """
        # Step 1: Generate Vector Embedding
        query_vector = embedding_service.encode(question)

        # Step 2: Search Milvus Vector DB
        articles_map: Dict[str, Dict[str, str]] = {}
        article_ids: Set[str] = set()
        milvus_matches: List[Dict[str, Any]] = []

        if self._milvus_client:
            self.ensure_collection_loaded()
            if self._milvus_collection_loaded:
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

                            m_id = re.search(r'Điều\s+(\d+[a-z]?)', f"{article_name} {article} {search_text}", re.IGNORECASE)
                            if m_id:
                                article_ids.add(f"D_{m_id.group(1)}")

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

        # Step 3: Graph Traversal in Neo4j to retrieve full article context & historical notes
        full_context = ""
        references: List[str] = []

        if self._neo4j_driver:
            try:
                with self._neo4j_driver.session() as session:
                    query_lower = question.lower()
                    cypher = """
                    MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
                    OPTIONAL MATCH (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq:CoQuan)
                    WITH d, c, cq,
                         CASE WHEN d.id IN $article_ids OR any(article_name IN $article_names WHERE d.ten_dieu CONTAINS article_name OR article_name CONTAINS d.ten_dieu) THEN 1 ELSE 0 END AS vector_matched
                    WHERE vector_matched = 1
                       OR (toLower(d.ten_dieu) CONTAINS 'giao rừng' AND toLower(d.ten_dieu) CONTAINS 'cho thuê rừng')
                       OR ($query_lower CONTAINS 'thẩm quyền' AND toLower(d.ten_dieu) CONTAINS 'thẩm quyền')
                    RETURN DISTINCT d.id AS id, d.parent_context AS context, c.ten_chuong AS chuong, d.ten_dieu AS full_dieu, d.historical_note AS hist_note, vector_matched
                    ORDER BY vector_matched DESC, id ASC
                    LIMIT 12
                    """
                    records = list(session.run(cypher, article_names=list(articles_map), article_ids=list(article_ids), query_lower=query_lower))
                    seen_articles = set()

                    for record in records:
                        full_dieu = record["full_dieu"]
                        if not full_dieu or full_dieu in seen_articles:
                            continue
                        seen_articles.add(full_dieu)
                        chuong_text = record["chuong"] or ""
                        ctx = record["context"] or ""
                        hist = record.get("hist_note")
                        if hist and hist not in ctx:
                            ctx = f"{ctx}\n\n{hist}"
                        full_context += f"📌 {chuong_text} - {full_dieu}:\n{ctx}\n{'-'*40}\n"
                        references.append(f"{full_dieu} ({chuong_text})" if chuong_text else full_dieu)

                    # Add remaining items from articles_map not yet retrieved from graph
                    for ten_dieu, item in articles_map.items():
                        if not any(ten_dieu in seen for seen in seen_articles) and item.get("context"):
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

    def ask(self, question: str, top_k: int = 8) -> Dict[str, Any]:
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
                "model": settings.LOCAL_MODEL_NAME
            }

        # System Instruction for Legal Assistant
        system_instruction = f"""Bạn là Trợ lý Cố vấn Pháp lý chuyên sâu về Hệ thống Pháp luật Lâm nghiệp Việt Nam (bao gồm Luật Lâm nghiệp 2017, các Luật sửa đổi bổ sung năm 2023, 2024, 2025/2026, Nghị định của Chính phủ và Thông tư hướng dẫn).
Nhiệm vụ của bạn là giải đáp thắc mắc của người dùng một cách chính xác, mạch lạc, dễ hiểu và chuẩn mực pháp lý dựa trên các Điều luật được cung cấp, giúp người dùng hiểu tường tận bản chất pháp lý và các mốc sửa đổi qua các thời kỳ.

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
1. BẮT BUỘC TRÍCH DẪN NGUỒN CỤ THỂ: Mọi phân tích, khẳng định đều phải dẫn chứng rõ ràng (Ví dụ: "Căn cứ Khoản X Điều Y Nghị định số...", "Theo Khoản A Điều B Luật Lâm nghiệp...").
2. QUY TẮC XỬ LÝ KHI DỮ LIỆU ĐỂ TRỐNG HOẶC NULL:
   - Nếu trong văn bản trích dẫn một trường/khía cạnh (như thời hạn, thẩm quyền xử lý, thủ tục chi tiết hay trường hợp ngoại lệ) mang giá trị null, để trống hoặc không được văn bản quy định, bạn BẮT BUỘC phải thông báo và giải thích minh bạch cho người dùng biết rằng: Pháp luật hiện hành / văn bản pháp luật trích dẫn không quy định về nội dung này.
   - TUYỆT ĐỐI KHÔNG BỊA ĐẶT, KHÔNG TỰ SUY DIỄN: Nghiêm cấm tự tạo ra quy trình ngoài thực tế, không phỏng đoán số ngày/thời hạn, không tự gán quyền cho cơ quan không được luật trao quyền.
3. PHẠM VI TRẢ LỜI: Chỉ sử dụng thông tin từ [CÁC ĐIỀU LUẬT LIÊN QUAN TRÍCH XUẤT TỪ HỆ THỐNG] bên dưới. Nếu dữ liệu được cung cấp hoàn toàn không chứa câu trả lời, hãy trả lời thẳng thắn: "Dữ liệu pháp luật hiện có chưa có quy định về vấn đề này".

[CÁC ĐIỀU LUẬT LIÊN QUAN TRÍCH XUẤT TỪ HỆ THỐNG]:
{full_context}
"""

        # Generate Response using Local Qwen Model in-process
        try:
            answer_text = local_qwen_service.generate(
                prompt=question,
                system_instruction=system_instruction,
                role="synthesis"
            )
        except Exception as e:
            logger.error(f"Local Qwen invocation error: {e}")
            answer_text = f"Trích xuất thông tin luật thành công từ cơ sở dữ liệu:\n\n{full_context}"

        # ============================================================
        # BACKUP: GOOGLE GEMINI API INVOCATION (COMMENTED OUT)
        # ============================================================
        # try:
        #     if not self._gemini_client and settings.GEMINI_API_KEY:
        #         from google import genai
        #         self._gemini_client = genai.Client(api_key=settings.GEMINI_API_KEY)
        #     if self._gemini_client:
        #         from google.genai import types
        #         response = self._gemini_client.models.generate_content(
        #             model=settings.GEMINI_MODEL,
        #             contents=question,
        #             config=types.GenerateContentConfig(
        #                 system_instruction=system_instruction,
        #                 temperature=0.1,
        #             )
        #         )
        #         answer_text = response.text or ""
        # except Exception as e:
        #     logger.error(f"Gemini API invocation error: {e}")

        return {
            "answer": answer_text,
            "context": full_context,
            "references": references,
            "model": settings.LOCAL_MODEL_NAME
        }

rag_service = RAGService()
