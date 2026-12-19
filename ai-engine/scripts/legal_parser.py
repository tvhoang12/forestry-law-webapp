#!/usr/bin/env python3
"""Tách toàn văn một văn bản quy phạm pháp luật (bản Markdown thô trong data/raw_crawled) thành Chương, Điều, Khoản."""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple


class LegalParseError(ValueError):
    """Bản thô không tách được thành dãy Điều hợp lệ."""


@dataclass
class Clause:
    clause_id: str
    text: str


@dataclass
class Article:
    number: str
    title: str
    chapter: Optional[str]
    paragraphs: List[str] = field(default_factory=list)
    depths: List[int] = field(default_factory=list)
    clauses: List[Clause] = field(default_factory=list)


@dataclass
class ParsedDocument:
    meta: Dict[str, object]
    hard_wrapped: bool
    articles: List[Article]
    tail_marker: Optional[str]
    tail_paragraphs: int
    warnings: List[str]


def _frontmatter_value(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] == '"':
        try:
            return str(json.loads(value))
        except ValueError:
            pass
    return value.strip('"').strip("'")


def split_frontmatter(text: str) -> Tuple[Dict[str, object], str]:
    """Frontmatter dạng YAML đơn giản (khóa: giá trị, danh sách '  - mục') ở đầu file giữa hai dòng '---'."""
    text = text.lstrip("﻿")
    if not text.startswith("---"):
        return {}, text
    end = text.find("\n---", 3)
    if end < 0:
        return {}, text
    meta: Dict[str, object] = {}
    current: Optional[str] = None
    for line in text[3:end].splitlines():
        if not line.strip():
            continue
        item = re.match(r"^\s+-\s+(.*)$", line)
        if item and current:
            value = meta.get(current)
            if not isinstance(value, list):
                value = []
            value.append(_frontmatter_value(item.group(1)))
            meta[current] = value
            continue
        if ":" in line:
            key, value = line.split(":", 1)
            current = key.strip()
            meta[current] = _frontmatter_value(value)
    body = text[end + 4:]
    return meta, body.split("\n", 1)[1] if "\n" in body else ""


_SEPARATOR_ONLY = re.compile(r"^[\s|*_\-=–—~#>]*$")
_STRUCTURAL_START = re.compile(
    r"^(?:"
    r"Điều\s+\d+[a-zđ]?\s*[.:]"
    r"|\d{1,3}[a-zđ]?\.\s"
    r"|\d{1,3}[a-zđ]?\.\d+\.?\s"
    r"|[a-zđ]\d?\)\s"
    r"|[“\"]"
    r"|[-–—+•]\s"
    r"|Nơi nhận\s*:"
    r")"
)
_SOFT_START = re.compile(
    r"^(?:Căn cứ\b|Theo đề nghị\b|PHỤ LỤC\b|Phụ lục\b|Mẫu số\b"
    r"|Chương\s+(?:[IVXLCDM]+|\d+)\b|Mục\s+\d+[a-zđ]?\b|Phần\s+thứ\b)"
)
_TERMINAL = re.compile(r"[.;:!?”\"…)]\s*$")
_LOWER_START = re.compile(r"^[^\W\d_]")


def _starts_lowercase(text: str) -> bool:
    return bool(text) and _LOWER_START.match(text) is not None and text[0].islower()


def _is_point_marker(text: str) -> bool:
    return re.match(r"^[a-zđ]\d?\)\s", text) is not None


def _strip_markup(text: str) -> str:
    """Bỏ dấu Markdown còn lại: tiêu đề '#', trích dẫn '>', in đậm/nghiêng, ký tự thoát."""
    text = re.sub(r"^\s*#{1,6}\s*", "", text)
    text = re.sub(r"^\s*>\s?", "", text)
    text = text.replace("\\*", "*").replace("\\_", "_")
    text = re.sub(r"\*{1,3}", "", text)
    return text.strip()


def _raw_pieces(body: str) -> List[Tuple[str, bool, bool]]:
    """Các mảnh không rỗng của bản thô: (nội dung đã bỏ dấu Markdown, mở đầu bằng **/*, kết thúc bằng **/*)."""
    pieces: List[Tuple[str, bool, bool]] = []
    for line in body.splitlines():
        raw = unicodedata.normalize("NFC", line).strip()
        if not raw or _SEPARATOR_ONLY.match(raw):
            continue
        raw = re.sub(r"^\s*#{1,6}\s*", "", raw)
        raw = re.sub(r"^\s*>\s?", "", raw).strip()
        if raw.startswith("|") or raw.endswith("|"):
            raw = raw.strip("|").strip()
            if not raw:
                continue
        opens = raw.startswith("*")
        closes = raw.endswith("*")
        text = _strip_markup(raw)
        if text:
            pieces.append((text, opens, closes))
    return pieces


