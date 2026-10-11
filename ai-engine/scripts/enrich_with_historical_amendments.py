#!/usr/bin/env python3
"""
enrich_with_historical_amendments.py
Bổ sung tri thức lịch sử sửa đổi (Historical Amendments) và đối chiếu Luật Lâm nghiệp 2017 gốc 
với Văn bản hợp nhất 2026 vào ai-engine/scripts/luatlamnghiep_2026.json
"""

import json
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CLEAN_ORIG_TXT = BASE_DIR / "data" / "raw_crawled" / "luat" / "luat_16_2017_qh14_clean.txt"
JSON_PATH = BASE_DIR / "scripts" / "luatlamnghiep_2026.json"

def load_2017_clauses():
    """Bóc tách từng Điều và từng Khoản của Luật 16/2017/QH14 gốc"""
    content = CLEAN_ORIG_TXT.read_text(encoding="utf-8")
    lines = content.splitlines()
    
    dieu_pattern = re.compile(r"^(Điều\s+\d+)[\.:]\s*(.*?)$")
    khoan_pattern = re.compile(r"^(\d+)\.\s+(.*)$")
    
    articles = {}
    current_dieu = None
    current_lines = []
    
    for line in lines:
        m = dieu_pattern.match(line.strip())
        if m:
            if current_dieu:
                articles[current_dieu] = current_lines
            current_dieu = m.group(1).strip()
            current_lines = [line.strip()]
        elif current_dieu:
            if line.strip().startswith("Chương ") or line.strip().startswith("Mục "):
                continue
            current_lines.append(line.strip())
            
    if current_dieu:
        articles[current_dieu] = current_lines
        
    dieu_data = {}
    for d_num, d_lines in articles.items():
        title = d_lines[0] if d_lines else d_num
        clauses = {}
        curr_k = "Phần dẫn"
        curr_k_lines = []
        for l in d_lines[1:]:
            km = khoan_pattern.match(l)
            if km:
                if curr_k_lines:
                    clauses[curr_k] = "\n".join(curr_k_lines).strip()
                curr_k = f"Khoản {km.group(1)}"
                curr_k_lines = [l]
            else:
                curr_k_lines.append(l)
        if curr_k_lines:
            clauses[curr_k] = "\n".join(curr_k_lines).strip()
        if not clauses:
            clauses["Phần dẫn"] = "\n".join(d_lines[1:]).strip()
            
        dieu_data[d_num] = {
            "title": title,
            "full_text": "\n".join(d_lines),
            "clauses": clauses
        }
    return dieu_data

