"""
Xử lý văn bản pháp luật dùng chung cho bộ dựng kho RAG (scripts/) và dịch vụ truy hồi (src/).

Module chỉ dùng thư viện chuẩn, để script nạp dữ liệu và kiểm thử ngoại tuyến import được
mà không cần pymilvus, neo4j hay sentence-transformers.

Nội dung:
- Chuẩn hóa văn bản (khoảng trắng, chữ dính, dấu nháy, chú thích văn bản hợp nhất) mà không
  đổi câu chữ pháp lý.
- Sinh định danh ổn định: chunk_id, id nút Điều trong Neo4j.
- Nhãn văn bản, trích dẫn, tiêu đề ngữ cảnh cho embedding và cho LLM.
- Tách số hiệu văn bản, gợi ý văn bản và số Điều trong câu hỏi.
- Tách từ (âm tiết tiếng Việt viết thường, kèm cặp âm tiết liền nhau) cho BM25.
"""

import re
import unicodedata
from collections import Counter
from typing import Dict, Iterable, List, Optional, Set, Tuple

# Lược đồ kho RAG: file ai-engine/corpus/rag_corpus.json (src/services/corpus_store.py) và manifest của
# collection Milvus nạp từ file đó. Dịch vụ truy hồi từ chối collection nạp theo lược đồ khác.
CORPUS_SCHEMA = "rag_corpus_v3"

# Giới hạn VARCHAR của Milvus tính theo byte UTF-8. Bộ dựng kho kiểm tra trước để
# bước nạp không phải cắt bớt văn bản.
MILVUS_VARCHAR_LIMITS: Dict[str, int] = {
    "chunk_id": 256,
    "document_id": 128,
    "document_type": 64,
    "document_number": 64,
    "document_label": 512,
    "document_title": 2048,
    "issuing_authority": 512,
    "effective_date": 32,
    "legal_status": 32,
    "chapter": 1024,
    "article_no": 16,
    "article_key": 256,
    "article_title": 4096,
    "article_source_doc": 128,
    "clause_id": 64,
    "clause_key": 32,
    "citation": 2048,
    "text": 65535,
    "window_text": 8192,
}

# ------------------------------------------------------------
# Chuẩn hóa văn bản
# ------------------------------------------------------------

_SPACE_CHARS = {ord(c): " " for c in "      　\t"}
_ZERO_WIDTH = {ord(c): None for c in "​‌‍⁠﻿­"}
_QUOTE_CHARS = {ord("„"): "“", ord("‟"): "“", ord("«"): "“", ord("»"): "”", ord("`"): "'", ord("´"): "'"}

# Từ mở đầu tham chiếu pháp lý hay bị dính vào chữ trước khi trích từ .doc, ví dụ "bổ sungĐiều 4".
_LEGAL_HEADWORDS = (
    "Điều", "Khoản", "Điểm", "Chương", "Mục", "Phụ lục",
    "Luật", "Nghị định", "Thông tư", "Quyết định", "Nghị quyết",
)
_GLUED_HEADWORD = re.compile(r"([^\W\d_])(%s)(?=[\s\d.,;:])" % "|".join(_LEGAL_HEADWORDS))
_SPACE_BEFORE_PUNCT = re.compile(r"[ ]+([,.;:!?)])")
_MULTI_SPACE = re.compile(r"[ ]{2,}")
_MULTI_NEWLINE = re.compile(r"\n{2,}")

# Chú thích cuối trang của văn bản hợp nhất (VBHN) bị chèn giữa câu khi trích từ .doc, ví dụ:
# "...điều chỉnh 22 Điều này được sửa đổi, bổ sung theo quy định tại khoản 7 Điều 8 của Luật số
# 146/2025/QH..., có hiệu lực kể từ ngày 01 tháng 01 năm 2026.\nranh giới..."
_VBHN_FOOTNOTE = re.compile(
    r"(?P<pre>\s+)(?P<num>\d{1,3})\s+"
    r"(?P<body>(?:Tên\s+)?(?:Điều|Khoản|Điểm|Đoạn mở đầu|Cụm từ|Chương|Mục)[^\n]{0,80}?\snày\s+"
    r"(?:đã\s+)?được\s+(?:sửa đổi, bổ sung|sửa đổi|bổ sung|bãi bỏ|thay thế)[^\n]*?"
    r"\stheo quy định tại\s[^\n]*?có hiệu lực kể từ ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}\.)"
    r"(?P<post>[ \t]*\n?)"
)


