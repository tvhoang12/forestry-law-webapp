"""
Xếp hạng lai cho truy hồi điều luật: BM25 (từ vựng) + vector (ngữ nghĩa) hợp nhất bằng
Reciprocal Rank Fusion, cộng ưu tiên cho Điều được trích dẫn rõ trong câu hỏi, rồi lọc theo bằng chứng.

Module thuần Python (không gọi Milvus, Neo4j hay mô hình), để kiểm thử ngoại tuyến được.
rag_service.py lấy danh sách đoạn từ Milvus, gọi các hàm ở đây và ghép ngữ cảnh cho LLM.

Quy tắc giữ một đoạn làm ngữ cảnh (B15): đoạn phải có ít nhất một bằng chứng sau
- "dense": cosine thô giữa câu hỏi và cửa sổ tốt nhất của đoạn >= min_similarity;
- "lexical": độ phủ từ khóa có trọng số IDF >= min_lexical_coverage, tức các từ và cụm hai âm tiết
  của câu hỏi (đã bỏ từ để hỏi) có trong đoạn chiếm ít nhất tỉ lệ đó tổng IDF của câu hỏi;
- "citation": câu hỏi nêu rõ Điều này (kèm văn bản, hoặc văn bản mặc định khi không nêu văn bản).
Không đoạn nào đạt thì ngữ cảnh rỗng, và luồng trả lời dùng câu "không tìm thấy" (từ chối có căn cứ).
"""

import math
import re
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Mapping, Optional, Sequence, Set, Tuple

from src.services.legal_text import (
    LEAD_IN_CLAUSE,
    article_heading,
    clause_display,
    clause_number,
    dieu_node_id,
    doc_number_key,
    document_short_name,
    find_doc_numbers,
    lexical_terms,
    parse_article_refs,
    parse_typed_numbers,
    query_terms,
    unique,
)

HISTORY_MARKER = "【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】"
CONTEXT_SEPARATOR = "-" * 40

# Giá trị mặc định của tham số truy hồi. config.py đọc biến môi trường RAG_* và dùng các giá trị này
# khi biến không được đặt; scripts/evaluate_retrieval.py (chế độ lexical) cũng dùng chung.
DEFAULT_TOP_K_FREE = 5
DEFAULT_TOP_K_PAID = 8
DEFAULT_MIN_SIMILARITY = 0.45
DEFAULT_MIN_LEXICAL_COVERAGE = 0.5
DEFAULT_DENSE_CANDIDATES = 40
DEFAULT_LEXICAL_CANDIDATES = 40
DEFAULT_RRF_K = 60
# Văn bản áp dụng khi câu hỏi nêu "Điều N" mà không nêu văn bản nào (RAG_DEFAULT_DOCUMENT_ID).
DEFAULT_DOCUMENT_ID = "luat_16_2017_qh14"

CHUNK_FIELDS = (
    "chunk_id", "document_id", "document_type", "document_number", "document_label", "document_title",
    "chapter", "article_no", "article_key", "article_title", "article_source_doc",
    "clause_id", "clause_key", "position", "citation", "text",
)


class CorpusIndexError(RuntimeError):
    """Kho đoạn trong bộ nhớ không dựng được hoặc lệch với collection Milvus."""


@dataclass(frozen=True)
class ChunkRecord:
    chunk_id: str
    document_id: str
    document_type: str
    document_number: str
    document_label: str
    document_title: str
    chapter: str
    article_no: str
    article_key: str
    article_title: str
    article_source_doc: str
    clause_id: str
    clause_key: str
    position: int
    citation: str
    text: str

    @classmethod
    def from_mapping(cls, row: Mapping) -> "ChunkRecord":
        missing = [name for name in CHUNK_FIELDS if name not in row]
        if missing:
            raise CorpusIndexError(f"Đoạn {row.get('chunk_id')!r} thiếu trường {missing}.")
        values = {name: row[name] for name in CHUNK_FIELDS}
        for name in ("chunk_id", "document_id", "document_label", "article_no", "article_key", "article_title", "clause_id", "text"):
            if not str(values[name] or "").strip():
                raise CorpusIndexError(f"Đoạn {row.get('chunk_id')!r} có trường '{name}' rỗng.")
        for name in CHUNK_FIELDS:
            if name != "position":
                values[name] = str(values[name] or "")
        values["position"] = int(values["position"])
        return cls(**values)

    @property
    def dieu_id(self) -> str:
        return dieu_node_id(self.document_id, self.article_key)

    @property
    def article_group(self) -> Tuple[str, str]:
        return self.document_id, self.article_key

    def lexical_text(self) -> str:
        clause = "" if self.clause_id == LEAD_IN_CLAUSE else self.clause_id
        return f"{self.document_label} {self.article_title} {clause} {self.text}"


