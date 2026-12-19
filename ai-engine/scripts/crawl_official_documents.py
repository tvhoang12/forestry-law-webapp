#!/usr/bin/env python3
"""Thu thập văn bản pháp luật lâm nghiệp từ nguồn nhà nước chính thức (Công báo, Hệ thống văn bản Chính phủ, Cơ sở dữ liệu quốc gia về pháp luật) vào data/raw_crawled/official_2026 để duyệt trước khi nạp kho RAG."""

from __future__ import annotations

import argparse
import hashlib
import html
import json
from html.parser import HTMLParser
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import urllib.request
import zipfile
from datetime import date
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
import legal_parser  # noqa: E402

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw_crawled"
OUT_DIR = RAW_DIR / "official_2026"
ORIGINALS_DIR = OUT_DIR / "originals"
PARSED_DIR = OUT_DIR / "parsed"
EXISTING_INDEX = RAW_DIR / "documents_index.json"
CORPUS_FILE = BASE_DIR / "corpus" / "rag_corpus.json"

USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
VBCP_DETAIL = "https://vanban.chinhphu.vn/?pageid=27160&docid={docid}"
CONGBAO = "https://congbao.chinhphu.vn"
ALLOWED_HOSTS = (
    "vanban.chinhphu.vn",
    "datafiles.chinhphu.vn",
    "congbao.chinhphu.vn",
    "congbaocdn.chinhphu.vn",
    "g7.cdnchinhphu.vn",
    "vbpl.vn",
)

TYPE_DIRS = {
    "luat": "luat",
    "vbhn": "van_ban_hop_nhat",
    "nghi_dinh": "nghi_dinh",
    "thong_tu": "thong_tu",
    "quyet_dinh": "quyet_dinh",
    "nghi_quyet": "nghi_quyet",
}
LOCAL_DIR = "dia_phuong"

CATALOG_FILE = Path(__file__).resolve().parent / "official_catalog.json"
CATALOG: List[Dict[str, object]] = json.loads(CATALOG_FILE.read_text(encoding="utf-8"))

DOC_NUMBER = re.compile(
    r"\b(\d{1,4}/(?:\d{4}/)?(?:VBHN-)?[A-ZĐ]{1,6}(?:-[A-ZĐ]{1,10})*\d{0,2})\b"
)
NOTES_HEADING = "CHÚ THÍCH CỦA VĂN BẢN HỢP NHẤT"
NOTES_HEADING_PLAIN = "CHÚ THÍCH CỦA VĂN BẢN"
_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def fetch(url: str, retries: int = 4) -> bytes:
    host = re.sub(r"^https?://([^/]+).*$", r"\1", url)
    if host not in ALLOWED_HOSTS:
        raise ValueError(f"Nguồn không nằm trong danh sách chính thức: {host}")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "vi-VN,vi;q=0.9"})
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                return resp.read()
        except Exception as exc:
            if attempt == retries:
                raise RuntimeError(f"Lỗi tải {url}: {exc}") from exc
            time.sleep(3 * attempt)
    raise AssertionError


def _text(fragment: str) -> str:
    fragment = re.sub(r"<script.*?</script>|<style.*?</style>", "", fragment, flags=re.S)
    text = html.unescape(re.sub(r"<[^>]+>", "\n", fragment))
    return "\n".join(line.strip() for line in text.splitlines() if line.strip())


def vbcp_metadata(docid: str) -> Dict[str, object]:
    url = VBCP_DETAIL.format(docid=docid)
    page = fetch(url).decode("utf-8", "replace")
    lines = _text(page).splitlines()
    labels = {
        "Số ký hiệu": "number", "Ngày ban hành": "issued_date", "Ngày có hiệu lực": "effective_date",
        "Loại văn bản": "doc_kind", "Cơ quan ban hành": "issuing_authority", "Người ký": "signer",
        "Trích yếu": "title",
    }
    meta: Dict[str, object] = {"vbcp_url": url}
    for i, line in enumerate(lines[:-1]):
        key = labels.get(line)
        if key and key not in meta:
            meta[key] = lines[i + 1]
    for key in ("issued_date", "effective_date"):
        value = str(meta.get(key) or "")
        m = re.match(r"^(\d{2})-(\d{2})-(\d{4})$", value)
        meta[key] = f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m and int(m.group(3)) > 1945 else ""
    files = []
    for href in re.findall(r'href="(https://datafiles\.chinhphu\.vn/[^"]+)"', page):
        href = html.unescape(href)
        if href.lower().endswith((".pdf", ".doc", ".docx")) and href not in files:
            files.append(href)
    meta["files"] = files
    return meta


AUTHORITIES = {
    "QUỐC HỘI": "Quốc hội", "VĂN PHÒNG QUỐC HỘI": "Văn phòng Quốc hội", "CHÍNH PHỦ": "Chính phủ",
    "THỦ TƯỚNG CHÍNH PHỦ": "Thủ tướng Chính phủ", "BỘ NÔNG NGHIỆP VÀ MÔI TRƯỜNG": "Bộ Nông nghiệp và Môi trường",
    "BỘ NÔNG NGHIỆP VÀ PHÁT TRIỂN NÔNG THÔN": "Bộ Nông nghiệp và Phát triển nông thôn",
    "BỘ TÀI CHÍNH": "Bộ Tài chính", "BỘ CÔNG THƯƠNG": "Bộ Công Thương",
}


def congbao_page(path: str) -> Dict[str, object]:
    url = CONGBAO + path
    page = fetch(url).decode("utf-8", "replace")
    links = [html.unescape(h) for h in re.findall(r'href="(https://g7\.cdnchinhphu\.vn/api/download/stream[^"]+)"', page)]
    i = page.find("popup__detail--thuoctinh")
    props = _text(page[i:i + 6000]).splitlines() if i >= 0 else []
    info: Dict[str, object] = {"congbao_url": url}
    labels = ("Loại văn bản", "Số, ký hiệu", "Cơ quan ban hành", "Ngày ban hành", "Trích yếu", "Người ký",
              "Ngày hiệu lực", "Công báo", "Gửi thông tin góp ý hiến kế cho văn bản")
    for label, key in (("Số, ký hiệu", "number"), ("Ngày hiệu lực", "effective_date"), ("Công báo", "gazette_issue"),
                       ("Ngày ban hành", "issued_date"), ("Trích yếu", "title"), ("Người ký", "signer"),
                       ("Cơ quan ban hành", "issuing_authority")):
        if label in props:
            nxt = props[props.index(label) + 1]
            info[key] = nxt if nxt not in labels else ""
    cdn_pdf = [html.unescape(h) for h in re.findall(r'href="(https://congbaocdn\.chinhphu\.vn/[^"]+\.pdf)"', page)]
    info["cdn_pdf"] = cdn_pdf[0] if cdn_pdf else None
    info["docx"] = next((u for u in links if u.lower().endswith(".docx")), None)
    info["doc"] = next((u for u in links if u.lower().endswith(".doc")), None)
    info["pdf"] = next((u for u in links if u.lower().endswith(".pdf") or "file_name=" in u and ".pdf" in u.lower()), None)
    return info


