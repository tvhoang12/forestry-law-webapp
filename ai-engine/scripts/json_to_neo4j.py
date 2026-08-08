import json
from neo4j import GraphDatabase

# 1. Cấu hình kết nối tới Neo4j (Thông tin khớp với lệnh Docker ở Bước 1)
URI = "bolt://localhost:7687"
AUTH = ("neo4j", "password123")

def build_knowledge_graph(json_path):
    print("⏳ Bước 1: Đọc file dữ liệu chuẩn hóa...")
    with open(json_path, 'r', encoding='utf-8') as f:
        db_data = json.load(f)

    print("⏳ Bước 2: Kết nối tới Neo4j...")
    driver = GraphDatabase.driver(URI, auth=AUTH)

    # Hàm thực thi lệnh Cypher
    def execute_query(query, parameters=None):
        with driver.session() as session:
            session.run(query, parameters)

    # Xóa sạch dữ liệu cũ (nếu có) để chạy lại từ đầu mà không bị rác
    print("⏳ Xóa dữ liệu cũ trong Graph (nếu có)...")
    execute_query("MATCH (n) DETACH DELETE n")

    print("⏳ Bước 3: Tạo Node LUẬT...")
    for luat in db_data["luat"]:
        query = """
        MERGE (l:Luat {id: $id})
        SET l.ten_luat = $ten_luat, l.so_hieu = $so_hieu
        """
        execute_query(query, luat)

    print("⏳ Bước 4: Tạo Node CHƯƠNG và link tới LUẬT...")
    for chuong in db_data["chuong"]:
        query = """
        MERGE (c:Chuong {id: $id})
        SET c.ten_chuong = $ten_chuong
        WITH c
        MATCH (l:Luat {id: $luat_id})
        MERGE (c)-[:THUOC_LUAT]->(l)
        """
        execute_query(query, chuong)

    print("⏳ Bước 5: Tạo Node ĐIỀU và link tới CHƯƠNG...")
    for dieu in db_data["dieu"]:
        query = """
        MERGE (d:Dieu {id: $id})
        SET d.ten_dieu = $ten_dieu, d.parent_context = $parent_context
        WITH d
        MATCH (c:Chuong {id: $chuong_id})
        MERGE (d)-[:THUOC_CHUONG]->(c)
        """
        execute_query(query, dieu)

    print("⏳ Bước 6: Tạo Node KHOẢN và link tới ĐIỀU...")
    for khoan in db_data["khoan"]:
        query = """
        MERGE (k:Khoan {id: $id})
        SET k.so_khoan = $so_khoan, k.noidung = $noidung
        WITH k
        MATCH (d:Dieu {id: $dieu_id})
        MERGE (k)-[:THUOC_DIEU]->(d)
        """
        execute_query(query, khoan)

    driver.close()
    print("✅ HOÀN TẤT! Toàn bộ mạng lưới Đồ thị Tri thức đã được xây dựng thành công trên Neo4j.")

if __name__ == "__main__":
    build_knowledge_graph("luatlamnghiep_2026.json")