# ------------------------------------------------------------
# Danh mục văn bản: nhận ra văn bản được nhắc trong câu hỏi
# ------------------------------------------------------------

@dataclass
class DocumentInfo:
    document_id: str
    document_type: str
    document_number: str
    label: str
    number_key: Optional[Tuple[int, int]]
    aliases: List[str] = field(default_factory=list)


class DocumentRegistry:
    def __init__(self, chunks: Iterable[ChunkRecord]):
        self.documents: Dict[str, DocumentInfo] = {}
        for chunk in chunks:
            if chunk.document_id in self.documents:
                continue
            short = document_short_name(chunk.document_type, chunk.document_title)
            self.documents[chunk.document_id] = DocumentInfo(
                document_id=chunk.document_id,
                document_type=chunk.document_type,
                document_number=chunk.document_number,
                label=chunk.document_label,
                number_key=doc_number_key(chunk.document_number),
                aliases=[short.lower()] if short else [],
            )

    def by_number(self, key: Tuple[int, int]) -> List[str]:
        return [d.document_id for d in self.documents.values() if d.number_key == key]

    def hints(self, question: str) -> Set[str]:
        """Văn bản được nhắc trong câu hỏi qua số hiệu ('156/2018'), loại + số ('Nghị định 156') hoặc tên Luật."""
        found: Set[str] = set()
        for key in find_doc_numbers(question):
            found.update(self.by_number(key))
        for type_word, number in parse_typed_numbers(question):
            for doc in self.documents.values():
                if doc.number_key and doc.number_key[0] == number and doc.document_type.lower() == type_word:
                    found.add(doc.document_id)
        lowered = (question or "").lower()
        for doc in self.documents.values():
            if any(alias in lowered for alias in doc.aliases):
                found.add(doc.document_id)
        return found


# ------------------------------------------------------------
# BM25
# ------------------------------------------------------------

class BM25Index:
    """BM25 Okapi trên âm tiết và cặp âm tiết; IDF kiểu Lucene nên luôn dương."""

    def __init__(self, documents: Sequence[Sequence[str]], k1: float = 1.5, b: float = 0.75):
        if not documents:
            raise CorpusIndexError("Không có đoạn nào để dựng chỉ mục BM25.")
        self.k1 = k1
        self.b = b
        self.size = len(documents)
        self.lengths = [len(doc) for doc in documents]
        self.avg_length = sum(self.lengths) / self.size or 1.0
        self.postings: Dict[str, List[Tuple[int, int]]] = defaultdict(list)
        for idx, doc in enumerate(documents):
            counts: Dict[str, int] = defaultdict(int)
            for term in doc:
                counts[term] += 1
            for term, tf in counts.items():
                self.postings[term].append((idx, tf))
        self.doc_terms = [set(doc) for doc in documents]

    def idf(self, term: str) -> float:
        df = len(self.postings.get(term, ()))
        return math.log(1.0 + (self.size - df + 0.5) / (df + 0.5))

    def scores(self, query_terms: Sequence[str]) -> Dict[int, float]:
        result: Dict[int, float] = defaultdict(float)
        for term in unique(query_terms):
            postings = self.postings.get(term)
            if not postings:
                continue
            idf = self.idf(term)
            for idx, tf in postings:
                norm = self.k1 * (1.0 - self.b + self.b * self.lengths[idx] / self.avg_length)
                result[idx] += idf * tf * (self.k1 + 1.0) / (tf + norm)
        return result

    def coverage(self, query_terms: Sequence[str], idx: int) -> float:
        """Tỉ lệ tổng IDF của các từ trong câu hỏi mà đoạn có chứa (0..1)."""
        terms = unique(query_terms)
        total = sum(self.idf(t) for t in terms)
        if total <= 0:
            return 0.0
        present = self.doc_terms[idx]
        return sum(self.idf(t) for t in terms if t in present) / total


# ------------------------------------------------------------
# Kho đoạn trong bộ nhớ
# ------------------------------------------------------------

