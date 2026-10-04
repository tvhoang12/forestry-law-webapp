#!/usr/bin/env python3
"""
Script chuẩn hóa, làm sạch và làm giàu dữ liệu Luật Lâm nghiệp 2026
vào tệp: ai-engine/scripts/luatlamnghiep_2026.json

Dựa trên:
- Văn bản gốc: ai-engine/data/raw_crawled/16_2017_QH14_m_367277.doc
- Văn bản hợp nhất 2026: ai-engine/scripts/luatlamnghiep_2026.md (68/VBHN-VPQH)
- Các luật sửa đổi: Luật Giá 16/2023/QH15, Luật Đất đai 31/2024/QH15, Luật 146/2025/QH15.

Bổ sung trường WHEN:
- Trả lời rõ ràng câu hỏi 'áp dụng từ khi nào đến khi nào' (đến khi nào là optional).
- Phân định rõ các mốc hiệu lực:
  + Từ 01/01/2019: Luật Lâm nghiệp số 16/2017/QH14 gốc.
  + Từ 01/07/2024: Luật Giá số 16/2023/QH15 (sửa Điều 90).
  + Từ 01/08/2024: Luật Đất đai số 31/2024/QH15 (sửa Điều 14, 16...).
  + Từ 01/01/2026: Luật số 146/2025/QH15 (bổ sung Điều 9a, 26a, sửa đổi 32 điều...).
  + Bãi bỏ: Áp dụng đến hết ngày 31/12/2025; hết hiệu lực từ ngày 01/01/2026 (Điều 10-13).
- Tích hợp thời hạn, kỳ hạn cụ thể nếu điều khoản có quy định.
- Đồng bộ cập nhật trường embedding_text phục vụ Vector Search.
"""

import os
import re
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = BASE_DIR / "scripts"
RAW_DIR = BASE_DIR / "data" / "raw_crawled"
DOC_ORIG_PATH = RAW_DIR / "16_2017_QH14_m_367277.doc"
CLEAN_ORIG_TXT = RAW_DIR / "luat" / "luat_16_2017_qh14_clean.txt"
MD_2026_PATH = SCRIPTS_DIR / "luatlamnghiep_2026.md"
TARGET_JSON_PATH = SCRIPTS_DIR / "luatlamnghiep_2026.json"

DOCUMENT_METADATA = {
    "document_id": "luat_16_2017_qh14",
    "document_type": "Luật",
    "document_number": "16/2017/QH14",
    "document_title": "Luật Lâm nghiệp 2017 (sửa đổi, bổ sung bởi Luật số 16/2023/QH15, Luật số 31/2024/QH15 và Luật số 146/2025/QH15)",
    "issuing_authority": "Quốc hội",
    "issued_date": "2017-11-15",
    "effective_date": "2026-01-01",
    "legal_status": "in_force",
    "source_file": "16_2017_QH14_m_367277.doc",
    "target_amended_doc": None
}

EXPLANATION_METADATA = {
    "explanation_source": "generated",
    "explanation_status": "draft",
    "explanation_version": "1.0"
}

# Các điều/khoản sửa đổi, bổ sung bởi Luật số 146/2025/QH15 (hiệu lực từ 01/01/2026)
DIEU_146 = {"9a", "26a", "21", "102"}
KHOAN_146 = {
    ("14", "Khoản 1"), ("14", "Khoản 5"),
    ("15", "Khoản 1"),
    ("18", "Khoản 2"), ("18", "Khoản 3"),
    ("25", "Khoản 1"), ("25", "Khoản 2"),
    ("27", "Khoản 2"), ("27", "Khoản 3"), ("27", "Khoản 4"),
    ("28", "Khoản 2"), ("28", "Khoản 3"), ("28", "Khoản 4"),
    ("30", "Khoản 2"), ("31", "Khoản 1"), ("32", "Khoản 2"),
    ("33", "Khoản 3"), ("33", "Khoản 4"),
    ("34", "Khoản 2"), ("34", "Khoản 3"),
    ("38", "Khoản 3"), ("41", "Khoản 4"), ("44", "Khoản 3"),
    ("49", "Khoản 2"), ("53", "Khoản 3"), ("56", "Khoản 3"),
    ("60", "Khoản 3"), ("63", "Khoản 3"), ("64", "Khoản 2"),
    ("65", "Khoản 2"), ("72", "Khoản 3"), ("74", "Khoản 6"),
    ("81", "Khoản 5"), ("83", "Khoản 3"), ("84", "Khoản 3"), ("84", "Khoản 4"),
    ("86", "Khoản 5"), ("91", "Khoản 3"), ("94", "Khoản 2"), ("94", "Khoản 3"),
    ("98", "Khoản 3"), ("100", "Khoản 2"), ("101", "Khoản 2"), ("101", "Khoản 3"),
    ("105", "Khoản 2"), ("105", "Khoản 3"), ("105", "Khoản 4")
}


