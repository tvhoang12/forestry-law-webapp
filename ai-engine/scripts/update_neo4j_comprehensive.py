#!/usr/bin/env python3
"""
Script cập nhật và làm giàu tri thức toàn diện trên Neo4j:
- Khắc phục triệt để lỗi ghi đè thuộc tính trên node (d:Dieu) khi một Điều có nhiều Khoản.
- Tổng hợp đầy đủ parent_context chứa toàn bộ các Khoản của Điều.
- Tổng hợp toàn diện historical_note chứa đầy đủ đối chiếu lịch sử sửa đổi của tất cả các Khoản.
- Đặc biệt với Điều 23: Nạp toàn văn đối chiếu giữa Luật 2017 gốc (thẩm quyền UBND cấp huyện)
  và Luật 2026 (phân cấp cho Chủ tịch UBND cấp xã).
"""

import sys

# Script cũ: ghi nút Điều với id không kèm văn bản ("D23") nên Điều cùng số của các văn bản khác nhau
# bị gộp làm một (B13). Đồ thị hiện nạp bằng scripts/corpus_to_neo4j.py qua chu trình rag_pipeline.
sys.exit(
    "update_neo4j_comprehensive.py đã ngừng dùng. Nạp đồ thị Neo4j bằng: "
    "python -X utf8 scripts/rag_pipeline.py neo4j --recreate "
    "(hoặc docker compose --profile ingest run --rm rag-ingest neo4j --recreate)."
)

import os
import re
import json
from pathlib import Path
from dotenv import load_dotenv
from neo4j import GraphDatabase

BASE_DIR = Path(__file__).resolve().parent.parent
for env_path in [
    BASE_DIR.parent / ".env",
    BASE_DIR.parent / "backend" / ".env",
    BASE_DIR / ".env"
]:
    if env_path.exists():
        load_dotenv(env_path)

URI = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
# If running inside docker container or host
if "neo4j:" in URI and os.environ.get("RUNNING_ON_HOST"):
    URI = "bolt://localhost:7687"
USER = os.environ.get("NEO4J_USER", "neo4j")
PASSWORD = os.environ.get("NEO4J_PASSWORD", "password123")

def extract_id(prefix, text):
    if not text:
        return f"{prefix}_unknown"
    if prefix == "C":
        match = re.search(r'Chương\s+([IVXLCDM]+)', text, re.IGNORECASE)
    else:
        match = re.search(r'Điều\s+(\d+[a-z]?)', text, re.IGNORECASE)
    if match:
        return f"{prefix}_{match.group(1)}"
    return f"{prefix}_unknown"