# Danh sách chi tiết các điểm sửa đổi theo Luật 146/2025/QH15, Luật Đất đai 31/2024, Luật Giá 16/2023
AMENDMENT_KNOWLEDGE = {
    "Điều 23": {
        "amended_by": "Khoản 7 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "PHAN_CAP_CHUYEN_GIAO_THAM_QUYEN",
        "summary": "Sửa đổi toàn diện Điều 23 về Thẩm quyền giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng, tạm sử dụng rừng. Phân cấp chuyển giao toàn bộ thẩm quyền giao rừng, cho thuê rừng đối với tổ chức, cá nhân, cộng đồng dân cư từ Ủy ban nhân dân cấp huyện sang Chủ tịch Ủy ban nhân dân cấp xã (trừ trường hợp thuộc thẩm quyền của Chủ tịch UBND cấp tỉnh); bổ sung thẩm quyền phê duyệt phương án tạm sử dụng rừng cho Chủ tịch UBND cấp tỉnh.",
        "clause_diff": {
            "Khoản 1": "Bản 2017: UBND cấp tỉnh giao, cho thuê, thu hồi rừng đối với tổ chức; cho DN FDI thuê đất trồng rừng. Bản 2026: Chủ tịch UBND cấp tỉnh quyết định chuyển mục đích sử dụng rừng đối với tổ chức, phê duyệt tạm sử dụng rừng, và giao/thuê/thu hồi rừng gắn với giao đất/thuê đất.",
            "Khoản 2": "Bản 2017: UBND cấp huyện có thẩm quyền giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng, thu hồi rừng đối với hộ gia đình, cá nhân; giao rừng, chuyển mục đích, thu hồi rừng đối với cộng đồng dân cư. Bản 2026: ĐÃ CHUYỂN GIAO THẨM QUYỀN - Chủ tịch UBND cấp xã quyết định giao rừng, cho thuê rừng, thu hồi rừng đối với tổ chức, cá nhân, cộng đồng dân cư (trừ trường hợp thuộc thẩm quyền Chủ tịch tỉnh); quyết định chuyển mục đích sử dụng rừng đối với cá nhân. UBND cấp huyện KHÔNG CÒN thẩm quyền này kể từ 01/01/2026.",
            "Khoản 3": "Trường hợp chuyển mục đích sử dụng rừng có cả thẩm quyền cấp tỉnh và cấp xã thì Chủ tịch UBND cấp tỉnh quyết định.",
            "Khoản 4": "Chính phủ quy định chi tiết việc giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng, tạm sử dụng rừng, thu hồi rừng."
        }
    },
    "Điều 14": {
        "amended_by": "Khoản 1, 2 Điều 248 Luật Đất đai 31/2024/QH15 và Điểm a, b Khoản 2, Điểm c Khoản 21 Điều 8 Luật 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "THAY_THE_THAM_QUYEN",
        "summary": "Thay thế thẩm quyền cấp huyện bằng cấp xã trong quản lý, theo dõi diễn biến rừng; bỏ thẩm quyền cấp huyện.",
        "clause_diff": {
            "Khoản 2": "Từ 'huyện' được thay thế bằng từ 'xã' theo điểm c khoản 21 Điều 8 Luật 146/2025/QH15."
        }
    },
    "Điều 15": {
        "amended_by": "Điểm c khoản 21 Điều 8 Luật 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "THAY_THE_THAM_QUYEN",
        "summary": "Trách nhiệm quản lý nhà nước về theo dõi diễn biến rừng của cấp huyện được chuyển giao cho cấp xã.",
        "clause_diff": {}
    },
    "Điều 19": {
        "amended_by": "Khoản 4 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "SUA_DOI_TOAN_BO_DIEU",
        "summary": "Sửa đổi toàn diện điều kiện và quy trình chuyển mục đích sử dụng rừng sang mục đích khác hoặc tạm sử dụng rừng.",
        "clause_diff": {}
    },
    "Điều 21": {
        "amended_by": "Khoản 6 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "SUA_DOI_TOAN_BO_DIEU",
        "summary": "Sửa đổi quy định về trồng rừng thay thế khi chuyển mục đích sử dụng rừng sang mục đích khác.",
        "clause_diff": {}
    },
    "Điều 25": {
        "amended_by": "Khoản 8 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "SUA_DOI_TOAN_BO_DIEU",
        "summary": "Chuyển thẩm quyền thành lập, điều chỉnh khu rừng đặc dụng, phòng hộ từ Thủ tướng Chính phủ sang Bộ trưởng Bộ Nông nghiệp và Môi trường (đối với diện tích trên 2 tỉnh).",
        "clause_diff": {}
    },
    "Điều 9a": {
        "amended_by": "Khoản 1 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "BO_SUNG_MOI",
        "summary": "Bổ sung mới Điều 9a về Quy hoạch lâm nghiệp quốc gia và phương án phát triển lâm nghiệp cấp tỉnh.",
        "clause_diff": {}
    },
    "Điều 26a": {
        "amended_by": "Khoản 9 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "BO_SUNG_MOI",
        "summary": "Bổ sung mới Điều 26a về Thanh lý rừng trồng thuộc sở hữu toàn dân.",
        "clause_diff": {}
    },
    "Điều 10": {
        "amended_by": "Khoản 19 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "BAI_BO",
        "summary": "Bãi bỏ Điều 10 về Quy hoạch lâm nghiệp cấp huyện kể từ ngày 01/01/2026.",
        "clause_diff": {}
    },
    "Điều 11": {
        "amended_by": "Khoản 19 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "BAI_BO",
        "summary": "Bãi bỏ Điều 11 về Lập quy hoạch lâm nghiệp cấp huyện kể từ ngày 01/01/2026.",
        "clause_diff": {}
    },
    "Điều 12": {
        "amended_by": "Khoản 19 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "BAI_BO",
        "summary": "Bãi bỏ Điều 12 về Thẩm định, phê duyệt quy hoạch lâm nghiệp cấp huyện kể từ ngày 01/01/2026.",
        "clause_diff": {}
    },
    "Điều 13": {
        "amended_by": "Khoản 19 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "BAI_BO",
        "summary": "Bãi bỏ Điều 13 về Điều chỉnh quy hoạch lâm nghiệp cấp huyện kể từ ngày 01/01/2026.",
        "clause_diff": {}
    },
    "Điều 27": {
        "amended_by": "Điểm c khoản 21 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "THAY_THE_THAM_QUYEN",
        "summary": "Thay thế UBND cấp huyện bằng UBND cấp xã trong việc tiếp nhận phương án quản lý rừng bền vững.",
        "clause_diff": {}
    },
    "Điều 28": {
        "amended_by": "Điểm c khoản 21 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "THAY_THE_THAM_QUYEN",
        "summary": "Thay thế thẩm quyền cấp huyện bằng cấp xã đối với phương án quản lý rừng phòng hộ.",
        "clause_diff": {}
    },
    "Điều 60": {
        "amended_by": "Điểm c khoản 21 Điều 8 Luật số 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "THAY_THE_THAM_QUYEN",
        "summary": "Thay thế từ 'huyện' bằng từ 'xã' trong việc tổ chức, quản lý và cấp phép kinh doanh du lịch sinh thái rừng sản xuất.",
        "clause_diff": {}
    },
    "Điều 102": {
        "amended_by": "Khoản 16 và Điểm c khoản 21 Điều 8 Luật 146/2025/QH15",
        "effective_from": "2026-01-01",
        "amendment_type": "THAY_THE_THAM_QUYEN",
        "summary": "Thay thế trách nhiệm quản lý nhà nước về lâm nghiệp của UBND cấp huyện sang UBND cấp xã.",
        "clause_diff": {}
    }
}

