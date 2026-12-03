#!/usr/bin/env python3
"""
Kiểm tra đầu-cuối luồng hội thoại đa tác tử của AI service đang chạy.

    python tests/test_multi_agent_chat.py                 # mặc định http://localhost:8001
    AI_SERVICE_URL=http://<server>:8001 python tests/test_multi_agent_chat.py

Mỗi lượt phải có điều luật truy hồi (references) và câu trả lời phải nhắc tới "Điều".
Lượt 2 là câu hỏi nối tiếp, gửi kèm lịch sử, ở gói "paid" để chạy tác tử viết lại câu hỏi và kiểm duyệt.
"""

import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE_URL = os.getenv("AI_SERVICE_URL", "http://localhost:8001").rstrip("/")
TIMEOUT = int(os.getenv("AI_SERVICE_TIMEOUT_SECONDS", "300"))


def post_chat(message: str, tier: str, history: list) -> dict:
    payload = {"message": message, "session_id": "smoke_test", "user_tier": tier, "history": history}
    req = urllib.request.Request(
        f"{BASE_URL}/api/v1/rag/chat",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        return json.loads(resp.read().decode("utf-8"))


def run_turn(label: str, message: str, tier: str, history: list) -> dict:
    print("=" * 70)
    print(f"{label} [{tier}] {message}")
    started = time.time()
    try:
        data = post_chat(message, tier, history)
    except urllib.error.HTTPError as e:
        print(f"❌ HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}")
        sys.exit(1)
    except urllib.error.URLError as e:
        print(f"❌ Không kết nối được {BASE_URL}: {e.reason}")
        sys.exit(1)

    print(f"⏱️  {time.time() - started:.1f}s | model={data.get('model')} | usage={data.get('usage')}")
    print(f"🔎 Truy vấn sau khi viết lại: {data.get('rewritten_query')}")
    print(f"📚 References: {data.get('references')}")
    print(f"📝 Answer:\n{data.get('answer')}\n")

    problems = []
    if not data.get("references"):
        problems.append("không có điều luật nào được truy hồi")
    if "điều" not in (data.get("answer") or "").lower():
        problems.append("câu trả lời không dẫn Điều luật nào")
    if problems:
        print("❌ " + "; ".join(problems))
        sys.exit(1)
    return data


def main() -> None:
    q1 = "Cộng đồng dân cư có được Nhà nước giao rừng tín ngưỡng không?"
    turn1 = run_turn("Lượt 1", q1, "free", [])

    q2 = "Vậy họ có những quyền và nghĩa vụ gì đối với khu rừng đó?"
    history = [
        {"role": "user", "content": q1},
        {"role": "assistant", "content": turn1["answer"]},
    ]
    run_turn("Lượt 2", q2, "paid", history)
    print("✅ Cả hai lượt đều trả lời dựa trên điều luật truy hồi.")


if __name__ == "__main__":
    main()