def detect_hard_wrapped(pieces: List[Tuple[str, bool, bool]]) -> bool:
    """Bản thô ngắt dòng cứng: nhiều mảnh mở đầu bằng chữ thường (không phải 'a)') nối tiếp câu trước."""
    if not pieces:
        return False
    continuation = sum(1 for text, _, _ in pieces if _starts_lowercase(text) and not _is_point_marker(text))
    return continuation / len(pieces) > 0.15


def to_paragraphs(body: str) -> Tuple[List[str], bool]:
    """Nối các mảnh thành đoạn; trả về (đoạn, có phải bản ngắt dòng cứng)."""
    pieces = _raw_pieces(body)
    hard = detect_hard_wrapped(pieces)
    paragraphs: List[str] = []
    prev_closed = True
    for text, opens, closes in pieces:
        if not paragraphs:
            paragraphs.append(text)
        else:
            prev = paragraphs[-1]
            if hard:
                ended = _TERMINAL.search(prev) is not None
                new = (
                    _STRUCTURAL_START.match(text) is not None
                    or opens
                    or prev_closed
                    or (ended and _SOFT_START.match(text) is not None)
                    or (ended and not _starts_lowercase(text))
                )
            else:
                new = not (
                    _starts_lowercase(text)
                    and not _is_point_marker(text)
                    and _TERMINAL.search(prev) is None
                )
            if new:
                paragraphs.append(text)
            else:
                paragraphs[-1] = f"{prev} {text}"
        prev_closed = hard and closes
    return [_clean_spaces(p) for p in paragraphs if _clean_spaces(p)], hard


def _clean_spaces(text: str) -> str:
    text = re.sub(r"[ \t ]+", " ", text).strip()
    text = re.sub(r"\s+([,.;:)])", r"\1", text)
    text = re.sub(r"([(“])\s+", r"\1", text)
    return text


def quote_delta(text: str, use_straight: bool) -> int:
    opens = text.count("“")
    closes = text.count("”")
    if use_straight:
        stripped = text.strip()
        if stripped.startswith('"'):
            opens += 1
        if re.search(r'"[.,;:]*\s*$', stripped) and not (stripped.startswith('"') and stripped.count('"') == 1):
            closes += 1
    return opens - closes


_ARTICLE = re.compile(r"^Điều\s+(\d+)([a-zđ]?)\s*[.:]\s*(.*)$", re.IGNORECASE)
_CHAPTER = re.compile(r"^(Chương\s+(?:[IVXLCDM]+|\d+))\b\.?\s*(.*)$", re.IGNORECASE)
_SECTION = re.compile(r"^(Mục\s+\d+[a-zđ]?)\b\.?\s*(.*)$", re.IGNORECASE)
_PART = re.compile(r"^(Phần\s+thứ\s+\S+)\s*(.*)$", re.IGNORECASE)
_TAIL = re.compile(
    r"^(?:Nơi nhận\s*:|TM\.|T/M\b|KT\.|CHỦ TỊCH QUỐC HỘI\b|THỦ TƯỚNG\b|BỘ TRƯỞNG\s*$"
    r"|Luật này (?:đã )?được Quốc hội"
    r"|PHỤ LỤC\b(?!.*[;,]\s*\S)"
    r"|Phụ lục(?:\s+(?:số\s+)?[IVXLCDM\d]+[a-z]?)?\s*[.:]?\s*$"
    r"|Mẫu số\s+\S+\s*$"
    r"|.{0,120}XÁC THỰC VĂN BẢN HỢP NHẤT"
    r"|CHÚ THÍCH CỦA VĂN BẢN(?: HỢP NHẤT)?\s*$)"
)
_REPEALED_HEADING = re.compile(r"^\((?:được |đã )?bãi bỏ\)$", re.IGNORECASE)


def _is_upper_title(text: str) -> bool:
    letters = [c for c in text if c.isalpha()]
    return len(letters) >= 3 and sum(1 for c in letters if c.isupper()) / len(letters) > 0.8


