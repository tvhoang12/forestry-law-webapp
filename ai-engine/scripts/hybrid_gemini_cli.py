import sys

# Script cũ: trả lời bằng Gemini và đọc collection theo lược đồ trước rag_corpus_v2. Hệ thống chỉ dùng
# Qwen qua ai-service (LLM_PROVIDER), không có đường trả lời nào khác.
sys.exit(
    "hybrid_gemini_cli.py đã ngừng dùng. Thử truy hồi bằng ai-service đang chạy: "
    "POST http://localhost:8001/api/v1/rag/search {\"query\": \"...\", \"top_k\": 5} "
    "hoặc hỏi đáp: POST /api/v1/rag/chat {\"message\": \"...\"}; "
    "đánh giá truy hồi: python -X utf8 scripts/evaluate_retrieval.py."
)

import os
import re
from pathlib import Path
from sentence_transformers import SentenceTransformer
from pymilvus import MilvusClient
from neo4j import GraphDatabase
from google import genai
from google.genai import types

from dotenv import load_dotenv

for env_path in [
    Path(__file__).resolve().parents[2] / ".env",
    Path(__file__).resolve().parents[2] / "backend" / ".env",
]:
    load_dotenv(env_path)

# CẤU HÌNH CÁC KẾT NỐI (MILVUS, NEO4J, GEMINI)
GOOGLE_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")

if not GOOGLE_API_KEY:
    raise RuntimeError("GEMINI_API_KEY or GOOGLE_API_KEY must be configured")

gemini_client = genai.Client(api_key=GOOGLE_API_KEY)

EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
AI_SERVICE_URL = os.getenv("AI_SERVICE_URL", "http://localhost:8001")
MILVUS_URL = os.getenv("MILVUS_URL", "http://milvus:19530")
MILVUS_COLLECTION = os.getenv("MILVUS_COLLECTION", "luat_lam_nghiep_2026")
URI = os.getenv("NEO4J_URI", "bolt://neo4j:7687")
AUTH = (os.getenv("NEO4J_USER", "neo4j"), os.getenv("NEO4J_PASSWORD", "password123"))

# Kiểm tra AI Service để tạo embedding siêu tốc hoặc fallback sang model local
use_ai_service = False
try:
    import requests
    resp = requests.get(f"{AI_SERVICE_URL}/health", timeout=2)
    if resp.ok:
        use_ai_service = True
        print(f"🚀 Sử dụng AI Microservice tại {AI_SERVICE_URL} để tạo embedding tức thì!")
except Exception:
    pass

model = None
if not use_ai_service:
    print("⏳ Đang tải mô hình Vector (Local)...")
    cache_dir = os.environ.get("HF_HOME", "/root/.cache/huggingface")
    model = SentenceTransformer(EMBEDDING_MODEL_NAME, cache_folder=cache_dir)

# Kết nối Milvus và Neo4j
milvus_client = MilvusClient(uri=MILVUS_URL)
try:
    milvus_client.load_collection(collection_name=MILVUS_COLLECTION)
except Exception:
    pass
neo4j_driver = GraphDatabase.driver(URI, auth=AUTH)

print("✅ Backend Hybrid GraphRAG (Gemini SDK Mới) đã sẵn sàng!\n" + "="*50)

