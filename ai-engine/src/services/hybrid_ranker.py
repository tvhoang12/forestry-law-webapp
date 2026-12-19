"""Xếp hạng lai cho truy hồi điều luật: BM25 (từ vựng) + vector (ngữ nghĩa) hợp nhất bằng Reciprocal Rank Fusion, cộng ưu tiên cho Điều được trích dẫn rõ trong câu hỏi, rồi lọc theo bằng chứng."""

import math
import re
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Mapping, Optional, Sequence, Set, Tuple

from src.services.legal_text import (
    CONSOLIDATED_STATUS,
    LEAD_IN_CLAUSE,
    is_amending_article,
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
    syllables,
    unique,
)

HISTORY_MARKER = "【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】"
EXAMPLE_MARKER = "【VÍ DỤ MINH HOẠ (TÌNH HUỐNG GIẢ ĐỊNH)】"
CONTEXT_SEPARATOR = "-" * 40

DEFAULT_TOP_K_FREE = 5
DEFAULT_TOP_K_PAID = 8
DEFAULT_MIN_SIMILARITY = 0.70
DEFAULT_MIN_LEXICAL_COVERAGE = 0.5
DEFAULT_DENSE_CANDIDATES = 40
DEFAULT_LEXICAL_CANDIDATES = 40
DEFAULT_RRF_K = 60
DEFAULT_DOCUMENT_ID = "luat_16_2017_qh14"

# Văn bản người dùng đang mở được cộng điểm RRF tương đương một kết quả xếp hạng 10,
# đủ để ưu tiên văn bản đó khi điểm sát nhau nhưng không lấn được kết quả thực sự liên quan.
DOCUMENT_HINT_RANK = 10

CHUNK_FIELDS = (
    "chunk_id", "document_id", "document_type", "document_number", "document_label", "document_title",
    "chapter", "article_no", "article_key", "article_title", "article_source_doc",
    "clause_id", "clause_key", "position", "citation", "text",
)
OPTIONAL_CHUNK_FIELDS = ("legal_status", "province", "content_kind")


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
    legal_status: str = ""
    province: str = ""
    content_kind: str = ""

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
        for name in OPTIONAL_CHUNK_FIELDS:
            values[name] = str(row.get(name) or "")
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
        titles = {idx: frozenset(syllables(_TITLE_PREFIX.sub("", c.article_title))) - TITLE_STOPWORDS
                  for idx, c in enumerate(self.chunks)}
        title_docs: Dict[frozenset, Set[str]] = defaultdict(set)
        for idx, terms in titles.items():
            title_docs[terms].add(self.chunks[idx].document_id)
        self.title_terms: Dict[int, frozenset] = {
            idx: terms for idx, terms in titles.items()
            if len(terms) >= TITLE_MIN_TERMS and len(title_docs[terms]) <= TITLE_MAX_DOCUMENTS
        }
        heads = {idx: " ".join(syllables(re.split(r"[,;]", _TITLE_PREFIX.sub("", c.article_title), 1)[0]))
                 for idx, c in enumerate(self.chunks)}
        head_docs: Dict[str, Set[str]] = defaultdict(set)
        for idx, head in heads.items():
            head_docs[head].add(self.chunks[idx].document_id)
        self.title_heads: Dict[int, str] = {
            idx: head for idx, head in heads.items()
            if len(head.split()) >= TITLE_HEAD_MIN_TERMS and len(head_docs[head]) <= TITLE_HEAD_MAX_DOCUMENTS
        }
        self.superseded: Set[int] = {
            idx for idx, c in enumerate(self.chunks)
            if is_amending_article(c.article_title)
            and (c.legal_status == CONSOLIDATED_STATUS or CONSOLIDATED_LAW_TITLE.search(c.article_title))
        }
        self.forestry_documents: Set[str] = {
            c.document_id for c in self.chunks if FORESTRY_TITLE.search(f"{c.document_label} {c.document_title}")
        }
        self.local_places: Dict[str, Tuple[str, ...]] = {}
        for c in self.chunks:
            if c.document_id not in self.local_places:
                places = local_places(c.document_label, c.document_title)
                if c.province and c.province.lower() not in places:
                    places = (*places, c.province.lower(), *PLACE_ALIASES.get(c.province.lower(), ()))
                if places:
                    self.local_places[c.document_id] = places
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


NOT_YET_IN_FORCE_STATUS = "not_yet_in_force"
NOT_YET_IN_FORCE_WEIGHT = 0.5
SECONDARY_STATUSES = ("expired", "reference")
SECONDARY_WEIGHT = 0.5
RELATED_DOMAIN_WEIGHT = 0.5
FORESTRY_TITLE = re.compile(r"lâm nghiệp|rừng|lâm sản|lâm sinh|kiểm lâm|gỗ", re.IGNORECASE)
LOCAL_DOCUMENT_WEIGHT = 0.5
ASKED_PROVINCE_BOOST = 2.0
OTHER_PROVINCE_WEIGHT = 0.1
LOCAL_AUTHORITY = re.compile(r" của (?:Hội đồng nhân dân|Ủy ban nhân dân|Chủ tịch Ủy ban nhân dân) (?:tỉnh|thành phố) ([^()]+?)(?: \(|$)", re.IGNORECASE)
PLACE_ALIASES = {"hồ chí minh": ("tp hcm", "tphcm", "hcm", "sài gòn")}