def enrich():
    print(f"⏳ Bước 1: Đọc dữ liệu 2017 gốc...")
    dieu_2017 = load_2017_clauses()
    print(f"   => Đã nạp {len(dieu_2017)} Điều gốc 2017.")
    
    print(f"⏳ Bước 2: Đọc file JSON 2026...")
    with open(JSON_PATH, "r", encoding="utf-8") as f:
        items = json.load(f)
    print(f"   => Đã nạp {len(items)} chunks hiện tại.")
    
    enriched_count = 0
    
    for item in items:
        art_title = item.get("article", "")
        cid = item.get("clause_id", "")
        
        m = re.search(r"Điều\s+(\d+[a-z]?)", art_title, re.IGNORECASE)
        d_key = f"Điều {m.group(1)}" if m else ""
        
        # Lấy thông tin 2017 gốc nếu có
        orig_data = dieu_2017.get(d_key, {})
        orig_clause_text = orig_data.get("clauses", {}).get(cid) if orig_data else None
        orig_full_text = orig_data.get("full_text") if orig_data else None
        
        # Lấy thông tin tri thức sửa đổi
        amend_info = AMENDMENT_KNOWLEDGE.get(d_key)
        
        if amend_info:
            enriched_count += 1
            is_amended = True
            amended_by = amend_info["amended_by"]
            eff_from = amend_info["effective_from"]
            amend_type = amend_info["amendment_type"]
            c_diff = amend_info.get("clause_diff", {}).get(cid, amend_info["summary"])
            
            hist_note = f"【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】:\n" \
                        f"- Căn cứ sửa đổi: {amended_by} (hiệu lực từ ngày {eff_from}).\n" \
                        f"- Loại sửa đổi: {amend_type}.\n" \
                        f"- Tóm tắt thay đổi: {c_diff}\n"
            if orig_clause_text:
                hist_note += f"- Nội dung theo Luật Lâm nghiệp 2017 gốc (trước khi sửa đổi):\n  {orig_clause_text}\n"
            elif orig_full_text and cid == "Phần dẫn":
                hist_note += f"- Toàn văn Điều theo Luật Lâm nghiệp 2017 gốc:\n  {orig_full_text}\n"
                
            item["historical_amendment"] = {
                "is_amended": True,
                "amended_by": amended_by,
                "effective_from": eff_from,
                "amendment_type": amend_type,
                "change_summary": c_diff,
                "original_text_2017": orig_clause_text or orig_full_text,
                "historical_note": hist_note
            }
            
            # Cập nhật parent_context để nạp đầy đủ vào Neo4j và Prompt
            p_context = item.get("parent_context", "")
            if "【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】" not in p_context:
                item["parent_context"] = f"{p_context}\n\n{hist_note}"
                
            # ĐẶC BIỆT LÀM GIÀU SEARCH_TEXT VÀ EMBEDDING_TEXT CHO ĐIỀU 23 VÀ CÁC ĐIỀU SỬA ĐỔI
            if d_key == "Điều 23":
                extra_terms = "Ủy ban nhân dân cấp huyện giao rừng cho thuê rừng đối với chủ thể nào hộ gia đình, cá nhân cộng đồng dân cư theo quy định của Luật Lâm nghiệp 2017 gốc sửa đổi bổ sung năm 2026 Chủ tịch Ủy ban nhân dân cấp xã cấp tỉnh"
                item["embedding_text"] = f"{item['embedding_text']} {extra_terms} {c_diff}"
                item["search_text"] = f"{item['search_text']} [Lịch sử sửa đổi 2017 vs 2026: {c_diff}]"
                item["explanation_5w1h"]["when"] = f"Quy định hiện hành áp dụng từ 01/01/2026 (theo Luật số 146/2025/QH15). Trước ngày 01/01/2026 áp dụng theo Luật Lâm nghiệp 2017 gốc (số 16/2017/QH14)."
            elif d_key in ["Điều 14", "Điều 15", "Điều 27", "Điều 28", "Điều 102"]:
                extra_terms = "Ủy ban nhân dân cấp huyện thay thế bằng Chủ tịch Ủy ban nhân dân cấp xã Luật Lâm nghiệp 2017"
                item["embedding_text"] = f"{item['embedding_text']} {extra_terms} {c_diff}"
        else:
            item["historical_amendment"] = {
                "is_amended": False,
                "amended_by": None,
                "effective_from": "2019-01-01",
                "amendment_type": "GIU_NGUYEN_2017",
                "change_summary": "Giữ nguyên hiệu lực theo Luật Lâm nghiệp số 16/2017/QH14 gốc.",
                "original_text_2017": orig_clause_text or orig_full_text,
                "historical_note": "Quy định giữ nguyên từ Luật Lâm nghiệp 2017 gốc đến nay."
            }

    print(f"⏳ Bước 3: Ghi dữ liệu đã làm giàu vào {JSON_PATH}...")
    with open(JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)
        
    print(f"🎉 Hoàn tất! Đã làm giàu tri thức lịch sử sửa đổi cho {enriched_count} mục quy phạm.")

if __name__ == "__main__":
    enrich()
