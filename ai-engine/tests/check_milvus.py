from pymilvus import connections, Collection

# 1. Kết nối tới Milvus
print("🔌 Đang kết nối tới Milvus...")
connections.connect("default", host="localhost", port="19530")

# 2. Gọi Collection của bạn
collection_name = "luat_lam_nghiep_2026"
collection = Collection(collection_name)

# Bắt buộc phải load collection vào RAM thì mới đếm và query được
collection.load()

# 3. Xem tổng số bản ghi (Vectors) đã được nạp
num_entities = collection.num_entities
print(f"📊 TỔNG SỐ BẢN GHI (KHOẢN) TRONG DATABASE: {num_entities}")

# 4. Truy vấn thử 2 bản ghi đầu tiên để xem dữ liệu có bị lỗi font không
print("\n🔎 XEM THỬ 2 BẢN GHI ĐẦU TIÊN:")
# expr="id >= 0" là điều kiện lấy tất cả, limit=2 là chỉ lấy 2 dòng
results = collection.query(
    expr="id >= 0", 
    limit=2, 
    output_fields=["id", "chapter", "article", "clause_id", "search_text"]
)

for row in results:
    print("-" * 50)
    print(f"ID Milvus: {row['id']}")
    print(f"Chương:    {row['chapter']}")
    print(f"Điều:      {row['article']}")
    print(f"Khoản:     {row['clause_id']}")
    print(f"Nội dung:  {row['search_text'][:100]}...") # In 100 ký tự đầu cho đỡ dài