def local_places(label: str, title: str) -> Tuple[str, ...]:
    """Tên tỉnh, thành (âm tiết viết thường) của văn bản địa phương: từ cơ quan ban hành trong nhãn và các cụm 'tỉnh X', 'thành phố X' trong tên."""
    m = LOCAL_AUTHORITY.search(label or "")
    if not m:
        return ()
    names = [m.group(1)]
    words = (title or "").replace("(", " ").replace(")", " ").replace(",", " ").split()
    for i, w in enumerate(words):
        start = i + 1 if w.lower() == "tỉnh" else i + 2 if w.lower() == "thành" and i + 1 < len(words) and words[i + 1].lower() == "phố" else None
        if start is None:
            continue
        name = []
        for nxt in words[start:start + 4]:
            if not nxt[:1].isupper():
                break
            name.append(nxt)
        if name:
            names.append(" ".join(name))
    places = {" ".join(syllables(n)) for n in names}
    for name in list(places):
        places.update(PLACE_ALIASES.get(name, ()))
    return tuple(sorted(p for p in places if p))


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
    citation_level: int = 0
    rrf_score: float = 0.0
    evidence: List[str] = field(default_factory=list)
    document_hint_match: bool = False
    title_match: bool = False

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
            "document_hint_match": self.document_hint_match,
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


def cited_targets(
    question: str,
    index: CorpusIndex,
    default_document_id: str,
    hinted_documents: Optional[Set[str]] = None,
) -> Dict[int, int]:
    """Các đoạn thuộc Điều được nêu rõ trong câu hỏi -> mức ưu tiên (2 nếu khớp cả Khoản).

    hinted_documents: văn bản suy ra từ ngữ cảnh ngoài câu hỏi (văn bản người dùng đang mở);
    dùng khi chính câu hỏi không nhắc tên văn bản nào, thay cho default_document_id.
    """
    refs = parse_article_refs(question)
    if not refs:
        return {}
    hinted = index.registry.hints(question) or set(hinted_documents or ())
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
    document_hint: str = "",
) -> List[Candidate]:
    """Trả về mọi ứng viên (đạt và không đạt ngưỡng bằng chứng), đã sắp xếp: đoạn được trích dẫn trước, sau đó theo điểm RRF."""
    candidates: Dict[int, Candidate] = {}

    def _candidate(idx: int) -> Candidate:
        if idx not in candidates:
            candidates[idx] = Candidate(chunk=index.chunks[idx])
        return candidates[idx]

    hinted_documents = index.registry.hints(document_hint) if document_hint else set()
    cited_numbers = set(find_doc_numbers(question))
    question_text = f" {' '.join(syllables(question))} "

    def _superseded(idx: int) -> bool:
        if idx not in index.superseded:
            return False
        chunk = index.chunks[idx]
        return chunk.document_id not in hinted_documents and doc_number_key(chunk.document_number) not in cited_numbers

    dense_rank = 0
    for chunk_id, score in group_dense_hits(dense_hits):
        idx = index.position_of.get(chunk_id)
        if idx is None:
            index.get(chunk_id)
        if _superseded(idx):
            continue
        dense_rank += 1
        rank = dense_rank
        cand = _candidate(idx)
        cand.dense_score = score
        cand.dense_rank = rank

    terms = query_terms(question)
    lexical = sorted(((i, s) for i, s in index.bm25.scores(terms).items() if not _superseded(i)),
                     key=lambda item: (-item[1], item[0]))
    for rank, (idx, score) in enumerate(lexical[: params.lexical_candidates], start=1):
        cand = _candidate(idx)
        cand.lexical_score = score
        cand.lexical_rank = rank

    for idx, level in cited_targets(
        question, index, params.default_document_id, hinted_documents
    ).items():
        if not _superseded(idx):
            _candidate(idx).citation_level = level

    question_terms = set(syllables(question))
    for idx, title in index.title_terms.items():
        if title <= question_terms and not _superseded(idx):
            _candidate(idx).evidence.append("title")

    asked_places = {p for places in index.local_places.values() for p in places if f" {p} " in question_text}
    for idx, cand in candidates.items():
        cand.lexical_coverage = index.bm25.coverage(terms, idx)
        title = index.title_terms.get(idx)
        head = index.title_heads.get(idx)
        if (title and title <= question_terms) or (head and f" {head} " in question_text):
            cand.rrf_score += 1.0 / (params.rrf_k + 1)
            cand.title_match = True
        if cand.dense_rank is not None:
            cand.rrf_score += 1.0 / (params.rrf_k + cand.dense_rank)
        if cand.lexical_rank is not None:
            cand.rrf_score += 1.0 / (params.rrf_k + cand.lexical_rank)
        if hinted_documents and cand.chunk.document_id in hinted_documents:
            cand.rrf_score += 1.0 / (params.rrf_k + DOCUMENT_HINT_RANK)
            cand.document_hint_match = True
        if not cand.document_hint_match and not cand.citation_level:
            if cand.chunk.legal_status == NOT_YET_IN_FORCE_STATUS:
                cand.rrf_score *= NOT_YET_IN_FORCE_WEIGHT
            if cand.chunk.legal_status in SECONDARY_STATUSES:
                cand.rrf_score *= SECONDARY_WEIGHT
            if cand.chunk.document_id not in index.forestry_documents:
                cand.rrf_score *= RELATED_DOMAIN_WEIGHT
            places = index.local_places.get(cand.chunk.document_id)
            if places and asked_places.intersection(places):
                cand.rrf_score *= ASKED_PROVINCE_BOOST
            elif places and asked_places:
                cand.rrf_score *= OTHER_PROVINCE_WEIGHT
            elif places:
                cand.rrf_score *= LOCAL_DOCUMENT_WEIGHT
        if cand.citation_level:
            cand.evidence.append("citation")
        if head and f" {head} " in question_text and idx not in index.superseded:
            cand.evidence.append("title")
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