def _looks_like_title(text: str) -> bool:
    """Đoạn ngắn, không phải Khoản/điểm/Điều/trích dẫn, không kết thúc bằng dấu câu: tên Điều bị tách dòng."""
    return (
        len(text) < 250
        and not text.startswith(("“", '"'))
        and re.match(r"^\d{1,3}\.\s", text) is None
        and re.match(r"^[a-zđ]\d?\)\s", text) is None
        and _ARTICLE.match(text) is None
        and re.search(r"[.;:,]\s*$", text) is None
    )


_SUFFIX_ORDER = "abcdđefghijklmnopqrstuvwxyz"


def _suffix_rank(suffix: str) -> int:
    return _SUFFIX_ORDER.index(suffix) + 1 if suffix and suffix in _SUFFIX_ORDER else 0


def _sequence_ok(prev: Optional[Tuple[int, str]], number: int, suffix: str, allow_gaps: bool = False) -> bool:
    if prev is None:
        return number == 1 and not suffix
    last_number, last_suffix = prev
    if suffix:
        later = _suffix_rank(suffix) > _suffix_rank(last_suffix)
        return (number == last_number and later) or (allow_gaps and number > last_number)
    if allow_gaps:
        return number > last_number
    return number == last_number + 1


_ATTACHMENT_NOTE = re.compile(r"\((?:Ban hành )?kèm(?: theo)?\b", re.IGNORECASE)


def _attachment_paragraphs(paragraphs: List[str]) -> List[str]:
    """Văn bản chỉ 'Ban hành kèm theo' một Quy định/Quy chế: các Điều lấy từ phần kèm theo sau chữ ký."""
    firsts = [i for i, p in enumerate(paragraphs) if (m := _ARTICLE.match(p)) and m.group(1) == "1" and not m.group(2)]
    if len(firsts) < 2 or not re.match(r"Ban hành kèm theo", _ARTICLE.match(paragraphs[firsts[0]]).group(3), re.IGNORECASE):
        raise LegalParseError("articles_from_attachment: không thấy 'Điều 1. Ban hành kèm theo' và Điều 1 của phần kèm theo.")
    start = firsts[1]
    for k in range(start - 1, max(firsts[0], start - 5), -1):
        if _ATTACHMENT_NOTE.search(paragraphs[k]):
            return paragraphs[k + 1:]
    return paragraphs[start:]


