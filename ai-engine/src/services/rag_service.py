import json
import logging
import threading
from typing import Any, Dict, List, Optional, Tuple

from pymilvus import MilvusClient
from neo4j import GraphDatabase
from src.config import settings
from src.services.embedding_service import embedding_service
from src.services.hybrid_ranker import (
    CHUNK_FIELDS,
    OPTIONAL_CHUNK_FIELDS,
    CorpusIndex,
    CorpusIndexError,
    RankingParams,
    article_ids,
    build_context,
    rank_chunks,
    select_top,
)
from src.services.legal_text import CORPUS_SCHEMA
from src.services.llm_service import LLMServiceError, llm_service

logger = logging.getLogger("ai_service.rag")
logging.getLogger("neo4j.notifications").setLevel(logging.ERROR)

NO_CONTEXT_ANSWER = "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này."

MILVUS_QUERY_LIMIT = 16384
GRAPH_EXTRA_CHUNKS = 2
REQUIRED_COLLECTION_FIELDS = set(CHUNK_FIELDS) | {"window_index", "window_text", "vector"}


class RetrievalUnavailableError(RuntimeError):
    """Milvus or Neo4j could not be queried, so no legal context can be retrieved."""


def _model_key(name: str) -> str:
    """So tên mô hình không phân biệt tiền tố 'sentence-transformers/'."""
    return (name or "").strip().lower().removeprefix("sentence-transformers/")


def _hit_value(hit: Any, name: str) -> Any:
    if isinstance(hit, dict):
        entity = hit.get("entity") or {}
        return entity.get(name, hit.get(name))
    entity = getattr(hit, "entity", None)
    if entity is not None:
        value = entity.get(name) if hasattr(entity, "get") else getattr(entity, name, None)
        if value is not None:
            return value
    return getattr(hit, name, None)


def _hit_distance(hit: Any) -> float:
    value = hit.get("distance") if isinstance(hit, dict) else getattr(hit, "distance", None)
    if value is None:
        raise RetrievalUnavailableError("Kết quả Milvus không có trường distance.")
    return float(value)


