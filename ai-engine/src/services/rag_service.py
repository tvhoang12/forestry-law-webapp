import logging
import re
from typing import Dict, Any, List, Optional, Set
from pymilvus import MilvusClient
from neo4j import GraphDatabase
from src.config import settings
from src.services.embedding_service import embedding_service
from src.services.llm_service import LLMServiceError, llm_service

logger = logging.getLogger("ai_service.rag")
# Suppress non-critical missing schema notification warnings from Neo4j
logging.getLogger("neo4j.notifications").setLevel(logging.ERROR)

NO_CONTEXT_ANSWER = "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này."


class RetrievalUnavailableError(RuntimeError):
    """Milvus or Neo4j could not be queried, so no legal context can be retrieved."""


class RAGService:
    _instance = None
    _milvus_client: Optional[MilvusClient] = None
    _neo4j_driver = None
    _milvus_ready = False
    _milvus_collection_loaded = False
    _neo4j_ready = False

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
        """Connects to Milvus and Neo4j. Searches retry the connection until they are up."""
        if not self.ensure_milvus_connected():
            logger.warning("Milvus is not reachable yet at %s", settings.MILVUS_URI)
        if not self.ensure_neo4j_connected():
            logger.warning("Neo4j is not reachable yet at %s", settings.NEO4J_URI)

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
        }

    def search_hybrid(self, question: str, top_k: int = 4) -> Dict[str, Any]:
        """
        High-Precision Hybrid Retrieval:
        1. Exact Legal Entity & Keyword Extraction (Điều, Khoản, Thẩm quyền...).
        2. Vector Similarity Search (Milvus Dense Vectors).
        3. Keyword & Exact Match Boosting with Hybrid Reranking.
        4. Knowledge Graph Enrichment (Neo4j) with historical amendment notes.
        5. Returns Top 3 - 5 most pertinent articles.
        Raises RetrievalUnavailableError when Milvus or Neo4j cannot be queried.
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
        if not self.ensure_milvus_connected() or not self.ensure_collection_loaded():
            raise RetrievalUnavailableError(
                f"Milvus chưa sẵn sàng hoặc collection '{settings.MILVUS_COLLECTION}' chưa được nạp."
            )
        if self._milvus_client:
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
                    raise RetrievalUnavailableError(f"Truy vấn Milvus thất bại: {e}") from e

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

        # Step 5: Neo4j Graph Traversal for historical amendment context
        historical_notes_map: Dict[str, str] = {}
        if not self.ensure_neo4j_connected():
            raise RetrievalUnavailableError(f"Không kết nối được Neo4j tại {settings.NEO4J_URI}.")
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
                raise RetrievalUnavailableError(f"Truy vấn Neo4j thất bại: {e}") from e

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
        Single-turn RAG: Hybrid Search (Vector + Keyword + Graph), then one grounded generation.
        Raises RetrievalUnavailableError or LLMServiceError instead of answering without context.
        """
        hybrid_data = self.search_hybrid(question, top_k=top_k)
        full_context = hybrid_data.get("context", "")
        references = hybrid_data.get("references", [])

        if not full_context:
            return {
                "answer": NO_CONTEXT_ANSWER,
                "context": "",
                "references": [],
                "model": settings.ACTIVE_MODEL_NAME,
                "usage": {},
            }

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

        result = llm_service.generate(
            prompt=question,
            system_instruction=system_instruction,
            role="synthesis",
        )
        if not result.text:
            raise LLMServiceError(
                f"Mô hình không trả về nội dung câu trả lời (finish_reason={result.finish_reason or 'unknown'})."
            )

        return {
            "answer": result.text,
            "context": full_context,
            "references": references,
            "model": result.model,
            "usage": {
                "prompt_tokens": result.prompt_tokens,
                "completion_tokens": result.completion_tokens,
                "total_tokens": result.total_tokens,
            },
        }

rag_service = RAGService()