def parse_document(text: str) -> ParsedDocument:
    meta, body = split_frontmatter(text)
    paragraphs, hard = to_paragraphs(body)
    use_straight = body.count("“") < 3 and body.count('"') >= 6
    allow_gaps = str(meta.get("allow_article_gaps", "")).strip().lower() == "true"
    warnings: List[str] = []
    if str(meta.get("articles_from_attachment", "")).strip().lower() == "true":
        paragraphs = _attachment_paragraphs(paragraphs)

    articles: List[Article] = []
    chapter: Optional[str] = None
    section: Optional[str] = None
    part: Optional[str] = None
    depth = 0
    last: Optional[Tuple[int, str]] = None
    current: Optional[Article] = None
    tail_marker: Optional[str] = None
    tail_paragraphs = 0
    pending_title: Optional[str] = None

    i = 0
    while i < len(paragraphs):
        para = paragraphs[i]
        start_depth = depth
        depth = max(0, depth + quote_delta(para, use_straight))

        if start_depth == 0 and not para.startswith(("“", '"')):
            if current is not None and _TAIL.match(para):
                tail_marker = para[:80]
                tail_paragraphs = len(paragraphs) - i
                break
            match = _ARTICLE.match(para)
            if match:
                number, suffix = int(match.group(1)), match.group(2).lower()
                if _sequence_ok(last, number, suffix, allow_gaps):
                    if allow_gaps and last and not suffix and number > last[0] + 1:
                        warnings.append(f"Không có Điều {last[0] + 1}-{number - 1} (bãi bỏ trong văn bản hợp nhất).")
                    title_rest = match.group(3).strip()
                    if not title_rest and i + 1 < len(paragraphs) and _looks_like_title(paragraphs[i + 1]):
                        i += 1
                        title_rest = paragraphs[i]
                    title = f"Điều {number}{suffix}. {title_rest}".strip() if title_rest else f"Điều {number}{suffix}."
                    current = Article(number=f"{number}{suffix}", title=title, chapter=_join_heading(part, chapter, section))
                    articles.append(current)
                    last = (number, suffix)
                    pending_title = None
                    i += 1
                    continue
                if current is None:
                    i += 1
                    continue
                raise LegalParseError(
                    f"Dòng '{para[:80]}' ở ngoài ngoặc kép nhưng không nối tiếp Điều "
                    f"{(str(last[0]) + last[1]) if last else '(chưa có)'}; có thể thiếu hoặc thừa dấu ngoặc kép."
                )
            for regex, kind in ((_PART, "part"), (_CHAPTER, "chapter"), (_SECTION, "section")):
                heading = regex.match(para)
                if (
                    heading
                    and heading.group(2).strip(" .:-")
                    and not _is_upper_title(heading.group(2))
                    and not _REPEALED_HEADING.match(heading.group(2).strip(" .:-"))
                ):
                    heading = None
                if heading and (current is None or len(para) < 300):
                    label = heading.group(1).strip()
                    name = heading.group(2).strip(" .:-")
                    value = f"{label}. {name}" if name else label
                    if kind == "part":
                        part, chapter, section = value, None, None
                    elif kind == "chapter":
                        chapter, section = value, None
                    else:
                        section = value
                    pending_title = None if name else kind
                    break
            else:
                heading = None
            if heading:
                i += 1
                continue
            if pending_title and _is_upper_title(para) and len(para) < 400:
                title_text = para.strip(" .")
                if pending_title == "part":
                    part = f"{part}. {title_text}"
                elif pending_title == "chapter":
                    chapter = f"{chapter}. {title_text}"
                else:
                    section = f"{section}. {title_text}"
                pending_title = None
                i += 1
                continue
        pending_title = None
        if current is not None:
            current.paragraphs.append(para)
            current.depths.append(start_depth)
        i += 1

    if not articles:
        raise LegalParseError("Không tìm thấy 'Điều 1.' ở ngoài ngoặc kép.")
    if depth != 0 and tail_marker is None:
        warnings.append(f"Ngoặc kép không cân bằng ở cuối văn bản (độ sâu {depth}).")
    for article in articles:
        if not article.paragraphs and not article.title.split(".", 1)[-1].strip():
            raise LegalParseError(f"{article.title}: không có nội dung.")
        article.clauses = split_clauses(article)
    return ParsedDocument(
        meta=meta,
        hard_wrapped=hard,
        articles=articles,
        tail_marker=tail_marker,
        tail_paragraphs=tail_paragraphs,
        warnings=warnings,
    )


def _join_heading(part: Optional[str], chapter: Optional[str], section: Optional[str]) -> Optional[str]:
    items = [x for x in (part, chapter, section) if x]
    return " - ".join(items) if items else None


_CLAUSE_START = re.compile(r"^(\d{1,3})\.\s+\S")


def split_clauses(article: Article) -> List[Clause]:
    """Khoản = đoạn ở độ sâu ngoặc kép 0 mở đầu bằng 'N."""
    groups: List[Tuple[str, List[str]]] = [("Phần dẫn", [])]
    expected = 1
    for para, depth in zip(article.paragraphs, article.depths):
        match = _CLAUSE_START.match(para) if depth == 0 else None
        if match and int(match.group(1)) == expected:
            groups.append((f"Khoản {expected}", [para]))
            expected += 1
        else:
            groups[-1][1].append(para)
    clauses = [Clause(clause_id, "\n".join(paras).strip()) for clause_id, paras in groups if paras]
    if not clauses:
        clauses = [Clause("Phần dẫn", article.title)]
    return clauses


MAX_CHUNK_CHARS = 3000
TARGET_PART_CHARS = 1800
LEAD_IN_MAX_CHARS = 300
OMISSION = "[…]"

_QUOTED_HEADING = re.compile(r"^[“\"]?\s*(?:Điều\s+\d+[a-zđ]?\s*[.:]|Mục\s+\d+[a-zđ]?\b|Chương\s+[IVXLCDM\d]+\b)")
_NUMBERED_ITEM = re.compile(r"^[“\"]?\s*\d{1,3}[a-zđ]?\.\s")
_POINT_ITEM = re.compile(r"^[“\"]?\s*[a-zđ]\d?\)\s")


