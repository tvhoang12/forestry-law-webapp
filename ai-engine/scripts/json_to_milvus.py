import json
import os
import sys
from pathlib import Path
from dotenv import load_dotenv
from pymilvus import connections, FieldSchema, CollectionSchema, DataType, Collection, utility
from sentence_transformers import SentenceTransformer

# Load environment variables
for env_path in [
    Path(__file__).resolve().parents[2] / ".env",
    Path(__file__).resolve().parents[2] / "backend" / ".env",
]:
    if env_path.exists():
        load_dotenv(env_path)

def build_vector_db(json_path: str):
    milvus_url = os.environ.get("MILVUS_URL", "http://localhost:19530")
    milvus_address = milvus_url.replace("http://", "").replace("https://", "")
    milvus_host, milvus_port = milvus_address.rsplit(":", 1)

    print(f"⏳ Bước 1: Kết nối tới Milvus ({milvus_url})...")
    connections.connect("default", host=milvus_host, port=milvus_port)

    embedding_model_name = os.environ.get("EMBEDDING_MODEL_NAME", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
    DIMENSION = 384
    print(f"⏳ Bước 2: Chuẩn bị Mô hình AI Embedding ({embedding_model_name}) - Kích thước: {DIMENSION}...")

    # Kiểm tra xem AI Service endpoint có sẵn sàng không để tăng tốc
    import requests
    ai_service_url = os.environ.get("AI_SERVICE_URL", "http://localhost:8000")
    use_api = False
    model = None
    try:
        test_resp = requests.get(f"{ai_service_url}/health", timeout=2)
        if test_resp.ok:
            use_api = True
            print(f"   => Sử dụng AI Service trực tiếp tại {ai_service_url} để tạo embedding siêu tốc!")
    except Exception:
        pass

    if not use_api:
        cache_dir = os.environ.get("HF_HOME", "/root/.cache/huggingface")
        print(f"   => Khởi tạo SentenceTransformer từ cache '{cache_dir}'...")
        model = SentenceTransformer(embedding_model_name, cache_folder=cache_dir)
        DIMENSION = model.get_sentence_embedding_dimension() or 384

    print("⏳ Bước 3: Định nghĩa cấu trúc Database (Schema)...")
    collection_name = os.environ.get("MILVUS_COLLECTION", "luat_lam_nghiep_2026")

    fields = [
        FieldSchema(name="id", dtype=DataType.INT64, is_primary=True, auto_id=True),
        FieldSchema(name="document_id", dtype=DataType.VARCHAR, max_length=100),
        FieldSchema(name="document_title", dtype=DataType.VARCHAR, max_length=500),
        FieldSchema(name="chapter", dtype=DataType.VARCHAR, max_length=250),
        FieldSchema(name="article", dtype=DataType.VARCHAR, max_length=500),
        FieldSchema(name="clause_id", dtype=DataType.VARCHAR, max_length=100),
        FieldSchema(name="search_text", dtype=DataType.VARCHAR, max_length=10000),
        FieldSchema(name="parent_context", dtype=DataType.VARCHAR, max_length=40000),
        FieldSchema(name="vector", dtype=DataType.FLOAT_VECTOR, dim=DIMENSION)
    ]
    schema = CollectionSchema(fields, description="Vector DB Toàn Bộ Văn Bản Pháp Luật Lâm Nghiệp 5W1H")

    if utility.has_collection(collection_name):
        print(f"   => Sử dụng collection hiện hữu '{collection_name}' (giữ an toàn dữ liệu)...")
        collection = Collection(collection_name)
        try:
            collection.release()
            print("   => Đã giải phóng bộ nhớ (release) collection trước khi nạp mới...")
        except Exception as e:
            print(f"   => Release note: {e}")
    else:
        print(f"   => Tạo mới collection '{collection_name}'...")
        collection = Collection(collection_name, schema)

    print(f"⏳ Bước 4: Đọc file '{json_path}'...")
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    total_items = len(data)
    print(f"   => Tổng số chunks cần nhúng và nạp: {total_items}")

    # Chuẩn bị dữ liệu theo cột, xử lý null an toàn
    doc_ids, doc_titles = [], []
    chapters, articles, clause_ids = [], [], []
    search_texts, parent_contexts, texts_to_embed = [], [], []

    for item in data:
        meta = item.get("document_metadata") or {}
        doc_ids.append(str(meta.get("document_id") or "")[:100])
        doc_titles.append(str(meta.get("document_title") or "")[:500])

        chapters.append(str(item.get("chapter") or "")[:250])
        articles.append(str(item.get("article") or "")[:500])
        clause_ids.append(str(item.get("clause_id") or "")[:100])

        search_text = str(item.get("search_text") or "")[:10000]
        parent_context = str(item.get("parent_context") or "")[:40000]

        # Đảm bảo nếu có ghi chú lịch sử sửa đổi thì đưa vào parent_context của vector
        hist_amend = item.get("historical_amendment")
        if hist_amend and isinstance(hist_amend, dict) and hist_amend.get("historical_note"):
            hist_note = hist_amend["historical_note"]
            if "【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】" not in parent_context:
                parent_context = f"{parent_context}\n\n{hist_note}"

        search_texts.append(search_text)
        parent_contexts.append(parent_context)

        # Ưu tiên embedding_text có làm giàu 5W1H và lịch sử sửa đổi, fallback search_text
        text_for_vector = str(item.get("embedding_text") or search_text or parent_context)[:2000]
        texts_to_embed.append(text_for_vector)

    print("⏳ Bước 5: Tiến hành mã hóa Vector (Batch Embedding)...")
    batch_size = 32
    vectors = []
    for i in range(0, total_items, batch_size):
        batch = texts_to_embed[i:i + batch_size]
        if use_api:
            resp = requests.post(
                f"{ai_service_url}/api/v1/embeddings",
                json={"texts": batch},
                timeout=30
            )
            batch_vectors = resp.json().get("embeddings", [])
        else:
            batch_vectors = model.encode(batch, show_progress_bar=False).tolist()
        vectors.extend(batch_vectors)
        if (i + batch_size) % 128 == 0 or (i + len(batch)) == total_items:
            print(f"   => Đã mã hóa {min(i + len(batch), total_items)}/{total_items} chunks...")

    print("⏳ Bước 6: Đẩy dữ liệu vào Milvus theo lô...")
    insert_batch_size = 200
    for i in range(0, total_items, insert_batch_size):
        end_idx = min(i + insert_batch_size, total_items)
        collection.insert([
            doc_ids[i:end_idx],
            doc_titles[i:end_idx],
            chapters[i:end_idx],
            articles[i:end_idx],
            clause_ids[i:end_idx],
            search_texts[i:end_idx],
            parent_contexts[i:end_idx],
            vectors[i:end_idx]
        ])

    print("⏳ Bước 6.5: Flush dữ liệu vào Milvus lưu trữ an toàn...")
    collection.flush()
    print(f"   => Flush hoàn tất! Tổng số thực thể đã lưu: {collection.num_entities}")

    print("⏳ Bước 7: Tạo Index HNSW để tối ưu hóa tốc độ tìm kiếm siêu tốc...")
    if not collection.has_index():
        index_params = {
            "metric_type": "COSINE",
            "index_type": "HNSW",
            "params": {"M": 8, "efConstruction": 64}
        }
        collection.create_index(field_name="vector", index_params=index_params)
        print("   => Đã tạo Index HNSW mới thành công.")
    else:
        print("   => Collection đã có sẵn Index HNSW hợp lệ.")

    # Load collection vào RAM để sẵn sàng query
    print("⏳ Bước 8: Nạp collection vào RAM (load)...")
    collection.load()
    print("=" * 60)
    print(f"✅ HOÀN TẤT! Đã nạp thành công {collection.num_entities} chunks vào Milvus collection '{collection_name}'.")
    print("=" * 60)

if __name__ == "__main__":
    possible_paths = [
        # Tệp tổng hợp mới nhất
        Path(__file__).resolve().parent.parent / "data" / "processed" / "all_documents_5w1h.json",
        Path(__file__).resolve().parent / "luatlamnghiep_2026.json",
        Path(__file__).resolve().parent.parent / "data" / "luatlamnghiep_2026.json"
    ]
    target_path = None
    for p in possible_paths:
        if p.exists():
            target_path = str(p)
            break

    if len(sys.argv) > 1 and os.path.exists(sys.argv[1]):
        target_path = sys.argv[1]

    if target_path:
        print(f"🎯 Sử dụng nguồn dữ liệu: {target_path}")
        build_vector_db(target_path)
    else:
        print("❌ Không tìm thấy tệp dữ liệu JSON phù hợp để nạp vào Milvus!")