class RAGService:
    """Truy hồi lai trên kho rag_corpus_v3 (nạp từ corpus/rag_corpus.json): - vector: Milvus (mỗi dòng là một cửa sổ token của một đoạn, gộp theo chunk_id lấy cosine cao nhất); - từ vựng: BM25 trong bộ nhớ trên chính các đoạn đọc từ Milvus (dòng window_index = 0) lúc nạp collection."""

    _instance = None
    _milvus_client: Optional[MilvusClient] = None
    _neo4j_driver = None
    _milvus_ready = False
    _milvus_collection_loaded = False
    _neo4j_ready = False
    _corpus: Optional[CorpusIndex] = None
    _corpus_error: Optional[str] = None
    _manifest: Dict[str, Any] = {}
    _load_lock = threading.Lock()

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
        except Exception:
            self._milvus_ready = False
            return False

    def ensure_collection_loaded(self) -> bool:
        """Nạp collection và dựng kho đoạn trong bộ nhớ (BM25, danh mục văn bản) từ các dòng window_index = 0."""
        if self._milvus_collection_loaded and self._corpus is not None:
            return True
        if not self._milvus_client and not self.ensure_milvus_connected():
            return False
        with self._load_lock:
            if self._milvus_collection_loaded and self._corpus is not None:
                return True
            name = settings.MILVUS_COLLECTION
            try:
                if not self._milvus_client.has_collection(collection_name=name):
                    self._fail_corpus(f"Collection '{name}' chưa tồn tại; chạy chu trình nạp dữ liệu (rag-ingest).")
                    return False
                manifest = self._validate_collection(name)
                self._milvus_client.load_collection(collection_name=name, timeout=30.0)
                corpus = self._load_corpus(name, manifest)
            except (CorpusIndexError, RetrievalUnavailableError) as e:
                self._fail_corpus(str(e))
                return False
            except Exception as e:
                self._fail_corpus(f"Không nạp được collection '{name}': {e}")
                return False
            self._manifest = manifest
            self._corpus = corpus
            self._corpus_error = None
            self._milvus_collection_loaded = True
            logger.info(
                "✅ Loaded Milvus collection %s: %d chunks, %d windows (corpus %s).",
                name, len(corpus), manifest.get("windows", 0), str(manifest.get("corpus_sha256", ""))[:12],
            )
            return True

    def _fail_corpus(self, reason: str) -> None:
        if reason != self._corpus_error:
            logger.warning("⚠️ RAG corpus not ready: %s", reason)
        self._corpus_error = reason
        self._corpus = None
        self._milvus_collection_loaded = False

    def _validate_collection(self, name: str) -> Dict[str, Any]:
        description = self._milvus_client.describe_collection(collection_name=name)
        fields = {f.get("name") for f in description.get("fields", [])}
        missing = REQUIRED_COLLECTION_FIELDS - fields
        if missing:
            raise CorpusIndexError(
                f"Collection '{name}' không theo lược đồ {CORPUS_SCHEMA} (thiếu {sorted(missing)}). "
                "Đặt MILVUS_COLLECTION sang collection mới hoặc chạy rag-ingest với --recreate."
            )
        try:
            manifest = json.loads(description.get("description") or "")
        except ValueError as e:
            raise CorpusIndexError(f"Mô tả collection '{name}' không chứa manifest JSON.") from e
        if manifest.get("schema") != CORPUS_SCHEMA:
            raise CorpusIndexError(f"Manifest của collection '{name}' không phải {CORPUS_SCHEMA}.")
        if _model_key(manifest.get("embedding_model", "")) != _model_key(settings.MODEL_NAME):
            raise CorpusIndexError(
                f"Collection '{name}' được nhúng bằng '{manifest.get('embedding_model')}', "
                f"khác mô hình đang chạy '{settings.MODEL_NAME}'."
            )
        return manifest

    def _load_corpus(self, name: str, manifest: Dict[str, Any]) -> CorpusIndex:
        rows = []
        for prefix in "abcdefghijklmnopqrstuvwxyz0123456789":
            part = self._milvus_client.query(
                collection_name=name,
                filter=f'window_index == 0 and document_id like "{prefix}%"',
                output_fields=list(CHUNK_FIELDS + OPTIONAL_CHUNK_FIELDS),
                limit=MILVUS_QUERY_LIMIT,
            )
            if len(part) >= MILVUS_QUERY_LIMIT:
                raise CorpusIndexError(f"Nhóm văn bản '{prefix}' có từ {MILVUS_QUERY_LIMIT} đoạn trở lên, vượt giới hạn một lần query của Milvus.")
            rows.extend(part)
        if len(rows) != int(manifest.get("chunks", -1)):
            raise CorpusIndexError(
                f"Collection '{name}' có {len(rows)} đoạn, manifest ghi {manifest.get('chunks')}; dữ liệu nạp dở dang."
            )
        rows = sorted(rows, key=lambda r: (str(r.get("document_id")), int(r.get("position", 0))))
        return CorpusIndex.from_rows(rows)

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
        elif not self._milvus_collection_loaded:
            self.ensure_collection_loaded()
        if not self._neo4j_ready:
            self.ensure_neo4j_connected()
        return {
            "milvus": self._milvus_ready,
            "milvus_collection_loaded": self._milvus_collection_loaded,
            "corpus_index": self._corpus is not None,
            "corpus_chunks": len(self._corpus) if self._corpus is not None else 0,
            "corpus_error": self._corpus_error,
            "neo4j": self._neo4j_ready,
        }

    def _ranking_params(self) -> RankingParams:
        return RankingParams(
            min_similarity=settings.RAG_MIN_SIMILARITY,
            min_lexical_coverage=settings.RAG_MIN_LEXICAL_COVERAGE,
            rrf_k=settings.RAG_RRF_K,
            lexical_candidates=settings.RAG_LEXICAL_CANDIDATES,
            default_document_id=settings.RAG_DEFAULT_DOCUMENT_ID,
        )

    def _require_corpus(self) -> CorpusIndex:
        if not self.ensure_milvus_connected() or not self.ensure_collection_loaded() or self._corpus is None:
            raise RetrievalUnavailableError(
                f"Milvus chưa sẵn sàng hoặc collection '{settings.MILVUS_COLLECTION}' chưa nạp được: "
                f"{self._corpus_error or 'không kết nối được Milvus'}"
            )
        return self._corpus

    def corpus_index(self) -> CorpusIndex:
        """Kho đoạn đang dùng (đã nạp từ collection); báo RetrievalUnavailableError nếu chưa nạp được."""
        return self._require_corpus()

    def _dense_hits(self, question: str) -> List[Tuple[str, float]]:
        limit = settings.RAG_DENSE_CANDIDATES
        try:
            query_vector = embedding_service.encode(question)
            results = self._milvus_client.search(
                collection_name=settings.MILVUS_COLLECTION,
                data=[query_vector],
                limit=limit,
                output_fields=["chunk_id"],
                search_params={"metric_type": "COSINE", "params": {"ef": max(64, limit)}},
            )
        except Exception as e:
            raise RetrievalUnavailableError(f"Truy vấn Milvus thất bại: {e}") from e
        hits: List[Tuple[str, float]] = []
        for hit in (results[0] if results else []):
            chunk_id = _hit_value(hit, "chunk_id")
            if not chunk_id:
                raise RetrievalUnavailableError("Kết quả Milvus thiếu chunk_id.")
            hits.append((str(chunk_id), _hit_distance(hit)))
        return hits

    def rank(self, question: str, document_hint: str = ""):
        """Mọi ứng viên đã xếp hạng (đạt và không đạt ngưỡng); dùng cho search_hybrid và đánh giá truy hồi.

        document_hint: tên văn bản người dùng đang mở. Chỉ dùng để xếp hạng, không đưa vào
        câu truy vấn vector để khỏi làm lệch embedding của chính câu hỏi.
        """
        corpus = self._require_corpus()
        hits = self._dense_hits(question)
        try:
            return rank_chunks(question, hits, corpus, self._ranking_params(), document_hint)
        except CorpusIndexError as e:
            raise RetrievalUnavailableError(str(e)) from e

    def _article_annotations(self, ids: List[str]) -> Tuple[Dict[str, str], Dict[str, str]]:
        if not ids:
            return {}, {}
        try:
            with self._neo4j_driver.session() as session:
                records = list(session.run(
                    """
                    UNWIND $ids AS dieu_id
                    MATCH (d:Dieu {id: dieu_id})
                    WITH d,
                         CASE WHEN d.is_amended = true THEN coalesce(d.historical_note, '') ELSE '' END AS note,
                         coalesce(d.vi_du, '') AS example
                    WHERE note <> '' OR example <> ''
                    RETURN d.id AS id, note, example
                    """,
                    ids=ids,
                ))
        except Exception as e:
            raise RetrievalUnavailableError(f"Truy vấn Neo4j thất bại: {e}") from e
        notes = {rec.get("id"): rec.get("note") for rec in records if rec.get("id") and rec.get("note")}
        examples = {rec.get("id"): rec.get("example") for rec in records if rec.get("id") and rec.get("example")}
        return notes, examples

    def _graph_neighbors(self, document_ids: List[str]) -> List[str]:
        if not document_ids:
            return []
        try:
            with self._neo4j_driver.session() as session:
                records = session.run(
                    """
                    UNWIND $ids AS doc_id
                    MATCH (v:VanBan {id: doc_id})-[r:SUA_DOI_VAN_BAN|THAM_CHIEU]-(o:VanBan)
                    WHERE NOT o.id IN $ids
                    RETURN o.id AS id, count(r) AS weight
                    ORDER BY weight DESC
                    LIMIT 20
                    """,
                    ids=document_ids,
                )
                return [rec["id"] for rec in records]
        except Exception as e:
            raise RetrievalUnavailableError(f"Truy vấn Neo4j thất bại: {e}") from e

    def _graph_expand(self, candidates, selected, extra: int = GRAPH_EXTRA_CHUNKS):
        """Graph RAG: thêm đoạn đạt ngưỡng của văn bản kề (sửa đổi, tham chiếu, bãi bỏ) với văn bản đã chọn."""
        neighbors = set(self._graph_neighbors(list(dict.fromkeys(c.chunk.document_id for c in selected))))
        if not neighbors:
            return selected
        chosen = {c.chunk.chunk_id for c in selected}
        provinces = {c.chunk.province for c in selected if c.chunk.province}
        superseded = self._corpus.superseded if self._corpus is not None else set()
        position = self._corpus.position_of if self._corpus is not None else {}
        added = [c for c in candidates
                 if c.passed and c.chunk.chunk_id not in chosen and c.chunk.document_id in neighbors
                 and (not c.chunk.province or c.chunk.province in provinces)
                 and position.get(c.chunk.chunk_id) not in superseded][:extra]
        return list(selected) + added

    def search_hybrid(self, question: str, top_k: int = 4, document_hint: str = "") -> Dict[str, Any]:
        """Truy hồi lai: vector (Milvus) + BM25 hợp nhất bằng RRF, ưu tiên Điều được trích dẫn kèm văn bản và văn bản người dùng đang mở, lọc theo ngưỡng bằng chứng, lấy đúng top_k đoạn, thêm ghi chú sửa đổi từ Neo4j."""
        if top_k < 1:
            raise ValueError("top_k phải >= 1.")
        candidates = self.rank(question, document_hint)
        if not self.ensure_neo4j_connected():
            raise RetrievalUnavailableError(f"Không kết nối được Neo4j tại {settings.NEO4J_URI}.")
        selected = self._graph_expand(candidates, select_top(candidates, top_k))
        notes, examples = self._article_annotations(article_ids(selected))
        context, references = build_context(selected, notes, examples, self._corpus)
        return {
            "context": context,
            "references": references,
            "matches": [c.as_match() for c in selected],
        }

    def ask(self, question: str, top_k: int = 4) -> Dict[str, Any]:
        """Single-turn RAG: Hybrid Search (Vector + BM25 + Graph), then one grounded generation."""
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
5. VÍ DỤ MINH HOẠ: Mục 【VÍ DỤ MINH HOẠ (TÌNH HUỐNG GIẢ ĐỊNH)】 là tình huống giả định, không phải căn cứ pháp lý. Khi người dùng hỏi ví dụ hoặc tình huống, chỉ dùng ví dụ trong mục đó và nói rõ là ví dụ giả định; không tự đặt ví dụ khác.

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
