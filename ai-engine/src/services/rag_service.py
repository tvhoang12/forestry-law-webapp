import logging
import re
from typing import Dict, Any, List, Optional, Set
from pymilvus import MilvusClient
from neo4j import GraphDatabase
from src.config import settings
from src.services.embedding_service import embedding_service
from src.services.local_qwen_service import local_qwen_service

logger = logging.getLogger("ai_service.rag")
# Suppress non-critical missing schema notification warnings from Neo4j
logging.getLogger("neo4j.notifications").setLevel(logging.ERROR)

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
            "llm_ready": local_qwen_service.is_ready,
            "llm_provider": settings.LLM_PROVIDER,
            "model": settings.ACTIVE_MODEL_NAME,
        }

    def search_hybrid(self, question: str, top_k: int = 4) -> Dict[str, Any]:
        """
        High-Precision Hybrid Retrieval:
        1. Exact Legal Entity & Keyword Extraction (Điều, Khoản, Thẩm quyền...).
        2. Vector Similarity Search (Milvus Dense Vectors).
        3. Keyword & Exact Match Boosting with Hybrid Reranking.
        4. Safe Knowledge Graph Enrichment (Neo4j) with graceful fallback.
        5. Returns Top 3 - 5 most pertinent articles.
        """
        # Step 1: Extract specific legal entities and target article numbers
        target_article_nums = set(re.findall(r'điều\s+(\d+[a-z]?)', question, re.IGNORECASE))
        target_article_ids = {f"D_{num}" for num in target_article_nums}

        # Key legal domain terms for keyword boosting
        legal_keywords = [
            "thẩm quyền", "giao rừng", "cho thuê rừng", "chuyển mục đích", "thu hồi rừng",
            "xử phạt", "hộ gia đình", "cá nhân", "cộng đồng dân cư", "ủy ban nhân dân",
            "ubnd cấp xã", "ubnd cấp huyện", "ubnd cấp tỉnh", "chủ tịch ubnd",
            "rừng đặc dụng", "rừng phòng hộ", "rừng sản xuất", "sở nông nghiệp", "kiểm lâm"
        ]
        matched_keywords = [kw for kw in legal_keywords if kw in question.lower()]

        # Step 2: Dense Vector Search (Milvus)
        candidate_matches: List[Dict[str, Any]] = []
        if self._milvus_client:
            self.ensure_collection_loaded()
            if self._milvus_collection_loaded:
                try:
                    query_vector = embedding_service.encode(question)
                    search_limit = max(12, top_k * 3)
                    results = self._milvus_client.search(
                        collection_name=settings.MILVUS_COLLECTION,
                        data=[query_vector],
                        limit=search_limit,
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
                            cosine_score = float(match.get("distance", 0.0) if isinstance(match, dict) else getattr(match, "distance", 0.0))

                            match_dieu = re.search(r'\[(.*?)\]', search_text)
                            article_name = match_dieu.group(1).strip() if match_dieu else (article or "").strip()

                            # Extract article number from text
                            m_id = re.search(r'Điều\s+(\d+[a-z]?)', f"{article_name} {article} {search_text}", re.IGNORECASE)
                            article_num = m_id.group(1).lower() if m_id else ""

                            # Step 3: Hybrid Scoring (Vector Cosine + Keyword Exact Match Boost)
                            keyword_boost = 0.0
                            if article_num and article_num in target_article_nums:
                                keyword_boost += 3.0  # Massive boost for explicitly queried Article

                            full_text_lower = f"{article_name} {article} {search_text} {context}".lower()
                            for kw in matched_keywords:
                                if kw in full_text_lower:
                                    keyword_boost += 0.4

                            combined_score = cosine_score + keyword_boost

                            candidate_matches.append({
                                "article": article_name or article,
                                "article_num": article_num,
                                "chapter": chapter,
                                "context": context,
                                "document_id": doc_id,
                                "document_title": doc_title,
                                "cosine_score": cosine_score,
                                "combined_score": combined_score,
                            })
                except Exception as e:
                    logger.error(f"Milvus search notice: {e}")

        # Step 4: Rerank and pick Top unique articles
        candidate_matches.sort(key=lambda x: x["combined_score"], reverse=True)
        top_candidates: List[Dict[str, Any]] = []
        seen_articles = set()

        for c in candidate_matches:
            art = c["article"]
            if not art or art in seen_articles:
                continue
            seen_articles.add(art)
            top_candidates.append(c)
            if len(top_candidates) >= min(top_k, 5):
                break

        # Step 5: Safe Neo4j Graph Traversal for historical amendment context
        historical_notes_map: Dict[str, str] = {}
        if self._neo4j_driver:
            try:
                with self._neo4j_driver.session() as session:
                    cypher = """
                    MATCH (d:Dieu)
                    WHERE d.id IN $article_ids OR any(aname IN $article_names WHERE d.ten_dieu CONTAINS aname)
                    RETURN d.ten_dieu AS ten_dieu, d.historical_note AS hist_note
                    LIMIT 10
                    """
                    records = list(session.run(
                        cypher,
                        article_ids=list(target_article_ids),
                        article_names=[c["article"] for c in top_candidates]
                    ))
                    for rec in records:
                        td = rec.get("ten_dieu")
                        hn = rec.get("hist_note")
                        if td and hn:
                            historical_notes_map[td] = hn
            except Exception as e:
                logger.debug(f"Neo4j graph traversal skipped: {e}")

        # Step 6: Construct high-precision structured legal context
        full_context = ""
        references: List[str] = []

        for item in top_candidates:
            art = item["article"]
            doc_title = item.get("document_title", "")
            doc_tag = f"[{doc_title}] " if doc_title else ""
            chuong_str = f"{item.get('chapter')} - " if item.get("chapter") else ""
            ctx = item.get("context", "")

            # Merge historical note if available from graph or context
            hist = historical_notes_map.get(art)
            if hist and hist not in ctx:
                ctx = f"{ctx}\n\n【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】:\n{hist}"

            full_context += f"📌 {doc_tag}{chuong_str}{art}:\n{ctx}\n{'-'*40}\n"
            references.append(f"{art} ({doc_title})" if doc_title else art)

        return {
            "context": full_context.strip(),
            "references": list(dict.fromkeys(references)),
            "matches": top_candidates
        }

    def ask(self, question: str, top_k: int = 4) -> Dict[str, Any]:
        """
        High-Precision End-to-End RAG:
        1. Retrieves targeted legal context via Hybrid Search (Vector + Keyword + Graph).
        2. Synthesizes legal answer with concise, grounded instruction.
        """
        hybrid_data = self.search_hybrid(question, top_k=top_k)
        full_context = hybrid_data.get("context", "")
        references = hybrid_data.get("references", [])

        if not full_context:
            return {
                "answer": "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này.",
                "context": "",
                "references": [],
                "model": settings.ACTIVE_MODEL_NAME
            }

        # Streamlined & High-Precision System Instruction
        system_instruction = f"""Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam.
Hãy giải đáp câu hỏi của người dùng một cách chuẩn xác, mạch lạc và tự nhiên dựa trên các Điều luật được cung cấp.

QUY TẮC BẮT BUỘC:
1. DẪN CHỨNG ĐIỀU KHOẢN LUẬT: Luôn trích dẫn rõ số Điều, Khoản và tên văn bản luật làm căn cứ pháp lý.
2. ĐỐI CHIẾU THỜI KỲ (BẮT BUỘC NẾU CÓ SỬA ĐỔI): Nếu câu hỏi liên quan đến Luật Lâm nghiệp 2017 hoặc các quy định có mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】:
   - Nêu rõ quy định gốc ban đầu của Luật Lâm nghiệp 2017.
   - Giải thích rõ sự chuyển giao thẩm quyền / sửa đổi bổ sung theo văn bản luật mới nhất (2024-2026).
   - Khẳng định rõ tình trạng áp dụng hiện nay để người dùng nắm vững bản chất.
3. NGUYÊN TẮC NULL-SAFETY: Chỉ sử dụng dữ liệu từ phần trích xuất bên dưới. Nếu văn bản không quy định về nội dung nào (thời hạn, thẩm quyền, thủ tục), hãy nêu rõ là pháp luật hiện hành không quy định, tuyệt đối không tự bịa đặt.
4. HÀNH VĂN TỰ NHIÊN: Viết liền mạch, chuẩn mực như luật sư tư vấn, không chia thành các gạch đầu dòng thô 5W1H (không viết What:, Who:, When:...).

[CÁC ĐIỀU LUẬT LIÊN QUAN TRÍCH XUẤT TỪ HỆ THỐNG]:
{full_context}
"""

        # Generate Response using Active LLM Model
        try:
            answer_text = local_qwen_service.generate(
                prompt=question,
                system_instruction=system_instruction,
                role="synthesis"
            )
        except Exception as e:
            logger.error(f"LLM invocation error: {e}")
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
            "model": settings.ACTIVE_MODEL_NAME
        }

rag_service = RAGService()
