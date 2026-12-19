#!/usr/bin/env python3
"""Lập danh mục văn bản lâm nghiệp cấp địa phương từ sitemap công khai của vbpl.vn (chỉ số hiệu, cơ quan, đường dẫn; không tải toàn văn)."""

from __future__ import annotations

import collections
import csv
import html
import re
import time
import unicodedata
import urllib.request
from datetime import date
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent.parent / "data" / "raw_crawled" / "local_2026"
SITEMAPS = ("https://vbpl.vn/sitemap/3.xml", "https://vbpl.vn/sitemap/4.xml")
USER_AGENT = "Mozilla/5.0 (compatible; forestry-law-catalog/1.0)"
KEYWORDS = re.compile(r"lam-nghiep|-rung(-|$)|kiem-lam|lam-san")

TOPICS = (
    ("Dịch vụ môi trường rừng", r"moi-truong-rung|he-so-k"),
    ("Trồng rừng thay thế / chuyển mục đích rừng", r"trong-rung-thay-the|chuyen-muc-dich"),
    ("Đơn giá, định mức, giá rừng", r"don-gia|dinh-muc|gia-rung|khung-gia|phi-binh-tuyen"),
    ("Chính sách đầu tư, hỗ trợ, khoán", r"ho-tro|muc-dau-tu|muc-chi|khoan|kinh-phi"),
    ("Phòng cháy, chữa cháy rừng", r"chua-chay|chay-rung"),
    ("Tổ chức bộ máy", r"chuc-nang-nhiem-vu|co-cau-to-chuc|ban-quan-ly"),
    ("Quản lý, bảo vệ, phát triển rừng khác", r""),
)

MERGED = {
    "Tuyên Quang": "Hà Giang", "Lào Cai": "Yên Bái", "Thái Nguyên": "Bắc Kạn", "Phú Thọ": "Vĩnh Phúc, Hòa Bình",
    "Bắc Ninh": "Bắc Giang", "Hưng Yên": "Thái Bình", "Hải Phòng": "Hải Dương", "Ninh Bình": "Hà Nam, Nam Định",
    "Quảng Trị": "Quảng Bình", "Đà Nẵng": "Quảng Nam", "Quảng Ngãi": "Kon Tum", "Gia Lai": "Bình Định",
    "Khánh Hòa": "Ninh Thuận", "Lâm Đồng": "Đắk Nông, Bình Thuận", "Đắk Lắk": "Phú Yên",
    "Hồ Chí Minh": "Bình Dương, Bà Rịa - Vũng Tàu", "Đồng Nai": "Bình Phước", "Tây Ninh": "Long An",
    "Cần Thơ": "Sóc Trăng, Hậu Giang", "Vĩnh Long": "Bến Tre, Trà Vinh", "Đồng Tháp": "Tiền Giang",
    "Cà Mau": "Bạc Liêu", "An Giang": "Kiên Giang",
}
UNCHANGED = ("Cao Bằng", "Điện Biên", "Hà Tĩnh", "Lai Châu", "Lạng Sơn", "Nghệ An", "Quảng Ninh",
             "Thanh Hóa", "Sơn La", "Hà Nội", "Huế")


def fetch(url: str) -> str:
    if not url.startswith("https://vbpl.vn/"):
        raise ValueError(url)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=120) as resp:
        return resp.read().decode("utf-8", "replace")


def fold(text: str) -> str:
    text = unicodedata.normalize("NFD", text.replace("Đ", "D").replace("đ", "d"))
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in text if not unicodedata.combining(c)).lower()).strip()


PROVINCES = {fold(new): new for new in (*MERGED, *UNCHANGED)}
for new, olds in MERGED.items():
    PROVINCES.update({fold(old): new for old in olds.split(", ")})
PROVINCES["thua thien hue"] = "Huế"


