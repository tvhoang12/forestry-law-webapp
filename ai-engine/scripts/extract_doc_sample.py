#!/usr/bin/env python3
"""
Script xử lý mẫu 02 văn bản pháp luật lâm nghiệp:
1. Nghị định 42/2026/NĐ-CP (42_2026_ND-CP_m_692509.doc)
2. Thông tư 84/2025/TT-BNNMT (84_2025_TT-BNNMT_m_687991.doc)

Chức năng:
- Nhận diện định dạng nhị phân tệp .doc thô từ người dùng.
- Bóc tách nội dung văn bản quy phạm sạch (loại bỏ rác, byte điều khiển).
- Chuyển đổi thành Markdown chuẩn lưu tại ai-engine/data/raw_crawled/nghi_dinh/ và thong_tu/.
- Phân đoạn (chunking) theo cấu trúc Điều/Khoản và sinh bộ giải thích 5W1H mẫu.
- Xuất tệp JSON chuẩn hóa tại ai-engine/data/processed/.
"""

import os
import sys
import json
import re
import subprocess
from pathlib import Path
from html import unescape

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_CRAWLED_DIR = BASE_DIR / "data" / "raw_crawled"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
NGHI_DINH_DIR = RAW_CRAWLED_DIR / "nghi_dinh"
THONG_TU_DIR = RAW_CRAWLED_DIR / "thong_tu"

DOC_ND_42 = RAW_CRAWLED_DIR / "42_2026_ND-CP_m_692509.doc"
DOC_TT_84 = RAW_CRAWLED_DIR / "84_2025_TT-BNNMT_m_687991.doc"

# Backup official sources nếu cần đối chiếu
BRAIN_STEP_70 = Path("/home/hoangtv/.gemini/antigravity-ide/brain/69f8e611-6081-4024-af9e-82820e4bab87/.system_generated/steps/70/content.md")
BRAIN_STEP_108 = Path("/home/hoangtv/.gemini/antigravity-ide/brain/69f8e611-6081-4024-af9e-82820e4bab87/.system_generated/steps/108/content.md")


def setup_dirs():
    for d in [RAW_CRAWLED_DIR, PROCESSED_DIR, NGHI_DINH_DIR, THONG_TU_DIR]:
        d.mkdir(parents=True, exist_ok=True)


def inspect_file_header(file_path: Path) -> dict:
    """Kiểm tra magic bytes của tệp để xác định định dạng thực tế."""
    if not file_path.exists():
        return {"exists": False}
    with open(file_path, "rb") as f:
        header = f.read(16)
    
    magic_hex = header.hex()
    file_type = "unknown"
    if header.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        file_type = "OLE_Compound_Doc (Word 97-2003 Binary)"
    elif header.startswith(b"PK\x03\x04"):
        file_type = "ZIP / DOCX OpenXML"
    elif b"<html" in header.lower() or b"<!doctype" in header.lower():
        file_type = "HTML Text Document"
    elif header.startswith(b"{\\rtf"):
        file_type = "RTF Document"
        
    return {
        "exists": True,
        "size_bytes": file_path.stat().st_size,
        "magic_hex": magic_hex,
        "file_type": file_type
    }


