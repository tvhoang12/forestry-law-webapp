from pymilvus import connections, Collection

print("🔌 Đang kết nối tới Milvus...")
connections.connect("default", host="localhost", port="19530")

collection_name = "luat_lam_nghiep_2026"
collection = Collection(collection_name)

collection.load()

num_entities = collection.num_entities
print(f"📊 TỔNG SỐ BẢN GHI (KHOẢN) TRONG DATABASE: {num_entities}")

print("\n🔎 XEM THỬ 2 BẢN GHI ĐẦU TIÊN:")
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
    print(f"Nội dung:  {row['search_text'][:100]}...")