def normalize_legal_text(text: Optional[str], stats: Optional[Counter] = None) -> str:
    """
    Chuẩn hóa khoảng trắng, ký tự vô hình, dấu nháy và chữ dính; giữ nguyên câu chữ.
    Chỉ tách chữ dính khi chữ phía sau là một từ mở đầu tham chiếu pháp lý (Điều, Khoản...)
    và chữ phía trước viết thường, để không chạm vào ký hiệu như "pH" hay "NĐ-CP".
    """
    if text is None:
        return ""
    stats = stats if stats is not None else Counter()
    value = unicodedata.normalize("NFC", str(text))
    value = value.replace("\r\n", "\n").replace("\r", "\n")

    translated = value.translate(_ZERO_WIDTH)
    if translated != value:
        stats["zero_width_removed"] += 1
    value = translated
    translated = value.translate(_SPACE_CHARS)
    if translated != value:
        stats["special_spaces"] += 1
    value = translated
    translated = value.translate(_QUOTE_CHARS)
    if translated != value:
        stats["quotes_normalized"] += 1
    value = translated

    def _unglue(match: "re.Match[str]") -> str:
        if not match.group(1).islower():
            return match.group(0)
        stats["glued_words_split"] += 1
        return f"{match.group(1)} {match.group(2)}"

    value = _GLUED_HEADWORD.sub(_unglue, value)

    lines = []
    for line in value.split("\n"):
        line = _MULTI_SPACE.sub(" ", line).strip()
        fixed = _SPACE_BEFORE_PUNCT.sub(r"\1", line)
        if fixed != line:
            stats["space_before_punct"] += 1
        lines.append(fixed)
    value = "\n".join(lines)
    value = _MULTI_NEWLINE.sub("\n", value)
    return value.strip()


def extract_vbhn_footnotes(text: str) -> Tuple[str, List[str]]:
    """
    Tách chú thích văn bản hợp nhất bị chèn vào giữa nội dung Điều/Khoản.
    Trả về (văn bản đã nối lại câu, danh sách chú thích không kèm số thứ tự chú thích).
    """
    notes: List[str] = []

    def _cut(match: "re.Match[str]") -> str:
        notes.append(match.group("body").strip())
        # Chú thích nằm giữa câu thì nối hai nửa câu bằng một dấu cách; nằm đầu dòng thì giữ xuống dòng.
        return "\n" if "\n" in match.group("pre") else " "

    cleaned = _VBHN_FOOTNOTE.sub(_cut, text)
    if notes:
        cleaned = _MULTI_SPACE.sub(" ", cleaned)
        cleaned = _MULTI_NEWLINE.sub("\n", cleaned).strip()
    return cleaned, notes


# ------------------------------------------------------------
# Định danh Điều, Khoản, đoạn
# ------------------------------------------------------------

_ARTICLE_NO = re.compile(r"^\s*Điều\s+(\d+[a-zđ]?)\b", re.IGNORECASE)
_EMBEDDED_SOURCE = re.compile(r"^\s*Điều\s+\d+[a-zđ]?\s*\((?P<src>[^)]*)\)", re.IGNORECASE)
_CLAUSE_ID = re.compile(r"^Khoản\s+(\d+[a-zđ]?)(?:\s+Điểm\s+([a-zđ]))?$", re.IGNORECASE)
LEAD_IN_CLAUSE = "Phần dẫn"


def article_no_from_title(article_title: str) -> str:
    """'Điều 9a. Quy hoạch lâm nghiệp' -> '9a'. Báo lỗi nếu tiêu đề không bắt đầu bằng 'Điều N'."""
    match = _ARTICLE_NO.match(article_title or "")
    if not match:
        raise ValueError(f"Tiêu đề không bắt đầu bằng 'Điều N': {article_title!r}")
    return match.group(1).lower()


def embedded_article_source(article_title: str) -> Optional[str]:
    """
    Điều của luật sửa đổi được chép vào văn bản hợp nhất có dạng
    'Điều 75 (Luật Giá số 16/2023/QH15). Quy định chuyển tiếp'. Trả về phần trong ngoặc.
    """
    match = _EMBEDDED_SOURCE.match(article_title or "")
    return match.group("src").strip() if match else None


def article_prefix(article_title: str) -> str:
    """Phần 'Điều N' (kèm ngoặc nguồn nếu có) trước dấu chấm đầu tiên của tiêu đề."""
    title = (article_title or "").strip()
    source = _EMBEDDED_SOURCE.match(title)
    if source:
        return source.group(0).strip()
    match = re.match(r"^\s*(Điều\s+\d+[a-zđ]?)", title, re.IGNORECASE)
    return match.group(1) if match else title