def province_of(authority: str, slug: str) -> str:
    for haystack in (fold(authority), fold(slug)):
        for name, new in sorted(PROVINCES.items(), key=lambda kv: -len(kv[0])):
            if re.search(rf"\b{name}\b", haystack):
                return new
    return ""


def main() -> None:
    urls = []
    for sitemap in SITEMAPS:
        urls += re.findall(r"<loc>(https://vbpl\.vn/van-ban/chi-tiet/[^<]+)</loc>", fetch(sitemap))
        time.sleep(1)
    matched = [u for u in dict.fromkeys(urls) if KEYWORDS.search(u.rsplit("/", 1)[-1].split("--")[0])]
    print(f"{len(urls)} văn bản địa phương trong sitemap, {len(matched)} liên quan lâm nghiệp", flush=True)

    rows = []
    for i, url in enumerate(matched, 1):
        slug = url.rsplit("/", 1)[-1].split("--")[0]
        try:
            m = re.search(r"<title>(.*?)</title>", fetch(url), re.S)
            title = html.unescape(m.group(1)).split("|")[0].strip() if m else ""
        except Exception as exc:
            print(f"  lỗi {url}: {exc}", flush=True)
            title = ""
        head, _, authority = title.partition(" của ")
        number = re.search(r"\d+[A-Za-z]?/\S+", head)
        year = re.search(r"/((?:19|20)\d{2})/", head) or re.search(r"-so-\d+-((?:19|20)\d{2})-", slug)
        rows.append({
            "tinh_moi": province_of(authority, slug),
            "co_quan": authority,
            "so_hieu": number.group(0) if number else "",
            "nam": year.group(1) if year else "",
            "chu_de": next(name for name, pattern in TOPICS if re.search(pattern, slug)),
            "trich_yeu_tu_slug": re.sub(r"^.*?-(?:hdnd|ubnd|ub|ubt|ct|ubnd-\w+)-", "", slug).replace("-", " "),
            "url": url,
        })
        if i % 25 == 0:
            print(f"  {i}/{len(matched)}", flush=True)
        time.sleep(1)

    rows.sort(key=lambda r: (r["tinh_moi"] or "~", r["chu_de"], r["nam"]))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with (OUT_DIR / "catalog.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

    by_province = collections.Counter(r["tinh_moi"] or "(chưa xác định)" for r in rows)
    by_topic = collections.Counter(r["chu_de"] for r in rows)
    lines = [
        "# Danh mục văn bản lâm nghiệp cấp địa phương", "",
        f"Lập ngày {date.today().isoformat()} từ sitemap công khai của vbpl.vn ({len(urls)} văn bản địa phương, "
        f"{len(rows)} liên quan lâm nghiệp).", "",
        "Sitemap chỉ liệt kê một phần kho của vbpl.vn nên danh mục này chưa đầy đủ. Chưa có toàn văn, "
        "chưa kiểm tra hiệu lực. Chưa nạp gì vào kho RAG.", "",
        "## Theo tỉnh, thành (địa giới mới)", "", "| Tỉnh, thành | Số văn bản |", "|---|---|",
        *[f"| {k} | {v} |" for k, v in by_province.most_common()], "",
        "Chưa thấy văn bản nào: " + ", ".join(sorted(set(PROVINCES.values()) - set(by_province))) + ".", "",
        "## Theo chủ đề", "", "| Chủ đề | Số văn bản |", "|---|---|",
        *[f"| {k} | {v} |" for k, v in by_topic.most_common()], "",
        "## Ban hành từ 2025", "", "| Tỉnh, thành | Số hiệu | Chủ đề | Trích yếu |", "|---|---|---|---|",
        *[f"| {r['tinh_moi']} | [{r['so_hieu']}]({r['url']}) | {r['chu_de']} | {r['trich_yeu_tu_slug'][:160]} |"
          for r in rows if r["nam"] >= "2025"],
    ]
    (OUT_DIR / "README.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Ghi {OUT_DIR}", flush=True)


if __name__ == "__main__":
    main()
