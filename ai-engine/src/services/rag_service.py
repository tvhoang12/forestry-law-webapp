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
                    output_fields=["search_text", "chapter", "article", "parent_context"],
                    search_params={"metric_type": "COSINE", "params": {"ef": 64}}
                )

                if results and len(results) > 0 and len(results[0]) > 0:
                    for match in results[0]:
                        entity = match.get("entity", {}) if isinstance(match, dict) and "entity" in match else match
                        search_text = entity.get("search_text", "")
                        article = entity.get("article", "")
                        chapter = entity.get("chapter", "")
                        context = entity.get("parent_context", "")

                        match_dieu = re.search(r'\[(.*?)\]', search_text)
                        article_name = match_dieu.group(1).strip() if match_dieu else (article or "").strip()

                        if article_name:
                            articles_map[article_name] = {
                                "article": article_name,
                                "chapter": chapter,
                                "context": context
                            }

                        milvus_matches.append({
                            "article": article_name or article,
                            "chapter": chapter,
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
                            full_context += f"📌 {item.get('chapter', '')} - {ten_dieu}:\n{item['context']}\n{'-'*40}\n"
                            references.append(ten_dieu)
            except Exception as e:
                logger.error(f"Neo4j graph traversal error: {e}")
                # Fallback to Milvus payload context
                for ten_dieu, item in articles_map.items():
                    if item.get("context"):
                        full_context += f"📌 {item.get('chapter', '')} - {ten_dieu}:\n{item['context']}\n{'-'*40}\n"
                        references.append(ten_dieu)
        else:
            # Fallback if Neo4j is not connected
            for ten_dieu, item in articles_map.items():
                if item.get("context"):
                    full_context += f"📌 {item.get('chapter', '')} - {ten_dieu}:\n{item['context']}\n{'-'*40}\n"
                    references.append(ten_dieu)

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
        system_instruction = f"""Bạn là Trợ lý Pháp lý chuyên nghiệp về Luật Lâm nghiệp Việt Nam (Văn bản hợp nhất 2026).
Dưới đây là một số Điều luật được trích xuất từ cơ sở dữ liệu tri thức. Hãy đọc kỹ và giải đáp câu hỏi của người dùng một cách chính xác, logic và đầy đủ.

QUY TẮC BẮT BUỘC:
1. Trả lời trực diện, rõ ràng, chia ý mạch lạc (gạch đầu dòng hoặc đánh số).
2. BẮT BUỘC TRÍCH DẪN NGUỒN CỤ THỂ (Ví dụ: "Theo Khoản X, Điều Y...", "Căn cứ Điều Z Luật Lâm nghiệp").
3. Tuyệt đối không tự bịa thông tin ngoài các văn bản luật được cung cấp. Nếu trong các điều luật không có thông tin, hãy trả lời trung thực: "Dữ liệu hiện tại không đề cập đến nội dung này".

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