TITLE_MIN_TERMS = 3
TITLE_MAX_DOCUMENTS = 2
TITLE_HEAD_MIN_TERMS = 3
CONSOLIDATED_LAW_TITLE = re.compile(r"Luật Lâm nghiệp(?: số)? 16/2017/QH14", re.IGNORECASE)
TITLE_HEAD_MAX_DOCUMENTS = 3
TITLE_STOPWORDS = frozenset({"của", "và", "các", "về", "đối", "với", "trong", "theo", "được", "việc", "những", "một", "số", "này"})
_TITLE_PREFIX = re.compile(r"^\s*Điều\s+\S+?\.\s*")
ARTICLE_EXPAND_MAX_CHARS = 6000
CONTEXT_MAX_CHARS = 18000


def expand_articles(
    selected: Sequence[Candidate],
    corpus: Optional["CorpusIndex"],
    article_max_chars: int = ARTICLE_EXPAND_MAX_CHARS,
    context_max_chars: int = CONTEXT_MAX_CHARS,
) -> Dict[Tuple[str, str], List[ChunkRecord]]:
    """Gom đoạn đã chọn theo Điều; Điều đủ ngắn thì lấy đủ mọi Khoản để câu trả lời không thiếu khoản."""
    groups: Dict[Tuple[str, str], List[ChunkRecord]] = {}
    for cand in selected:
        groups.setdefault(cand.chunk.article_group, []).append(cand.chunk)
    if corpus is None:
        return groups
    total = sum(len(c.text) for chunks in groups.values() for c in chunks)
    for key, chunks in groups.items():
        chosen = {c.chunk_id for c in chunks}
        full = [corpus.chunks[i] for i in corpus.by_article.get((chunks[0].document_id, chunks[0].article_no), [])
                if corpus.chunks[i].article_key == key[1]]
        extra = sum(len(c.text) for c in full if c.chunk_id not in chosen)
        if extra and sum(len(c.text) for c in full) <= article_max_chars and total + extra <= context_max_chars:
            groups[key] = full
            total += extra
    return groups


def _note_block(note: str) -> str:
    note = note.strip()
    return note if note.startswith(HISTORY_MARKER) else f"{HISTORY_MARKER}:\n{note}"


def build_context(
    selected: Sequence[Candidate],
    notes: Mapping[str, str],
    examples: Optional[Mapping[str, str]] = None,
    corpus: Optional["CorpusIndex"] = None,
) -> Tuple[str, List[str]]:
    """Ghép ngữ cảnh cho LLM theo từng Điều: các Khoản của cùng một Điều đứng chung dưới một tiêu đề, theo thứ tự trong văn bản; Điều xếp theo thứ hạng của Khoản tốt nhất."""
    groups = expand_articles(selected, corpus)

    blocks: List[str] = []
    references: List[str] = []
    for chunks in groups.values():
        chunks = sorted(chunks, key=lambda c: c.position)
        head = chunks[0]
        body = "\n".join(clause_display(c.clause_id, c.text) for c in chunks)
        note = notes.get(head.dieu_id)
        if note:
            body = f"{body}\n\n{_note_block(note)}"
        example = (examples or {}).get(head.dieu_id, "").strip()
        if example:
            body = f"{body}\n\n{EXAMPLE_MARKER}:\n{example}"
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