class CorpusIndex:
    def __init__(self, chunks: Sequence[ChunkRecord]):
        if not chunks:
            raise CorpusIndexError("Kho đoạn rỗng.")
        self.chunks: List[ChunkRecord] = list(chunks)
        self.position_of: Dict[str, int] = {}
        for idx, chunk in enumerate(self.chunks):
            if chunk.chunk_id in self.position_of:
                raise CorpusIndexError(f"chunk_id trùng trong kho: {chunk.chunk_id}")
            self.position_of[chunk.chunk_id] = idx
        self.by_article: Dict[Tuple[str, str], List[int]] = defaultdict(list)
        for idx, chunk in enumerate(self.chunks):
            self.by_article[(chunk.document_id, chunk.article_no)].append(idx)
        self.registry = DocumentRegistry(self.chunks)
        self.bm25 = BM25Index([lexical_terms(c.lexical_text()) for c in self.chunks])

    @classmethod
    def from_rows(cls, rows: Iterable[Mapping]) -> "CorpusIndex":
        return cls([ChunkRecord.from_mapping(row) for row in rows])

    def __len__(self) -> int:
        return len(self.chunks)

    def get(self, chunk_id: str) -> ChunkRecord:
        idx = self.position_of.get(chunk_id)
        if idx is None:
            raise CorpusIndexError(
                f"Milvus trả về đoạn '{chunk_id}' không có trong kho đã nạp vào bộ nhớ; "
                "collection đã được nạp lại sau khi dịch vụ khởi động. Hãy khởi động lại ai-service."
            )
        return self.chunks[idx]


# ------------------------------------------------------------
# Xếp hạng
# ------------------------------------------------------------

@dataclass(frozen=True)
class RankingParams:
    min_similarity: float
    min_lexical_coverage: float
    rrf_k: int = DEFAULT_RRF_K
    lexical_candidates: int = DEFAULT_LEXICAL_CANDIDATES
    default_document_id: str = ""


@dataclass
class Candidate:
    chunk: ChunkRecord
    dense_score: Optional[float] = None
    dense_rank: Optional[int] = None
    lexical_score: float = 0.0
    lexical_rank: Optional[int] = None
    lexical_coverage: float = 0.0
    citation_level: int = 0  # 2: câu hỏi nêu đúng Khoản và Điều; 1: nêu đúng Điều; 0: không
    rrf_score: float = 0.0
    evidence: List[str] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return bool(self.evidence)

    def as_match(self) -> Dict[str, object]:
        c = self.chunk
        return {
            "chunk_id": c.chunk_id,
            "document_id": c.document_id,
            "document_title": c.document_title,
            "document_label": c.document_label,
            "chapter": c.chapter,
            "article": c.article_title,
            "article_num": c.article_no,
            "clause_id": c.clause_id,
            "citation": c.citation,
            "context": clause_display(c.clause_id, c.text),
            "cosine_score": self.dense_score,
            "lexical_score": round(self.lexical_score, 4),
            "lexical_coverage": round(self.lexical_coverage, 4),
            "combined_score": round(self.rrf_score, 6),
            "citation_match": self.citation_level,
            "evidence": list(self.evidence),
        }


def group_dense_hits(hits: Iterable[Tuple[str, float]]) -> List[Tuple[str, float]]:
    """Gộp các cửa sổ cùng chunk_id, giữ cosine cao nhất; trả về theo thứ tự cosine giảm dần."""
    best: Dict[str, float] = {}
    for chunk_id, score in hits:
        score = float(score)
        if chunk_id not in best or score > best[chunk_id]:
            best[chunk_id] = score
    return sorted(best.items(), key=lambda item: item[1], reverse=True)


def cited_targets(question: str, index: CorpusIndex, default_document_id: str) -> Dict[int, int]:
    """
    Các đoạn thuộc Điều được nêu rõ trong câu hỏi -> mức ưu tiên (2 nếu khớp cả Khoản).
    Chỉ tính khi văn bản cũng khớp: văn bản nêu trong câu hỏi, hoặc văn bản mặc định khi câu hỏi
    không nêu văn bản nào. Điều của luật khác chép trong văn bản hợp nhất chỉ khớp khi câu hỏi nêu luật đó.
    """
    refs = parse_article_refs(question)
    if not refs:
        return {}
    hinted = index.registry.hints(question)
    documents = hinted or ({default_document_id} if default_document_id else set())
    if not documents:
        return {}
    levels: Dict[int, int] = {}
    for article_no, clause_no in refs:
        for doc_id in index.registry.documents:
            for idx in index.by_article.get((doc_id, article_no), []):
                chunk = index.chunks[idx]
                source = chunk.article_source_doc
                matches_doc = (source in documents) if source else (chunk.document_id in documents)
                if not matches_doc:
                    continue
                level = 2 if clause_no and clause_number(chunk.clause_id) == clause_no else 1
                levels[idx] = max(levels.get(idx, 0), level)
    return levels