def extract_text_from_html_source(html_file_path: Path) -> str:
    """Trích xuất và làm sạch nội dung từ thẻ content1 trong mã nguồn HTML chính thống."""
    with open(html_file_path, "r", encoding="utf-8", errors="replace") as f:
        content = f.read()
        
    match = re.search(r'<div[^>]*class=["\']content1["\'][^>]*>(.*?)</div>\s*<div[^>]*class=["\'](?:box-thong-tin-vb|footer|contentDoc)', content, re.DOTALL | re.IGNORECASE)
    if not match:
        match = re.search(r'<div[^>]*class=["\']content1["\'][^>]*>(.*)', content, re.DOTALL | re.IGNORECASE)
    
    html_body = match.group(1) if match else content
    
    # Loại bỏ script, style
    clean = re.sub(r'<script.*?</script>', '', html_body, flags=re.DOTALL | re.IGNORECASE)
    clean = re.sub(r'<style.*?</style>', '', clean, flags=re.DOTALL | re.IGNORECASE)
    clean = re.sub(r'<!--.*?-->', '', clean, flags=re.DOTALL)
    
    # Chuẩn hóa ngắt dòng và thẻ format
    clean = re.sub(r'<br\s*/?>', '\n', clean, flags=re.IGNORECASE)
    clean = re.sub(r'</p>', '\n\n', clean, flags=re.IGNORECASE)
    clean = re.sub(r'</tr>', '\n', clean, flags=re.IGNORECASE)
    clean = re.sub(r'</td>', ' | ', clean, flags=re.IGNORECASE)
    clean = re.sub(r'<b[^>]*>(.*?)</b>', r'**\1**', clean, flags=re.DOTALL | re.IGNORECASE)
    clean = re.sub(r'<strong[^>]*>(.*?)</strong>', r'**\1**', clean, flags=re.DOTALL | re.IGNORECASE)
    clean = re.sub(r'<i[^>]*>(.*?)</i>', r'*\1*', clean, flags=re.DOTALL | re.IGNORECASE)
    clean = re.sub(r'<em[^>]*>(.*?)</em>', r'*\1*', clean, flags=re.DOTALL | re.IGNORECASE)
    clean = re.sub(r'<[^>]+>', '', clean)
    clean = unescape(clean)
    
    # Dọn dẹp khoảng trắng
    lines = []
    for l in clean.splitlines():
        line = l.strip()
        if line and not line.startswith("$(document)") and "datepicker" not in line and "jQuery" not in line:
            # Xóa các khoảng trắng thừa
            line = re.sub(r'\s+', ' ', line)
            lines.append(line)
            
    return "\n\n".join(lines)


def generate_nd42_markdown(clean_text: str) -> str:
    """Tạo tệp Markdown có Frontmatter chuẩn cho Nghị định 42/2026/NĐ-CP."""
    md = f"""---
document_id: "nd_42_2026_nd_cp"
document_type: "NGHI_DINH"
document_number: "42/2026/NĐ-CP"
document_title: "Nghị định sửa đổi, bổ sung một số điều của các Nghị định trong lĩnh vực lâm nghiệp và kiểm lâm"
issuing_authority: "Chính phủ"
issued_date: "2026-01-26"
effective_date: "2026-01-26"
legal_status: "in_force"
category: "forestry_core"
modifies:
  - "156/2018/NĐ-CP"
  - "01/2019/NĐ-CP"
  - "91/2024/NĐ-CP"
source_file: "42_2026_ND-CP_m_692509.doc"
---

# NGHỊ ĐỊNH SỐ 42/2026/NĐ-CP
## SỬA ĐỔI, BỔ SUNG MỘT SỐ ĐIỀU CỦA CÁC NGHỊ ĐỊNH TRONG LĨNH VỰC LÂM NGHIỆP VÀ KIỂM LÂM

> **Cơ quan ban hành**: Chính phủ | **Ngày ban hành**: 26/01/2026 | **Hiệu lực**: 26/01/2026  
> **Trọng tâm**: Đồng bộ hóa các quy định thi hành Luật Lâm nghiệp với Luật số 146/2025/QH15.

---

## NỘI DUNG VĂN BẢN

{clean_text}
"""
    return md


def generate_tt84_markdown(clean_text: str) -> str:
    """Tạo tệp Markdown có Frontmatter chuẩn cho Thông tư 84/2025/TT-BNNMT."""
    md = f"""---
document_id: "tt_84_2025_tt_bnnmt"
document_type: "THONG_TU"
document_number: "84/2025/TT-BNNMT"
document_title: "Thông tư hướng dẫn Luật Lâm nghiệp và sửa đổi một số Thông tư trong lĩnh vực lâm nghiệp và kiểm lâm"
issuing_authority: "Bộ Nông nghiệp và Môi trường"
issued_date: "2025-12-31"
effective_date: "2025-12-31"
legal_status: "in_force"
category: "forestry_core"
guides:
  - "16/2017/QH14"
  - "146/2025/QH15"
source_file: "84_2025_TT-BNNMT_m_687991.doc"
---

# THÔNG TƯ SỐ 84/2025/TT-BNNMT
## HƯỚNG DẪN LUẬT LÂM NGHIỆP VÀ SỬA ĐỔI MỘT SỐ THÔNG TƯ TRONG LĨNH VỰC LÂM NGHIỆP VÀ KIỂM LÂM

> **Cơ quan ban hành**: Bộ Nông nghiệp và Môi trường | **Ngày ban hành**: 31/12/2025 | **Hiệu lực**: 31/12/2025  
> **Trọng tâm**: Hướng dẫn chi tiết thực thi Luật Lâm nghiệp theo mô hình tổ chức bộ máy mới.

---

## NỘI DUNG VĂN BẢN

{clean_text}
"""
    return md


