#!/usr/bin/env python3
import re
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CLEAN_ORIG_TXT = BASE_DIR / "data" / "raw_crawled" / "luat" / "luat_16_2017_qh14_clean.txt"
MD_2026_PATH = BASE_DIR / "scripts" / "luatlamnghiep_2026.md"
TARGET_JSON_PATH = BASE_DIR / "scripts" / "luatlamnghiep_2026.json"

def parse_original_2017():
    """Bóc tách 108 Điều từ bản gốc 16/2017/QH14"""
    content = CLEAN_ORIG_TXT.read_text(encoding="utf-8")
    lines = content.splitlines()
    
    articles = {}
    current_dieu = None
    current_lines = []
    
    dieu_pattern = re.compile(r"^(Điều\s+\d+)[\.:]\s*(.*?)$")
    
    for line in lines:
        m = dieu_pattern.match(line.strip())
        if m:
            if current_dieu:
                articles[current_dieu] = "\n".join(current_lines).strip()
            current_dieu = m.group(1).strip()
            current_lines = [line.strip()]
        elif current_dieu:
            if line.strip().startswith("Chương ") or line.strip().startswith("Mục "):
                continue
            current_lines.append(line)
            
    if current_dieu:
        articles[current_dieu] = "\n".join(current_lines).strip()
        
    return articles

def parse_md_2026():
    """Bóc tách các Điều và Footnotes từ bản 2026.md"""
    content = MD_2026_PATH.read_text(encoding="utf-8")
    lines = content.splitlines()
    
    # 1. Trích xuất tất cả footnote
    # Ví dụ: 22 Điều này được sửa đổi...
    footnote_map = {}
    fn_pattern = re.compile(r"^(\d{1,2})\s+([A-ZÀ-Ỹa-zà-ỹ].*?sửa đổi, bổ sung|.*?\bthay thế\b|.*?\bbãi bỏ\b|.*?\bbỏ theo quy định\b.*)")
    for line in lines:
        fn_match = fn_pattern.match(line.strip())
        if fn_match:
            num = fn_match.group(1)
            desc = fn_match.group(2).strip()
            footnote_map[num] = desc
            
    print(f"📌 Đã tìm thấy {len(footnote_map)} chú thích sửa đổi (footnotes) trong văn bản 2026.")
    return footnote_map

if __name__ == "__main__":
    orig_articles = parse_original_2017()
    print(f"📌 Bản gốc 2017 có {len(orig_articles)} điều luật.")
    fn_map = parse_md_2026()
    for k in sorted(fn_map.keys(), key=lambda x: int(x)):
        print(f"  Footnote {k}: {fn_map[k][:100]}...")