def clause_key(clause_id: str) -> str:
    """'Phần dẫn' -> 'PD', 'Khoản 2' -> 'K2', 'Khoản 2 Điểm a' -> 'K2.a'."""
    value = (clause_id or "").strip()
    if value == LEAD_IN_CLAUSE:
        return "PD"
    match = _CLAUSE_ID.match(value)
    if not match:
        raise ValueError(f"clause_id không đúng dạng 'Phần dẫn' / 'Khoản N' / 'Khoản N Điểm x': {clause_id!r}")
    key = f"K{match.group(1).lower()}"
    if match.group(2):
        key += f".{match.group(2).lower()}"
    return key


def clause_number(clause_id: str) -> Optional[str]:
    match = _CLAUSE_ID.match((clause_id or "").strip())
    return match.group(1).lower() if match else None


def article_key(article_no: str, source_document_id: Optional[str] = None) -> str:
    """Số Điều, thêm '@<văn bản nguồn>' cho Điều của luật khác được chép vào văn bản hợp nhất."""
    return f"{article_no}@{source_document_id}" if source_document_id else article_no


def make_chunk_id(document_id: str, art_key: str, cl_key: str) -> str:
    return f"{document_id}::D{art_key}::{cl_key}"


def dieu_node_id(document_id: str, art_key: str) -> str:
    """Id nút Điều trong Neo4j: gồm cả văn bản, để Điều 5 của hai văn bản là hai nút khác nhau."""
    return f"{document_id}::D{art_key}"


# ------------------------------------------------------------
# Số hiệu văn bản
# ------------------------------------------------------------

_DOC_NUMBER = re.compile(r"(?<![\d/])(\d{1,4})\s*/\s*(\d{4})(?:\s*/\s*([A-Za-zĐđ][A-Za-zĐđ0-9\-]*))?")


def doc_number_key(number: str) -> Optional[Tuple[int, int]]:
    """'01/2019/NĐ-CP' -> (1, 2019). Số hiệu thiếu năm thì trả None."""
    match = _DOC_NUMBER.search(number or "")
    if not match:
        return None
    return int(match.group(1)), int(match.group(2))


def find_doc_numbers(text: str) -> List[Tuple[int, int]]:
    """Mọi cặp (số, năm) dạng 'N/YYYY[/ký hiệu]' xuất hiện trong văn bản."""
    return [(int(m.group(1)), int(m.group(2))) for m in _DOC_NUMBER.finditer(text or "")]


def document_short_name(document_type: str, document_title: str) -> Optional[str]:
    """
    Tên gọi ngắn của một Luật, ví dụ 'Luật Lâm nghiệp' từ
    'Luật Lâm nghiệp 2017 (sửa đổi, bổ sung bởi ...)'. Luật sửa đổi nhiều luật thì không có tên ngắn.
    """
    if (document_type or "").strip().lower() != "luật":
        return None
    base = re.sub(r"\s*\(.*\)\s*$", "", (document_title or "").strip())
    base = re.sub(r"\s+\d{4}$", "", base).strip()
    if not base.lower().startswith("luật ") or "sửa đổi" in base.lower() or len(base) > 30:
        return None
    return base


def document_label(document_type: str, document_number: str, document_title: str) -> str:
    """Nhãn trích dẫn ngắn: 'Luật Lâm nghiệp số 16/2017/QH14', 'Nghị định số 156/2018/NĐ-CP'."""
    short = document_short_name(document_type, document_title)
    head = short or (document_type or "").strip()
    return f"{head} số {document_number.strip()}"


# ------------------------------------------------------------
# Trích dẫn, tiêu đề embedding, ngữ cảnh cho LLM
# ------------------------------------------------------------

def clause_citation_prefix(clause_id: str) -> str:
    """'Khoản 2 Điểm a' -> 'Điểm a Khoản 2 '; 'Phần dẫn' -> ''."""
    match = _CLAUSE_ID.match((clause_id or "").strip())
    if not match:
        return ""
    if match.group(2):
        return f"Điểm {match.group(2).lower()} Khoản {match.group(1)} "
    return f"Khoản {match.group(1)} "


def make_citation(clause_id: str, article_title: str, label: str) -> str:
    return f"{clause_citation_prefix(clause_id)}{article_prefix(article_title)} {label}".strip()


def embedding_header(label: str, article_title: str, clause_id: str) -> str:
    """Tiêu đề ngắn đặt trước nội dung khi nhúng; lặp lại ở mọi cửa sổ của một đoạn dài."""
    parts = [label, article_title.strip()]
    if clause_id and clause_id != LEAD_IN_CLAUSE:
        parts.append(clause_id)
    return " | ".join(parts)


def clause_display(clause_id: str, text: str) -> str:
    """Dòng nội dung Khoản trong ngữ cảnh; chỉ ghi nhãn Khoản khi văn bản chưa tự đánh số."""
    body = (text or "").strip()
    number = clause_number(clause_id)
    if clause_id == LEAD_IN_CLAUSE or not number:
        return body
    if re.match(rf"^{re.escape(number)}\s*[.)]", body, re.IGNORECASE):
        if "Điểm" not in clause_id:
            return body
    return f"{clause_id}: {body}"


