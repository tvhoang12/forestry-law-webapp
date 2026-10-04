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

print("⏳ Đang tải mô hình Vector (Local)...")
model = SentenceTransformer(os.environ["EMBEDDING_MODEL_NAME"])

# Kết nối Milvus và Neo4j
milvus_client = MilvusClient(uri=os.environ["MILVUS_URL"])
milvus_client.load_collection(collection_name=os.environ["MILVUS_COLLECTION"])
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])
neo4j_driver = GraphDatabase.driver(URI, auth=AUTH)

print("✅ Backend Hybrid GraphRAG (Gemini SDK Mới) đã sẵn sàng!\n" + "="*50)

# ==========================================
# HÀM TRUY VẤN GRAPH-RAG (HỖ TRỢ ĐA NGỮ CẢNH)
# ==========================================
def ask_forestry_law(user_question):
    # -----------------------------------------------------
    # PHA 1: VECTOR SEARCH (Lấy Top 4 kết quả)
    # -----------------------------------------------------
    query_vector = model.encode(user_question).tolist()
    
    milvus_results = milvus_client.search(
        collection_name=os.environ["MILVUS_COLLECTION"],
        data=[query_vector], 
        limit=4,  # Lấy 4 Khoản có liên quan nhất
        output_fields=["search_text"],
        search_params={"metric_type": "COSINE", "params": {"ef": 64}}
    )
    
    if not milvus_results or not milvus_results[0]:
        return "Không tìm thấy dữ liệu liên quan trong hệ thống."
        
    # -----------------------------------------------------
    # PHA 2: GRAPH TRAVERSAL (Duyệt Neo4j gom nhóm các Điều)
    # -----------------------------------------------------
    dieu_set = set() # Dùng Set để lọc bỏ các Điều trùng lặp
    
    # Quét qua 4 kết quả của Milvus để trích xuất tên Điều
    for match in milvus_results[0]:
        matched_text = match["entity"]["search_text"]
        match_dieu = re.search(r'\[(.*?)\]', matched_text)
        if match_dieu:
            dieu_set.add(match_dieu.group(1).strip())
            
    full_context = ""
    
    # Lên Neo4j lấy toàn bộ nội dung của các Điều vừa tìm được
    with neo4j_driver.session() as session:
        for ten_dieu in dieu_set:
            neo4j_query = """
            MATCH (d:Dieu)-[:THUOC_CHUONG]->(c:Chuong)
            WHERE d.ten_dieu CONTAINS $ten_dieu
            RETURN d.parent_context AS context, c.ten_chuong AS chuong
            """
            record = session.run(neo4j_query, ten_dieu=ten_dieu).single()
            if record:
                full_context += f"📌 {record['chuong']} - {ten_dieu}:\n{record['context']}\n{'-'*40}\n"

    print("\n[LOG - CÁC NGỮ CẢNH HỆ THỐNG TRÍCH XUẤT ĐƯỢC]")
    # In ra 600 ký tự đầu để bạn kiểm tra
    print(full_context[:600] + "...\n(Đã cắt bớt log hiển thị)\n")

    # -----------------------------------------------------
    # PHA 3: LLM GENERATION (Nhờ Gemini tổng hợp và trả lời)
    # -----------------------------------------------------
    system_instruction = f"""Bạn là Trợ lý Cố vấn Pháp lý chuyên sâu về Hệ thống Pháp luật Lâm nghiệp Việt Nam (bao gồm Luật Lâm nghiệp, các Luật chuyên ngành liên quan, Nghị định của Chính phủ và Thông tư hướng dẫn).
Nhiệm vụ: Giải đáp thắc mắc của người dùng dựa trên các Điều khoản quy phạm pháp luật được trích xuất từ cơ sở dữ liệu tri thức bên dưới, giúp người dùng hiểu tường tận, chính xác bản chất pháp lý của vấn đề.

NGUYÊN TẮC HÀNH VĂN & TỔNG HỢP THEO PHƯƠNG PHÁP 5W1H TRÒN VĂN:
1. DIỄN ĐẠT MƯỢT MÀ, TỰ NHIÊN: Lồng ghép đầy đủ các khía cạnh phân tích pháp lý nhưng TUYỆT ĐỐI KHÔNG viết thô kệch dưới dạng các tiêu đề rời rạc (KHÔNG viết kiểu: "What: ...", "When: ...", "Who: ...", "Why: ...", "How: ..."). Hãy hành văn liền mạch, chuẩn mực như một chuyên gia tư vấn pháp lý thực thụ.
2. TRUYỀN TẢI ĐẦY ĐỦ VÀ RÕ RÀNG CÁC KHÍA CẠNH:
   - Bản chất quy định (Nội dung chính): Hành vi, quyền lợi, trách nhiệm hoặc nghĩa vụ được quy định cụ thể là gì?
   - Chủ thể áp dụng: Cơ quan, tổ chức, cộng đồng dân cư hay cá nhân nào có thẩm quyền, nghĩa vụ hoặc chịu tác động?
   - Phạm vi & Thời hiệu: Áp dụng trên phạm vi/loại rừng nào? Có hiệu lực từ thời điểm nào theo văn bản quy phạm pháp luật?
   - Căn cứ & Điều kiện: Cơ sở pháp lý, mục tiêu hoặc điều kiện tiên quyết để được áp dụng quy định.
   - Trình tự & Thủ tục (nếu có): Các bước tiến hành, hồ sơ hoặc phương thức thực hiện cụ thể.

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
        response = gemini_client.models.generate_content(
            model=os.environ["GEMINI_MODEL"],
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
# VÒNG LẶP CHAT TRÊN TERMINAL
# ==========================================
if __name__ == "__main__":
    print("🤖 Chatbot Luật Lâm Nghiệp đã khởi động. Gõ 'exit' hoặc 'quit' để thoát.\n")
    while True:
        user_input = input("🧑 Bạn: ")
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