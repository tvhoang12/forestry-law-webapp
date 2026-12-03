#!/usr/bin/env python3
"""
Kiểm tra kết nối tới máy chủ LLM đang cấu hình (LLM_PROVIDER), không qua RAG.
Chạy từ thư mục ai-engine:  python tests/test_tunnel_llm.py
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.config import settings
from src.services.llm_service import LLMServiceError, detect_thinking_need, llm_service


def ask(prompt: str, system_instruction: str, enable_thinking: bool, max_tokens: int, role: str) -> bool:
    started = time.time()
    try:
        result = llm_service.generate(
            prompt,
            system_instruction=system_instruction,
            enable_thinking=enable_thinking,
            max_tokens=max_tokens,
            role=role,
        )
    except LLMServiceError as e:
        print(f"❌ Lỗi khi gọi LLM: {e}")
        return False
    print(f"⚡ Thời gian phản hồi: {time.time() - started:.2f} giây")
    print(f"🔢 Token: {result.prompt_tokens} prompt + {result.completion_tokens} completion, finish_reason={result.finish_reason}")
    print(f"📝 Kết quả:\n{result.text or '(rỗng)'}\n")
    return bool(result.text)


def main() -> int:
    print("=" * 60)
    print(f"📌 Chế độ LLM:   {settings.LLM_PROVIDER}")
    print(f"🌐 Endpoint:     {settings.TUNNEL_API_URL if settings.LLM_PROVIDER == 'tunnel' else '(in-process)'}")
    print(f"🤖 Tên Model:    {settings.ACTIVE_MODEL_NAME}")
    print(f"⏱️ Timeout:      {settings.TUNNEL_TIMEOUT}s")
    print("=" * 60)

    try:
        llm_service.initialize()
    except LLMServiceError as e:
        print(f"❌ Cấu hình LLM không hợp lệ: {e}")
        return 1

    print("\n[Test 1] Câu hỏi chào hỏi, tắt chế độ suy nghĩ")
    ok = ask(
        "Xin chào! Bạn là ai và bạn hỗ trợ những lĩnh vực gì trong Luật Lâm nghiệp Việt Nam?",
        "Bạn là Trợ lý Cố vấn Pháp lý Luật Lâm nghiệp Việt Nam. Hãy trả lời ngắn gọn, lịch sự.",
        enable_thinking=False,
        max_tokens=256,
        role="test_connection",
    )

    complex_question = (
        "Hành vi khai thác trái phép 5 m3 gỗ tròn thông thường thuộc rừng phòng hộ "
        "thì bị phạt tiền bao nhiêu theo quy định hiện hành?"
    )
    thinking = detect_thinking_need(complex_question)
    print(f"[Test 2] Câu hỏi nghiệp vụ, chế độ suy nghĩ = {thinking}")
    ok = ask(
        complex_question,
        "Bạn là Chuyên gia Pháp lý xử lý vi phạm Luật Lâm nghiệp. Dẫn chứng căn cứ xử phạt rõ ràng.",
        enable_thinking=thinking,
        max_tokens=settings.LLM_MAX_TOKENS,
        role="legal_reasoning",
    ) and ok

    print("=" * 60)
    print("✅ LLM hoạt động." if ok else "❌ Có bước không trả về nội dung.")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
