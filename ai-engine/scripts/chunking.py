import json
import re
import os
from pathlib import Path
from dotenv import load_dotenv
from neo4j import GraphDatabase

# 1. Cấu hình kết nối tới Neo4j (Đảm bảo Docker Neo4j đang chạy)
for env_path in [
    Path(__file__).resolve().parents[2] / ".env",
    Path(__file__).resolve().parents[2] / "backend" / ".env",
]:
    load_dotenv(env_path)

URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

# Hàm phụ trợ để sinh ID tự động từ tên Chương/Điều
def extract_id(prefix, text):
    if not text: return f"{prefix}_unknown"
    if prefix == "C":
        match = re.search(r'Chương\s+([IVXLCDM]+)', text, re.IGNORECASE)
    else:
        match = re.search(r'Điều\s+(\d+[a-z]?)', text, re.IGNORECASE)
        
    if match:
        return f"{prefix}_{match.group(1)}"
    return f"{prefix}_unknown"

def build_knowledge_graph(json_path):
    print(f"⏳ Bước 1: Đọc file dữ liệu phẳng từ: {json_path}")
    with open(json_path, 'r', encoding='utf-8') as f:
        chunks = json.load(f)  # Đây là mảng phẳng (List) từ file chunking của bạn

    print("⏳ Bước 2: Kết nối tới Neo4j...")
    driver = GraphDatabase.driver(URI, auth=AUTH)

    def execute_query(query, parameters=None):
        with driver.session() as session:
            session.run(query, parameters)

    print("⏳ Bước 3: Dọn dẹp dữ liệu cũ...")
    execute_query("MATCH (n) DETACH DELETE n")

    print("⏳ Bước 4: Tạo Node gốc (LUẬT)...")
    execute_query("""
    MERGE (l:Luat {id: 'L_01'})
    SET l.ten_luat = 'Luật Lâm nghiệp VBHN 2026', l.so_hieu = '68/VBHN-VPQH'
    """)

    print("⏳ Bước 5: Bóc tách List phẳng và xây dựng Đồ thị (Neo4j MERGE)...")
    for chunk in chunks:
        chapter = chunk.get("chapter", "")
        article = chunk.get("article", "")
        clause_id = chunk.get("clause_id", "")
        search_text = chunk.get("search_text", "")
        parent_context = chunk.get("parent_context", "")

        # Tự động sinh ID để liên kết
        chuong_id = extract_id("C", chapter)
        dieu_id = extract_id("D", article)
        khoan_id = f"{dieu_id}_K_{clause_id}" if clause_id != "Phần dẫn" else f"{dieu_id}_K_PhanDan"

        # TẠO/TÌM CHƯƠNG VÀ LINK TỚI LUẬT
        # Lệnh MERGE giúp Neo4j tự hiểu: Nếu Chương này đã tạo rồi thì bỏ qua, chưa có thì tạo mới
        query_chuong = """
        MATCH (l:Luat {id: 'L_01'})
        MERGE (c:Chuong {id: $chuong_id})
        ON CREATE SET c.ten_chuong = $ten_chuong
        MERGE (c)-[:THUOC_LUAT]->(l)
        """
        if chapter: # Chỉ tạo nếu có tên Chương
            execute_query(query_chuong, {"chuong_id": chuong_id, "ten_chuong": chapter})

        # TẠO/TÌM ĐIỀU VÀ LINK TỚI CHƯƠNG
        hist_amend = chunk.get("historical_amendment", {})
        query_dieu = """
        MATCH (c:Chuong {id: $chuong_id})
        MERGE (d:Dieu {id: $dieu_id})
        SET d.ten_dieu = $ten_dieu, 
            d.parent_context = $parent_context,
            d.is_amended = $is_amended,
            d.amended_by = $amended_by,
            d.effective_from = $effective_from,
            d.amendment_type = $amendment_type,
            d.change_summary = $change_summary,
            d.historical_note = $historical_note
        MERGE (d)-[:THUOC_CHUONG]->(c)
        """
        execute_query(query_dieu, {
            "chuong_id": chuong_id if chapter else "C_unknown", 
            "dieu_id": dieu_id, 
            "ten_dieu": article, 
            "parent_context": parent_context,
            "is_amended": hist_amend.get("is_amended", False),
            "amended_by": hist_amend.get("amended_by", ""),
            "effective_from": hist_amend.get("effective_from", "2019-01-01"),
            "amendment_type": hist_amend.get("amendment_type", "GIU_NGUYEN_2017"),
            "change_summary": hist_amend.get("change_summary", ""),
            "historical_note": hist_amend.get("historical_note", "")
        })

        # NẾU CÓ SỬA ĐỔI, TẠO NODE VĂN BẢN SỬA ĐỔI & QUAN HỆ SỬA ĐỔI
        if hist_amend.get("is_amended") and hist_amend.get("amended_by"):
            query_amend = """
            MATCH (d:Dieu {id: $dieu_id})
            MERGE (vb:VanBanSuaDoi {ten: $amended_by})
            MERGE (d)-[:SUA_DOI_BOI {hieu_luc: $effective_from, loai: $amendment_type}]->(vb)
            """
            execute_query(query_amend, {
                "dieu_id": dieu_id,
                "amended_by": hist_amend.get("amended_by"),
                "effective_from": hist_amend.get("effective_from"),
                "amendment_type": hist_amend.get("amendment_type")
            })

            # NẾU LÀ THAY THẾ/CHUYỂN GIAO THẨM QUYỀN CẤP HUYỆN SANG CẤP XÃ
            if "huyện" in hist_amend.get("change_summary", "").lower() or "xã" in hist_amend.get("change_summary", "").lower():
                query_coquan = """
                MATCH (d:Dieu {id: $dieu_id})
                MERGE (cq_huyen:CoQuan {ten: 'Ủy ban nhân dân cấp huyện'})
                MERGE (cq_xa:CoQuan {ten: 'Chủ tịch Ủy ban nhân dân cấp xã'})
                MERGE (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq_huyen)
                MERGE (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq_xa)
                MERGE (cq_xa)-[:THAY_THE_THAM_QUYEN {can_cu: $amended_by, hieu_luc: $effective_from}]->(cq_huyen)
                """
                execute_query(query_coquan, {
                    "dieu_id": dieu_id,
                    "amended_by": hist_amend.get("amended_by"),
                    "effective_from": hist_amend.get("effective_from")
                })

        # TẠO KHOẢN VÀ LINK TỚI ĐIỀU
        query_khoan = """
        MATCH (d:Dieu {id: $dieu_id})
        MERGE (k:Khoan {id: $khoan_id})
        SET k.so_khoan = $so_khoan, 
            k.search_text = $search_text,
            k.original_text = $original_text,
            k.is_amended = $is_amended
        MERGE (k)-[:THUOC_DIEU]->(d)
        """
        execute_query(query_khoan, {
            "dieu_id": dieu_id, 
            "khoan_id": khoan_id, 
            "so_khoan": clause_id, 
            "search_text": search_text,
            "original_text": chunk.get("original_text", ""),
            "is_amended": hist_amend.get("is_amended", False)
        })

    driver.close()
    print("✅ HOÀN TẤT! Đã bóc tách List JSON thành Mạng lưới Đồ thị Tri thức Đa thời kỳ trên Neo4j.")

if __name__ == "__main__":
    import os
    possible_paths = [
        "luatlamnghiep_2026.json",
        "data/luatlamnghiep_2026.json",
        "../data/luatlamnghiep_2026.json",
        "scripts/luatlamnghiep_2026.json",
        os.path.join(os.path.dirname(__file__), "luatlamnghiep_2026.json"),
        os.path.join(os.path.dirname(__file__), "../data/luatlamnghiep_2026.json")
    ]
    target_path = None
    for p in possible_paths:
        if os.path.exists(p):
            target_path = p
            break
    if target_path:
        build_knowledge_graph(target_path)
    else:
        print("❌ Không tìm thấy file luatlamnghiep_2026.json!")