# ==========================================
# HÀM TRUY VẤN GRAPH-RAG (HỖ TRỢ ĐA NGỮ CẢNH)
# ==========================================
def ask_forestry_law(user_question):
    # -----------------------------------------------------
    # PHA 1: VECTOR SEARCH (Lấy Top 10 kết quả đa chiều)
    # -----------------------------------------------------
    if use_ai_service:
        emb_res = requests.post(
            f"{AI_SERVICE_URL}/api/v1/embeddings",
            json={"text": user_question},
            timeout=10
        )
        query_vector = emb_res.json().get("embedding", [])
    else:
        query_vector = model.encode(user_question).tolist()
    
    milvus_results = milvus_client.search(
        collection_name=MILVUS_COLLECTION,
        data=[query_vector], 
        limit=10,  # Lấy 10 Khoản có liên quan nhất để bao quát đa thời kỳ
        output_fields=["search_text", "parent_context", "article", "chapter"],
        search_params={"metric_type": "COSINE", "params": {"ef": 64}}
    )
    
    if not milvus_results or not milvus_results[0]:
        return "Không tìm thấy dữ liệu liên quan trong hệ thống."
        
    # -----------------------------------------------------
    # PHA 2: GRAPH TRAVERSAL (Duyệt Neo4j gom nhóm các Điều và nạp Lịch sử sửa đổi)
    # -----------------------------------------------------
    dieu_set = set()
    article_ids = set()
    for match in milvus_results[0]:
        entity = match.get("entity", {})
        art = entity.get("article", "")
        if art and "Điều" in art:
            dieu_set.add(art.strip())
        matched_text = entity.get("search_text", "")
        match_dieu = re.search(r'\[(.*?)\]', matched_text)
        if match_dieu:
            dieu_name = match_dieu.group(1).strip()
            if "Điều " in dieu_name:
                dieu_set.add(dieu_name)
        m_id = re.search(r'Điều\s+(\d+[a-z]?)', f"{art} {matched_text}", re.IGNORECASE)
        if m_id:
            article_ids.add(f"D_{m_id.group(1)}")
            
    full_context = ""
    seen_articles = set()
    
    # Lên Neo4j lấy toàn bộ nội dung của các Điều và Lịch sử sửa đổi
    with neo4j_driver.session() as session:
        query_lower = user_question.lower()
        cypher = """
        MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
        OPTIONAL MATCH (d)-[:LIEN_QUAN_THAM_QUYEN]->(cq:CoQuan)
        WITH d, c, cq,
             CASE WHEN d.id IN $article_ids OR any(article_name IN $article_names WHERE d.ten_dieu CONTAINS article_name OR article_name CONTAINS d.ten_dieu) THEN 1 ELSE 0 END AS vector_matched
        WHERE vector_matched = 1
           OR (toLower(d.ten_dieu) CONTAINS 'giao rừng' AND toLower(d.ten_dieu) CONTAINS 'cho thuê rừng')
           OR ($query_lower CONTAINS 'thẩm quyền' AND toLower(d.ten_dieu) CONTAINS 'thẩm quyền')
        RETURN DISTINCT d.id AS id, d.parent_context AS context, c.ten_chuong AS chuong, d.ten_dieu AS full_dieu, d.historical_note AS hist_note, vector_matched
        ORDER BY vector_matched DESC, id ASC
        LIMIT 12
        """
        records = list(session.run(cypher, article_names=list(dieu_set), article_ids=list(article_ids), query_lower=query_lower))
        for record in records:
            ten_dieu = record["full_dieu"]
            if not ten_dieu or ten_dieu in seen_articles:
                continue
            seen_articles.add(ten_dieu)
            ctx = record.get("context", "")
            hist = record.get("hist_note", "")
            if hist and hist not in ctx:
                ctx = f"{ctx}\n\n{hist}"
            full_context += f"📌 {record.get('chuong', '')} - {ten_dieu}:\n{ctx}\n{'-'*40}\n"

    # Fallback nếu graph không tìm thấy, lấy parent_context từ Milvus
    if not full_context.strip():
        for match in milvus_results[0]:
            p_ctx = match["entity"].get("parent_context", "")
            if p_ctx and p_ctx not in full_context:
                full_context += f"📌 {p_ctx}\n{'-'*40}\n"

    print("\n[LOG - CÁC NGỮ CẢNH HỆ THỐNG TRÍCH XUẤT ĐƯỢC]")
    print(full_context[:600] + "...\n(Đã cắt bớt log hiển thị)\n")

    # -----------------------------------------------------
    # PHA 3: LLM GENERATION (Nhờ Gemini tổng hợp và trả lời)
    # -----------------------------------------------------
    system_instruction = f"""Bạn là Trợ lý Cố vấn Pháp lý chuyên sâu về Hệ thống Pháp luật Lâm nghiệp Việt Nam (bao gồm Luật Lâm nghiệp 2017, các Luật sửa đổi bổ sung năm 2023, 2024, 2025/2026, Nghị định của Chính phủ và Thông tư hướng dẫn).
Nhiệm vụ: Giải đáp thắc mắc của người dùng một cách chính xác, mạch lạc, dễ hiểu và chuẩn mực pháp lý dựa trên các Điều luật được cung cấp, giúp người dùng hiểu tường tận bản chất pháp lý và các mốc sửa đổi qua các thời kỳ.

NGUYÊN TẮC HÀNH VĂN & TỔNG HỢP THEO PHƯƠNG PHÁP 5W1H TRÒN VĂN:
1. DIỄN ĐẠT MƯỢT MÀ, TỰ NHIÊN: Lồng ghép đầy đủ các khía cạnh phân tích pháp lý nhưng TUYỆT ĐỐI KHÔNG viết thô kệch dưới dạng các tiêu đề rời rạc (KHÔNG viết kiểu: "What: ...", "When: ...", "Who: ...", "Why: ...", "How: ..."). Hãy hành văn liền mạch, chuẩn mực như một chuyên gia tư vấn pháp lý thực thụ.
2. TRUYỀN TẢI ĐẦY ĐỦ VÀ RÕ RÀNG CÁC KHÍA CẠNH:
   - Bản chất quy định (Nội dung chính): Hành vi, quyền lợi, trách nhiệm hoặc nghĩa vụ được quy định cụ thể là gì?
   - Chủ thể áp dụng: Cơ quan, tổ chức, cộng đồng dân cư hay cá nhân nào có thẩm quyền, nghĩa vụ hoặc chịu tác động?
   - Phạm vi & Thời hiệu: Áp dụng trên phạm vi/loại rừng nào? Có hiệu lực từ thời điểm nào theo văn bản quy phạm pháp luật?
   - Căn cứ & Điều kiện: Cơ sở pháp lý, mục tiêu hoặc điều kiện tiên quyết để được áp dụng quy định.
   - Trình tự & Thủ tục (nếu có): Các bước tiến hành, hồ sơ hoặc phương thức thực hiện cụ thể.

QUY TẮC BẮT BUỘC VỀ ĐỐI CHIẾU THỜI KỲ & LỊCH SỬ SỬA ĐỔI (BẮT BUỘC):
- Khi người dùng hỏi về quy định của "Luật Lâm nghiệp 2017" hoặc các thẩm quyền/quy định có sự thay đổi giữa các thời kỳ:
  1. TRẢ LỜI ĐẦY ĐỦ QUY ĐỊNH GỐC NĂM 2017: Nêu rõ quy định theo Luật Lâm nghiệp 2017 gốc (trước khi sửa đổi) dựa trên mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】 trong ngữ cảnh. Ví dụ: "Theo quy định tại Khoản 2 Điều 23 Luật Lâm nghiệp 2017 (số 16/2017/QH14), thẩm quyền giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng đối với hộ gia đình, cá nhân và cộng đồng dân cư thuộc về Ủy ban nhân dân cấp huyện."
  2. GIẢI THÍCH RÕ SỰ CHUYỂN GIAO THẨM QUYỀN / SỬA ĐỔI THEO LUẬT MỚI: Chỉ rõ căn cứ pháp lý sửa đổi (ví dụ: Khoản 7 Điều 8 Luật số 146/2025/QH15 có hiệu lực từ ngày 01/01/2026), giải thích rõ sự chuyển giao thẩm quyền (thẩm quyền này đã được phân cấp chuyển giao từ Ủy ban nhân dân cấp huyện cho Chủ tịch Ủy ban nhân dân cấp xã; Ủy ban nhân dân cấp huyện không còn thẩm quyền này kể từ ngày 01/01/2026).
  3. KẾT LUẬN MINH BẠCH: Khẳng định rõ tình trạng áp dụng hiện nay để người dùng nắm vững cả quy định của văn bản 2017 gốc và văn bản hiện hành đang có hiệu lực thi hành.

QUY TẮC BẮT BUỘC VỀ DỮ LIỆU & NGUYÊN TẮC NULL-SAFETY (GROUNDED 100%):
1. BẮT BUỘC TRÍCH DẪN NGUỒN CỤ THỂ: Mọi phân tích, khẳng định đều phải dẫn chứng rõ ràng (Ví dụ: "Căn cứ Khoản X Điều Y Nghị định số...", "Theo Khoản A Điều B Luật Lâm nghiệp...").
2. QUY TẮC XỬ LÝ KHI DỮ LIỆU ĐỂ TRỐNG HOẶC NULL:
   - Nếu trong văn bản trích dẫn một trường/khía cạnh (như thời hạn, thẩm quyền xử lý, thủ tục chi tiết hay trường hợp ngoại lệ) mang giá trị null, để trống hoặc không được văn bản quy định, bạn BẮT BUỘC phải thông báo và giải thích minh bạch cho người dùng biết rằng: Pháp luật hiện hành / văn bản pháp luật trích dẫn không quy định về nội dung này.
   - TUYỆT ĐỐI KHÔNG BỊA ĐẶT, KHÔNG TỰ SUY DIỄN: Nghiêm cấm tự tạo ra quy trình ngoài thực tế, không phỏng đoán số ngày/thời hạn, không tự gán quyền cho cơ quan không được luật trao quyền.
3. PHẠM VI TRẢ LỜI: Chỉ sử dụng thông tin từ [CÁC ĐIỀU LUẬT LIÊN QUAN] bên dưới. Nếu dữ liệu hoàn toàn không có thông tin, hãy trả lời thẳng thắn: "Dữ liệu pháp luật hiện có chưa có quy định về vấn đề này".

[CÁC ĐIỀU LUẬT LIÊN QUAN]:
{full_context}
"""

    try:
        model_name = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
        response = gemini_client.models.generate_content(
            model=model_name,
            contents=user_question,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.1,
            )
        )
        return response.text
    except Exception as e:
        return f"Lỗi gọi Gemini API: {str(e)}"

# ==========================================
# VÒNG LẶP CHAT TRÊN TERMINAL / CLI ARG
# ==========================================
if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        query = " ".join(sys.argv[1:]).strip()
        print(f"🧑 Câu hỏi: {query}")
        print("🤖 Gemini đang phân tích Đồ thị tri thức & Vector DB...")
        ans = ask_forestry_law(query)
        print("\n⚖️ Trả lời:")
        print(ans)
        print("-" * 60)
        sys.exit(0)

    print("🤖 Chatbot Luật Lâm Nghiệp đã khởi động. Gõ 'exit' hoặc 'quit' để thoát.\n")
    while True:
        try:
            user_input = input("🧑 Bạn: ")
        except (EOFError, KeyboardInterrupt):
            print("\nTạm biệt!")
            break
        if user_input.lower() in ['exit', 'quit']:
            print("Tạm biệt!")
            break
            
        if not user_input.strip():
            continue
            
        print("🤖 Gemini đang phân tích Đồ thị tri thức...")
        answer = ask_forestry_law(user_input)
        
        print("\n⚖️ Trả lời:")
        print(answer)
        print("-" * 60)