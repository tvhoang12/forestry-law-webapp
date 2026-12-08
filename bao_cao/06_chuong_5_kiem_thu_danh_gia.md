# CHƯƠNG 5. KIỂM THỬ VÀ ĐÁNH GIÁ {#sec:c5}

Chương này trình bày cách kiểm thử, kết quả chạy script kiểm thử tự động trên máy chủ và đánh giá hệ thống so với mục tiêu.

## 5.1. Phương pháp kiểm thử {#sec:c5-ke-hoach}

Một script kiểm thử tự động chạy trên máy chủ triển khai, gồm bảy phần:

1. **Kiểm thử đơn vị dịch vụ AI:** 94 ca về dựng kho, tách văn bản, xếp hạng, ngưỡng bằng chứng, nạp dữ liệu và truy hồi.
2. **Đánh giá truy hồi:** bộ 42 câu hỏi có nhãn, so sánh truy hồi theo từ khóa với truy hồi lai.
3. **Kiểm thử tích hợp backend:** 9 ca về truy cập đồng thời, phân quyền và SQL injection, trên cơ sở dữ liệu thử tạo tạm.
4. **Kiểm thử API đầu cuối:** gọi backend qua HTTP với dịch vụ AI thật, 14 nhóm chức năng.
5. **Hỏi đáp với mô hình thật:** 12 câu hỏi cho mỗi hạng gói, gồm một hội thoại hai lượt; đo thời gian phản hồi và bộ nhớ.
6. **Bí mật trong mã nguồn:** kiểm tra không có tệp biến môi trường trong git.
7. **Trạng thái dịch vụ:** trạng thái các container.

## 5.2. Truy vết yêu cầu và phần kiểm thử {#sec:c5-truy-vet}

@tbl:c5-truy-vet nối mỗi nhóm yêu cầu ở Chương 3 với phần kiểm thử tương ứng.

| Mã | Yêu cầu | Phần kiểm thử |
|---|---|---|
| R1.1 đến R1.3 | Kho theo Điều, Khoản; ghi chú sửa đổi | 1 |
| R2.1 đến R2.3 | Truy hồi đoạn liên quan; câu hỏi nêu số Điều; so sánh cấu hình | 1, 2 |
| R3.1 đến R3.4 | Trích dẫn; câu hỏi ngoài phạm vi; đường xử lý; không có đường dự phòng | 2, 4, 5 |
| R4.1, R4.2 | Viết lại câu hỏi; kiểm duyệt bản nháp | 5 |
| R5.1 đến R5.6 | Chức năng của ứng dụng web | 4 |
| R6.1 đến R6.3 | Hạn mức token; kích hoạt gói; trừ token | 3, 4 |
| R7.1 đến R7.5 | Phân quyền; SQL injection; bí mật; thu hồi JWT; giới hạn số lần sai | 3, 4, 6 |
| R8.1 đến R8.3 | Docker Compose; thời gian phản hồi; bộ nhớ | 5, 7 |