VBPL_SOURCE = "Cơ sở dữ liệu quốc gia về pháp luật (vbpl.vn)"


def _rsc_payload(page: str) -> str:
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)', page, re.S)
    return "".join(json.loads('"' + c + '"') for c in chunks)


def vbpl_document(url: str) -> Tuple[Dict[str, object], str]:
    payload = _rsc_payload(fetch(url).decode("utf-8", "replace"))
    i = payload.find('"initialDoc":')
    if i < 0:
        raise RuntimeError("Trang vbpl.vn không có dữ liệu văn bản.")
    doc, _ = json.JSONDecoder().raw_decode(payload, i + len('"initialDoc":'))
    ref = str((doc.get("documentContent") or {}).get("content") or "")
    if not doc.get("hasContent") or not ref.startswith("$"):
        raise RuntimeError("vbpl.vn không có toàn văn dạng văn bản cho văn bản này.")
    raw = payload.encode("utf-8")
    m = re.search(rb"(?<![0-9A-Za-z])" + re.escape(ref[1:].encode()) + rb":T([0-9a-f]+),", raw)
    if not m:
        raise RuntimeError("Không tìm thấy toàn văn trong dữ liệu trang vbpl.vn.")
    content = raw[m.end():m.end() + int(m.group(1), 16)].decode("utf-8")
    return doc, content


class _VbplHtml(HTMLParser):
    BLOCKS = ("p", "h1", "h2", "h3", "h4", "h5", "h6", "li")

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.lines: List[str] = []
        self.buf: List[str] = []
        self.skip = 0
        self.table: Optional[List[List[str]]] = None
        self.row: Optional[List[str]] = None
        self.cell: Optional[List[str]] = None

    def _flush(self) -> None:
        text = "".join(self.buf).replace("\xa0", " ")
        self.buf = []
        parts = [re.sub(r"[ \t]+", " ", t).strip() for t in text.split("\n")]
        if self.cell is not None:
            self.cell.extend(t for t in parts if t)
        else:
            self.lines.extend(t for t in parts if t)

    def handle_starttag(self, tag, attrs):
        cls = dict(attrs).get("class") or ""
        if self.skip or (tag == "div" and re.search(r"docx-(header|footer)", cls)):
            self.skip += tag == "div"
            return
        if tag == "br":
            self.buf.append("\n")
        elif tag == "table":
            self._flush()
            self.table = []
        elif tag == "tr" and self.table is not None:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []

    def handle_endtag(self, tag):
        if self.skip:
            self.skip -= tag == "div"
            return
        if tag in self.BLOCKS:
            self._flush()
        elif tag in ("td", "th") and self.row is not None and self.cell is not None:
            self._flush()
            self.row.append(" ".join(self.cell))
            self.cell = None
        elif tag == "tr" and self.table is not None and self.row is not None:
            if any(self.row):
                self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            self.lines.append("")
            self.lines.extend(" | ".join(r) for r in self.table)
            self.lines.append("")
            self.table = None

    def handle_data(self, data):
        if not self.skip:
            self.buf.append(data)


def vbpl_html_to_text(content: str) -> str:
    parser = _VbplHtml()
    parser.feed(content)
    parser.close()
    parser._flush()
    return "\n".join(parser.lines)


def vbpl_metadata(doc: Dict[str, object], url: str) -> Dict[str, object]:
    title = " ".join(str(doc.get("title") or "").split())
    m = re.match(r"^(?:Luật|Nghị định|Nghị quyết|Thông tư(?: liên tịch)?|Quyết định|Văn bản hợp nhất)\s+(?:số\s*:?\s*)?"
                 + re.escape(str(doc.get("docNum") or "")) + r"\s*", title, re.IGNORECASE)
    title = title[m.end():] if m else re.sub(r"^(?:Quyết định|Nghị quyết)\s+(?=[A-ZĐ])", "", title)
    issues = doc.get("documentIssues") or []
    authority = str(doc.get("agencyName") or (issues[0].get("agencyName") if issues else "") or "")
    authority = re.sub(r"^(?:HĐND|Hội đồng nhân dân)\s+", "Hội đồng nhân dân ", authority)
    authority = re.sub(r"^(?:CT\s*UBND|Chủ tịch UBND|Chủ tịch Ủy ban nhân dân|UBND|Ủy ban nhân dân)\s+", "Ủy ban nhân dân ", authority)
    suffix = str(doc.get("docNum") or "").rsplit("/", 1)[-1].upper()
    organ = next((name for key, name in (("CTUBND", "Chủ tịch Ủy ban nhân dân"), ("HĐND", "Hội đồng nhân dân"),
                                         ("UBND", "Ủy ban nhân dân")) if key in suffix), None)
    if organ:
        authority = re.sub(r"^(?:Hội đồng nhân dân|Ủy ban nhân dân)\b", organ, authority)
    authority = re.sub(r"\b(Tỉnh|Thành phố|Thành Phố)\b", lambda m: m.group(1).lower(), authority)
    status = doc.get("effStatus") or {}
    return {
        "vbcp_url": None, "files": [], "number": doc.get("docNum"),
        "title": title[:1].upper() + title[1:],
        "issuing_authority": authority,
        "signer": ", ".join(str(x.get("personName")) for x in issues if x.get("personName")),
        "issued_date": str(doc.get("issueDate") or "")[:10],
        "effective_date": str(doc.get("effFrom") or "")[:10],
        "validity_on_source": status.get("name"),
        "province": (doc.get("organization") or {}).get("name") if (doc.get("organization") or {}).get("orgType") == "1" else None,
        "source_name": VBPL_SOURCE, "source_url": url,
    }


