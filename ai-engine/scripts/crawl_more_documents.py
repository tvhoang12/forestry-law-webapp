#!/usr/bin/env python3
"""Dò thêm văn bản lâm nghiệp trên vbpl.vn (trung ương và địa phương, kể cả đã hết hiệu lực), đưa vào official_catalog.json, tải toàn văn bằng crawl_official_documents.py, rồi cập nhật corpus_status.json, legal-documents.json, PDF cho web và data_RAG_new.zip.

    python3 scripts/crawl_more_documents.py run            # cả 5 bước
    python3 scripts/crawl_more_documents.py discover|add|crawl|finalize|pack
"""

from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import crawl_official_documents as co  # noqa: E402

ROOT = co.BASE_DIR.parent
WORK = co.RAW_DIR / "discovered"
CACHE = WORK / "pages.json"
CANDIDATES = WORK / "candidates.json"
ADDED = WORK / "added_ids.json"
SEED = ROOT / "backend" / "src" / "data" / "legal-documents.json"
PDF_DIR = ROOT / "frontend" / "public" / "legal-pdfs"
STATUS = Path(__file__).resolve().parent / "corpus_status.json"
ZIP = co.BASE_DIR / "data_RAG_new.zip"
SITEMAPS = [f"https://vbpl.vn/sitemap/{i}.xml" for i in (1, 2, 3, 4)]
SLUG_HINT = re.compile(r"lam-nghiep|-rung(-|$)|kiem-lam|lam-san|lam-sinh|go-hop-phap|dong-vat-hoang-da|thuc-vat-hoang-da")
TITLE_HINT = re.compile(r"\brừng\b|lâm nghiệp|kiểm lâm|lâm sản|lâm sinh|gỗ hợp pháp|động vật hoang dã|thực vật hoang dã", re.I)
TYPES = {"L": ("luat", "luat"), "ND": ("nghi_dinh", "nd"), "TT": ("thong_tu", "tt"), "TTLT": ("thong_tu", "ttlt"),
         "QD": ("quyet_dinh", "qd"), "NQ": ("nghi_quyet", "nq"), "VBHN": ("vbhn", "vbhn")}
CHROME = "google-chrome"