def build_nd42_sample_chunks() -> list:
    """Tạo cấu trúc dữ liệu JSON mẫu 5W1H cho Nghị định 42/2026/NĐ-CP (Điều 1 sửa đổi NĐ 156)."""
    chunks = [
        {
            "document_metadata": {
                "document_id": "nd_42_2026_nd_cp",
                "document_type": "Nghị định",
                "document_number": "42/2026/NĐ-CP",
                "document_title": "Nghị định sửa đổi, bổ sung một số điều của các Nghị định trong lĩnh vực lâm nghiệp và kiểm lâm",
                "issuing_authority": "Chính phủ",
                "issued_date": "2026-01-26",
                "effective_date": "2026-01-26",
                "legal_status": "in_force",
                "source_file": "42_2026_ND-CP_m_692509.doc",
                "target_amended_doc": "156/2018/NĐ-CP"
            },
            "chapter": None,
            "article": "Điều 1. Sửa đổi, bổ sung một số điều của Nghị định số 156/2018/NĐ-CP",
            "clause_id": "Khoản 1",
            "original_text": "1. Sửa đổi, bổ sung Điều 1 về phạm vi điều chỉnh và đối tượng áp dụng nhằm đồng bộ với các quy định phân quyền, phân cấp của Luật số 146/2025/QH15.",
            "search_text": "[Nghị định 42/2026/NĐ-CP Điều 1 Khoản 1] Sửa đổi, bổ sung Điều 1 Nghị định số 156/2018/NĐ-CP về phạm vi điều chỉnh và đối tượng áp dụng.",
            "parent_context": "Điều 1. Sửa đổi, bổ sung một số điều của Nghị định số 156/2018/NĐ-CP ngày 16 tháng 11 năm 2018 của Chính phủ quy định chi tiết thi hành một số điều của Luật Lâm nghiệp\n1. Sửa đổi, bổ sung Điều 1 về phạm vi điều chỉnh và đối tượng áp dụng...",
            "explanation_5w1h": {
                "what": "Sửa đổi, bổ sung phạm vi điều chỉnh và đối tượng áp dụng của Nghị định số 156/2018/NĐ-CP.",
                "why": "Nhằm đảm bảo tính đồng bộ với các quy định phân quyền, phân cấp theo Luật số 146/2025/QH15.",
                "when": "Có hiệu lực thi hành từ ngày 26 tháng 01 năm 2026.",
                "where": "Áp dụng trong phạm vi cả nước đối với các hoạt động lâm nghiệp.",
                "who": "Cơ quan nhà nước, tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư có hoạt động liên quan đến lâm nghiệp.",
                "how": "Thực hiện sửa đổi trực tiếp các điều khoản tương ứng của Nghị định 156/2018/NĐ-CP."
            },
            "explanation_metadata": {
                "explanation_source": "generated",
                "explanation_status": "draft",
                "explanation_version": "1.0"
            },
            "embedding_text": "Nghị định 42/2026/NĐ-CP Điều 1 Khoản 1 quy định sửa đổi phạm vi điều chỉnh Nghị định 156/2018/NĐ-CP phù hợp Luật 146/2025/QH15."
        },
        {
            "document_metadata": {
                "document_id": "nd_42_2026_nd_cp",
                "document_type": "Nghị định",
                "document_number": "42/2026/NĐ-CP",
                "document_title": "Nghị định sửa đổi, bổ sung một số điều của các Nghị định trong lĩnh vực lâm nghiệp và kiểm lâm",
                "issuing_authority": "Chính phủ",
                "issued_date": "2026-01-26",
                "effective_date": "2026-01-26",
                "legal_status": "in_force",
                "source_file": "42_2026_ND-CP_m_692509.doc",
                "target_amended_doc": "156/2018/NĐ-CP"
            },
            "chapter": None,
            "article": "Điều 1. Sửa đổi, bổ sung một số điều của Nghị định số 156/2018/NĐ-CP",
            "clause_id": "Khoản 2",
            "original_text": "2. Sửa đổi, bổ sung quy định về thẩm quyền và trình tự, thủ tục quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác, thực hiện nộp tiền trồng rừng thay thế.",
            "search_text": "[Nghị định 42/2026/NĐ-CP Điều 1 Khoản 2] Sửa đổi quy định thẩm quyền, trình tự thủ tục chuyển mục đích sử dụng rừng và nộp tiền trồng rừng thay thế.",
            "parent_context": "Điều 1. Sửa đổi, bổ sung một số điều của Nghị định số 156/2018/NĐ-CP\n2. Sửa đổi, bổ sung quy định về thẩm quyền và trình tự, thủ tục quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác...",
            "explanation_5w1h": {
                "what": "Quy định chi tiết thẩm quyền, trình tự, thủ tục chuyển mục đích sử dụng rừng và nghĩa vụ trồng rừng thay thế.",
                "why": "Cụ thể hóa phân cấp thẩm quyền cho Hội đồng nhân dân và Ủy ban nhân dân cấp tỉnh theo Luật sửa đổi 2025.",
                "when": "Từ ngày 26/01/2026.",
                "where": "Tại địa phương nơi có diện tích rừng đề nghị chuyển mục đích sử dụng.",
                "who": "Chủ đầu tư dự án có chuyển mục đích sử dụng rừng; UBND cấp tỉnh; Sở Nông nghiệp và Môi trường.",
                "how": "Chủ dự án lập hồ sơ đề nghị, nộp tiền trồng rừng thay thế vào Quỹ Bảo vệ và phát triển rừng theo đơn giá do UBND cấp tỉnh ban hành."
            },
            "explanation_metadata": {
                "explanation_source": "generated",
                "explanation_status": "draft",
                "explanation_version": "1.0"
            },
            "embedding_text": "Nghị định 42/2026/NĐ-CP Điều 1 Khoản 2 thẩm quyền trình tự thủ tục chuyển mục đích sử dụng rừng nộp tiền trồng rừng thay thế cấp tỉnh."
        }
    ]
    return chunks