def rank_chunks(
    question: str,
    dense_hits: Iterable[Tuple[str, float]],
    index: CorpusIndex,
    params: RankingParams,
) -> List[Candidate]:
    """
    Trả về mọi ứng viên (đạt và không đạt ngưỡng bằng chứng), đã sắp xếp: đoạn được trích dẫn trước,
    sau đó theo điểm RRF. Gọi select_top để lấy các đoạn đạt.
    """
    candidates: Dict[int, Candidate] = {}

    def _candidate(idx: int) -> Candidate:
        if idx not in candidates:
            candidates[idx] = Candidate(chunk=index.chunks[idx])
        return candidates[idx]

    for rank, (chunk_id, score) in enumerate(group_dense_hits(dense_hits), start=1):
        idx = index.position_of.get(chunk_id)
        if idx is None:
            index.get(chunk_id)  # báo lỗi lệch kho
        cand = _candidate(idx)
        cand.dense_score = score
        cand.dense_rank = rank

    terms = query_terms(question)
    lexical = sorted(index.bm25.scores(terms).items(), key=lambda item: (-item[1], item[0]))
    for rank, (idx, score) in enumerate(lexical[: params.lexical_candidates], start=1):
        cand = _candidate(idx)
        cand.lexical_score = score
        cand.lexical_rank = rank

    for idx, level in cited_targets(question, index, params.default_document_id).items():
        _candidate(idx).citation_level = level

    for idx, cand in candidates.items():
        cand.lexical_coverage = index.bm25.coverage(terms, idx)
        if cand.dense_rank is not None:
            cand.rrf_score += 1.0 / (params.rrf_k + cand.dense_rank)
        if cand.lexical_rank is not None:
            cand.rrf_score += 1.0 / (params.rrf_k + cand.lexical_rank)
        if cand.citation_level:
            cand.evidence.append("citation")
        if cand.dense_score is not None and cand.dense_score >= params.min_similarity:
            cand.evidence.append("dense")
        if cand.lexical_coverage >= params.min_lexical_coverage:
            cand.evidence.append("lexical")

    return sorted(
        candidates.values(),
        key=lambda c: (-c.citation_level, -c.rrf_score, c.chunk.document_id, c.chunk.position),
    )


def select_top(candidates: Sequence[Candidate], top_k: int) -> List[Candidate]:
    """top_k đoạn đầu tiên có bằng chứng; không đặt trần nào khác (B14)."""
    if top_k < 1:
        raise ValueError("top_k phải >= 1.")
    return [c for c in candidates if c.passed][:top_k]


def top_k_for_tier(user_tier: Optional[str], free_top_k: int, paid_top_k: int) -> int:
    """Số đoạn ngữ cảnh theo gói: gói trả phí nhận nhiều đoạn hơn."""
    return paid_top_k if (user_tier or "free") == "paid" else free_top_k


# ------------------------------------------------------------
# Ghép ngữ cảnh
# ------------------------------------------------------------

def _note_block(note: str) -> str:
    note = note.strip()
    return note if note.startswith(HISTORY_MARKER) else f"{HISTORY_MARKER}:\n{note}"


def build_context(selected: Sequence[Candidate], notes: Mapping[str, str]) -> Tuple[str, List[str]]:
    """
    Ghép ngữ cảnh cho LLM theo từng Điều: các Khoản được chọn của cùng một Điều đứng chung dưới
    một tiêu đề, theo thứ tự trong văn bản; Điều xếp theo thứ hạng của Khoản tốt nhất.
    `notes` là ghi chú lịch sử sửa đổi theo id nút Điều trong Neo4j ({document_id}::D{n}).
    """
    groups: Dict[Tuple[str, str], List[ChunkRecord]] = {}
    for cand in selected:
        groups.setdefault(cand.chunk.article_group, []).append(cand.chunk)

    blocks: List[str] = []
    references: List[str] = []
    for chunks in groups.values():
        chunks = sorted(chunks, key=lambda c: c.position)
        head = chunks[0]
        body = "\n".join(clause_display(c.clause_id, c.text) for c in chunks)
        note = notes.get(head.dieu_id)
        if note:
            body = f"{body}\n\n{_note_block(note)}"
        blocks.append(f"📌 {article_heading(head.document_label, head.chapter, head.article_title)}:\n{body}\n{CONTEXT_SEPARATOR}")
        references.append(f"{head.article_title} ({head.document_label})")
    return "\n".join(blocks).strip(), unique(references)


def article_ids(selected: Sequence[Candidate]) -> List[str]:
    """Id nút Điều cần tra ghi chú lịch sử: lấy từ văn bản và Điều của chính đoạn đã chọn."""
    return unique(c.chunk.dieu_id for c in selected)


_WS = re.compile(r"\s+")


def preview(text: str, limit: int = 160) -> str:
    value = _WS.sub(" ", text or "").strip()
    return value if len(value) <= limit else value[: limit - 1] + "…"