: Truy vết yêu cầu tới phần kiểm thử {#tbl:c5-truy-vet}

## 5.3. Môi trường kiểm thử {#sec:c5-moi-truong}

- Máy chủ: máy chủ AWS ở [mục 4.1](#sec:c4-moi-truong)
- Phiên bản mã: thẻ v1.1.2 cùng hai commit thêm script đo và kiểm thử (commit ca7a60e)
- Thời điểm chạy: 08/12/2026, 19:37 UTC
- Mô hình ngôn ngữ: Qwen3.5-4B trên vLLM, cùng máy chủ

## 5.4. Kết quả kiểm thử {#sec:c5-ket-qua}

### 5.4.1. Kiểm thử đơn vị dịch vụ AI {#sec:c5-don-vi}

Cả 94 ca đều đạt, thời gian chạy 7,1 giây.

### 5.4.2. Đánh giá truy hồi {#sec:c5-truy-hoi}

Bộ câu hỏi gồm 32 câu theo nội dung, 4 câu nêu số Điều và 6 câu ngoài phạm vi. Các độ đo:

- **hit@k:** tỉ lệ câu hỏi có đoạn thuộc Điều đúng trong k đoạn đầu;
- **MRR:** trung bình nghịch đảo vị trí của đoạn đúng đầu tiên;
- **Từ chối đúng:** tỉ lệ câu ngoài phạm vi nhận ngữ cảnh rỗng;
- **Từ chối nhầm:** tỉ lệ câu trong phạm vi nhận ngữ cảnh rỗng.

@tbl:c5-xep-hang so sánh hai cấu hình truy hồi.

| Cấu hình | hit@1 | hit@3 | hit@5 | MRR | Từ chối đúng | Từ chối nhầm |
|---|---|---|---|---|---|---|
| Từ khóa (BM25) | 0,594 | 0,812 | 0,875 | 0,722 | 6/6 | 3/36 |
| Lai (vector, BM25, RRF) | 0,656 | 0,750 | 0,812 | 0,726 | 1/6 | 0/36 |

: Kết quả truy hồi trên bộ 42 câu hỏi (hit@k và MRR tính trên 32 câu theo nội dung) {#tbl:c5-xep-hang}

- Với 4 câu nêu số Điều, cả hai cấu hình đều xếp đúng Điều ở vị trí đầu (hit@1 = 1,000).
- Truy hồi lai có hit@1 và MRR cao hơn (0,656 và 0,726 so với 0,594 và 0,722), nhưng hit@3 và hit@5 thấp hơn (0,750 và 0,812 so với 0,812 và 0,875).
- Truy hồi lai không từ chối nhầm câu nào trong phạm vi (0/36, so với 3/36), nhưng chỉ từ chối 1 trong 6 câu ngoài phạm vi (so với 6/6).

### 5.4.3. Kiểm thử tích hợp backend {#sec:c5-tich-hop}

Chín ca kiểm tra: tạo gói đồng thời cho người dùng mới, trừ token đồng thời khi số dư không đủ, thông báo thanh toán trùng, thông báo trả thiếu tiền, truy cập đơn hàng và phiên hội thoại của người khác, SQL injection.

Kết quả: [MISSING: số ca đạt, chờ chạy lại phần 3]

### 5.4.4. Kiểm thử API đầu cuối {#sec:c5-api}

Kết quả: [MISSING: tổng PASS, FAIL, SKIP của 14 nhóm chức năng, chờ chạy lại phần 4]

### 5.4.5. Hỏi đáp với mô hình thật {#sec:c5-cau-tra-loi}

Kết quả: [MISSING: số câu thành công, thời gian phản hồi trung vị và lớn nhất theo gói, trích dẫn và câu hỏi viết lại, chờ chạy lại phần 5]

### 5.4.6. Tài nguyên và trạng thái dịch vụ {#sec:c5-trien-khai}

@tbl:c5-bo-nho ghi bộ nhớ của từng thành phần khi rảnh.

| Thành phần | RAM khi rảnh | Giới hạn |
|---|---|---|
| vLLM | 6,4 GiB (GPU 18,0 GiB) | — |
| Dịch vụ AI | 798 MiB | 8 GiB |
| Neo4j | 465 MiB | 640 MiB |
| Milvus | 222 MiB | 896 MiB |
| MySQL | 86 MiB | 384 MiB |
| Backend | 75 MiB | 384 MiB |
| Redis, etcd, MinIO, Nginx | 114 MiB | 416 MiB |

: Bộ nhớ dùng của các thành phần khi rảnh {#tbl:c5-bo-nho}

- Cả 9 dịch vụ trong tệp Compose ở trạng thái khỏe, cùng container vLLM đang chạy.
- Không có tệp biến môi trường nào trong git; chỉ có 4 tệp mẫu.
- RAM lớn nhất khi đang trả lời: [MISSING: chờ chạy lại phần 5]

## 5.5. Đánh giá so với mục tiêu {#sec:c5-danh-gia}

@tbl:c5-muc-tieu đối chiếu kết quả với tám mục tiêu. Một mục tiêu được ghi Đạt khi kết quả ở cột giữa đã đo được trên máy chủ ở mục 5.4.

| Mục tiêu | Kết quả | Mức đạt |
|---|---|---|
| O1. Kho dữ liệu theo Điều, Khoản | 94/94 ca kiểm thử đơn vị đạt; Neo4j có 29 văn bản, 1.065 Điều, 4.787 đoạn | Đạt |
| O2. Truy hồi lai | hit@5 = 0,812 với câu theo nội dung, 1,000 với câu nêu số Điều | Đạt |
| O3. Câu trả lời có trích dẫn | [MISSING: chờ phần 5] | [MISSING] |
| O4. Hội thoại nhiều lượt | [MISSING: chờ phần 5] | [MISSING] |
| O5. Ứng dụng web | [MISSING: chờ phần 4] | [MISSING] |
| O6. Gói dịch vụ và thanh toán | [MISSING: chờ phần 3, 4] | [MISSING] |
| O7. An toàn và truy cập đồng thời | Không có tệp biến môi trường nào trong git; [MISSING: chờ phần 3, 4] | [MISSING] |
| O8. Triển khai trên một máy chủ AWS | 9 dịch vụ trong tệp Compose khỏe; container vLLM chạy cùng máy chủ | Đạt |

: Đánh giá theo mục tiêu {#tbl:c5-muc-tieu}
