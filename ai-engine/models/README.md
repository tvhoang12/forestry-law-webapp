# Thư mục mô hình GGUF (chỉ dùng khi `LLM_PROVIDER=local`)

Cấu hình mặc định là `LLM_PROVIDER=tunnel`: `ai-service` gọi mô hình Qwen chạy trên máy chủ riêng của nhóm qua
API tương thích OpenAI (`TUNNEL_API_URL`, `TUNNEL_MODEL_NAME`) và **không đọc thư mục này**.

Thư mục này chỉ dùng khi đặt `LLM_PROVIDER=local`: `ai-service` nạp một file GGUF vào chính tiến trình của nó
(thư viện `llama-cpp-python`, hiện đang để chú thích trong `ai-engine/requirements.txt`, phải cài thêm). Chỉ
dùng đúng một nguồn mô hình, không có fallback giữa `tunnel` và `local`.

## Cách `ai-service` tìm file mô hình (`src/services/llm_service.py`)

1. `LOCAL_MODEL_PATH`, nếu đặt và file tồn tại.
2. File `*.gguf` trong `/app/models` (thư mục này, được `docker-compose.yml` gắn vào container), trong
   `ai-engine/models/` khi chạy trực tiếp, hoặc trong thư mục cache Hugging Face, có tên chứa
   `LOCAL_MODEL_FILENAME` hoặc chứa chữ `qwen`.
3. Nếu không có, tải `LOCAL_MODEL_FILENAME` từ kho `LOCAL_MODEL_REPO` trên Hugging Face
   (mặc định `Qwen3-4B-Q4_K_M.gguf` từ `Qwen/Qwen3-4B-GGUF`).

Không tìm được file thì `ai-service` dừng khi khởi động.

## Đặt file mô hình thủ công

```bash
wget -c -O ai-engine/models/Qwen3-4B-Q4_K_M.gguf \
  "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf"
```

Các biến liên quan: `LOCAL_MODEL_FILENAME`, `LOCAL_MODEL_PATH`, `LOCAL_MODEL_REPO`, `LOCAL_MODEL_THREADS`,
`LOCAL_MODEL_CTX_SIZE`, `LOCAL_MODEL_NAME` (xem `ai-engine/README.md`).

Máy chủ triển khai: [cần nhóm xác nhận: cấu hình máy chủ thật]. Phiên bản trước của tệp này ghi Azure
`Standard_B4as_v2`, còn `deploy.sh` cũ ghi VPS 4 GB RAM; tổng giới hạn bộ nhớ trong `docker-compose.yml` là
10.912 MB, trong đó `ai-service` được tới 8.192 MB (xem `README.md` ở thư mục gốc).
