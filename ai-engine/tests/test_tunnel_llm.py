#!/usr/bin/env python3
"""
Test script for Cloudflare Tunnel LLM Integration (Google Colab host)
Forestry Law AI Engine
"""

import sys
import time
from pathlib import Path

# Add src to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.config import settings
from src.services.local_qwen_service import local_qwen_service

def main():
    print("=" * 60)
    print("🌲 KIỂM TRA KẾT NỐI AI ENGINE QUA CLOUDFLARE TUNNEL (COLAB)")
    print("=" * 60)
    print(f"📌 Chế độ LLM:         {settings.LLM_PROVIDER}")
    print(f"🌐 Tunnel Endpoint:    {settings.TUNNEL_API_URL}")
    print(f"🤖 Tên Model:          {settings.ACTIVE_MODEL_NAME}")
    print(f"⏱️ Timeout:            {settings.TUNNEL_TIMEOUT}s")
    print("=" * 60)

    # 1. Test basic prompt
    test_question = "Xin chào! Bạn là ai và bạn hỗ trợ những lĩnh vực gì trong Luật Lâm nghiệp Việt Nam?"
    print(f"\n[Test 1] Gửi câu hỏi khởi tạo:\n>> {test_question}\n")

    start_time = time.time()
    try:
        reply = local_qwen_service.generate(
            prompt=test_question,
            system_instruction="Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam. Hãy trả lời ngắn gọn, lịch sự.",
            max_tokens=250,
            role="test_connection"
        )
        elapsed = time.time() - start_time
        print(f"⚡ Thời gian phản hồi: {elapsed:.2f} giây")
        print(f"📝 Kết quả phản hồi từ mô hình:\n{reply}\n")
    except Exception as e:
        print(f"❌ Lỗi khi gọi Tunnel LLM: {e}")
        return

    # 2. Test thinking detection & complex legal reasoning prompt
    complex_question = (
        "Hành vi khai thác trái phép 5 m3 gỗ tròn thông thường thuộc rừng phòng hộ "
        "thì bị phạt tiền bao nhiêu theo quy định hiện hành?"
    )
    needs_thinking = local_qwen_service.detect_thinking_need(complex_question)
    print("-" * 60)
    print(f"[Test 2] Kiểm tra câu hỏi nghiệp vụ & Thinking Mode:")
    print(f">> Câu hỏi: {complex_question}")
    print(f">> Kích hoạt Thinking Mode: {needs_thinking}\n")

    start_time = time.time()
    try:
        reply_complex = local_qwen_service.generate(
            prompt=complex_question,
            system_instruction="Bạn là Chuyên gia Pháp lý xử lý vi phạm Luật Lâm nghiệp. Dẫn chứng căn cứ xử phạt rõ ràng.",
            enable_thinking=needs_thinking,
            max_tokens=500,
            role="legal_reasoning"
        )
        elapsed = time.time() - start_time
        print(f"⚡ Thời gian phản hồi: {elapsed:.2f} giây")
        print(f"📝 Kết quả tư vấn pháp lý:\n{reply_complex}\n")
    except Exception as e:
        print(f"❌ Lỗi khi thực hiện kiểm tra pháp lý: {e}")
        return

    print("=" * 60)
    print("✅ HOÀN TẤT KIỂM TRA: Tunnel hoạt động tốt với AI Engine!")
    print("=" * 60)

if __name__ == "__main__":
    main()