def _para_text(p: ET.Element) -> str:
    out: List[str] = []
    for el in p.iter():
        if el.tag == _W + "t" and el.text:
            out.append(el.text)
        elif el.tag == _W + "tab":
            out.append(" ")
        elif el.tag in (_W + "br", _W + "cr"):
            out.append("\n")
        elif el.tag == _W + "footnoteReference":
            out.append(f"[{el.get(_W + 'id')}]")
    return "".join(out)


def _roman(n: int) -> str:
    out = ""
    for value, sym in ((1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"), (50, "L"),
                       (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")):
        while n >= value:
            out, n = out + sym, n - value
    return out


class _Numbering:
    """Nhãn đánh số tự động của Word (Chương I, Điều 1., 1., a)) dựng lại từ numbering.xml và styles.xml."""

    def __init__(self, numbering_xml: Optional[bytes], styles_xml: Optional[bytes]):
        self.levels: Dict[str, Dict[str, Tuple[int, str, str]]] = {}
        self.nums: Dict[str, Tuple[str, Dict[str, int]]] = {}
        self.style_num: Dict[str, Tuple[Optional[str], Optional[str]]] = {}
        self.style_base: Dict[str, str] = {}
        self.counters: Dict[str, Dict[int, int]] = {}
        val = lambda el, tag: el.find(_W + tag).get(_W + "val") if el is not None and el.find(_W + tag) is not None else None
        if numbering_xml:
            root = ET.fromstring(numbering_xml)
            for absn in root.findall(_W + "abstractNum"):
                lv = {}
                for lvl in absn.findall(_W + "lvl"):
                    lv[lvl.get(_W + "ilvl")] = (int(val(lvl, "start") or 1), val(lvl, "numFmt") or "decimal", val(lvl, "lvlText") or "")
                self.levels[absn.get(_W + "abstractNumId")] = lv
            for num in root.findall(_W + "num"):
                overrides = {}
                for ov in num.findall(_W + "lvlOverride"):
                    so = val(ov, "startOverride")
                    if so is not None:
                        overrides[ov.get(_W + "ilvl")] = int(so)
                self.nums[num.get(_W + "numId")] = (val(num, "abstractNumId"), overrides)
        if styles_xml:
            for st in ET.fromstring(styles_xml).findall(_W + "style"):
                sid = st.get(_W + "styleId")
                ppr = st.find(_W + "pPr")
                numpr = ppr.find(_W + "numPr") if ppr is not None else None
                if numpr is not None:
                    self.style_num[sid] = (val(numpr, "numId"), val(numpr, "ilvl"))
                base = val(st, "basedOn")
                if base:
                    self.style_base[sid] = base

    def _style_numpr(self, sid: Optional[str]):
        seen = set()
        while sid and sid not in seen:
            seen.add(sid)
            if sid in self.style_num:
                return self.style_num[sid]
            sid = self.style_base.get(sid)
        return (None, None)

    @staticmethod
    def _fmt(n: int, fmt: str) -> str:
        if fmt == "lowerLetter":
            return "abcdđeghiklmnopqrstuvxy"[(n - 1) % 23] if n > 0 else ""
        if fmt == "upperLetter":
            return chr(ord("A") + (n - 1) % 26)
        if fmt == "upperRoman":
            return _roman(n)
        if fmt == "lowerRoman":
            return _roman(n).lower()
        if fmt in ("bullet", "none"):
            return ""
        return str(n)

    def label(self, p: ET.Element) -> str:
        ppr = p.find(_W + "pPr")
        if ppr is None:
            return ""
        numpr = ppr.find(_W + "numPr")
        style = ppr.find(_W + "pStyle")
        num_id, ilvl = self._style_numpr(style.get(_W + "val") if style is not None else None)
        if numpr is not None:
            n = numpr.find(_W + "numId")
            i = numpr.find(_W + "ilvl")
            num_id = n.get(_W + "val") if n is not None else num_id
            ilvl = i.get(_W + "val") if i is not None else (ilvl or "0")
        if not num_id or num_id == "0" or num_id not in self.nums:
            return ""
        abs_id, overrides = self.nums[num_id]
        levels = self.levels.get(abs_id or "", {})
        ilvl = ilvl or "0"
        if ilvl not in levels:
            return ""
        level = int(ilvl)
        counters = self.counters.setdefault(abs_id, {})
        start = overrides.get(ilvl, levels[ilvl][0])
        counters[level] = counters.get(level, start - 1) + 1
        for deeper in [k for k in counters if k > level]:
            del counters[deeper]
        fmt, text = levels[ilvl][1], levels[ilvl][2]
        if fmt == "bullet":
            return "- "
        for k in range(level + 1):
            lv = levels.get(str(k))
            if lv is None:
                continue
            value = counters.get(k, overrides.get(str(k), lv[0]))
            text = text.replace(f"%{k + 1}", self._fmt(value, lv[1]))
        return text.strip() + " " if text.strip() else ""


def _blocks(container: ET.Element, numbering: "_Numbering"):
    for child in container:
        if child.tag == _W + "p":
            text = _para_text(child)
            label = numbering.label(child)
            yield ("p", f"{label}{text.lstrip()}" if label else text)
        elif child.tag == _W + "tbl":
            rows = []
            for tr in child.iter(_W + "tr"):
                cells = [" ".join(t for t in (_para_text(p).strip() for p in tc.iter(_W + "p")) if t)
                         for tc in tr.findall(_W + "tc")]
                if any(cells):
                    rows.append(cells)
            yield ("t", rows)
        elif child.tag == _W + "sdt":
            content = child.find(_W + "sdtContent")
            if content is not None:
                yield from _blocks(content, numbering)


def docx_to_text(data: bytes, path: Path) -> Tuple[str, Dict[str, str]]:
    path.write_bytes(data)
    z = zipfile.ZipFile(path)
    names = {n.replace("\\", "/"): n for n in z.namelist()}
    part = lambda name: z.read(names[name]) if name in names else None
    numbering = _Numbering(part("word/numbering.xml"), part("word/styles.xml"))
    root = ET.fromstring(z.read(names["word/document.xml"]))
    lines: List[str] = []
    for kind, value in _blocks(root.find(_W + "body"), numbering):
        if kind == "p":
            lines.extend(value.split("\n"))
        else:
            lines.append("")
            lines.extend(" | ".join(c.replace("\n", " ") for c in row) for row in value)
            lines.append("")
    notes: Dict[str, str] = {}
    if "word/footnotes.xml" in names:
        for fn in ET.fromstring(z.read(names["word/footnotes.xml"])).findall(_W + "footnote"):
            fid = fn.get(_W + "id") or ""
            text = " ".join(_para_text(p).strip() for p in fn.iter(_W + "p")).strip()
            if fid.isdigit() and int(fid) > 0 and text:
                notes[fid] = re.sub(r"\s+", " ", text)
    return "\n".join(lines), notes


def doc_to_docx(data: bytes, path: Path) -> bytes:
    path.write_bytes(data)
    profile = path.parent / ".lo_profile"
    subprocess.run(
        ["soffice", f"-env:UserInstallation=file://{profile}", "--headless", "--norestore",
         "--convert-to", "docx", "--outdir", str(path.parent), str(path)],
        capture_output=True, check=True, timeout=300,
    )
    shutil.rmtree(profile, ignore_errors=True)
    return path.with_suffix(".docx").read_bytes()


_BROKEN_NUMBER = re.compile(r"(\b\d+/(?:\d{4}/)?[A-ZĐ]+(?:-[A-ZĐ]+)*)-\s*\n?\s*([A-ZĐ]{2,})")
_SIGN_HEADER = re.compile(r"^(?:Người ký:|Email:|Cơ quan:|Thời gian ký:)")
_WORD = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>')


def _pdf_lines(bbox_html: str):
    pages = []
    for page in re.findall(r"<page[^>]*>.*?</page>", bbox_html, re.S):
        height = float(re.search(r'height="([\d.]+)"', page).group(1))
        lines = []
        for raw in re.findall(r"<line[^>]*>(.*?)</line>", page, re.S):
            words = [(html.unescape(w[4]), float(w[3]) - float(w[1]), float(w[1]), float(w[2]) - float(w[0]))
                     for w in _WORD.findall(raw)]
            if not words:
                continue
            text = " ".join(w[0] for w in words)
            chars = sum(len(w[0]) for w in words)
            lines.append({"y": min(w[2] for w in words), "hmax": max(w[1] for w in words), "words": words, "text": text,
                          "cw": sum(w[3] for w in words) / max(1, chars), "chars": chars,
                          "digits": re.fullmatch(r"\d{1,4}", text.strip()) is not None})
        pages.append((height, lines))
    return pages


def _mode(values: List[float]) -> float:
    counts: Dict[float, int] = {}
    for v in values:
        counts[round(v, 1)] = counts.get(round(v, 1), 0) + 1
    return max(counts, key=counts.get) if counts else 0.0


def pdf_to_text(data: bytes, path: Path) -> Tuple[str, Dict[str, str]]:
    path.write_bytes(data)
    bbox = path.with_suffix(".bbox.html")
    subprocess.run(["pdftotext", "-enc", "UTF-8", "-bbox-layout", str(path), str(bbox)], capture_output=True, check=True)
    pages = _pdf_lines(unicodedata.normalize("NFC", bbox.read_text(encoding="utf-8", errors="replace")))
    bbox.unlink()
    long_lines = [ln for _, lines in pages for ln in lines if ln["chars"] >= 30]
    body_h = _mode([ln["hmax"] for ln in long_lines])
    body_cw = sorted(ln["cw"] for ln in long_lines)[len(long_lines) // 2] if long_lines else 0.0
    tiny = lambda h: h < 0.62 * body_h
    small_text = lambda ln: not ln["digits"] and ln["cw"] < 0.88 * body_cw and ln["hmax"] < 0.9 * body_h
    body: List[str] = []
    notes: Dict[str, str] = {}
    current: Optional[str] = None
    spills = False
    for height, lines in pages:
        starts = [
            ln for ln in lines
            if ln["digits"] and tiny(ln["hmax"])
            and any(small_text(o) and abs(o["y"] - ln["y"]) <= 4 for o in lines)
        ]
        region = min(ln["y"] for ln in starts) - 3 if starts else None
        if spills:
            normal = [ln["y"] for ln in lines if not ln["digits"] and not small_text(ln) and ln["chars"] >= 8]
            last_body = max(normal) if normal else 0.0
            tail = [ln["y"] for ln in lines if small_text(ln) and ln["y"] > last_body]
            if tail:
                region = min(region, min(tail)) if region is not None else min(tail)
        spills = False
        for ln in lines:
            if region is not None and ln["y"] >= region:
                continue
            if ln["digits"] or _SIGN_HEADER.match(ln["text"]):
                continue
            words: List[str] = []
            for w in ln["words"]:
                if re.fullmatch(r"\d{1,4}", w[0]) and w[1] < 0.7 * body_h and words:
                    if re.search(r"(?:^|[^\w])[kcdm]?m$", words[-1]) and w[0] in ("2", "3"):
                        words[-1] += w[0]
                    else:
                        words.append(f"[{w[0]}]")
                else:
                    words.append(w[0])
            body.append(" ".join(words))
        if region is None:
            continue
        in_region = [ln for ln in lines if ln["y"] >= region]
        spills = any(ln["y"] > 0.85 * height and small_text(ln) for ln in in_region)
        for ln in sorted(in_region, key=lambda r: r["y"] - (3 if r["digits"] and tiny(r["hmax"]) else 0)):
            if ln["digits"] and tiny(ln["hmax"]):
                current = ln["text"].strip()
                notes[current] = ""
            elif ln["digits"]:
                continue
            elif current is not None:
                notes[current] = (notes[current] + " " + ln["text"]).strip()
    text = _BROKEN_NUMBER.sub(r"\1-\2", "\n".join(body))
    return text, {k: _BROKEN_NUMBER.sub(r"\1-\2", re.sub(r"\s+", " ", v)) for k, v in notes.items() if v}


def cross_check(markdown: str, pdf_path: Path, entry: Dict[str, object]) -> Dict[str, object]:
    out = subprocess.run(["pdftotext", "-enc", "UTF-8", str(pdf_path), "-"], capture_output=True, check=True)
    pdf = re.sub(r"[ \t]+", " ", unicodedata.normalize("NFC", out.stdout.decode("utf-8", "replace")))
    fixed = {f["replace"].split(".")[0] for f in entry.get("source_fixes") or []}
    try:
        articles = legal_parser.parse_document(markdown).articles
    except legal_parser.LegalParseError as exc:
        return {"articles": 0, "mismatches": [str(exc)]}
    mismatches = []
    for article in articles:
        head = re.sub(r"\[\d+\]", "", article.title)
        head = re.sub(r"\s+", " ", head).strip()[:30]
        if head.split(".")[0] in fixed:
            continue
        pattern = r"\s*\d{0,3}\s*".join(re.escape(w) for w in head.split()[:-1] or head.split())
        if not re.search(r"(?m)^\s*" + pattern, pdf):
            mismatches.append(head)
    return {"articles": len(articles), "mismatches": mismatches}


def parses(markdown: str) -> bool:
    try:
        legal_parser.parse_document(markdown)
        return True
    except legal_parser.LegalParseError:
        return False


def vietnamese_ratio(text: str) -> float:
    letters = [c for c in text if c.isalpha()]
    return sum(1 for c in letters if ord(c) > 127) / max(1, len(letters))


def _yaml(value: object) -> str:
    return json.dumps(str(value or ""), ensure_ascii=False)


def apply_source_fixes(body: str, entry: Dict[str, object]) -> str:
    for fix in entry.get("source_fixes") or []:
        count = body.count(fix["find"])
        if count != 1:
            raise RuntimeError(f"Sửa lỗi nguồn '{fix['find']}' khớp {count} lần, cần đúng 1 lần.")
        body = body.replace(fix["find"], fix["replace"])
    return body


def build_markdown(entry: Dict[str, object], meta: Dict[str, object], body: str, notes: Dict[str, str]) -> str:
    title = str(entry.get("title") or meta.get("title") or "")
    lines = [
        "---",
        f"document_id: {_yaml(entry['id'])}",
        f"document_type: {_yaml(str(entry['type']).upper())}",
        f"document_number: {_yaml(entry['number'])}",
        f"document_title: {_yaml(title)}",
        f"category: {_yaml(entry.get('category'))}",
        f"issuing_authority: {_yaml(meta.get('issuing_authority'))}",
        f"issued_date: {_yaml(meta.get('issued_date'))}",
        f"effective_date: {_yaml(meta.get('effective_date'))}",
        f"signer: {_yaml(meta.get('signer'))}",
        f"source_name: {_yaml(meta.get('source_name'))}",
        f"source_url: {_yaml(meta.get('source_url'))}",
        f"source_file_url: {_yaml(meta.get('source_file_url'))}",
        f"source_sha256: {_yaml(meta.get('source_sha256'))}",
        f"crawled_at: {_yaml(meta.get('crawled_at'))}",
        f"forestry_focus: {_yaml(entry.get('forestry_focus'))}",
    ]
    if entry.get("province"):
        lines.append(f"province: {_yaml(entry['province'])}")
    if meta.get("validity_on_source"):
        lines.append(f"validity_on_source: {_yaml(meta['validity_on_source'])}")
    if meta.get("articles_from_attachment"):
        lines.append("articles_from_attachment: true")
    for fix in entry.get("source_fixes") or []:
        lines.append(f"source_fix: {_yaml(fix['find'] + ' -> ' + fix['replace'] + ' (' + fix['reason'] + ')')}")
    if entry["type"] == "vbhn":
        lines.append("allow_article_gaps: true")
        lines.append(f"consolidates: {_yaml(entry.get('consolidates'))}")
    lines += [
        "---",
        "",
        f"# {entry['number']} - {title}",
        "",
        f"> **Cơ quan ban hành**: {meta.get('issuing_authority')} | **Ngày ban hành**: {meta.get('issued_date')} "
        f"| **Hiệu lực**: {meta.get('effective_date') or 'chưa ghi trên nguồn'}  ",
        f"> **Nguồn**: {meta.get('source_name')} - {meta.get('source_url')}",
        "",
        "---",
        "",
        "## TOÀN VĂN NỘI DUNG",
        "",
        unicodedata.normalize("NFC", body).strip(),
        "",
    ]
    if notes:
        lines += [f"## {NOTES_HEADING if entry['type'] == 'vbhn' else NOTES_HEADING_PLAIN}", ""]
        lines += [f"[{k}] {v}" for k, v in sorted(notes.items(), key=lambda kv: int(kv[0]))]
        lines.append("")
    return "\n".join(lines)


def crawl_entry(entry: Dict[str, object], delay: float) -> Dict[str, object]:
    doc_id = str(entry["id"])
    row: Dict[str, object] = {k: v for k, v in entry.items()}
    if entry.get("vbpl"):
        return crawl_vbpl_entry(entry, row)
    if entry.get("vbcp_docid"):
        meta = vbcp_metadata(str(entry["vbcp_docid"]))
    else:
        cb = congbao_page(str(entry["congbao"]))
        authority = str(cb.get("issuing_authority") or "").split(" - ")[-1].strip()
        title = re.sub(r"^hợp nhất\s+", "", str(cb.get("title") or ""), flags=re.IGNORECASE).rstrip(". ")
        meta = {"vbcp_url": None, "files": [], "number": cb.get("number"), "title": title[:1].upper() + title[1:],
                "signer": re.sub(r"^Demo\s*-\s*", "", str(cb.get("signer") or "")),
                "issuing_authority": AUTHORITIES.get(authority, authority)}
        for key in ("issued_date", "effective_date"):
            m = re.match(r"^(\d{2})/(\d{2})/(\d{4})$", str(cb.get(key) or ""))
            meta[key] = f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m and int(m.group(3)) > 1945 else ""
    time.sleep(delay)
    if meta.get("number") and legal_parser_number(meta["number"]) != legal_parser_number(entry["number"]):
        raise RuntimeError(f"Số hiệu trên trang nguồn '{meta.get('number')}' khác danh mục '{entry['number']}'.")
    meta["crawled_at"] = date.today().isoformat()
    ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
    body, notes, text_source = "", {}, None
    if entry.get("congbao"):
        cb = congbao_page(str(entry["congbao"]))
        time.sleep(delay)
        row["congbao_url"] = cb["congbao_url"]
        row["gazette_issue"] = cb.get("gazette_issue")
        if not meta.get("effective_date") and cb.get("effective_date"):
            m = re.match(r"^(\d{2})/(\d{2})/(\d{4})$", str(cb["effective_date"]))
            meta["effective_date"] = f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m and int(m.group(3)) > 1945 else ""
        word_url = cb.get("docx") or cb.get("doc")
        if word_url:
            data = fetch(str(word_url))
            if cb.get("docx"):
                body, notes = docx_to_text(data, ORIGINALS_DIR / f"{doc_id}.docx")
                text_source = "congbao_docx"
            else:
                body, notes = docx_to_text(doc_to_docx(data, ORIGINALS_DIR / f"{doc_id}.doc"), ORIGINALS_DIR / f"{doc_id}.docx")
                text_source = "congbao_doc"
            meta.update(source_name="Công báo Chính phủ (congbao.chinhphu.vn)", source_url=cb["congbao_url"],
                        source_file_url=word_url, source_sha256=hashlib.sha256(data).hexdigest())
            if cb.get("cdn_pdf") and not parses(build_markdown(entry, meta, body, notes)):
                pdf_data = fetch(str(cb["cdn_pdf"]))
                pdf_body, pdf_notes = pdf_to_text(pdf_data, ORIGINALS_DIR / f"{doc_id}.congbao.pdf")
                row["word_parse_failed"] = True
                if vietnamese_ratio(pdf_body) >= 0.12 and parses(build_markdown(entry, meta, pdf_body, pdf_notes)):
                    body, notes = pdf_body, pdf_notes
                    text_source = "congbao_pdf_text"
                    meta.update(source_file_url=cb["cdn_pdf"], source_sha256=hashlib.sha256(pdf_data).hexdigest())
    if not body:
        files = list(meta.get("files") or [])
        if not files:
            raise RuntimeError("Trang nguồn không có tệp đính kèm.")
        data = fetch(files[0])
        text, notes = pdf_to_text(data, ORIGINALS_DIR / f"{doc_id}.pdf")
        if len(re.sub(r"\s", "", text)) < 2000:
            row.update(crawl_status="needs_ocr", crawl_error="PDF là bản quét, không có lớp chữ; cần bản Công báo .docx hoặc OCR.",
                       source_file_url=files[0])
            return row
        if vietnamese_ratio(text) < 0.12:
            row.update(crawl_status="needs_ocr", crawl_error="Lớp chữ của PDF là OCR lỗi (mất dấu tiếng Việt); cần bản Công báo .docx hoặc OCR lại.",
                       source_file_url=files[0])
            return row
        body = text
        meta.update(source_name="Hệ thống văn bản Chính phủ (vanban.chinhphu.vn)", source_url=meta["vbcp_url"],
                    source_file_url=files[0], source_sha256=hashlib.sha256(data).hexdigest())
        text_source = "vbcp_pdf_text"
        row["attachments_not_downloaded"] = files[1:]
    body = apply_source_fixes(body, entry)
    md = build_markdown(entry, meta, body, notes)
    if text_source in ("congbao_docx", "congbao_doc") and row.get("congbao_url"):
        cdn_pdf = congbao_page(str(entry["congbao"])).get("cdn_pdf")
        if cdn_pdf:
            pdf_path = ORIGINALS_DIR / f"{doc_id}.congbao.pdf"
            pdf_path.write_bytes(fetch(str(cdn_pdf)))
            row["pdf_cross_check"] = cross_check(md, pdf_path, entry)
    md_path = OUT_DIR / TYPE_DIRS[str(entry["type"])] / f"{doc_id}.md"
    md_path.parent.mkdir(parents=True, exist_ok=True)
    md_path.write_text(md, encoding="utf-8")
    row.update(
        title=meta.get("title"), issuing_authority=meta.get("issuing_authority"), signer=meta.get("signer"),
        issued_date=meta.get("issued_date"), effective_date=meta.get("effective_date"), vbcp_url=meta["vbcp_url"],
        source_name=meta.get("source_name"), url=meta.get("source_url"), source_file_url=meta.get("source_file_url"),
        source_sha256=meta.get("source_sha256"), text_source=text_source, footnotes=len(notes),
        md_path=str(md_path.relative_to(BASE_DIR)), line_count=len(md.splitlines()),
        size_kb=round(len(md.encode("utf-8")) / 1024, 2), crawl_status="success", crawl_error=None,
    )
    return row


def crawl_vbpl_entry(entry: Dict[str, object], row: Dict[str, object]) -> Dict[str, object]:
    doc_id = str(entry["id"])
    url = str(entry["vbpl"])
    doc, content = vbpl_document(url)
    meta = vbpl_metadata(doc, url)
    if legal_parser_number(meta.get("number")) != legal_parser_number(entry["number"]):
        raise RuntimeError(f"Số hiệu trên trang nguồn '{meta.get('number')}' khác danh mục '{entry['number']}'.")
    if meta.get("validity_on_source") != "Còn hiệu lực" and not entry.get("allow_status"):
        raise RuntimeError(f"Tình trạng trên vbpl.vn: {meta.get('validity_on_source')}.")
    meta["crawled_at"] = date.today().isoformat()
    ORIGINALS_DIR.mkdir(parents=True, exist_ok=True)
    data = content.encode("utf-8")
    (ORIGINALS_DIR / f"{doc_id}.vbpl.html").write_bytes(data)
    meta.update(source_file_url=url, source_sha256=hashlib.sha256(data).hexdigest())
    body = apply_source_fixes(vbpl_html_to_text(content), entry)
    wrapper = re.search(r"(?m)^Điều 1\s*[.:]\s*Ban hành kèm theo", body)
    if wrapper and re.search(r"(?m)^Điều 1\s*[.:]", body[wrapper.end():]):
        meta["articles_from_attachment"] = True
    md = build_markdown(entry, meta, body, {})
    sub = Path(LOCAL_DIR) / TYPE_DIRS[str(entry["type"])] if entry.get("province") else Path(TYPE_DIRS[str(entry["type"])])
    md_path = OUT_DIR / sub / f"{doc_id}.md"
    md_path.parent.mkdir(parents=True, exist_ok=True)
    md_path.write_text(md, encoding="utf-8")
    row.update(
        title=meta.get("title"), issuing_authority=meta.get("issuing_authority"), signer=meta.get("signer"),
        issued_date=meta.get("issued_date"), effective_date=meta.get("effective_date"), vbcp_url=None,
        validity_on_source=meta.get("validity_on_source"), source_name=VBPL_SOURCE, url=url,
        source_file_url=url, source_sha256=meta["source_sha256"], text_source="vbpl_html", footnotes=0,
        md_path=str(md_path.relative_to(BASE_DIR)), line_count=len(md.splitlines()),
        size_kb=round(len(md.encode("utf-8")) / 1024, 2), crawl_status="success", crawl_error=None,
    )
    return row


def legal_parser_number(value: object) -> str:
    return re.sub(r"[^0-9A-Z]", "", unicodedata.normalize("NFC", str(value)).upper().replace("Đ", "D"))


def existing_numbers() -> Dict[str, str]:
    numbers: Dict[str, str] = {}
    if EXISTING_INDEX.exists():
        for d in json.loads(EXISTING_INDEX.read_text(encoding="utf-8")).get("documents", []):
            numbers[legal_parser_number(d.get("number"))] = d.get("id")
    if CORPUS_FILE.exists():
        for d in json.loads(CORPUS_FILE.read_text(encoding="utf-8")).get("documents", []):
            numbers[legal_parser_number(d.get("document_number"))] = d.get("document_id")
    return numbers


_EFFECT_ARTICLE = re.compile(r"hiệu lực|điều khoản thi hành", re.IGNORECASE)
_REPEAL = re.compile(r"hết hiệu lực|bãi bỏ|thay thế (?:Nghị định|Thông tư|Quyết định|Luật|Pháp lệnh)", re.IGNORECASE)
_FOOTNOTE_REF = re.compile(r"\[(\d{1,4})\]")


def relations(text: str, articles, own_number: str, is_consolidated: bool) -> Dict[str, List[str]]:
    own = legal_parser_number(own_number)
    found: Dict[str, List[str]] = {"repeals_or_replaces": [], "amended_by": []}
    if is_consolidated:
        body = text.split("## TOÀN VĂN NỘI DUNG", 1)[-1]
        head = re.split(r"\nCăn cứ|\nChương I\b|\nĐiều 1\.", body, maxsplit=1)[0]
        head = _BROKEN_NUMBER.sub(r"\1-\2", head)
        found["amended_by"] = [n for n in dict.fromkeys(DOC_NUMBER.findall(head))
                               if legal_parser_number(n) != own and "VBHN" not in n]
        return found
    for article in articles:
        if not _EFFECT_ARTICLE.search(article.title):
            continue
        for clause in article.clauses:
            flat = _BROKEN_NUMBER.sub(r"\1-\2", re.sub(r"\s+", " ", clause.text))
            if not _REPEAL.search(flat):
                continue
            for num in DOC_NUMBER.findall(flat):
                if legal_parser_number(num) != own and num not in found["repeals_or_replaces"]:
                    found["repeals_or_replaces"].append(num)
    return found


def footnotes_of(text: str) -> Dict[str, str]:
    notes: Dict[str, str] = {}
    parts = re.split(r"^## CHÚ THÍCH CỦA VĂN BẢN(?: HỢP NHẤT)?\s*$", text, maxsplit=1, flags=re.M)
    if len(parts) == 2:
        for line in parts[1].splitlines():
            m = re.match(r"^\[(\d+)\]\s+(.*)$", line.strip())
            if m:
                notes[m.group(1)] = m.group(2)
    return notes


def parse_all(index_rows: List[Dict[str, object]]) -> List[Dict[str, object]]:
    PARSED_DIR.mkdir(parents=True, exist_ok=True)
    existing = existing_numbers()
    report = []
    for row in index_rows:
        if row.get("crawl_status") != "success":
            report.append({"id": row["id"], "number": row["number"], "parse_status": "skipped", "reason": row.get("crawl_error")})
            continue
        text = (BASE_DIR / str(row["md_path"])).read_text(encoding="utf-8")
        item: Dict[str, object] = {"id": row["id"], "number": row["number"], "effective_date": row.get("effective_date")}
        item["already_in_dataset"] = existing.get(legal_parser_number(row["number"]))
        if row.get("consolidates"):
            item["consolidates_existing"] = existing.get(legal_parser_number(row["consolidates"]))
        try:
            parsed = legal_parser.parse_document(text)
        except legal_parser.LegalParseError as exc:
            item.update(parse_status="error", error=str(exc))
            report.append(item)
            continue
        rel = relations(text, parsed.articles, str(row["number"]), row.get("type") == "vbhn")
        item["repeals_or_replaces"] = [
            {"number": n, "existing_document_id": existing.get(legal_parser_number(n))} for n in rel["repeals_or_replaces"]
        ]
        item["consolidated_amendments"] = rel["amended_by"]
        notes = footnotes_of(text)
        meta = {k: parsed.meta.get(k) for k in (
            "document_id", "document_type", "document_number", "document_title", "category", "issuing_authority",
            "issued_date", "effective_date", "source_name", "source_url", "forestry_focus")}
        records = []
        for article in parsed.articles:
            for clause in article.clauses:
                refs = _FOOTNOTE_REF.findall(f"{article.title} {clause.text}")
                record = {
                    "document_metadata": meta,
                    "chapter": _FOOTNOTE_REF.sub("", article.chapter or "").strip() or None,
                    "article": _FOOTNOTE_REF.sub("", article.title).strip(),
                    "clause_id": clause.clause_id,
                    "original_text": clause.text,
                    "chunk_id": f"{row['id']}::D{article.number}::{clause.clause_id.replace('Khoản ', 'K').replace('Phần dẫn', 'intro')}",
                }
                if refs and notes:
                    record["consolidation_notes"] = {r: notes[r] for r in dict.fromkeys(refs) if r in notes}
                records.append(record)
        (PARSED_DIR / f"{row['id']}.json").write_text(json.dumps(records, ensure_ascii=False, indent=1), encoding="utf-8")
        lengths = [len(r["original_text"]) for r in records]
        item.update(
            parse_status="ok", hard_wrapped=parsed.hard_wrapped, articles=len(parsed.articles),
            first_article=parsed.articles[0].number, last_article=parsed.articles[-1].number, chunks=len(records),
            max_chunk_chars=max(lengths), chunks_over_3000=sum(1 for n in lengths if n > 3000),
            tail_cut_at=parsed.tail_marker, warnings=parsed.warnings,
        )
        report.append(item)
    return report


def _in_dataset(rep: Dict[str, object]) -> str:
    if rep.get("parse_status") == "skipped":
        return "-"
    if rep.get("already_in_dataset"):
        return f"có: `{rep['already_in_dataset']}`"
    if rep.get("consolidates_existing"):
        return f"bản hợp nhất của `{rep['consolidates_existing']}`"
    return "mới"


def write_review(index_rows: List[Dict[str, object]], report: List[Dict[str, object]]) -> Path:
    today = date.today().isoformat()
    by_id = {r["id"]: r for r in report}
    out = [
        "# Văn bản mới thu thập - chờ duyệt trước khi nạp kho RAG",
        "",
        f"Ngày thu thập: {today}. Nguồn: chỉ cổng nhà nước chính thức (Công báo Chính phủ, Hệ thống văn bản Chính phủ).",
        "Chưa có gì được ghi vào corpus/rag_corpus.json, Milvus hay Neo4j.",
        "",
        "| Ưu tiên | Số hiệu | Trích yếu | Ban hành | Hiệu lực | Nguồn chữ | Tách | Điều | Đoạn | Đã có trong kho |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for row in sorted(index_rows, key=lambda r: (r.get("priority", 9), str(r.get("issued_date") or ""))):
        rep = by_id.get(row["id"], {})
        eff = str(row.get("effective_date") or "")
        eff_note = f"{eff} (chưa có hiệu lực)" if eff and eff > today else eff
        if row.get("type") == "vbhn":
            eff_note = "theo văn bản gốc"
        out.append(
            f"| {row.get('priority')} | {row['number']} | {str(row.get('title') or '')[:90]} | {row.get('issued_date') or ''} "
            f"| {eff_note} | {row.get('text_source') or row.get('crawl_status')} | {rep.get('parse_status', '')} "
            f"| {rep.get('articles', '')} | {rep.get('chunks', '')} | {_in_dataset(rep)} |"
        )
    out += ["", "## Quan hệ với văn bản đang có trong kho", ""]
    for rep in report:
        hits = [r for r in rep.get("repeals_or_replaces", []) if r.get("existing_document_id")]
        others = [r["number"] for r in rep.get("repeals_or_replaces", []) if not r.get("existing_document_id")]
        cons = rep.get("consolidated_amendments") or []
        if not hits and not cons and not others:
            continue
        out.append(f"- **{rep['number']}**" + (f" (hiệu lực {rep['effective_date']})" if rep.get("effective_date") else ""))
        if hits:
            out.append("  - Làm hết hiệu lực (toàn bộ hoặc một phần, xem Điều hiệu lực) văn bản đang có trong kho: " + ", ".join(f"{h['number']} (`{h['existing_document_id']}`)" for h in hits))
        if others:
            out.append("  - Làm hết hiệu lực văn bản khác (không có trong kho): " + ", ".join(others))
        if cons:
            out.append("  - Hợp nhất các văn bản sửa đổi: " + ", ".join(cons))
    checked = [r for r in index_rows if r.get("pdf_cross_check")]
    if checked:
        out += ["", "## Đối chiếu tiêu đề Điều giữa bản Word và bản PDF Công báo", ""]
        for row in checked:
            cc = row["pdf_cross_check"]
            status = "khớp" if not cc["mismatches"] else f"{len(cc['mismatches'])} Điều không thấy trong PDF: " + "; ".join(cc["mismatches"][:5])
            out.append(f"- {row['number']}: {cc['articles']} Điều, {status}")
    fixed = [r for r in index_rows if r.get("source_fixes")]
    if fixed:
        out += ["", "## Lỗi in trong nguồn đã sửa (cần xác nhận)", ""]
        for row in fixed:
            for fix in row["source_fixes"]:
                out.append(f"- {row['number']}: `{fix['find']}` → `{fix['replace']}`. {fix['reason']}")
    problems = [r for r in report if r.get("parse_status") != "ok" or r.get("warnings")]
    if problems:
        out += ["", "## Cần xem lại", ""]
        for rep in problems:
            detail = rep.get("error") or rep.get("reason") or "; ".join(rep.get("warnings") or [])
            out.append(f"- {rep['number']}: {rep.get('parse_status')} - {detail}")
    path = OUT_DIR / "REVIEW.md"
    path.write_text("\n".join(out) + "\n", encoding="utf-8")
    return path


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("command", choices=["crawl", "parse", "all"])
    ap.add_argument("--only", nargs="*", help="Chỉ xử lý các document_id này.")
    ap.add_argument("--max-priority", type=int, default=3)
    ap.add_argument("--delay", type=float, default=1.5)
    args = ap.parse_args(argv)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    index_path = OUT_DIR / "documents_index.json"
    previous = {d["id"]: d for d in json.loads(index_path.read_text(encoding="utf-8")).get("documents", [])} if index_path.exists() else {}
    entries = [e for e in CATALOG if int(e.get("priority", 9)) <= args.max_priority and (not args.only or e["id"] in args.only)]

    if args.command in ("crawl", "all"):
        for entry in entries:
            print(f"[*] {entry['number']} ...", flush=True)
            if entry.get("skip"):
                previous[str(entry["id"])] = {**entry, "crawl_status": "not_crawled", "crawl_error": entry["skip"]}
                print(f"    bỏ qua: {entry['skip']}", flush=True)
                continue
            try:
                row = crawl_entry(entry, args.delay)
            except Exception as exc:
                row = {**entry, "crawl_status": "error", "crawl_error": str(exc)}
            previous[str(entry["id"])] = row
            print(f"    {row.get('crawl_status')} {row.get('text_source') or row.get('crawl_error') or ''}", flush=True)
            time.sleep(args.delay)
        rows = [previous[str(e["id"])] for e in CATALOG if str(e["id"]) in previous]
        rows += [r for k, r in previous.items() if k not in {str(e["id"]) for e in CATALOG}]
        index_path.write_text(json.dumps({
            "source_policy": "Chỉ cổng nhà nước chính thức: congbao.chinhphu.vn, vanban.chinhphu.vn, datafiles.chinhphu.vn, vbpl.vn.",
            "last_updated": time.strftime("%Y-%m-%d %H:%M:%S"),
            "total_documents": len(rows),
            "documents": rows,
        }, ensure_ascii=False, indent=2), encoding="utf-8")

    if args.command in ("parse", "all"):
        rows = [previous[str(e["id"])] for e in CATALOG if str(e["id"]) in previous]
        report = parse_all(rows)
        (OUT_DIR / "parse_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        review = write_review(rows, report)
        for rep in report:
            print(f"{rep['number']:<26} {rep.get('parse_status'):<8} Điều={rep.get('articles', '-')} đoạn={rep.get('chunks', '-')} "
                  f"{rep.get('error') or ''}")
        print(f"Báo cáo duyệt: {review.relative_to(BASE_DIR)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