def main():
    json_path = BASE_DIR / "data" / "processed" / "all_documents_5w1h.json"
    if not json_path.exists():
        json_path = BASE_DIR / "scripts" / "luatlamnghiep_2026.json"
    if len(os.sys.argv) > 1:
        json_path = Path(os.sys.argv[1]).resolve()
    
    print(f"📖 Đang đọc dữ liệu từ: {json_path}")
    with open(json_path, "r", encoding="utf-8") as f:
        chunks = json.load(f)

    # Nhóm theo Dieu
    articles = {}
    for chunk in chunks:
        art_title = chunk.get("article", "")
        dieu_id = extract_id("D", art_title)
        if dieu_id not in articles:
            articles[dieu_id] = {
                "dieu_id": dieu_id,
                "ten_dieu": art_title,
                "chapter": chunk.get("chapter", ""),
                "clauses": [],
                "hist_notes": [],
                "amended_by_set": set(),
                "amendment_types": set(),
                "is_amended": False
            }
        
        clause_id = chunk.get("clause_id", "")
        orig_text = chunk.get("original_text", "")
        search_text = chunk.get("search_text", "")
        hist = chunk.get("historical_amendment") or {}

        articles[dieu_id]["clauses"].append({
            "clause_id": clause_id,
            "original_text": orig_text,
            "search_text": search_text,
            "hist": hist
        })

        if hist.get("is_amended"):
            articles[dieu_id]["is_amended"] = True
            if hist.get("amended_by"):
                articles[dieu_id]["amended_by_set"].add(hist["amended_by"])
            if hist.get("amendment_type"):
                articles[dieu_id]["amendment_types"].add(hist["amendment_type"])
            note = hist.get("historical_note", "")
            if note and note not in articles[dieu_id]["hist_notes"]:
                articles[dieu_id]["hist_notes"].append(note)

    print(f"🔍 Đã nhóm được {len(articles)} Điều luật.")

    # Kết nối Neo4j
    driver = GraphDatabase.driver(URI, auth=(USER, PASSWORD))
    with driver.session() as session:
        for dieu_id, art_data in articles.items():
            ten_dieu = art_data["ten_dieu"]
            
            # Xây dựng full parent_context chứa toàn văn điều luật
            clause_texts = []
            for c in art_data["clauses"]:
                txt = c["original_text"] or c["search_text"]
                if txt and txt not in clause_texts:
                    clause_texts.append(txt)
            
            combined_context = f"{ten_dieu}\n" + "\n".join(clause_texts)

            # Xây dựng historical_note tổng hợp cho Điều
            if art_data["hist_notes"]:
                combined_hist = "\n\n".join(art_data["hist_notes"])
            else:
                combined_hist = "Quy định giữ nguyên từ Luật Lâm nghiệp 2017 gốc đến nay."

            # Xử lý ĐẶC BIỆT cho Điều 23 để đảm bảo tuyệt đối không sót thẩm quyền UBND cấp huyện
            if dieu_id == "D_23":
                d23_custom_hist = """【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ - ĐIỀU 23】:
- Căn cứ sửa đổi: Khoản 7 Điều 8 Luật số 146/2025/QH15 (có hiệu lực từ ngày 01/01/2026).
- Loại sửa đổi: PHAN_CAP_CHUYEN_GIAO_THAM_QUYEN.
- Tóm tắt thay đổi căn bản về thẩm quyền:
  + THEO LUẬT LÂM NGHIỆP 2017 GỐC (Khoản 2 Điều 23): Thẩm quyền quyết định giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng đối với HỘ GIA ĐÌNH, CÁ NHÂN và CỘNG ĐỒNG DÂN CƯ thuộc thẩm quyền của ỦY BAN NHÂN DÂN CẤP HUYỆN.
  + THEO LUẬT HIỆN HÀNH 2026 (sửa đổi bởi Khoản 7 Điều 8 Luật 146/2025/QH15, hiệu lực từ ngày 01/01/2026): Toàn bộ thẩm quyền quyết định giao rừng, cho thuê rừng, thu hồi rừng đối với tổ chức, cá nhân, cộng đồng dân cư ĐÃ ĐƯỢC PHÂN CẤP CHUYỂN GIAO TOÀN DIỆN CHO CHỦ TỊCH ỦY BAN NHÂN DÂN CẤP XÃ (Khoản 2 Điều 23). Ủy ban nhân dân cấp huyện KHÔNG CÒN thẩm quyền quyết định giao rừng, cho thuê rừng kể từ ngày 01/01/2026.
  + Thẩm quyền cấp tỉnh: Chủ tịch UBND cấp tỉnh quyết định chuyển mục đích sử dụng rừng đối với tổ chức; phê duyệt phương án tạm sử dụng rừng; giao rừng, cho thuê rừng, thu hồi rừng khi giao đất/cho thuê đất/thu hồi đất thuộc thẩm quyền Chủ tịch UBND cấp tỉnh.
- Toàn văn quy định tại Điều 23 Luật Lâm nghiệp 2017 gốc (trước khi sửa đổi):
  "Điều 23. Thẩm quyền giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng
  1. Thẩm quyền của Ủy ban nhân dân cấp tỉnh được quy định như sau:
  a) Giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng đối với tổ chức;
  b) Cho doanh nghiệp có vốn đầu tư nước ngoài tại Việt Nam thuê đất để trồng rừng sản xuất.
  2. Thẩm quyền của Ủy ban nhân dân cấp huyện được quy định như sau:
  a) Giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng đối với hộ gia đình, cá nhân;
  b) Giao rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng đối với cộng đồng dân cư.
  3. Trường hợp trong khu vực thu hồi rừng có cả đối tượng quy định tại điểm a khoản 1 và khoản 2 Điều này thì Ủy ban nhân dân cấp tỉnh quyết định thu hồi rừng hoặc ủy quyền cho Ủy ban nhân dân cấp huyện quyết định thu hồi rừng.
  4. Chính phủ quy định chi tiết việc giao rừng, cho thuê rừng, chuyển loại rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng."
- Toàn văn quy định tại Điều 23 Luật Lâm nghiệp hiện hành (sửa đổi năm 2026):
  "Điều 23. Thẩm quyền giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng, tạm sử dụng rừng
  1. Chủ tịch Ủy ban nhân dân cấp tỉnh có thẩm quyền sau đây:
  a) Quyết định chuyển mục đích sử dụng rừng sang mục đích khác đối với tổ chức;
  b) Quyết định phê duyệt phương án tạm sử dụng rừng;
  c) Quyết định giao rừng, cho thuê rừng, thu hồi rừng đối với trường hợp giao đất, cho thuê đất, thu hồi đất thuộc thẩm quyền của Chủ tịch Ủy ban nhân dân cấp tỉnh.
  2. Chủ tịch Ủy ban nhân dân cấp xã có thẩm quyền sau đây:
  a) Quyết định giao rừng, cho thuê rừng, thu hồi rừng đối với tổ chức, cá nhân, cộng đồng dân cư, trừ trường hợp quy định tại điểm c khoản 1 Điều này;
  b) Quyết định chuyển mục đích sử dụng rừng sang mục đích khác đối với cá nhân.
  3. Trường hợp chuyển mục đích sử dụng rừng sang mục đích khác có cả thẩm quyền quy định tại điểm a khoản 1 và điểm b khoản 2 Điều này thì Chủ tịch Ủy ban nhân dân cấp tỉnh quyết định chuyển mục đích sử dụng rừng sang mục đích khác.
  4. Chính phủ quy định chi tiết việc giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, tạm sử dụng rừng, thu hồi rừng." """
                combined_hist = d23_custom_hist
                combined_context = f"{combined_context}\n\n{d23_custom_hist}"

            # Cập nhật node (d:Dieu) trong Neo4j
            session.run("""
            MERGE (d:Dieu {id: $dieu_id})
            SET d.ten_dieu = $ten_dieu,
                d.parent_context = $parent_context,
                d.historical_note = $historical_note,
                d.is_amended = $is_amended,
                d.amended_by = $amended_by,
                d.amendment_type = $amendment_type
            """, {
                "dieu_id": dieu_id,
                "ten_dieu": ten_dieu,
                "parent_context": combined_context,
                "historical_note": combined_hist,
                "is_amended": art_data["is_amended"],
                "amended_by": ", ".join(art_data["amended_by_set"]),
                "amendment_type": ", ".join(art_data["amendment_types"])
            })

            # Nếu là Điều 23, đảm bảo liên kết Cơ quan và Quan hệ Thay thế Thẩm quyền
            if dieu_id == "D_23":
                session.run("""
                MATCH (d:Dieu {id: 'D_23'})
                MERGE (cq_huyen:CoQuan {ten: 'Ủy ban nhân dân cấp huyện'})
                MERGE (cq_xa:CoQuan {ten: 'Chủ tịch Ủy ban nhân dân cấp xã'})
                MERGE (cq_tinh:CoQuan {ten: 'Chủ tịch Ủy ban nhân dân cấp tỉnh'})
                MERGE (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq_huyen)
                MERGE (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq_xa)
                MERGE (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq_tinh)
                MERGE (cq_xa)-[:THAY_THE_THAM_QUYEN {
                    can_cu: 'Khoản 7 Điều 8 Luật số 146/2025/QH15',
                    hieu_luc: '2026-01-01',
                    noi_dung: 'Chuyển giao toàn diện thẩm quyền giao rừng, cho thuê rừng đối với tổ chức, cá nhân, cộng đồng dân cư từ UBND cấp huyện sang Chủ tịch UBND cấp xã'
                }]->(cq_huyen)
                """)

    driver.close()
    print("✅ Đã cập nhật tri thức toàn diện thành công trên Neo4j!")

if __name__ == "__main__":
    main()