def _boundary_level(paragraph: str) -> int:
    """Mức ranh giới trước một đoạn: 1 Điều/Mục/Chương được trích, 2 mục đánh số, 3 điểm a), 4 đoạn thường."""
    if _QUOTED_HEADING.match(paragraph):
        return 1
    if _NUMBERED_ITEM.match(paragraph):
        return 2
    if _POINT_ITEM.match(paragraph):
        return 3
    return 4


def _split_sentences(text: str, target: int) -> List[str]:
    """Đoạn đơn quá dài: cắt sau dấu chấm/chấm phẩy, gom lại thành các mảnh khoảng `target` ký tự."""
    pieces: List[str] = []
    for sentence in re.split(r"(?<=[.;])\s+", text):
        if len(sentence) <= target:
            pieces.append(sentence)
            continue
        for chunk in re.split(r"(?<=,)\s+", sentence):
            while len(chunk) > target:
                cut = chunk.rfind(" ", 0, target)
                cut = cut if cut > 0 else target
                pieces.append(chunk[:cut])
                chunk = chunk[cut:].lstrip()
            pieces.append(chunk)
    out: List[str] = []
    for piece in pieces:
        if out and len(out[-1]) + 1 + len(piece) <= target:
            out[-1] = f"{out[-1]} {piece}"
        else:
            out.append(piece)
    return out


def _split_range(paragraphs: List[str], levels: List[int], start: int, end: int, max_chars: int) -> List[Tuple[int, int]]:
    """Chia đoạn [start, end) tại ranh giới mức cao nhất có mặt, đệ quy tới khi mỗi khúc <= max_chars."""
    size = sum(len(p) + 1 for p in paragraphs[start:end])
    if size <= max_chars or end - start == 1:
        return [(start, end)]
    for level in (1, 2, 3, 4):
        cuts = [j for j in range(start + 1, end) if levels[j] == level]
        if cuts:
            bounds = [start, *cuts, end]
            out: List[Tuple[int, int]] = []
            for a, b in zip(bounds, bounds[1:]):
                out.extend(_split_range(paragraphs, levels, a, b, max_chars))
            return out
    return [(start, end)]


def split_long_clause(
    text: str,
    max_chars: int = MAX_CHUNK_CHARS,
    target_chars: int = TARGET_PART_CHARS,
) -> List[str]:
    """Khoản dài hơn `max_chars` ký tự được chia thành các phần khoảng `target_chars` ký tự, cắt ở ranh giới tự nhiên theo thứ tự ưu tiên: Điều/Mục được trích trong nội dung sửa đổi, mục đánh số "N.", điểm "a)", đoạn, cuối cùng là câu."""
    if len(text) <= max_chars:
        return [text]
    parts = _split_parts(text, max_chars, target_chars, max_chars)
    if max(len(part) for part in parts) > max_chars:
        parts = _split_parts(text, max_chars, target_chars, target_chars)
    return parts


def _split_parts(text: str, max_chars: int, target_chars: int, sentence_split_above: int) -> List[str]:
    paragraphs: List[str] = []
    for para in text.split("\n"):
        if len(para) > sentence_split_above:
            paragraphs.extend(_split_sentences(para, target_chars))
        else:
            paragraphs.append(para)
    levels = [_boundary_level(p) for p in paragraphs]
    ranges = _split_range(paragraphs, levels, 0, len(paragraphs), target_chars)

    merged: List[List[int]] = []
    for a, b in ranges:
        size = sum(len(p) + 1 for p in paragraphs[a:b])
        if merged:
            prev_size = sum(len(p) + 1 for p in paragraphs[merged[-1][0]:merged[-1][1]])
            if prev_size + size <= target_chars:
                merged[-1][1] = b
                continue
        merged.append([a, b])

    lead = paragraphs[0]
    if len(lead) > LEAD_IN_MAX_CHARS:
        lead = lead[:LEAD_IN_MAX_CHARS].rsplit(" ", 1)[0] + " …"
    parts: List[str] = []
    for index, (a, b) in enumerate(merged):
        body = "\n".join(paragraphs[a:b]).strip()
        if index == 0:
            parts.append(body)
            continue
        context = [lead]
        heading = next((paragraphs[j] for j in range(a - 1, 0, -1) if levels[j] == 1), None)
        if heading and levels[a] != 1:
            if len(heading) > LEAD_IN_MAX_CHARS:
                heading = heading[:LEAD_IN_MAX_CHARS].rsplit(" ", 1)[0] + " …"
            context.append(heading)
        parts.append("\n".join([*context, OMISSION, body]))
    return parts
