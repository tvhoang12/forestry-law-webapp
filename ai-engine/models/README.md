# 🤖 Thư Mục Chứa Trọng Số Mô Hình Cục Bộ (Local LLM Weights)

Thư mục này dùng để lưu trữ file mô hình GGUF của **Qwen/Qwen3-4B** (hoặc `Qwen2.5-3B-Instruct`) để tiến trình `ai-service` nạp trực tiếp in-process vào RAM trên máy chủ Azure `Standard_B4as_v2`.

### 📥 Cách Đặt File Mô Hình:
1. Tải file GGUF lượng tử hóa (dung lượng ~2.4GB):
   ```bash
   wget -c -O ai-engine/models/Qwen3-4B-Q4_K_M.gguf \
     "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf"
   ```
2. Nếu file được đặt tại đây, `docker-compose.yml` sẽ tự động mount vào `/app/models` trong container và tiến trình Python sẽ tự động nhận diện file.
