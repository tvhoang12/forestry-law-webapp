# Kế hoạch giảm phân vị 90 thời gian trả lời (mục tiêu O8)

## Hiện trạng

Số đo: lần chạy bộ câu hỏi của Gemma 4 26B A4B trên kho 151 văn bản (58 lượt, 4 câu song song, EC2 g5.xlarge, 90% bộ nhớ GPU).

| Cấu hình | Trung vị | P90 |
|---|---:|---:|
| Hiện nay (đo) | 8,76 s | 42,26 s |
| Có kiểm duyệt, không sinh lại (ước lượng) | 8,62 s | 27,56 s |
| Không kiểm duyệt, không sinh lại (ước lượng) | 6,57 s | 22,72 s |
| Mục tiêu O8 | ≤ 10 s | ≤ 20 s |

Nguyên nhân, xếp theo mức ảnh hưởng:

1. **Sinh lại.** 10/48 lượt pháp luật bị nút kiểm duyệt bác ([multi_agent_graph.py:215](../ai-engine/src/services/multi_agent_graph.py#L215), chỉ áp dụng cho tài khoản trả phí). Lần tổng hợp thứ hai mất 10–53 s.
2. **Câu trả lời dài.** Trung vị đầu ra của bước tổng hợp là 368 token, nhưng các lượt chậm sinh 700–1.970 token. Ở 4 lượt song song, mỗi yêu cầu chỉ còn khoảng 40 token/s (một yêu cầu đơn lẻ đạt 88,6 token/s), nên 1.000 token tốn khoảng 25 s. `LLM_MAX_TOKENS` hiện là 2048, và prompt ghi "không giới hạn độ dài" (giới hạn 200 từ đã được bỏ có chủ đích để câu trả lời đủ ý).
3. **Kiểm duyệt.** Lượt duyệt ngay mất khoảng 1,5 s. Lượt bị bác mất 5–9 s vì nút kiểm duyệt viết góp ý dài 100–400 token.
4. **Tranh chấp GPU.** KV cache chỉ đủ 22.009 token (khoảng 1,3 yêu cầu dài), nên từ 4 yêu cầu song song trở lên các lượt phải xếp hàng.

## Các bước

### Bước 1. Bỏ sinh lại, giữ kiểm duyệt làm cờ cảnh báo (ưu tiên cao, dễ làm)

- Khi bị bác, nút kiểm duyệt vẫn trả bản nháp, kèm cờ `audit_flagged` và góp ý vào log hoặc metadata; không quay lại `legal_synthesis`.
- Thêm biến cấu hình `AUDIT_REGENERATE` (mặc định `false`) để còn bật lại khi cần so sánh.
- Giới hạn góp ý của nút kiểm duyệt: `max_tokens` khoảng 128, chỉ yêu cầu `passed` và một câu ngắn.
- Ước lượng hiệu quả: P90 từ 42 s xuống khoảng 27 s.
- Đánh đổi: mất cơ hội sửa 10/48 bản nháp. Cần chấm lại độ đúng (trích dẫn, bám ngữ cảnh) xem chất lượng giảm bao nhiêu.

### Bước 2. Kiểm soát độ dài câu trả lời (ưu tiên cao)

- Đặt `max_tokens` riêng cho bước tổng hợp, thử 800 và 1.000. Khi gặp `finish_reason=length`, cắt ở câu hoặc ý cuối cùng còn trọn vẹn thay vì để dở.
- Sửa prompt tổng hợp: trích nội dung Điều, Khoản theo kiểu tóm ý thay vì chép nguyên văn; không lặp lại căn cứ đã nêu. Vẫn giữ yêu cầu đủ ý.
- Đánh đổi: dễ mâu thuẫn với quyết định bỏ giới hạn 200 từ. Cần đo cả độ đủ ý trên 20 mẫu đã được 2 người chấm.
- Kỳ vọng: cùng với Bước 1, P90 xuống dưới 20 s.

### Bước 3. Giảm tranh chấp GPU (ưu tiên trung bình)

- Nâng `--gpu-memory-utilization` lên 0,95: KV cache đạt 32.952 token, đạt ngưỡng ở 8 yêu cầu đồng thời (đã đo ở Chương 3). Cần kiểm tra lại các container khác trên cùng máy có còn đủ bộ nhớ không.
- Thử `--enable-prefix-caching` để các lượt cùng ngữ cảnh truy hồi dùng lại phần prompt đã tính.
- Rút ngắn ngữ cảnh gửi mô hình: lượt dài nhất dùng hơn 10.000 token đầu vào. Có thể giảm `top_k` hoặc cắt các Điều có điểm xếp hạng thấp.

### Bước 4. Truyền câu trả lời theo dòng (streaming) (ưu tiên trung bình, không đổi số P90)

- Hiện chưa có streaming từ dịch vụ AI qua backend tới frontend. Thêm SSE thì người dùng thấy chữ đầu tiên sau khoảng 1–2 s, dù thời gian hoàn tất không đổi.
- Không thay được mục tiêu O8 vì O8 đo thời gian hoàn tất. Có thể bổ sung chỉ số "thời gian tới chữ đầu tiên" vào báo cáo.

### Bước 5. Đo lại và cập nhật báo cáo

- Chạy lại bộ 58 lượt với `run_model.sh` và `chapter3_tables.py` trên EC2, cùng điều kiện 4 câu song song, với các cấu hình:
  1. Bước 1
  2. Bước 1 + 2
  3. Bước 1 + 2 + 3
- Với mỗi cấu hình, ghi trung vị, P90, các độ đo chất lượng của Chương 3, và đối chiếu với 20 mẫu chatbot đã được chấm.
- Chọn cấu hình đạt P90 ≤ 20 s mà độ đúng giảm ít nhất. Sau đó cập nhật:
  - Bảng ở mục 5.5 và Bảng 5.2 (chương 5)
  - Bảng 3.5 và mục 3.5 nếu thay số (chương 3)
  - Đối chiếu O8 ở chương 6
  - Bảng 6.23 (đang chờ chạy lại)

## Tiêu chí hoàn thành

- P90 thời gian một lượt ≤ 20 s và trung vị ≤ 10 s, đo trên mọi lượt (không loại lượt nào), 4 câu song song.
- Trích dẫn đúng, bám ngữ cảnh và từ chối đúng không giảm quá 1 câu so với lần đo hiện tại.
- Số trong báo cáo là số đo, không phải số ước lượng.
