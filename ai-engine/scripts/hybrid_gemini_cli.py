import os
import re
import json
from sentence_transformers import SentenceTransformer
from pymilvus import MilvusClient
from neo4j import GraphDatabase
from google import genai
from google.genai import types

try:
    from dotenv import load_dotenv
    load_dotenv("backend/.env")
    load_dotenv(".env")
    load_dotenv("../backend/.env")
except ImportError:
    pass

# ==========================================
# CẤU HÌNH CÁC KẾT NỐI (MILVUS, NEO4J, GEMINI)
# ==========================================
# 1. Điền API Key của Google Gemini từ .env hoặc credential.json
GOOGLE_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")

if not GOOGLE_API_KEY:
    CREDENTIAL_PATH = "backend/credential.json"
    if not os.path.exists(CREDENTIAL_PATH):
        CREDENTIAL_PATH = "../backend/credential.json"
    if os.path.exists(CREDENTIAL_PATH):
        with open(CREDENTIAL_PATH, 'r') as f:
            credential = json.load(f)
            GOOGLE_API_KEY = credential.get("apiKeys", {}).get("gemini")

gemini_client = genai.Client(api_key=GOOGLE_API_KEY)

print("⏳ Đang tải mô hình Vector (Local)...")
model = SentenceTransformer('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2')

print("🔌 Đang kết nối tới Milvus & Neo4j...")
# Kết nối Milvus theo chuẩn mới (MilvusClient)
milvus_client = MilvusClient(uri="http://localhost:19530")
milvus_client.load_collection(collection_name="luat_lam_nghiep_2026")

# Kết nối Neo4j
URI = "bolt://localhost:7687"
AUTH = ("neo4j", "password123")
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
        collection_name="luat_lam_nghiep_2026",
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
    system_instruction = f"""Bạn là Trợ lý Pháp lý chuyên nghiệp về Luật Lâm nghiệp Việt Nam.
Dưới đây là một số Điều luật được trích xuất từ cơ sở dữ liệu. Hãy đọc kỹ và tìm ra câu trả lời ĐÚNG NHẤT cho người dùng.
- Tổng hợp thông tin logic, đi thẳng vào vấn đề.
- BẮT BUỘC TRÍCH DẪN NGUỒN ở cuối câu (Ví dụ: Theo Khoản X, Điều Y...). Nếu thông tin nằm ở nhiều Điều, hãy trích dẫn đủ.
- Tuyệt đối không tự bịa thêm thông tin ngoài các Điều luật được cung cấp. Nếu trong toàn bộ các Điều luật này không có dữ liệu để trả lời, hãy nói "Dữ liệu hiện tại không đề cập đến vấn đề này".

[CÁC ĐIỀU LUẬT LIÊN QUAN]:
{full_context}
"""

    try:
        response = gemini_client.models.generate_content(
            model='gemini-2.5-flash',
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