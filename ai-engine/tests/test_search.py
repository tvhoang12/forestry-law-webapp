from pymilvus import connections, Collection
from sentence_transformers import SentenceTransformer

# 1. Kết nối lại với Milvus
connections.connect("default", host="localhost", port="19530")
collection = Collection("luat_lam_nghiep_2026")
collection.load()

# 2. Load lại cùng Model AI
model = SentenceTransformer('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2')

# 3. Câu hỏi người dùng
user_question = "Cộng đồng dân cư có được Nhà nước giao rừng tín ngưỡng không?"
print(f"Câu hỏi: {user_question}\n" + "="*50)

# 4. Biến câu hỏi thành Vector
query_vector = model.encode(user_question).tolist()

# 5. Tìm kiếm (Search) Top 3 chunk liên quan nhất
search_params = {
    "metric_type": "COSINE",
    "params": {"ef": 64}
}

results = collection.search(
    data=[query_vector],
    anns_field="vector",      # Tìm trong cột Vector
    param=search_params,
    limit=3,                  # Lấy 3 kết quả giống nhất
    # QUAN TRỌNG: Chỉ ra các cột Metadata muốn lấy lại
    output_fields=["article", "clause_id", "search_text", "parent_context"] 
)

# 6. In kết quả
for i, hit in enumerate(results[0]):
    print(f"⭐ KẾT QUẢ SỐ {i+1} (Độ khớp: {hit.distance:.4f})")
    print(f"📍 Nguồn: {hit.entity.get('article')} - Khoản {hit.entity.get('clause_id')}")
    print(f"🔎 Đoạn cắt (Search Text): {hit.entity.get('search_text')}")
    print(f"📚 Ngữ cảnh trả cho LLM (Parent Context): \n{hit.entity.get('parent_context')[:150]}...\n")