def article_heading(label: str, chapter: Optional[str], article_title: str) -> str:
    chapter_part = f"{chapter.strip()} - " if chapter and chapter.strip() else ""
    return f"[{label}] {chapter_part}{article_title.strip()}"


def format_chunk_context(label: str, chapter: Optional[str], article_title: str, clause_id: str, text: str) -> str:
    """Ngữ cảnh độc lập của một đoạn cho LLM: văn bản, Chương, Điều, rồi nội dung Khoản."""
    return f"{article_heading(label, chapter, article_title)}\n{clause_display(clause_id, text)}"


# ------------------------------------------------------------
# Câu hỏi: gợi ý văn bản và số Điều
# ------------------------------------------------------------

_ARTICLE_REF = re.compile(
    r"(?:điểm\s+([a-zđ])\s+)?(?:khoản\s+(\d+[a-zđ]?)\s+)?điều\s+(\d+[a-zđ]?)\b",
    re.IGNORECASE,
)
_TYPED_NUMBER = re.compile(
    r"\b(nghị định|nđ|thông tư|tt|luật)\s*(?:số\s*)?(\d{1,4})(?!\s*/?\s*\d)\b",
    re.IGNORECASE,
)
_TYPE_WORDS = {"nghị định": "nghị định", "nđ": "nghị định", "thông tư": "thông tư", "tt": "thông tư", "luật": "luật"}


def parse_article_refs(question: str) -> List[Tuple[str, Optional[str]]]:
    """Các tham chiếu 'Điều N' (kèm 'khoản K' nếu có) trong câu hỏi, theo thứ tự xuất hiện."""
    text = unicodedata.normalize("NFC", question or "").lower()
    refs: List[Tuple[str, Optional[str]]] = []
    for match in _ARTICLE_REF.finditer(text):
        ref = (match.group(3).lower(), match.group(2).lower() if match.group(2) else None)
        if ref not in refs:
            refs.append(ref)
    return refs


def parse_typed_numbers(question: str) -> List[Tuple[str, int]]:
    """'Nghị định 156' (không ghi năm) -> [('nghị định', 156)]."""
    text = unicodedata.normalize("NFC", question or "").lower()
    return [(_TYPE_WORDS[m.group(1).lower()], int(m.group(2))) for m in _TYPED_NUMBER.finditer(text)]


# ------------------------------------------------------------
# Tách từ cho BM25
# ------------------------------------------------------------

_WORD = re.compile(r"[^\W_]+", re.UNICODE)


def syllables(text: str) -> List[str]:
    """Âm tiết viết thường (giữ dấu tiếng Việt); số hiệu '156/2018/NĐ-CP' tách thành 156, 2018, nđ, cp."""
    return _WORD.findall(unicodedata.normalize("NFC", text or "").lower())


def lexical_terms(text: str, bigrams: bool = True) -> List[str]:
    """Âm tiết và cặp âm tiết liền nhau ('giao_rừng'), để BM25 phân biệt được cụm từ."""
    tokens = syllables(text)
    if not bigrams:
        return tokens
    return tokens + [f"{a}_{b}" for a, b in zip(tokens, tokens[1:])]


# Từ để hỏi và tiểu từ: không mang nội dung nên bỏ khỏi từ khóa của câu hỏi (cả cặp âm tiết chứa chúng).
# Giữ chúng làm độ phủ bị kéo xuống đều cho mọi đoạn (cặp "loại_nào", "những_gì" không có trong văn bản luật).
QUESTION_WORDS = frozenset({"gì", "nào", "nhiêu", "mấy", "ai", "đâu", "vậy", "nhé", "ạ", "hả", "những", "như", "là", "thì"})


def query_terms(question: str) -> List[str]:
    """Từ khóa BM25 của câu hỏi: như lexical_terms nhưng bỏ từ để hỏi và các cặp chứa chúng."""
    tokens = syllables(question)
    bigrams = [f"{a}_{b}" for a, b in zip(tokens, tokens[1:]) if a not in QUESTION_WORDS and b not in QUESTION_WORDS]
    return [t for t in tokens if t not in QUESTION_WORDS] + bigrams


def unique(items: Iterable[str]) -> List[str]:
    return list(dict.fromkeys(items))


def text_bytes(value: Optional[str]) -> int:
    return len((value or "").encode("utf-8"))


def contains_any(text: str, needles: Set[str]) -> bool:
    lowered = (text or "").lower()
    return any(n in lowered for n in needles)