def load(path: Path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def save(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def known_numbers() -> set:
    nums = set(co.existing_numbers())
    nums |= {co.legal_parser_number(e["number"]) for e in co.CATALOG}
    nums |= {co.legal_parser_number(d.get("documentNumber")) for d in load(SEED, [])}
    return nums


def page_info(url: str) -> dict:
    doc, _ = co.vbpl_document(url)
    dtype = doc.get("docType") or {}
    org = doc.get("organization") or {}
    return {
        "url": url, "number": doc.get("docNum"), "title": " ".join(str(doc.get("title") or "").split()),
        "type_code": dtype.get("code"), "type_name": dtype.get("name"),
        "fields": [f.get("name") for f in doc.get("documentFields") or []],
        "status": (doc.get("effStatus") or {}).get("name"), "issue_date": str(doc.get("issueDate") or "")[:10],
        "province": org.get("name") if org.get("orgType") == "1" else None,
        "consolidated": bool(doc.get("isConsolidatedDocument")),
    }


def discover(args) -> None:
    urls = []
    for sm in SITEMAPS:
        text = co.fetch(sm).decode("utf-8", "replace")
        urls += re.findall(r"<loc>(https://vbpl\.vn/van-ban/chi-tiet/[^<]+)</loc>", text)
    urls = [u for u in dict.fromkeys(urls) if SLUG_HINT.search(u.rsplit("/", 1)[-1].split("--")[0])]
    cache = load(CACHE, {})
    todo = [u for u in urls if u not in cache]
    print(f"{len(urls)} đường dẫn khớp từ khoá, {len(todo)} chưa có trong cache", flush=True)
    for i, url in enumerate(todo, 1):
        try:
            cache[url] = page_info(url)
        except Exception as exc:
            cache[url] = {"url": url, "error": str(exc)[:300]}
        if i % 20 == 0 or i == len(todo):
            save(CACHE, cache)
            print(f"  {i}/{len(todo)}", flush=True)
        time.sleep(args.delay)
    known = known_numbers()
    seen, out = set(), []
    for info in cache.values():
        if info.get("error") or not info.get("number"):
            continue
        key = co.legal_parser_number(info["number"])
        relevant = "Lâm nghiệp" in info["fields"] or TITLE_HINT.search(info["title"].replace("nông lâm sản", ""))
        if key in known or key in seen or not relevant or info["type_code"] not in TYPES:
            continue
        seen.add(key)
        out.append(info)
    out.sort(key=lambda x: (x["province"] or "", x["issue_date"]))
    save(CANDIDATES, out)
    print(f"{len(out)} văn bản mới -> {CANDIDATES.relative_to(ROOT)}")


def make_id(info: dict, taken: set) -> str:
    num =re.sub(r"[^a-z0-9]+", "_", co.unicodedata.normalize("NFD", info["number"].replace("Đ", "D").replace("đ", "d"))
                 .encode("ascii", "ignore").decode().lower()).strip("_")
    parts = num.split("_")
    if not any(re.fullmatch(r"(19|20)\d\d", p) for p in parts[:2]) and info["issue_date"]:
        parts.insert(1, info["issue_date"][:4])
    base = "_".join([TYPES[info["type_code"]][1], *parts])
    if info["province"]:
        prov = co.unicodedata.normalize("NFD", info["province"].replace("Đ", "D").replace("đ", "d"))
        base += "_" + re.sub(r"[^a-z0-9]+", "_", prov.encode("ascii", "ignore").decode().lower()).strip("_")
    doc_id, n = base, 2
    while doc_id in taken:
        doc_id, n = f"{base}_{n}", n + 1
    return doc_id


def add(args) -> None:
    catalog = load(co.CATALOG_FILE, [])
    taken = {e["id"] for e in catalog}
    added = load(ADDED, [])
    for info in load(CANDIDATES, []):
        if args.limit and len(added) >= args.limit:
            break
        doc_id = make_id(info, taken)
        taken.add(doc_id)
        entry = {"id": doc_id, "number": info["number"], "type": TYPES[info["type_code"]][0],
                 "category": ("Văn bản địa phương - " if info["province"] else "Văn bản trung ương - ") + info["type_name"],
                 "priority": 3, "vbpl": info["url"], "allow_status": True,
                 "forestry_focus": re.sub(r"^\S+(?: \S+)? số \S+\s*", "", info["title"])[:300]}
        if info["province"]:
            entry["province"] = info["province"]
        if info["type_code"] == "VBHN":
            entry["standalone"] = True
        catalog.append(entry)
        added.append(doc_id)
    save(co.CATALOG_FILE, catalog)
    save(ADDED, added)
    print(f"Danh mục: {len(catalog)} mục, {len(added)} mục mới chờ tải")


def crawl(args) -> None:
    ids = load(ADDED, [])
    if not ids:
        print("Không có mục mới.")
        return
    for i in range(0, len(ids), 40):
        subprocess.run([sys.executable, "-X", "utf8", str(Path(co.__file__)), "crawl", "--delay", str(args.delay),
                        "--only", *ids[i:i + 40]], check=True)
    subprocess.run([sys.executable, "-X", "utf8", str(Path(co.__file__)), "parse"], check=True)


def render_pdf(row: dict, out: Path) -> bool:
    src = co.ORIGINALS_DIR / f"{row['id']}.vbpl.html"
    if not src.exists():
        return False
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / f"{row['id']}.html"
        page.write_text(f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>{html.escape(row['id'])}</title>"
                        "<style>body{font-family:'Times New Roman',serif;font-size:13pt;margin:2cm}</style></head>"
                        f"<body>{src.read_text(encoding='utf-8')}</body></html>", encoding="utf-8")
        subprocess.run([CHROME, "--headless", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={out}",
                        page.as_uri()], capture_output=True, timeout=180)
    return out.exists() and out.stat().st_size > 0


def finalize(args) -> None:
    ids = set(load(ADDED, []))
    index = {r["id"]: r for r in load(co.OUT_DIR / "documents_index.json", {}).get("documents", [])}
    report = {r["id"]: r for r in load(co.OUT_DIR / "parse_report.json", [])}
    status = load(STATUS, {})
    seed = load(SEED, [])
    in_seed = {d["corpusId"] for d in seed}
    ok = bad = 0
    for doc_id in sorted(ids):
        row, rep = index.get(doc_id, {}), report.get(doc_id, {})
        if row.get("crawl_status") != "success" or rep.get("parse_status") != "ok":
            if row.get("crawl_status") == "success":
                status.setdefault("official_skip", {})[doc_id] = f"không tách được Điều: {rep.get('error') or rep.get('reason')}"
            bad += 1
            continue
        if args.target and doc_id not in in_seed and len(seed) >= args.target:
            status.setdefault("official_skip", {})[doc_id] = f"ngoài chỉ tiêu {args.target} văn bản"
            bad += 1
            continue
        validity = str(row.get("validity_on_source") or "")
        if validity.startswith("Hết hiệu lực toàn bộ") or validity in ("Hết hiệu lực", "Ngưng hiệu lực"):
            status.setdefault("expired", {})[doc_id] = f"{validity} theo vbpl.vn"
        elif validity.startswith("Hết hiệu lực"):
            status.setdefault("label_notes", {})[doc_id] = f"{validity.lower()} theo vbpl.vn"
        if row.get("type") == "vbhn":
            status.setdefault("official_standalone", [])
            if doc_id not in status["official_standalone"]:
                status["official_standalone"].append(doc_id)
        pdf = PDF_DIR / f"{doc_id}.pdf"
        has_pdf = pdf.exists() or render_pdf(row, pdf)
        if doc_id not in in_seed:
            info = {"slug": doc_id, "corpusId": doc_id, "title": row.get("title") or row["number"],
                    "description": str(row.get("forestry_focus") or row.get("title") or "")[:300],
                    "documentNumber": row["number"],
                    "documentType": {"luat": "Luật", "nghi_dinh": "Nghị định", "thong_tu": "Thông tư", "quyet_dinh": "Quyết định",
                                     "nghi_quyet": "Nghị quyết", "vbhn": "Văn bản hợp nhất"}.get(row.get("type"), "Văn bản"),
                    "issueDate": row.get("issued_date") or None, "effectiveDate": row.get("effective_date") or None,
                    "issuer": row.get("issuing_authority"), "scope": "Địa phương" if row.get("province") else "Trung ương"}
            if row.get("province"):
                info["province"] = row["province"]
            info.update(officialUrl=row.get("url"), fileType="pdf",
                        files=[{"id": "van-ban", "label": "Văn bản chính", "filename": pdf.name, "sourceUrl": row.get("url")}]
                        if has_pdf else [])
            seed.append(info)
            in_seed.add(doc_id)
        ok += 1
    save(STATUS, status)
    save(SEED, seed)
    print(f"{ok} văn bản đưa vào kho và web, {bad} văn bản bị loại (lỗi tải hoặc không tách được Điều). Web: {len(seed)} văn bản")


def pack(args) -> None:
    prefix = "data/raw_crawled/official_2026/"
    files = [p for p in co.OUT_DIR.rglob("*") if p.is_file() and not {"originals", "parsed"} & set(p.relative_to(co.OUT_DIR).parts)]
    tmp = ZIP.with_suffix(".tmp")
    with zipfile.ZipFile(ZIP) as src, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as dst:
        for item in src.infolist():
            if not item.filename.startswith(prefix):
                dst.writestr(item, src.read(item.filename))
        for p in sorted(files):
            dst.write(p, prefix + p.relative_to(co.OUT_DIR).as_posix())
    tmp.replace(ZIP)
    print(f"{ZIP.name}: {len(files)} file official_2026")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["discover", "add", "crawl", "finalize", "pack", "run"])
    ap.add_argument("--delay", type=float, default=1.0)
    ap.add_argument("--target", type=int, default=0, help="Tổng số văn bản của kho/web cần đạt (0 = không giới hạn).")
    ap.add_argument("--limit", type=int, default=0, help="Số văn bản mới tối đa đưa vào danh mục (0 = tất cả).")
    args = ap.parse_args()
    steps = [discover, add, crawl, finalize, pack] if args.command == "run" else [globals()[args.command]]
    for step in steps:
        step(args)
        co.CATALOG[:] = load(co.CATALOG_FILE, [])
    return 0


if __name__ == "__main__":
    sys.exit(main())
