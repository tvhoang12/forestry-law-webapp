# Kế hoạch tinh chỉnh mô hình ngôn ngữ (chờ duyệt)

Trạng thái: **chưa chạy**. Chỉ thực hiện khi được duyệt. Cơ sở: báo cáo mục 3.5.

## 1. Mục tiêu

Tinh chỉnh Qwen3.5-4B (mô hình đang phục vụ, đạt điểm cao nhất 90,7/100 trong benchmark 9 mô hình ngày 11/12/2026, gồm cả Qwen3.5-9B (83,2), Ministral-8B (60,0), Phi-4-mini (58,6)) bằng QLoRA để sửa hai lỗi còn lại, **không** dạy nội dung luật:

| Độ đo (evaluate_llm.py) | Hiện tại (Qwen3.5-4B) | Mục tiêu |
|---|---|---|
| format (≤200 từ, không khuyến cáo chung chung) | 0,896 | ≥ 0,97 |
| auditor_json (JSON hợp lệ) | 0,957 | 1,000 |
| citation, grounded, refusal, rewrite | 0,921 / 1 / 1 / 1 | không giảm |
| median_seconds | 7,44 s | không tăng quá 10% |

Điều kiện dừng: nếu sửa cấu hình (bước 0) đã đạt mục tiêu thì **không** tinh chỉnh.

## 2. Bước 0: sửa ở cấu hình (làm trước, rẻ hơn)

- Nút kiểm duyệt: cả 2 lỗi JSON đều do bị cắt ở `AUX_MAX_TOKENS = 512` (`finish_reason=length`). Tăng giới hạn riêng cho auditor (ví dụ 1024) hoặc yêu cầu trường nhận xét ≤ 2 câu.
- Nút tổng hợp: 5/48 câu dài 206–233 từ. Thêm giới hạn độ dài rõ hơn trong câu lệnh hệ thống.
- Chạy lại `evaluate_llm.py run` + `compare`; nếu đạt mục tiêu ở mục 1 thì dừng kế hoạch tại đây.

## 3. Dữ liệu

| Vai trò | Nguồn | Số mẫu dự kiến |
|---|---|---|
| synthesis | Câu hỏi sinh từ 4.787 Khoản (mỗi Khoản 1–2 câu) → chạy truy hồi thật của hệ thống → câu trả lời mẫu do mô hình lớn hơn viết, người duyệt đối chiếu Điều | 2.000 |
| synthesis (từ chối) | Câu hỏi ngoài phạm vi kho + ngữ cảnh rỗng → câu từ chối chuẩn | 300 |
| router | Câu pháp luật / lời chào, nhãn đúng 1 từ | 400 |
| rewriter | Hội thoại 2 lượt sinh từ các cặp Điều liên quan | 500 |
| auditor | Bản nháp đúng / sai + JSON ngắn | 600 |

- Định dạng: JSONL theo chat template của mô hình gốc, đúng câu lệnh hệ thống mà `multi_agent_graph.py` đang dùng.
- Loại bỏ mọi câu trùng hoặc gần trùng với `retrieval_eval.jsonl` và `llm_eval_dialogues.jsonl` (bộ đánh giá giữ nguyên làm tập kiểm tra).
- Chia 90/10 train/validation.
- Ước lượng công duyệt: ~3.800 mẫu × ~20 giây ≈ 21 giờ người.

## 4. Huấn luyện

- Phương pháp: QLoRA (trọng số gốc 4 bit NF4), LoRA r = 16, alpha = 32, dropout 0,05, gắn vào q, k, v, o, gate, up, down projection.
- Siêu tham số khởi điểm: lr 2e-4, cosine, warmup 3%, 2 epoch, batch hiệu dụng 16, độ dài tối đa 4.096 token.
- Thư viện: transformers + peft + bitsandbytes + trl (SFTTrainer), chạy trong container riêng, không đụng image của hệ thống.
- Phần cứng: GPU A10G 24 GB. **vLLM phải dừng trong lúc huấn luyện** (đang chiếm 85% VRAM) → chatbot ngừng phục vụ.
- Thời gian ước tính: mô hình ~4B, ~3.400 mẫu × 2 epoch: 1,5–3 giờ; mô hình 7B: 3–5 giờ. Nên chạy ngoài giờ cao điểm.

## 5. Đánh giá và triển khai

1. Gộp adapter vào mô hình gốc (`merge_and_unload`), lưu BF16 vào thư mục riêng trong `~/.cache/huggingface`.
2. Chạy `scripts/evaluate_llm.py run` trên mô hình đã tinh chỉnh (bench.sh, container `vllm-eval`), `compare` với bản gốc.
3. Chỉ triển khai nếu đạt mục 1 và không độ đo nào giảm quá 1 điểm phần trăm.
4. Triển khai: đổi `--model` của container `vllm` và `TUNNEL_MODEL_NAME`; giữ bản gốc để quay lại trong 1 lệnh.
5. Chạy `tools/e2e/kiem-thu-tinh-nang.mjs` (TC_014, TC_022) sau khi đổi mô hình.

## 6. Rủi ro

- Quên năng lực chung (catastrophic forgetting): kiểm soát bằng r nhỏ, 2 epoch, kiểm tra trên bộ đánh giá giữ riêng.
- Luật sửa đổi: không đưa nội dung luật vào mục tiêu học; RAG vẫn là nguồn tri thức duy nhất.
- Thời gian ngừng dịch vụ khi huấn luyện: cần lịch được duyệt trước.

## 7. Cần duyệt

- [ ] Kết quả bước 0 chưa đạt mục tiêu → cho phép làm dữ liệu (≈ 21 giờ công duyệt).
- [ ] Lịch dừng chatbot để huấn luyện (1,5–5 giờ).
- [x] Mô hình gốc: Qwen3.5-4B (đã chốt theo benchmark).

Ghi chú từ benchmark: hai mô hình Vi-Qwen2-RAG (đã tinh chỉnh RAG tiếng Việt theo khuôn câu lệnh khác) có điểm thấp nhất (70,9 và 74,6), trả lời dài 221–260 từ. Vì vậy dữ liệu tinh chỉnh bắt buộc phải theo đúng câu lệnh hệ thống của `multi_agent_graph.py`.