def load_official_titles_from_doc() -> dict[str, str]:
    """Tải danh sách tiêu đề chuẩn 108 Điều từ tệp gốc 16/2017/QH14."""
    if not CLEAN_ORIG_TXT.exists():
        raise FileNotFoundError(f"Không tìm thấy {CLEAN_ORIG_TXT}")
    
    content = CLEAN_ORIG_TXT.read_text(encoding="utf-8")
    titles = {}
    for line in content.splitlines():
        m = re.match(r"^(Điều\s+\d+)[\.:]\s*(.*?)$", line.strip())
        if m:
            dieu_tag = m.group(1).strip()
            title_text = m.group(2).strip()
            titles[dieu_tag] = f"{dieu_tag}. {title_text}"
    return titles


def extract_when(article_title: str, clause_id: str, clean_t: str) -> str:
    """
    Xác định thời điểm và thời hạn áp dụng ('áp dụng từ khi nào đến khi nào')
    cho từng điều/khoản theo đúng lịch sử lập pháp và nội dung quy phạm.
    """
    # 1. Các điều khoản bãi bỏ (Điều 10, 11, 12, 13)
    if "(bãi bỏ)" in article_title.lower():
        return "Áp dụng đến hết ngày 31/12/2025; hết hiệu lực từ ngày 01/01/2026 (bị bãi bỏ theo khoản 19 Điều 8 Luật số 146/2025/QH15)."

    # 2. Điều khoản chuyển tiếp của các luật sửa đổi
    if "Luật số 146/2025/QH15" in article_title:
        clean_lower = clean_t.lower()
        if "trước ngày 30 tháng 6 năm 2026" in clean_lower:
            return "Áp dụng từ ngày 01/01/2026; thời hạn hoàn thành bàn giao hồ sơ: trước ngày 30/06/2026."
        elif "đến hết thời hạn được giao, cho thuê" in clean_lower:
            return "Áp dụng từ ngày 01/01/2026 đến hết thời hạn được giao rừng, cho thuê rừng theo quy định."
        elif "trước ngày 01 tháng 01 năm 2026" in clean_lower:
            return "Áp dụng từ ngày 01/01/2026 đối với các trường hợp phát sinh trước ngày 01/01/2026."
        return "Áp dụng từ ngày 01/01/2026 (theo hiệu lực thi hành của Luật số 146/2025/QH15)."

    if "Luật Đất đai số 31/2024/QH15" in article_title:
        return "Áp dụng từ ngày 01/08/2024 (theo hiệu lực thi hành của Luật Đất đai số 31/2024/QH15 và Luật số 43/2024/QH15)."

    if "Luật Giá số 16/2023/QH15" in article_title:
        return "Áp dụng từ ngày 01/07/2024 (theo hiệu lực thi hành của Luật Giá số 16/2023/QH15)."

    # 3. Phân định theo số Điều và số Khoản
    m_num = re.search(r"Điều\s+(\d+[a-z]?)", article_title, re.IGNORECASE)
    d_tag = m_num.group(1).lower() if m_num else ""
    
    base_eff = "01/01/2019"
    law_ref = "Luật Lâm nghiệp số 16/2017/QH14"

    if d_tag in DIEU_146 or (d_tag, clause_id) in KHOAN_146:
        base_eff = "01/01/2026"
        law_ref = "Luật số 146/2025/QH15"
    elif d_tag == "14" and clause_id == "Khoản 2":
        base_eff = "01/08/2024"
        law_ref = "Luật Đất đai số 31/2024/QH15"
    elif d_tag == "16" and clause_id in ["Khoản 1", "Khoản 2"] and "tổ chức tôn giáo" in clean_t:
        base_eff = "01/08/2024"
        law_ref = "Luật Đất đai số 31/2024/QH15"
    elif d_tag == "90" and ("bãi bỏ" in clean_t.lower() or "khung giá" in clean_t.lower()):
        base_eff = "01/07/2024"
        law_ref = "Luật Giá số 16/2023/QH15"

    # 4. Trích xuất thời hạn hoặc kỳ hạn nội dung nếu có trong điều khoản
    internal_time = []
    m_th = re.search(r"trong thời hạn\s+(\d+\s+(?:ngày|tháng|năm)[^,\.;]*)", clean_t, re.IGNORECASE)
    if m_th:
        internal_time.append("thời hạn thực hiện: trong " + m_th.group(1).strip())
        
    m_dk = re.search(r"(định kỳ\s+\d+\s+năm\s+một lần|hằng năm)", clean_t, re.IGNORECASE)
    if m_dk:
        internal_time.append("kỳ hạn thực hiện: " + m_dk.group(1).strip())
        
    m_end = re.search(r"(đến hết thời hạn được giao[^\,\;\.]*)", clean_t, re.IGNORECASE)
    if m_end:
        internal_time.append("thời hạn áp dụng: " + m_end.group(1).strip())

    if internal_time:
        details = "; ".join(internal_time)
        return f"Áp dụng từ ngày {base_eff} (theo {law_ref}); {details}."
    else:
        return f"Áp dụng từ ngày {base_eff} (theo hiệu lực thi hành của {law_ref})."


