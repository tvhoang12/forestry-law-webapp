import json
import os
from pathlib import Path
from dotenv import load_dotenv
from pymilvus import connections, FieldSchema, CollectionSchema, DataType, Collection, utility
from sentence_transformers import SentenceTransformer

for env_path in [
    Path(__file__).resolve().parents[2] / ".env",
    Path(__file__).resolve().parents[2] / "backend" / ".env",
]:
    load_dotenv(env_path)

def build_vector_db(json_path):
    milvus_url = os.environ["MILVUS_URL"]
    milvus_address = milvus_url.replace("http://", "").replace("https://", "")
    milvus_host, milvus_port = milvus_address.rsplit(":", 1)
    print(f"⏳ Bước 1: Kết nối tới Milvus ({milvus_url})...")
    connections.connect("default", host=milvus_host, port=milvus_port)

    print("⏳ Bước 2: Khởi tạo Mô hình AI (Embedding Model)...")
    # Sử dụng mô hình đa ngôn ngữ mã nguồn mở siêu nhẹ, hỗ trợ Tiếng Việt cực tốt
    model = SentenceTransformer(os.environ["EMBEDDING_MODEL_NAME"])
    DIMENSION = 384 # Chiều dài vector của mô hình này

    print("⏳ Bước 3: Định nghĩa cấu trúc Database (Schema)...")
    collection_name = os.environ["MILVUS_COLLECTION"]
    
    # Nếu collection đã tồn tại thì xóa đi làm lại (dành cho việc test)
    if utility.has_collection(collection_name):
        utility.drop_collection(collection_name) 

    # Định nghĩa các trường dữ liệu (Cực kỳ quan trọng)
    fields = [
        FieldSchema(name="id", dtype=DataType.INT64, is_primary=True, auto_id=True), # ID tự động tăng
        FieldSchema(name="chapter", dtype=DataType.VARCHAR, max_length=200),
        FieldSchema(name="article", dtype=DataType.VARCHAR, max_length=500),
        FieldSchema(name="clause_id", dtype=DataType.VARCHAR, max_length=50),
        FieldSchema(name="search_text", dtype=DataType.VARCHAR, max_length=10000),
        FieldSchema(name="parent_context", dtype=DataType.VARCHAR, max_length=40000), # Lưu toàn bộ Điều luật
        FieldSchema(name="vector", dtype=DataType.FLOAT_VECTOR, dim=DIMENSION)        # Vector AI
    ]
    
    schema = CollectionSchema(fields, description="Vector DB Luật Lâm nghiệp VBHN 2026")
    collection = Collection(collection_name, schema)

    print(f"⏳ Bước 4: Đọc file {json_path} và nhúng (Embed) thành Vector...")
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    # Chuẩn bị dữ liệu dạng cột (Column-based) cho Milvus
    chapters, articles, clause_ids = [], [], []
    search_texts, parent_contexts, vectors = [], [], []

    for item in data:
        chapters.append(item['chapter'])
        articles.append(item['article'])
        clause_ids.append(item['clause_id'])
        search_texts.append(item['search_text'])
        parent_contexts.append(item['parent_context'])
        
        # CHUYỂN TEXT THÀNH VECTOR
        vector = model.encode(item['search_text']).tolist()
        vectors.append(vector)

    print(f"   => Đã xử lý xong {len(data)} chunks. Đang đẩy vào Milvus...")
    
    # Insert theo mảng các cột
    collection.insert([chapters, articles, clause_ids, search_texts, parent_contexts, vectors])

    print("⏳ Bước 5: Tạo Index để tối ưu hóa tốc độ tìm kiếm siêu tốc...")
    # Sử dụng thuật toán HNSW phổ biến nhất cho Vector DB, đo lường bằng Cosine Similarity
    index_params = {
        "metric_type": "COSINE", 
        "index_type": "HNSW",
        "params": {"M": 8, "efConstruction": 64}
    }
    collection.create_index(field_name="vector", index_params=index_params)
    
    # Load collection vào RAM để sẵn sàng query
    collection.load()
    print("✅ HOÀN TẤT! Dữ liệu đã được nạp thành công vào Milvus.")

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
        build_vector_db(target_path)
    else:
        print("❌ Không tìm thấy file luatlamnghiep_2026.json!")