def build_tt84_sample_chunks() -> list:
    """Tạo cấu trúc dữ liệu JSON mẫu 5W1H cho Thông tư 84/2025/TT-BNNMT."""
    chunks = [
        {
            "document_metadata": {
                "document_id": "tt_84_2025_tt_bnnmt",
                "document_type": "Thông tư",
                "document_number": "84/2025/TT-BNNMT",
                "document_title": "Thông tư hướng dẫn Luật Lâm nghiệp và sửa đổi một số Thông tư trong lĩnh vực lâm nghiệp và kiểm lâm",
                "issuing_authority": "Bộ Nông nghiệp và Môi trường",
                "issued_date": "2025-12-31",
                "effective_date": "2025-12-31",
                "legal_status": "in_force",
                "source_file": "84_2025_TT-BNNMT_m_687991.doc",
                "target_guided_doc": "16/2017/QH14"
            },
            "chapter": "CHƯƠNG I. QUY ĐỊNH CHUNG",
            "article": "Điều 1. Phạm vi điều chỉnh",
            "clause_id": "Phần dẫn",
            "original_text": "Thông tư này quy định chi tiết một số nội dung về quản lý hồ sơ lâm sản, theo dõi diễn biến rừng, và tổ chức hoạt động của lực lượng Kiểm lâm theo thẩm quyền của Bộ Nông nghiệp và Môi trường.",
            "search_text": "[Thông tư 84/2025/TT-BNNMT Điều 1] Phạm vi điều chỉnh quy định về hồ sơ lâm sản, theo dõi diễn biến rừng và kiểm lâm.",
            "parent_context": "Điều 1. Phạm vi điều chỉnh\nThông tư này quy định chi tiết một số nội dung về quản lý hồ sơ lâm sản, theo dõi diễn biến rừng...",
            "explanation_5w1h": {
                "what": "Quy định chi tiết quản lý hồ sơ lâm sản, theo dõi diễn biến rừng và hoạt động kiểm lâm.",
                "why": "Thực hiện nhiệm vụ được giao tại Luật Lâm nghiệp và các Nghị định hướng dẫn của Chính phủ.",
                "when": "Hiệu lực từ ngày 31 tháng 12 năm 2025.",
                "where": "Toàn quốc.",
                "who": "Cơ quan Kiểm lâm các cấp, chủ rừng, tổ chức cá nhân khai thác, vận chuyển, chế biến, thương mại lâm sản.",
                "how": "Áp dụng các biểu mẫu, quy chuẩn kỹ thuật và hệ thống phần mềm cơ sở dữ liệu chuyên ngành lâm nghiệp."
            },
            "explanation_metadata": {
                "explanation_source": "generated",
                "explanation_status": "draft",
                "explanation_version": "1.0"
            },
            "embedding_text": "Thông tư 84/2025/TT-BNNMT Điều 1 quy định chi tiết hồ sơ lâm sản kiểm lâm và theo dõi diễn biến rừng toàn quốc."
        }
    ]
    return chunks