def extract_5w1h(article_title: str, clause_id: str, original_text: str) -> dict:
    """
    Trích xuất 5W1H strictly grounded từ câu chữ quy phạm.
    Tuyệt đối không suy diễn. Nếu không có thông tin rõ ràng thì trả về None (null).
    """
    clean_t = re.sub(r'^\d+\.\s*', '', original_text).strip()
    
    # 1. WHAT: Tóm tắt nội dung quy định
    if "bãi bỏ" in clean_t.lower() or "bãi bỏ" in article_title.lower():
        what = f"Quy định bãi bỏ: {clean_t}"
    elif "Giải thích từ ngữ" in article_title and clause_id != "Phần dẫn":
        def_term = clean_t.split(" là ", 1)[0].split(" bao gồm ", 1)[0].strip()
        what = f"Định nghĩa thuật ngữ '{def_term}' trong hoạt động lâm nghiệp."
    elif clean_t.lower().startswith("luật này quy định"):
        what = clean_t
    elif "nghiêm cấm" in article_title.lower() or clean_t.lower().startswith("chặt, phá") or "nghiêm cấm" in clean_t.lower():
        what = f"Quy định nghiêm cấm hành vi: {clean_t}"
    elif "nguyên tắc" in article_title.lower():
        what = f"Quy định nguyên tắc: {clean_t}"
    elif "quyền" in article_title.lower() and "nghĩa vụ" in article_title.lower():
        what = f"Quy định quyền và nghĩa vụ: {clean_t}"
    else:
        first_sent = clean_t.split(".")[0].strip()
        if len(first_sent) > 200:
            first_sent = first_sent[:197].rsplit(" ", 1)[0] + "..."
        what = f"Quy định về {first_sent.lower()}" if not first_sent.lower().startswith("quy định") else first_sent

    # 2. WHY: Chỉ khi có từ chỉ lý do/mục đích rõ ràng trong điều khoản
    why = None
    why_match = re.search(r'(?:nhằm|phục vụ cho mục đích|bảo đảm mục tiêu)\s+([^,\.;]+)', clean_t, re.IGNORECASE)
    if why_match:
        why = f"Nhằm {why_match.group(1).strip()}."
    elif "với mục tiêu" in clean_t.lower():
        m_goal = re.search(r'với mục tiêu\s+([^,\.;]+)', clean_t, re.IGNORECASE)
        if m_goal:
            why = f"Mục tiêu: {m_goal.group(1).strip()}."
    elif re.search(r'\bđể\s+(?:bảo vệ|phát triển|sử dụng|sản xuất|phòng cháy|khôi phục|ngăn chặn)[^,\.;]+', clean_t, re.IGNORECASE):
        m_de = re.search(r'(\bđể\s+(?:bảo vệ|phát triển|sử dụng|sản xuất|phòng cháy|khôi phục|ngăn chặn)[^,\.;]+)', clean_t, re.IGNORECASE)
        if m_de:
            why = f"Mục đích: {m_de.group(1).strip()}."

    # 3. WHEN: Áp dụng từ khi nào đến khi nào (kết hợp hiệu lực luật + thời hạn nội dung)
    when = extract_when(article_title, clause_id, clean_t)

    # 4. WHERE: Chỉ khi điều khoản nêu rõ phạm vi không gian, loại rừng hoặc địa bàn cụ thể
    # TUYỆT ĐỐI KHÔNG MẶC ĐỊNH LÀ "Toàn quốc"
    where = None
    loc_matches = []
    for r_type in ["rừng đặc dụng", "rừng phòng hộ", "rừng sản xuất", "rừng tự nhiên", "rừng trồng", "vùng đệm"]:
        if r_type in clean_t.lower() or r_type in article_title.lower():
            loc_matches.append(r_type)
    for adm in ["cấp tỉnh", "cấp huyện", "cấp xã", "thôn, bản", "khu dân cư"]:
        if adm in clean_t.lower():
            loc_matches.append(adm)
    if "trên phạm vi toàn quốc" in clean_t.lower() or "trong phạm vi cả nước" in clean_t.lower() or "cả nước" in clean_t.lower():
        loc_matches.append("phạm vi toàn quốc")
        
    if loc_matches:
        where = f"Áp dụng đối với {', '.join(dict.fromkeys(loc_matches))}."

    # 5. WHO: Chủ thể cụ thể có quyền, trách nhiệm, nghĩa vụ hoặc đối tượng áp dụng
    who = None
    who_patterns = [
        r'(Chính phủ)',
        r'(Bộ Nông nghiệp và Môi trường)',
        r'(Bộ Nông nghiệp và Phát triển nông thôn)',
        r'(Ủy ban nhân dân cấp tỉnh)',
        r'(Ủy ban nhân dân cấp huyện)',
        r'(Ủy ban nhân dân cấp xã)',
        r'(Chủ tịch Ủy ban nhân dân[^\,\;\.]*)',
        r'(Kiểm lâm)',
        r'(Ban quản lý rừng đặc dụng)',
        r'(Ban quản lý rừng phòng hộ)',
        r'(Chủ rừng)',
        r'(Cộng đồng dân cư)',
        r'(Hộ gia đình, cá nhân)',
        r'(Tổ chức kinh tế)',
        r'(Doanh nghiệp có vốn đầu tư nước ngoài)',
        r'(Lực lượng chuyên trách bảo vệ rừng)',
        r'(Tổ chức, cá nhân)'
    ]
    found_who = []
    for pat in who_patterns:
        m = re.search(pat, clean_t, re.IGNORECASE)
        if m:
            found_who.append(m.group(1).strip().capitalize())
            
    if found_who:
        unique_who = list(dict.fromkeys(found_who))
        who = ", ".join(unique_who[:4])

    # 6. HOW: Phương thức, trình tự, thủ tục hoặc công cụ thực hiện được quy định rõ
    how = None
    how_match = re.search(
        r'(thông qua [^,\.;]+|theo quy định của pháp luật[^,\.;]*|bằng quyết định[^,\.;]*|trả tiền[^,\.;]*một lần hoặc hằng năm|lập phương án[^,\.;]+|theo trình tự[^,\.;]+)',
        clean_t,
        re.IGNORECASE
    )
    if how_match:
        how = f"Phương thức: {how_match.group(1).strip()}."
    elif "hợp đồng" in clean_t.lower():
        how = "Thực hiện thông qua hợp đồng theo quy định của pháp luật."

    return {
        "what": what,
        "why": why,
        "when": when,
        "where": where,
        "who": who,
        "how": how
    }


