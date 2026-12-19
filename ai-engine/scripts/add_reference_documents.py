#!/usr/bin/env python3
"""Đưa các văn bản chỉ có bản PDF trong frontend/public/legal-pdfs (văn bản quốc tế, 04/VBHN-BNNMT, 26/2022/TT-BNNPTNT) vào official_2026."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from datetime import date
from pathlib import Path
from typing import Callable, Dict, List

BASE_DIR = Path(__file__).resolve().parent.parent
PDF_DIR = BASE_DIR.parent / "frontend" / "public" / "legal-pdfs"
OFFICIAL = BASE_DIR / "data" / "raw_crawled" / "official_2026"
ROMAN = {"I": 1, "V": 5, "X": 10, "L": 10}


def roman(text: str) -> int:
    values = [ROMAN[c] for c in text]
    return sum(-v if i + 1 < len(values) and v < values[i + 1] else v for i, v in enumerate(values))


def pdf_text(name: str) -> str:
    return subprocess.run(["pdftotext", str(PDF_DIR / name), "-"], check=True, capture_output=True, text=True).stdout


def join_markers(lines: List[str]) -> List[str]:
    out: List[str] = []
    pending = ""
    for line in lines:
        line = line.strip()
        if re.fullmatch(r"\d{1,2}\.|\([a-z]{1,4}\)", line):
            pending = line
            continue
        if pending and line:
            line, pending = f"{pending} {line}", ""
        out.append(line)
    return out


def articles(units: List[tuple]) -> str:
    return "\n\n".join(
        (f"Chương {chapter}\n\n" if chapter else "") + f"**Điều {i}. {title}**\n\n" + "\n".join(body).strip()
        for i, (chapter, title, body) in enumerate(units, 1)
    )


def eudr(text: str) -> str:
    lines = text.splitlines()
    start = lines.index("Article 1")
    end = next(i for i, line in enumerate(lines) if line.startswith("Done at Brussels"))
    noise = re.compile(r"^(?:L 150/\d+|EN|Official Journal of the European Union|9\.6\.2023)$")
    kept, footnote = [], False
    for line in lines[start:end]:
        if noise.match(line.strip()):
            continue
        if re.match(r"^\(\d{1,2}\)\s+(?:Regulation|Directive|Decision|OJ|Commission|Council)", line.strip()):
            footnote = True
        if footnote:
            footnote = bool(line.strip())
            continue
        kept.append(line)
    units, expect, chapter = [], 1, ""
    i = 0
    while i < len(kept):
        line = kept[i].strip()
        m = re.fullmatch(r"CHAPTER (\d+)", line)
        if m:
            chapter = f"{m.group(1)}. {kept[i + 1].strip().upper()}"
            i += 2
            continue
        if line == f"Article {expect}":
            units.append([chapter, f"Article {expect}. {kept[i + 1].strip()}", []])
            chapter = ""
            expect += 1
            i += 2
            continue
        if units:
            units[-1][2].append(line)
        i += 1
    if expect != 39:
        raise SystemExit(f"EUDR: chỉ tách được {expect - 1} Article")
    return articles([(c, t, join_markers(b)) for c, t, b in units])


def cites(text: str) -> str:
    lines = re.sub(r'["“”]', "'", text).splitlines()
    end = next(i for i, line in enumerate(lines) if line.strip().startswith("IN WITNESS"))
    units, expect = [], 1
    for line in lines[:end]:
        m = re.match(r"^Article ([IVXL]+)[.,]?\s+([A-Z][A-Z ,'-]+)$", line.strip())
        if m and roman(m.group(1).replace("XL", "XI")) == expect:
            units.append(("", f"Article {m.group(1).replace('XL', 'XI')}. {m.group(2).title()}", []))
            expect += 1
            continue
        if units:
            units[-1][2].append(line)
    if expect != 26:
        raise SystemExit(f"CITES: chỉ tách được {expect - 1} Article")
    return articles([(c, t, join_markers(b)) for c, t, b in units])


def lacey(text: str) -> str:
    lines = text.splitlines()
    units, expect = [], 3371
    for line in lines:
        m = re.fullmatch(r"§ (\d{4})\. (.+)", line.strip())
        if m and int(m.group(1)) == expect:
            units.append(("", f"§ {expect}. {m.group(2)}", []))
            expect += 1
            continue
        if units and not re.fullmatch(r"(?:Page \d+|§ \d{4}|TITLE 16—CONSERVATION)", line.strip()):
            units[-1][2].append(line)
    if expect != 3379:
        raise SystemExit(f"Lacey Act: chỉ tách được tới § {expect - 1}")
    return articles([(c, t, join_markers(b)) for c, t, b in units])


def fao(text: str) -> str:
    lines = [line.strip() for line in text.splitlines()]
    toc = dict(line.split(" ", 1) for line in lines[:260] if re.fullmatch(r"\d[a-z]? [A-Z].+", line))
    majors = {v.upper().replace("-", " "): f"{k} {v}" for k, v in toc.items() if k.isdigit()}
    start = next(i for i, line in enumerate(lines) if line == "FOREST" and i > 200)
    heading = re.compile(r"^[A-Z][A-Z0-9 ,/()’'-]{2,90}$")
    units, section, prev_heading = [], "", False
    for line in lines[start:]:
        if re.fullmatch(r"\d[a-z]", line) and line in toc:
            section, prev_heading = f"{line} {toc[line]}", False
            continue
        if line.replace("-", " ") in majors:
            section, prev_heading = majors[line.replace("-", " ")], False
            continue
        if not line:
            continue
        if line in toc.values() or re.fullmatch(r"FRA 2025 Terms and Definitions|\d{1,3}", line):
            continue
        if heading.match(line) and sum(c.isalpha() for c in line) >= 3 and not line.endswith(")"):
            if prev_heading and units and not units[-1][2]:
                units[-1][1] += " " + line
            else:
                units.append([section, line, []])
            prev_heading = True
            continue
        prev_heading = False
        if units:
            units[-1][2].append(line)
    return articles([("", f"{t.capitalize()} ({s})" if s else t.capitalize(), join_markers(b)) for s, t, b in units])


def vietnamese(text: str) -> str:
    return "\n".join(line for line in text.splitlines() if not re.fullmatch(r"\s*\d{1,3}\s*", line))


def ocr_vietnamese(text: str) -> str:
    out = []
    text = text[text.index("Căn cứ"):]
    for line in vietnamese(text).splitlines():
        line = re.sub(r"^[|\\\-—.,'\"“”:;]+\s*", "", line.strip())
        line = re.sub(r"\s*[|\\]+\s*$", "", line)
        line = re.sub(r'["“”]', "", line)
        line = re.sub(r"^\S{1,2}\s+(?=Điều \d+[.,]\s)", "", line)
        line = re.sub(r"^Điều (\d+),\s", r"Điều \1. ", line)
        out.append(f"**{line}**" if re.match(r"^Điều \d+\.\s", line) else line)
    return "\n".join(out)


def consolidated(text: str) -> str:
    number_line = re.compile(r"\s*(\d{1,3})\s*")
    leaked = re.compile(r"^(?:Cụm từ “|(?:Khoản|Điểm|Điều|Mục|Chương|Phụ lục) này (?:được|bị) )")
    body: List[str] = []
    notes: Dict[str, List[str]] = {}
    signed = False
    for page in text.split("\f"):
        lines = page.splitlines()
        if signed:
            body.extend(lines)
            continue
        while lines and not lines[0].strip():
            lines.pop(0)
        if lines and number_line.fullmatch(lines[0]):
            lines.pop(0)
        cut = next((i for i, line in enumerate(lines) if number_line.fullmatch(line)), len(lines))
        current, refs = None, set()
        for line in lines[cut:]:
            m = number_line.fullmatch(line)
            if m:
                current = m.group(1)
                refs.add(current)
                notes.setdefault(current, [])
            elif current and line.strip():
                notes[current].append(line.strip())
        for line in lines[:cut]:
            if leaked.match(line.strip()):
                continue
            line = re.sub(r"^(\d{1,3})\.(\d{1,3}) ", lambda m: f"{m.group(1)}. [{m.group(2)}] " if m.group(2) in refs else m.group(0), line)
            line = re.sub(r"(?<=[^\W\d_])(\d{1,3})(?=[\s,;.:)]|$)", lambda m: f" [{m.group(1)}]" if m.group(1) in refs else m.group(0), line)
            body.append(line)
        signed = any(line.strip().startswith("Nơi nhận") for line in lines[:cut])
    expected, quoting = 1, False
    for i, line in enumerate(body):
        m = re.match(r"^Điều (\d+)\.", line.strip())
        if not m:
            continue
        if int(m.group(1)) == expected:
            if quoting:
                body[i - 1] += "”"
                quoting = False
            expected += 1
            body[i] = f"**{line.strip()}**"
        elif not quoting and expected > 1:
            body[i] = "“" + body[i]
            quoting = True
    tail ="\n".join(f"[{n}] {' '.join(lines)}" for n, lines in sorted(notes.items(), key=lambda kv: int(kv[0])) if lines)
    return "\n".join(body) + "\n\n## CHÚ THÍCH CỦA VĂN BẢN HỢP NHẤT\n\n" + tail


DOCUMENTS: List[Dict[str, object]] = [
    {"id": "qt_eu_2023_1115", "dir": "quoc_te", "pdf": "eu-2023-1115-original.pdf", "convert": eudr,
     "number": "EU 2023/1115", "document_type": "Văn bản quốc tế",
     "title": "Regulation (EU) 2023/1115 on deforestation-free products (EUDR) - Quy định EU về sản phẩm không gây mất rừng",
     "issuing_authority": "Nghị viện và Hội đồng Liên minh châu Âu", "issued_date": "2023-05-31", "effective_date": "2023-06-29",
     "source_name": "Publications Office of the European Union", "url": "https://eur-lex.europa.eu/eli/reg/2023/1115/oj",
     "source_file_url": "https://publications.europa.eu/resource/celex/32023R1115", "language": "en"},
    {"id": "qt_cites_1973", "dir": "quoc_te", "pdf": "cites-convention.pdf", "convert": cites,
     "number": "CITES · UNTS 14537", "document_type": "Văn bản quốc tế",
     "title": "Convention on International Trade in Endangered Species of Wild Fauna and Flora (CITES) - Công ước CITES",
     "issuing_authority": "Liên Hợp Quốc · United Nations Treaty Series", "issued_date": "1973-03-03", "effective_date": "1975-07-01",
     "source_name": "United Nations Treaty Series", "url": "https://cites.org/eng/disc/text.php",
     "source_file_url": "https://treaties.un.org/doc/publication/unts/volume%20993/volume-993-i-14537-english.pdf", "language": "en"},
    {"id": "qt_lacey_act_16_usc_53", "dir": "quoc_te", "pdf": "lacey-act-usc.pdf", "convert": lacey,
     "number": "16 U.S.C. ch. 53", "document_type": "Văn bản quốc tế",
     "title": "Lacey Act Amendments - Control of Illegally Taken Fish and Wildlife (16 U.S.C. §§ 3371-3378)",
     "issuing_authority": "Quốc hội Hoa Kỳ", "issued_date": "2024-01-03", "effective_date": "",
     "source_name": "govinfo.gov (U.S. Code 2024)", "url": "https://www.govinfo.gov/app/details/USCODE-2024-title16/USCODE-2024-title16-chap53",
     "source_file_url": "https://www.govinfo.gov/content/pkg/USCODE-2024-title16/pdf/USCODE-2024-title16-chap53.pdf", "language": "en"},
    {"id": "qt_fao_fra_2025", "dir": "quoc_te", "pdf": "fao-fra-2025-definitions.pdf", "convert": fao,
     "number": "FAO FRA 2025", "document_type": "Văn bản quốc tế",
     "title": "FRA 2025 Terms and Definitions - Thuật ngữ và định nghĩa đánh giá tài nguyên rừng toàn cầu của FAO",
     "issuing_authority": "Tổ chức Lương thực và Nông nghiệp Liên Hợp Quốc (FAO)", "issued_date": "2023-01-01", "effective_date": "",
     "source_name": "fao.org", "url": "https://fra-data.fao.org/definitions/fra/2025/en/tad",
     "source_file_url": "https://www.fao.org/4/cc4691en/cc4691en.pdf", "language": "en"},
    {"id": "vbhn_04_2026_vbhn_bnnmt", "dir": "van_ban_hop_nhat", "pdf": "vbhn-04-quan-ly-lam-san.pdf", "convert": consolidated,
     "number": "04/VBHN-BNNMT", "document_type": "Văn bản hợp nhất",
     "title": "Thông tư quy định về quản lý lâm sản và xử lý lâm sản, thủy sản là tài sản được xác lập quyền sở hữu toàn dân",
     "issuing_authority": "Bộ Nông nghiệp và Môi trường", "issued_date": "2026-01-27", "effective_date": "",
     "source_name": "Hệ thống văn bản Chính phủ (vanban.chinhphu.vn)", "url": "https://vanban.chinhphu.vn/?docid=216819&pageid=27160",
     "source_file_url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/01/04-vbhn-bnnmt.pdf"},
    {"id": "tt_26_2022_tt_bnnptnt", "dir": "thong_tu", "pdf": "thong-tu-26-2022.pdf", "convert": ocr_vietnamese, "ocr": True,
     "number": "26/2022/TT-BNNPTNT", "document_type": "Thông tư",
     "title": "Quy định về quản lý, truy xuất nguồn gốc lâm sản",
     "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn", "issued_date": "2022-12-30", "effective_date": "2023-02-15",
     "source_name": "Hệ thống văn bản Chính phủ (vanban.chinhphu.vn)", "url": "https://vanban.chinhphu.vn/?docid=207247&pageid=27160",
     "source_file_url": "https://datafiles.chinhphu.vn/cpp/files/vbpq/2023/01/26-bnnptnt.signed.pdf"},
]


def markdown(doc: Dict[str, object], body: str, text_source: str) -> str:
    front = {
        "document_id": doc["id"], "document_type": doc["document_type"], "document_number": doc["number"],
        "document_title": doc["title"], "issuing_authority": doc["issuing_authority"], "issued_date": doc["issued_date"],
        "effective_date": doc["effective_date"], "source_name": doc["source_name"], "source_url": doc["url"],
        "source_file_url": doc["source_file_url"], "source_sha256": doc["sha256"], "crawled_at": date.today().isoformat(),
        "text_source": text_source,
    }
    if doc.get("language"):
        front["language"] = doc["language"]
    head = "\n".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in front.items())
    return (
        f"---\n{head}\n---\n\n# {doc['number']} - {doc['title']}\n\n"
        f"> **Cơ quan ban hành**: {doc['issuing_authority']} | **Ngày ban hành**: {doc['issued_date']}\n"
        f"> **Nguồn**: {doc['source_name']} - {doc['url']}\n\n---\n\n## TOÀN VĂN NỘI DUNG\n\n{body.strip()}\n"
    )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ocr-text", type=Path, required=True, help="Bản OCR (tesseract, vie) của thong-tu-26-2022.pdf")
    args = ap.parse_args()
    index_path = OFFICIAL / "documents_index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    rows = {row["id"]: row for row in index["documents"]}
    for doc in DOCUMENTS:
        pdf = PDF_DIR / str(doc["pdf"])
        doc["sha256"] = hashlib.sha256(pdf.read_bytes()).hexdigest()
        raw = args.ocr_text.read_text(encoding="utf-8") if doc.get("ocr") else pdf_text(str(doc["pdf"]))
        convert: Callable[[str], str] = doc["convert"]  # type: ignore[assignment]
        text_source = "ocr_tesseract" if doc.get("ocr") else "pdf_text"
        md = markdown(doc, convert(raw if convert is consolidated else raw.replace("\f", "\n")), text_source)
        rel = f"data/raw_crawled/official_2026/{doc['dir']}/{doc['id']}.md"
        (BASE_DIR / rel).parent.mkdir(parents=True, exist_ok=True)
        (BASE_DIR / rel).write_text(md, encoding="utf-8")
        row = {
            "id": doc["id"], "type": "quoc_te" if doc["dir"] == "quoc_te" else ("vbhn" if doc["dir"] == "van_ban_hop_nhat" else "thong_tu"),
            "priority": 3, "number": doc["number"], "document_type": doc["document_type"], "title": doc["title"],
            "issuing_authority": doc["issuing_authority"], "issued_date": doc["issued_date"], "effective_date": doc["effective_date"],
            "source_name": doc["source_name"], "url": doc["url"], "source_file_url": doc["source_file_url"],
            "source_sha256": doc["sha256"], "text_source": text_source, "md_path": rel, "standalone": True,
            "line_count": md.count("\n"), "size_kb": round(len(md.encode("utf-8")) / 1024, 2),
            "crawl_status": "success", "crawl_error": None,
        }
        if doc.get("language"):
            row["language"] = doc["language"]
        rows[doc["id"]] = row
        print(f"{doc['id']}: {md.count('Điều ')} dòng 'Điều', {row['size_kb']} KB")
    index["documents"] = list(rows.values())
    index["total_documents"] = len(index["documents"])
    index_path.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