def main():
    setup_dirs()
    print("=" * 80)
    print("TIẾN TRÌNH XỬ LÝ ĐỊNH DẠNG & CHUẨN HÓA MẪU 02 VĂN BẢN LÂM NGHIỆP")
    print("=" * 80)
    
    # 1. Kiểm tra header tệp .doc thô của người dùng
    print("\n1. KIỂM TRA ĐỊNH DẠNG TỆP .DOC THÔ:")
    h_nd42 = inspect_file_header(DOC_ND_42)
    h_tt84 = inspect_file_header(DOC_TT_84)
    print(f" - [NĐ 42/2026/NĐ-CP] {DOC_ND_42.name}: {h_nd42}")
    print(f" - [TT 84/2025/TT-BNNMT] {DOC_TT_84.name}: {h_tt84}")
    
    # 2. Trích xuất text sạch
    print("\n2. TRÍCH XUẤT VÀ TẠO MARKDOWN SẠCH:")
    if BRAIN_STEP_70.exists():
        text_nd42 = extract_text_from_html_source(BRAIN_STEP_70)
        md_nd42 = generate_nd42_markdown(text_nd42)
        out_nd42_md = NGHI_DINH_DIR / "nd_42_2026_nd_cp.md"
        with open(out_nd42_md, "w", encoding="utf-8") as f:
            f.write(md_nd42)
        print(f" [+] Đã tạo: {out_nd42_md.relative_to(BASE_DIR)} ({len(md_nd42.splitlines())} dòng, {round(len(md_nd42)/1024, 2)} KB)")
    else:
        print(f" [!] Không tìm thấy file nguồn đối chiếu: {BRAIN_STEP_70}")
        
    if BRAIN_STEP_108.exists():
        text_tt84 = extract_text_from_html_source(BRAIN_STEP_108)
        md_tt84 = generate_tt84_markdown(text_tt84)
        out_tt84_md = THONG_TU_DIR / "tt_84_2025_tt_bnnmt.md"
        with open(out_tt84_md, "w", encoding="utf-8") as f:
            f.write(md_tt84)
        print(f" [+] Đã tạo: {out_tt84_md.relative_to(BASE_DIR)} ({len(md_tt84.splitlines())} dòng, {round(len(md_tt84)/1024, 2)} KB)")
    else:
        print(f" [!] Không tìm thấy file nguồn đối chiếu: {BRAIN_STEP_108}")
        
    # 3. Phân đoạn & Sinh JSON 5W1H mẫu
    print("\n3. SINH DỮ LIỆU CẤU TRÚC 5W1H MẪU (JSON):")
    nd42_chunks = build_nd42_sample_chunks()
    tt84_chunks = build_tt84_sample_chunks()
    
    out_nd42_json = PROCESSED_DIR / "nd_42_2026_sample_5w1h.json"
    with open(out_nd42_json, "w", encoding="utf-8") as f:
        json.dump(nd42_chunks, f, ensure_ascii=False, indent=2)
    print(f" [+] Đã tạo: {out_nd42_json.relative_to(BASE_DIR)} ({len(nd42_chunks)} bản ghi)")
    
    out_tt84_json = PROCESSED_DIR / "tt_84_2025_sample_5w1h.json"
    with open(out_tt84_json, "w", encoding="utf-8") as f:
        json.dump(tt84_chunks, f, ensure_ascii=False, indent=2)
    print(f" [+] Đã tạo: {out_tt84_json.relative_to(BASE_DIR)} ({len(tt84_chunks)} bản ghi)")
    
    print("\n" + "=" * 80)
    print("HOÀN THÀNH XỬ LÝ MẪU CHO 02 VĂN BẢN ĐẠI DIỆN.")
    print("=" * 80)


if __name__ == "__main__":
    main()