def build_embedding_text(article: str, clause_id: str, what: str, exp_5w1h: dict) -> str:
    """Tạo văn bản nhúng ngữ nghĩa ngắn gọn, mật độ thông tin cao cho Vector Search."""
    parts = [f"{article} - {clause_id}: {what}"]
    if exp_5w1h.get("where"):
        parts.append(exp_5w1h["where"])
    if exp_5w1h.get("who"):
        parts.append(f"Chủ thể: {exp_5w1h['who']}.")
    if exp_5w1h.get("when"):
        parts.append(exp_5w1h["when"])
    if exp_5w1h.get("how"):
        parts.append(exp_5w1h["how"])
    return " ".join(parts)


def parse_and_enrich():
    print("⏳ Bước 1: Tải tiêu đề gốc chuẩn 108 Điều từ tệp gốc 16/2017/QH14...")
    orig_titles = load_official_titles_from_doc()
    print(f"✅ Đã tải {len(orig_titles)} tiêu đề Điều chuẩn.")

    print(f"⏳ Bước 2: Đọc và làm sạch văn bản hợp nhất 2026 từ: {MD_2026_PATH}...")
    raw_md = MD_2026_PATH.read_text(encoding="utf-8")
    
    # Chỉ lấy phần nội dung từ Chương I trở đi
    if "# CHƯƠNG I" in raw_md:
        body = raw_md[raw_md.index("# CHƯƠNG I"):]
    else:
        body = raw_md

    # Làm sạch các đoạn rác cụ thể
    body = re.sub(r"\n35/2018/QH14 và Luật số 64/2020/QH14;.*?\.\”\.", "", body, flags=re.DOTALL)
    body = re.sub(r"VĂN PHÒNG QUỐC HỘI\s+Số:\s*68/VBHN-VPQH\s+XÁC THỰC VĂN BẢN HỢP NHẤT\s+Hà Nội, ngày 24 tháng 3 năm 2026\s+CHỦ NHIỆM\s+Lê Quang Mạnh", "", body)

    # Loại bỏ các dòng chú thích chân trang / giải thích sửa đổi bổ sung
    cleaned_lines = []
    for line in body.splitlines():
        l = line.strip()
        if re.match(r"^\d{1,2}\s+(?:Điều|Khoản|Chương|Từ|Cụm|Điểm|Mục|Luật)\b", l) or l.startswith("Khoản này được sửa đổi"):
            continue
        cleaned_lines.append(line)

    cleaned_text = "\n".join(cleaned_lines)

    # Tách các khối Điều
    art_blocks = re.split(r"\n(?=##\s*Điều\s+\d+[a-z]?[\.:])", cleaned_text)
    print(f"✅ Bóc tách được {len(art_blocks) - 1} khối Điều từ văn bản hợp nhất.")

    # Bản đồ Chương của từng Điều
    chapter_map = {
        1: "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG",
        10: "CHƯƠNG II. QUY HOẠCH LÂM NGHIỆP",
        14: "CHƯƠNG III. QUẢN LÝ RỪNG",
        37: "CHƯƠNG IV. BẢO VỆ RỪNG",
        44: "CHƯƠNG V. PHÁT TRIỂN RỪNG VÀ SỬ DỤNG RỪNG",
        66: "CHƯƠNG VI. CHẾ BIẾN VÀ THƯƠNG MẠI LÂM SẢN",
        73: "CHƯƠNG VII. QUYỀN VÀ NGHĨA VỤ CỦA CHỦ RỪNG",
        90: "CHƯƠNG VIII. ĐỊNH GIÁ RỪNG, ĐẦU TƯ VÀ TÀI CHÍNH TRONG LÂM NGHIỆP",
        96: "CHƯƠNG IX. KHOA HỌC VÀ CÔNG NGHỆ, HỢP TÁC QUỐC TẾ VỀ LÂM NGHIỆP",
        100: "CHƯƠNG X. QUẢN LÝ NHÀ NƯỚC VỀ LÂM NGHIỆP VÀ KIỂM LÂM",
        107: "CHƯƠNG XII. ĐIỀU KHOẢN THI HÀNH"
    }

    def get_chapter_for_dieu(num_str: str) -> str:
        try:
            val = int(re.search(r'\d+', num_str).group())
            curr = "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG"
            for k in sorted(chapter_map.keys()):
                if val >= k:
                    curr = chapter_map[k]
            return curr
        except Exception:
            return "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG"

    khoan_pattern = re.compile(r"^(\d+)\.\s+(.*)$")
    enriched_items = []

    # Bổ sung các Điều 10, 11, 12, 13 (Bị bãi bỏ bởi Luật 146/2025/QH15)
    repealed_articles = [
        ("Điều 10. Nguyên tắc, căn cứ lập quy hoạch lâm nghiệp (Bãi bỏ)",
         "Điều 10 của Luật Lâm nghiệp số 16/2017/QH14 đã được bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15. Quy hoạch lâm nghiệp được thực hiện thống nhất theo Điều 9a và pháp luật về quy hoạch."),
        ("Điều 11. Thời kỳ lập quy hoạch lâm nghiệp (Bãi bỏ)",
         "Điều 11 của Luật Lâm nghiệp số 16/2017/QH14 đã được bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15. Quy hoạch lâm nghiệp được thực hiện thống nhất theo Điều 9a và pháp luật về quy hoạch."),
        ("Điều 12. Nội dung quy hoạch lâm nghiệp (Bãi bỏ)",
         "Điều 12 của Luật Lâm nghiệp số 16/2017/QH14 đã được bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15. Quy hoạch lâm nghiệp được thực hiện thống nhất theo Điều 9a và pháp luật về quy hoạch."),
        ("Điều 13. Lập, lấy ý kiến, thẩm định, phê duyệt, điều chỉnh quy hoạch lâm nghiệp (Bãi bỏ)",
         "Điều 13 của Luật Lâm nghiệp số 16/2017/QH14 đã được bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15. Quy hoạch lâm nghiệp được thực hiện thống nhất theo Điều 9a và pháp luật về quy hoạch.")
    ]

    has_added_repealed = False

    for b in art_blocks[1:]:
        blines = [l.strip() for l in b.strip().splitlines() if l.strip()]
        if not blines:
            continue
            
        header_raw = blines[0].replace("##", "").strip()
        m_tag = re.match(r"^(Điều\s+\d+[a-z]?)", header_raw)
        dieu_tag = m_tag.group(1) if m_tag else header_raw.split(".")[0]
        
        # Nếu đã qua Điều 9a và chuẩn bị vào Điều 14, chèn các Điều 10-13 bãi bỏ
        if not has_added_repealed and "điều 14" in dieu_tag.lower():
            for rep_title, rep_desc in repealed_articles:
                exp_5w1h = {
                    "what": rep_desc,
                    "why": "Bãi bỏ nhằm thực hiện thống nhất theo quy định của Luật Quy hoạch.",
                    "when": "Áp dụng đến hết ngày 31/12/2025; hết hiệu lực từ ngày 01/01/2026 (bị bãi bỏ theo khoản 19 Điều 8 Luật số 146/2025/QH15).",
                    "where": "Áp dụng đối với quy hoạch lâm nghiệp trên phạm vi cả nước.",
                    "who": "Cơ quan nhà nước có thẩm quyền trong hoạt động lâm nghiệp.",
                    "how": "Bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15."
                }
                emb_text = build_embedding_text(rep_title, "Phần dẫn", rep_desc, exp_5w1h)
                enriched_items.append({
                    "document_metadata": DOCUMENT_METADATA,
                    "chapter": "CHƯƠNG II. QUY HOẠCH LÂM NGHIỆP (ĐÃ BÃI BỎ)",
                    "article": rep_title,
                    "clause_id": "Phần dẫn",
                    "original_text": rep_desc,
                    "search_text": f"[{rep_title}] {rep_desc}",
                    "parent_context": f"{rep_title}\n{rep_desc}",
                    "explanation_5w1h": exp_5w1h,
                    "explanation_metadata": EXPLANATION_METADATA,
                    "embedding_text": emb_text
                })
            has_added_repealed = True

        # Xác định tiêu đề đầy đủ chính thức
        ch = get_chapter_for_dieu(dieu_tag)
        if dieu_tag.lower() == "điều 9a":
            full_title = "Điều 9a. Quy hoạch lâm nghiệp"
            ch = "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG"
        elif dieu_tag.lower() == "điều 26a":
            full_title = "Điều 26a. Thanh lý rừng trồng"
            ch = "CHƯƠNG III. QUẢN LÝ RỪNG"
        elif "chuyển tiếp" in header_raw.lower() and dieu_tag.lower() in ["điều 17", "điều 75", "điều 253"]:
            ch = "CHƯƠNG XII. ĐIỀU KHOẢN CHUYỂN TIẾP (CÁC LUẬT SỬA ĐỔI, BỔ SUNG)"
            if dieu_tag.lower() == "điều 75":
                full_title = "Điều 75 (Luật Giá số 16/2023/QH15). Quy định chuyển tiếp"
            elif dieu_tag.lower() == "điều 253":
                full_title = "Điều 253 (Luật Đất đai số 31/2024/QH15). Quy định chuyển tiếp về quy hoạch, kế hoạch sử dụng đất khi Luật này có hiệu lực thi hành"
            elif dieu_tag.lower() == "điều 17":
                full_title = "Điều 17 (Luật số 146/2025/QH15). Điều khoản chuyển tiếp"
        else:
            full_title = orig_titles.get(dieu_tag, header_raw)
            full_title = re.sub(r"\d{1,2}$", "", full_title).strip()

        body_lines = blines[1:]
        header_clean = re.sub(r"\d{1,2}$", "", header_raw).strip()
        if full_title.startswith(header_clean):
            rem = full_title[len(header_clean):].strip()
            if rem and body_lines and body_lines[0].startswith(rem):
                body_lines[0] = body_lines[0][len(rem):].strip()

        # Cắt bỏ các tiêu đề Chương, Mục vô tình lọt vào đuôi khối Điều
        cleaned_body_lines = []
        for l in body_lines:
            if l.startswith("# CHƯƠNG") or l.startswith("### Mục") or l.startswith("# "):
                break
            cleaned_body_lines.append(l)

        # Làm sạch nội dung dòng thân
        processed_body = []
        for l in cleaned_body_lines:
            l = re.sub(r"^(\d+)\.\d{1,2}\s+", r"\1. ", l)
            l = re.sub(r"([a-zà-ỹA-ZÀ-Ỹ])\d{1,2}\b", r"\1", l)
            l = re.sub(r",\s*\d{1,2}\s+", ", ", l)
            processed_body.append(l)

        # Xây dựng parent_context sạch
        parent_context = f"{full_title}\n" + "\n".join(processed_body)

        # Phân tách Khoản
        clauses = []
        curr_k_id = "Phần dẫn"
        curr_lines = []
        for bl in processed_body:
            km = khoan_pattern.match(bl)
            if km:
                if curr_lines:
                    clauses.append((curr_k_id, "\n".join(curr_lines).strip()))
                curr_k_id = f"Khoản {km.group(1)}"
                curr_lines = [bl]
            else:
                curr_lines.append(bl)
        if curr_lines:
            clauses.append((curr_k_id, "\n".join(curr_lines).strip()))

        # Trường hợp điều không đánh số khoản nhưng có nội dung
        if not clauses and processed_body:
            clauses = [("Phần dẫn", "\n".join(processed_body).strip())]

        for cid, c_text in clauses:
            orig_t = c_text.strip()
            search_t = f"[{full_title}] {cid}: {orig_t}" if cid != "Phần dẫn" else f"[{full_title}] {orig_t}"
            
            exp_5w1h = extract_5w1h(full_title, cid, orig_t)
            emb_text = build_embedding_text(full_title, cid, exp_5w1h["what"], exp_5w1h)

            enriched_items.append({
                "document_metadata": DOCUMENT_METADATA,
                "chapter": ch,
                "article": full_title,
                "clause_id": cid,
                "original_text": orig_t,
                "search_text": search_t,
                "parent_context": parent_context,
                "explanation_5w1h": exp_5w1h,
                "explanation_metadata": EXPLANATION_METADATA,
                "embedding_text": emb_text
            })

    print(f"✅ Đã hoàn thiện toàn bộ {len(enriched_items)} mục quy phạm.")

    print(f"⏳ Bước 4: Ghi trực tiếp vào tệp đích: {TARGET_JSON_PATH}...")
    with open(TARGET_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(enriched_items, f, ensure_ascii=False, indent=2)

    print(f"🎉 Hoàn tất thành công! Kích thước tệp: {TARGET_JSON_PATH.stat().st_size:,} bytes")

    # Kiểm tra tỷ lệ có dữ liệu trường WHEN
    when_filled = sum(1 for it in enriched_items if it["explanation_5w1h"]["when"] is not None)
    total = len(enriched_items)
    print("\n📊 BÁO CÁO KIỂM ĐỊNH TRƯỜNG WHEN:")
    print(f"  - Đã bổ sung trường WHEN: {when_filled}/{total} mục ({when_filled/total*100:.1f}%)")


if __name__ == "__main__":
    parse_and_enrich()
