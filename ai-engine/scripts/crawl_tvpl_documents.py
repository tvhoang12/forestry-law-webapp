#!/usr/bin/env python3
"""
Crawler & Parser thu thập 28 văn bản pháp luật lâm nghiệp nguồn từ thuvienphapluat.vn
Dành cho hệ thống Forestry Law RAG Web App.

Chức năng:
1. Thu thập toàn bộ 28 văn bản (3 Luật, 14 Nghị định, 11 Thông tư).
2. Lưu bản thô HTML tại: ai-engine/data/raw_crawled/html/<id>.html
3. Bóc tách thẻ nội dung chính <div class="content1">, làm sạch quảng cáo, script, bookmark.
4. Chuyển đổi thành Markdown chuẩn lưu tại:
   - ai-engine/data/raw_crawled/luat/
   - ai-engine/data/raw_crawled/nghi_dinh/
   - ai-engine/data/raw_crawled/thong_tu/
5. Đánh dấu và trích xuất các điều khoản trọng tâm Lâm nghiệp đối với văn bản đa ngành (Luật 146/2025, Luật Đất đai, Luật Giá, NĐ 136/2025...).
6. Xuất metadata chỉ mục: ai-engine/data/raw_crawled/documents_index.json
"""

import os
import sys
import json
import time
import re
import urllib.request
import urllib.error
from html import unescape
from pathlib import Path

# Cố gắng import BeautifulSoup nếu có, nếu không fallback regex/html parser
try:
    from bs4 import BeautifulSoup
    HAS_BS4 = True
except ImportError:
    HAS_BS4 = False

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
RAW_DIR = DATA_DIR / "raw_crawled"
HTML_DIR = RAW_DIR / "html"
LUAT_DIR = RAW_DIR / "luat"
NGHI_DINH_DIR = RAW_DIR / "nghi_dinh"
THONG_TU_DIR = RAW_DIR / "thong_tu"

USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

# Danh sách 28 văn bản pháp luật nguồn
DOCUMENTS = [
    # ------------------ 03 VĂN BẢN LUẬT ------------------
    {
        "id": "luat_146_2025_qh15",
        "type": "luat",
        "category": "Luật sửa đổi liên quan trực tiếp",
        "number": "146/2025/QH15",
        "title": "Luật sửa đổi, bổ sung một số điều của 15 Luật trong lĩnh vực Nông nghiệp và Môi trường 2025",
        "issued_date": "2025-12-11",
        "effective_date": "2026-01-01",
        "issuing_authority": "Quốc hội",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Luat-sua-doi-15-Luat-trong-linh-vuc-Nong-nghiep-Moi-truong-2025-146-2025-QH15-675259.aspx",
        "forestry_focus": "Điều 8: Sửa đổi, bổ sung 32 điều của Luật Lâm nghiệp 2017, bãi bỏ Điều 10-13, bổ sung Điều 9a."
    },
    {
        "id": "luat_31_2024_qh15",
        "type": "luat",
        "category": "Luật liên quan",
        "number": "31/2024/QH15",
        "title": "Luật Đất đai 2024",
        "issued_date": "2024-01-18",
        "effective_date": "2024-08-01",
        "issuing_authority": "Quốc hội",
        "url": "https://thuvienphapluat.vn/van-ban/Bat-dong-san/Luat-Dat-dai-2024-31-2024-QH15-523642.aspx",
        "forestry_focus": "Điều 248: Sửa đổi, bổ sung các quy định về đất rừng, giao đất rừng, chuyển mục đích sử dụng rừng trong Luật Lâm nghiệp."
    },
    {
        "id": "luat_16_2023_qh15",
        "type": "luat",
        "category": "Luật liên quan",
        "number": "16/2023/QH15",
        "title": "Luật Giá 2023",
        "issued_date": "2023-06-19",
        "effective_date": "2024-07-01",
        "issuing_authority": "Quốc hội",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-chinh-nha-nuoc/Luat-Gia-2023-16-2023-QH15-519324.aspx",
        "forestry_focus": "Điều 73: Bãi bỏ quy định về khung giá rừng tại Điều 90 Luật Lâm nghiệp số 16/2017/QH14 để thực hiện thống nhất theo Luật Giá."
    },

    # ------------------ 14 NGHỊ ĐỊNH ------------------
    {
        "id": "nd_136_2025_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định phân cấp, phân quyền",
        "number": "136/2025/NĐ-CP",
        "title": "Nghị định quy định phân quyền, phân cấp trong lĩnh vực nông nghiệp và môi trường",
        "issued_date": "2025-06-12",
        "effective_date": "2025-07-01",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Nghi-dinh-136-2025-ND-CP-phan-quyen-phan-cap-trong-linh-vuc-nong-nghiep-va-moi-truong-660612.aspx",
        "forestry_focus": "Quy định phân quyền, phân cấp chuyển mục đích sử dụng rừng và quản lý quy hoạch lâm nghiệp cho địa phương."
    },
    {
        "id": "nd_131_2025_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định phân định thẩm quyền",
        "number": "131/2025/NĐ-CP",
        "title": "Nghị định quy định phân định thẩm quyền của chính quyền địa phương 02 cấp trong lĩnh vực quản lý Nhà nước của Bộ Nông nghiệp và Môi trường",
        "issued_date": "2025-06-12",
        "effective_date": "2025-07-01",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Nghi-dinh-131-2025-ND-CP-phan-dinh-tham-quyen-chinh-quyen-02-cap-linh-vuc-quan-ly-Bo-Nong-nghiep-660659.aspx",
        "forestry_focus": "Phân định rõ thẩm quyền cấp tỉnh và cấp huyện/xã về quản lý rừng, theo dõi diễn biến rừng, giao khoán bảo vệ rừng."
    },
    {
        "id": "nd_42_2026_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi mới nhất",
        "number": "42/2026/NĐ-CP",
        "title": "Nghị định sửa đổi, bổ sung một số điều của các Nghị định trong lĩnh vực lâm nghiệp và kiểm lâm",
        "issued_date": "2026-01-26",
        "effective_date": "2026-01-26",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Nghi-dinh-42-2026-ND-CP-sua-doi-cac-Nghi-dinh-trong-linh-vuc-lam-nghiep-va-kiem-lam-692509.aspx",
        "forestry_focus": "Toàn văn: Nghị định mới nhất năm 2026 sửa đổi đồng bộ NĐ 156/2018, NĐ 01/2019, NĐ 91/2024 để phù hợp với Luật số 146/2025/QH15."
    },
    {
        "id": "nd_227_2025_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi NĐ 156",
        "number": "227/2025/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 156/2018/NĐ-CP hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Nghi-dinh-227-2025-ND-CP-sua-doi-Nghi-dinh-156-2018-ND-CP-huong-dan-Luat-Lam-nghiep-669511.aspx",
        "forestry_focus": "Toàn văn: sửa đổi trình tự thủ tục giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng."
    },
    {
        "id": "nd_183_2025_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi NĐ 156",
        "number": "183/2025/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 156/2018/NĐ-CP hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Nghi-dinh-183-2025-ND-CP-sua-doi-Nghi-dinh-156-2018-ND-CP-huong-dan-Luat-Lam-nghiep-663546.aspx",
        "forestry_focus": "Toàn văn: sửa đổi quy định về chi trả dịch vụ môi trường rừng và hấp thụ lưu giữ carbon."
    },
    {
        "id": "nd_9_2025_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định hỗ trợ thiệt hại",
        "number": "9/2025/NĐ-CP",
        "title": "Nghị định quy định về chính sách hỗ trợ sản xuất nông nghiệp để khôi phục sản xuất vùng bị thiệt hại do thiên tai, dịch hại thực vật",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Linh-vuc-khac/Nghi-dinh-9-2025-ND-CP-chinh-sach-ho-tro-san-xuat-nong-nghiep-do-dich-hai-thuc-vat-513342.aspx",
        "forestry_focus": "Chính sách hỗ trợ cây giống lâm nghiệp, diện tích rừng trồng bị thiệt hại do bão lũ, thiên tai."
    },
    {
        "id": "nd_159_2024_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định Kiểm lâm",
        "number": "159/2024/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 01/2019/NĐ-CP về Kiểm lâm và Lực lượng chuyên trách bảo vệ rừng",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Nghi-dinh-159-2024-ND-CP-sua-doi-Nghi-dinh-01-2019-ND-CP-623201.aspx",
        "forestry_focus": "Toàn văn: tổ chức, chế độ, trang bị và thẩm quyền của Kiểm lâm và Lực lượng bảo vệ rừng."
    },
    {
        "id": "nd_120_2024_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định Gỗ hợp pháp",
        "number": "120/2024/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 102/2020/NĐ-CP quy định Hệ thống bảo đảm gỗ hợp pháp Việt Nam",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Thuong-mai/Nghi-dinh-120-2024-ND-CP-sua-doi-Nghi-dinh-102-2020-ND-CP-He-thong-bao-dam-go-hop-phap-626080.aspx",
        "forestry_focus": "Toàn văn: quản lý truy xuất nguồn gốc gỗ xuất nhập khẩu, phân loại doanh nghiệp chế biến gỗ."
    },
    {
        "id": "nd_91_2024_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi NĐ 156",
        "number": "91/2024/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 156/2018/NĐ-CP hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2024-07-18",
        "effective_date": "2024-07-18",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Nghi-dinh-91-2024-ND-CP-sua-doi-Nghi-dinh-156-2018-ND-CP-huong-dan-Luat-Lam-nghiep-617947.aspx",
        "forestry_focus": "Toàn văn: quy định chi tiết nộp tiền trồng rừng thay thế, cho thuê môi trường rừng kinh doanh du lịch sinh thái."
    },
    {
        "id": "nd_58_2024_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định Đầu tư Lâm nghiệp",
        "number": "58/2024/NĐ-CP",
        "title": "Nghị định về chính sách đầu tư trong lâm nghiệp",
        "issued_date": "2024-05-24",
        "effective_date": "2024-07-15",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Dau-tu/Nghi-dinh-58-2024-ND-CP-chinh-sach-dau-tu-trong-lam-nghiep-611308.aspx",
        "forestry_focus": "Toàn văn: chính sách hỗ trợ vốn, tín dụng đầu tư bảo vệ rừng đặc dụng, rừng phòng hộ, hỗ trợ trồng rừng gỗ lớn."
    },
    {
        "id": "nd_07_2022_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định Xử phạt vi phạm",
        "number": "07/2022/NĐ-CP",
        "title": "Nghị định sửa đổi các Nghị định về xử phạt vi phạm hành chính trong lĩnh vực lâm nghiệp; bảo vệ và kiểm dịch thực vật; thú y; chăn nuôi",
        "issued_date": "2022-01-10",
        "effective_date": "2022-01-10",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Vi-pham-hanh-chinh/Nghi-dinh-07-2022-ND-CP-sua-doi-Nghi-dinh-xu-phat-vi-pham-hanh-chinh-linh-vuc-lam-nghiep-500253.aspx",
        "forestry_focus": "Điều 1: Sửa đổi, bổ sung mức xử phạt, biện pháp khắc phục hậu quả hành vi phá rừng, khai thác rừng trái phép (sửa NĐ 35/2019/NĐ-CP)."
    },
    {
        "id": "nd_102_2020_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định Gỗ hợp pháp",
        "number": "102/2020/NĐ-CP",
        "title": "Nghị định quy định về Hệ thống bảo đảm gỗ hợp pháp Việt Nam",
        "issued_date": "2020-09-01",
        "effective_date": "2020-10-30",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Thuong-mai/Nghi-dinh-102-2020-ND-CP-quy-dinh-He-thong-bao-dam-go-hop-phap-Viet-Nam-451590.aspx",
        "forestry_focus": "Toàn văn: khung pháp lý cốt lõi về Hệ thống bảo đảm gỗ hợp pháp Việt Nam (VNTLAS/FLEGT)."
    },
    {
        "id": "nd_01_2019_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định Kiểm lâm",
        "number": "01/2019/NĐ-CP",
        "title": "Nghị định về Kiểm lâm và Lực lượng chuyên trách bảo vệ rừng",
        "issued_date": "2019-01-05",
        "effective_date": "2019-02-15",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Nghi-dinh-01-2019-ND-CP-Kiem-lam-va-Luc-luong-chuyen-trach-bao-ve-rung-404090.aspx",
        "forestry_focus": "Toàn văn: chức năng, nhiệm vụ, tổ chức và hoạt động của Kiểm lâm và Lực lượng bảo vệ rừng."
    },
    {
        "id": "nd_156_2018_nd_cp",
        "type": "nghi_dinh",
        "category": "Nghị định hướng dẫn gốc",
        "number": "156/2018/NĐ-CP",
        "title": "Nghị định hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2018-11-16",
        "effective_date": "2019-01-01",
        "issuing_authority": "Chính phủ",
        "url": "https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Nghi-dinh-156-2018-ND-CP-huong-dan-Luat-Lam-nghiep-379366.aspx",
        "forestry_focus": "Toàn văn: Nghị định xương sống quy định chi tiết phân loại rừng, quản lý bảo vệ rừng, giao rừng, cho thuê rừng, dịch vụ môi trường rừng."
    },

    # ------------------ 11 THÔNG TƯ ------------------
    {
        "id": "tt_84_2025_tt_bnnmt",
        "type": "thong_tu",
        "category": "Thông tư hướng dẫn mới nhất",
        "number": "84/2025/TT-BNNMT",
        "title": "Thông tư hướng dẫn Luật Lâm nghiệp và sửa đổi một số Thông tư trong lĩnh vực lâm nghiệp và kiểm lâm",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Thong-tu-84-2025-TT-BNNMT-huong-dan-Luat-Lam-nghiep-687991.aspx",
        "forestry_focus": "Toàn văn: hướng dẫn Luật Lâm nghiệp mới nhất và sửa đổi các thông tư liên quan sau khi tổ chức lại bộ máy."
    },
    {
        "id": "tt_85_2025_tt_bnnmt",
        "type": "thong_tu",
        "category": "Thông tư Động thực vật rừng",
        "number": "85/2025/TT-BNNMT",
        "title": "Thông tư quy định về quản lý loài nguy cấp, quý, hiếm, loài động vật rừng thông thường và thực thi Công ước CITES",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Thong-tu-85-2025-TT-BNNMT-quan-ly-loai-nguy-cap-quy-hiem-loai-dong-vat-rung-thong-thuong-688464.aspx",
        "forestry_focus": "Toàn văn: danh mục và điều kiện quản lý, nuôi trồng, gây nuôi động vật thực vật rừng nguy cấp."
    },
    {
        "id": "tt_26_2025_tt_bnnmt",
        "type": "thong_tu",
        "category": "Thông tư Quản lý lâm sản",
        "number": "26/2025/TT-BNNMT",
        "title": "Thông tư quy định về quản lý lâm sản; xử lý lâm sản, thủy sản là tài sản được xác lập quyền sở hữu toàn dân",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "url": "https://thuvienphapluat.vn/van-ban/Linh-vuc-khac/Thong-tu-26-2025-TT-BNNMT-xu-ly-lam-san-thuy-san-la-tai-san-duoc-xac-lap-quyen-so-huu-toan-dan-662945.aspx",
        "forestry_focus": "Quy định về lập hồ sơ lâm sản hợp pháp, trình tự xử lý, bảo quản, định giá tang vật lâm sản tịch thu."
    },
    {
        "id": "tt_16_2025_tt_bnnmt",
        "type": "thong_tu",
        "category": "Thông tư Phân quyền",
        "number": "16/2025/TT-BNNMT",
        "title": "Thông tư quy định về phân quyền, phân cấp, phân định thẩm quyền quản lý nhà nước và một số nội dung trong lĩnh vực lâm nghiệp và kiểm lâm",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "url": "https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Thong-tu-16-2025-TT-BNNMT-phan-quyen-quan-ly-linh-vuc-lam-nghiep-kiem-lam-662204.aspx",
        "forestry_focus": "Toàn văn: hướng dẫn phân quyền thẩm quyền phê duyệt phương án quản lý rừng, xác nhận lâm sản."
    },
    {
        "id": "tt_23_2024_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư Ranh giới rừng",
        "number": "23/2024/TT-BNNPTNT",
        "title": "Thông tư quy định về Định mức kinh tế - kỹ thuật phân định ranh giới rừng",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Thong-tu-23-2024-TT-BNNPTNT-dinh-muc-kinh-te-ky-thuat-phan-dinh-ranh-gioi-rung-636938.aspx",
        "forestry_focus": "Toàn văn: tiêu chuẩn kỹ thuật đóng mốc, ranh giới rừng đặc dụng, phòng hộ, sản xuất."
    },
    {
        "id": "tt_11_2024_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư Kiểm kê rừng",
        "number": "11/2024/TT-BNNPTNT",
        "title": "Thông tư quy định định mức kinh tế - kỹ thuật kiểm kê rừng, theo dõi diễn biến rừng",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-chinh-nha-nuoc/Thong-tu-11-2024-TT-BNNPTNT-dinh-muc-kinh-te-ky-thuat-kiem-ke-rung-theo-doi-dien-bien-rung-623647.aspx",
        "forestry_focus": "Toàn văn: quy trình kiểm kê, điều tra diện tích, trữ lượng rừng và theo dõi biến động rừng."
    },
    {
        "id": "tt_21_2023_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư Định mức lâm nghiệp",
        "number": "21/2023/TT-BNNPTNT",
        "title": "Thông tư về Quy định định mức kinh tế - kỹ thuật về Lâm nghiệp",
        "issued_date": "2023",
        "effective_date": "2023",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Thong-tu-21-2023-TT-BNNPTNT-dinh-muc-kinh-te-ky-thuat-Lam-nghiep-592413.aspx",
        "forestry_focus": "Toàn văn: định mức lao động, máy móc, vật tư phục vụ trồng, chăm sóc và khoanh nuôi rừng."
    },
    {
        "id": "tt_20_2023_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư Định giá rừng",
        "number": "20/2023/TT-BNNPTNT",
        "title": "Thông tư quy định về phương pháp định giá rừng; hướng dẫn định khung giá rừng",
        "issued_date": "2023",
        "effective_date": "2023",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-chinh-nha-nuoc/Thong-tu-20-2023-TT-BNNPTNT-phuong-phap-dinh-gia-rung-huong-dan-dinh-khung-gia-rung-592411.aspx",
        "forestry_focus": "Toàn văn: phương pháp định giá rừng tự nhiên, rừng trồng và các loại dịch vụ môi trường rừng."
    },
    {
        "id": "tt_22_2023_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư sửa đổi",
        "number": "22/2023/TT-BNNPTNT",
        "title": "Thông tư sửa đổi các Thông tư trong lĩnh vực lâm nghiệp",
        "issued_date": "2023",
        "effective_date": "2023",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Thong-tu-22-2023-TT-BNNPTNT-sua-doi-cac-Thong-tu-trong-linh-vuc-lam-nghiep-578234.aspx",
        "forestry_focus": "Toàn văn: sửa đổi hồ sơ thủ tục khai thác thực vật rừng thông thường và loài CITES."
    },
    {
        "id": "tt_17_2022_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư Biện pháp lâm sinh",
        "number": "17/2022/TT-BNNPTNT",
        "title": "Thông tư sửa đổi Thông tư 29/2018/TT-BNNPTNT quy định về biện pháp lâm sinh",
        "issued_date": "2022",
        "effective_date": "2022",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Tai-nguyen-Moi-truong/Thong-tu-17-2022-TT-BNNPTNT-sua-doi-Thong-tu-29-2018-TT-BNNPTNT-bien-phap-lam-sinh-535557.aspx",
        "forestry_focus": "Toàn văn: sửa đổi tiêu chuẩn khoanh nuôi tái sinh rừng, tỉa thưa nuôi dưỡng rừng."
    },
    {
        "id": "tt_29_2018_tt_bnnptnt",
        "type": "thong_tu",
        "category": "Thông tư Biện pháp lâm sinh",
        "number": "29/2018/TT-BNNPTNT",
        "title": "Thông tư quy định về biện pháp lâm sinh",
        "issued_date": "2018-11-16",
        "effective_date": "2019-01-01",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "url": "https://thuvienphapluat.vn/van-ban/Linh-vuc-khac/Thong-tu-29-2018-TT-BNNPTNT-quy-dinh-bien-phap-lam-sinh-402850.aspx",
        "forestry_focus": "Toàn văn: hướng dẫn kỹ thuật các biện pháp lâm sinh cơ bản."
    }
]


def setup_directories():
    """Khởi tạo cây thư mục lưu trữ nếu chưa có."""
    for path in [RAW_DIR, HTML_DIR, LUAT_DIR, NGHI_DINH_DIR, THONG_TU_DIR]:
        path.mkdir(parents=True, exist_ok=True)


def download_html(url: str, retries: int = 3, delay: float = 1.5) -> str:
    """Tải mã nguồn HTML từ TVPL với headers mô phỏng browser và retry."""
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        "Connection": "keep-alive",
        "Upgrade-Insecure-Requests": "1"
    }
    
    req = urllib.request.Request(url, headers=headers)
    
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                content = response.read()
                # Thử decode UTF-8, sau đó đến CP1258/windows-1258
                try:
                    return content.decode("utf-8")
                except UnicodeDecodeError:
                    return content.decode("cp1258", errors="replace")
        except Exception as e:
            if attempt < retries:
                time.sleep(delay * attempt)
            else:
                raise RuntimeError(f"Lỗi tải URL {url} sau {retries} lần thử: {e}")


def extract_content_block(html_text: str) -> str:
    """
    Trích xuất vùng văn bản quy phạm chính (thường là <div class="content1">).
    Loại bỏ header, footer, script, iframe, quảng cáo.
    """
    if HAS_BS4:
        soup = BeautifulSoup(html_text, "html.parser")
        
        # Xóa các thẻ rác
        for tag in soup(["script", "style", "iframe", "noscript", "svg"]):
            tag.decompose()
            
        # Tìm div.content1 hoặc div#divContentDoc
        content_div = soup.find("div", class_="content1")
        if not content_div:
            content_div = soup.find(id="divContentDoc")
        if not content_div:
            content_div = soup.body if soup.body else soup
            
        # Xóa các phần tử rác bên trong content_div
        for junk in content_div.find_all(id=re.compile(r"hdsdcondau|divToanVanBanIn")):
            junk.decompose()
        for junk in content_div.find_all(class_=re.compile(r"TaiVanBan|guiders|lsEvent")):
            junk.decompose()
            
        return str(content_div)
    else:
        # Fallback regex nếu chưa cài bs4
        match = re.search(r'<div[^>]*class=["\']content1["\'][^>]*>(.*?)</div>\s*<div[^>]*class=["\'](?:box-thong-tin-vb|footer|contentDoc)', html_text, re.DOTALL | re.IGNORECASE)
        if match:
            return match.group(1)
        # Fallback rộng hơn
        match2 = re.search(r'<div[^>]*class=["\']content1["\'][^>]*>(.*)', html_text, re.DOTALL | re.IGNORECASE)
        if match2:
            return match2.group(1)
        return html_text


def html_to_clean_markdown(html_block: str, doc_info: dict) -> str:
    """Chuyển đổi khối HTML sang định dạng Markdown cấu trúc sạch."""
    if HAS_BS4:
        soup = BeautifulSoup(html_block, "html.parser")
        
        # Chuyển đổi bảng sang text / markdown table đơn giản
        for table in soup.find_all("table"):
            rows = []
            for tr in table.find_all("tr"):
                cells = [c.get_text(separator=" ", strip=True) for c in tr.find_all(["td", "th"])]
                if any(cells):
                    rows.append(" | ".join(cells))
            if rows:
                table_md = "\n\n" + "\n".join(rows) + "\n\n"
                table.replace_with(table_md)
        
        # Xử lý các thẻ b, strong, i, em
        for b in soup.find_all(["b", "strong"]):
            text = b.get_text(strip=True)
            if text:
                b.replace_with(f" **{text}** ")
        for i in soup.find_all(["i", "em"]):
            text = i.get_text(strip=True)
            if text:
                i.replace_with(f" *{text}* ")
                
        # Lấy text từng dòng
        lines = []
        for elem in soup.find_all(["p", "div", "h1", "h2", "h3", "h4"]):
            text = elem.get_text(separator=" ", strip=True)
            if text and len(text) > 1:
                # Chuẩn hóa khoảng trắng
                text = re.sub(r'\s+', ' ', text)
                lines.append(text)
        
        raw_text = "\n\n".join(lines)
    else:
        # Regex cleaner
        text = re.sub(r'<script.*?</script>', '', html_block, flags=re.DOTALL | re.IGNORECASE)
        text = re.sub(r'<style.*?</style>', '', text, flags=re.DOTALL | re.IGNORECASE)
        text = re.sub(r'<br\s*/?>', '\n', text, flags=re.IGNORECASE)
        text = re.sub(r'</p>', '\n\n', text, flags=re.IGNORECASE)
        text = re.sub(r'</tr>', '\n', text, flags=re.IGNORECASE)
        text = re.sub(r'</td>', ' | ', text, flags=re.IGNORECASE)
        text = re.sub(r'<b[^>]*>(.*?)</b>', r'**\1**', text, flags=re.DOTALL | re.IGNORECASE)
        text = re.sub(r'<i[^>]*>(.*?)</i>', r'*\1*', text, flags=re.DOTALL | re.IGNORECASE)
        text = re.sub(r'<[^>]+>', '', text)
        text = unescape(text)
        raw_text = text

    # Dọn dẹp khoảng trắng thừa và dòng trống
    clean_lines = []
    for line in raw_text.splitlines():
        line = line.strip()
        # Bỏ các dòng navigation hoặc script thừa
        if line and not line.startswith("$(document)") and "jQuery" not in line and "datepicker" not in line:
            clean_lines.append(line)
            
    content_body = "\n\n".join(clean_lines)
    
    # Tạo Frontmatter chuẩn
    frontmatter = f"""---
document_id: "{doc_info['id']}"
document_type: "{doc_info['type'].upper()}"
document_number: "{doc_info['number']}"
document_title: "{doc_info['title']}"
category: "{doc_info['category']}"
issuing_authority: "{doc_info['issuing_authority']}"
issued_date: "{doc_info['issued_date']}"
effective_date: "{doc_info['effective_date']}"
source_url: "{doc_info['url']}"
forestry_focus: "{doc_info['forestry_focus']}"
---

# {doc_info['number']} - {doc_info['title']}

> **Trọng tâm Lâm nghiệp**: {doc_info['forestry_focus']}
> **Cơ quan ban hành**: {doc_info['issuing_authority']} | **Ngày ban hành**: {doc_info['issued_date']} | **Hiệu lực**: {doc_info['effective_date']}

---

## TOÀN VĂN NỘI DUNG

{content_body}
"""
    return frontmatter


def get_target_path(doc_info: dict) -> Path:
    """Trả về đường dẫn tệp Markdown phù hợp theo loại văn bản."""
    doc_type = doc_info["type"]
    if doc_type == "luat":
        return LUAT_DIR / f"{doc_info['id']}.md"
    elif doc_type == "nghi_dinh":
        return NGHI_DINH_DIR / f"{doc_info['id']}.md"
    elif doc_type == "thong_tu":
        return THONG_TU_DIR / f"{doc_info['id']}.md"
    return RAW_DIR / f"{doc_info['id']}.md"


def crawl_document(doc_info: dict, delay_after: float = 1.2) -> dict:
    """Crawl 1 văn bản, lưu HTML, chuyển đổi Markdown và trả về kết quả."""
    doc_id = doc_info["id"]
    url = doc_info["url"]
    html_path = HTML_DIR / f"{doc_id}.html"
    md_path = get_target_path(doc_info)
    
    print(f"[*] Đang thu thập: [{doc_info['number']}] {doc_info['title'][:60]}...")
    
    # Tải HTML
    try:
        html_content = download_html(url)
        # Lưu raw HTML
        with open(html_path, "w", encoding="utf-8") as f:
            f.write(html_content)
            
        # Trích xuất và dọn dẹp
        content_block = extract_content_block(html_content)
        md_content = html_to_clean_markdown(content_block, doc_info)
        
        # Lưu Markdown
        with open(md_path, "w", encoding="utf-8") as f:
            f.write(md_content)
            
        file_size_kb = round(os.path.getsize(md_path) / 1024, 2)
        line_count = len(md_content.splitlines())
        
        print(f"    [+] Thành công! Lưu tại: {md_path.relative_to(BASE_DIR)} ({line_count} dòng, {file_size_kb} KB)")
        
        time.sleep(delay_after)
        
        return {
            "id": doc_id,
            "status": "success",
            "html_path": str(html_path.relative_to(BASE_DIR)),
            "md_path": str(md_path.relative_to(BASE_DIR)),
            "line_count": line_count,
            "size_kb": file_size_kb,
            "error": None
        }
    except Exception as e:
        print(f"    [!] LỖI ({doc_id}): {e}", file=sys.stderr)
        return {
            "id": doc_id,
            "status": "error",
            "html_path": None,
            "md_path": None,
            "line_count": 0,
            "size_kb": 0,
            "error": str(e)
        }


def save_documents_index(results: list):
    """Lưu tệp chỉ mục documents_index.json tổng hợp metadata của toàn bộ 28 văn bản."""
    index_file = RAW_DIR / "documents_index.json"
    
    result_map = {r["id"]: r for r in results}
    
    index_data = {
        "total_documents": len(DOCUMENTS),
        "total_laws": len([d for d in DOCUMENTS if d["type"] == "luat"]),
        "total_decrees": len([d for d in DOCUMENTS if d["type"] == "nghi_dinh"]),
        "total_circulars": len([d for d in DOCUMENTS if d["type"] == "thong_tu"]),
        "last_updated": time.strftime("%Y-%m-%d %H:%M:%S"),
        "documents": []
    }
    
    for doc in DOCUMENTS:
        doc_res = result_map.get(doc["id"], {})
        entry = {
            **doc,
            "crawl_status": doc_res.get("status", "pending"),
            "md_path": doc_res.get("md_path"),
            "html_path": doc_res.get("html_path"),
            "line_count": doc_res.get("line_count", 0),
            "size_kb": doc_res.get("size_kb", 0),
            "crawl_error": doc_res.get("error")
        }
        index_data["documents"].append(entry)
        
    with open(index_file, "w", encoding="utf-8") as f:
        json.dump(index_data, f, ensure_ascii=False, indent=2)
        
    print(f"\n[+] Đã cập nhật tệp chỉ mục: {index_file.relative_to(BASE_DIR)}")


def inspect_representative_documents():
    """Bóc tách và hiển thị kết quả kiểm định cho 2 văn bản đại diện."""
    targets = ["nd_42_2026_nd_cp", "tt_84_2025_tt_bnnmt"]
    print("\n" + "=" * 80)
    print("KIỂM ĐỊNH CHẤT LƯỢNG BÓC TÁCH CHO 02 VĂN BẢN ĐẠI DIỆN:")
    print("=" * 80)
    
    for doc_id in targets:
        doc = next((d for d in DOCUMENTS if d["id"] == doc_id), None)
        if not doc:
            continue
        md_file = get_target_path(doc)
        if md_file.exists():
            with open(md_file, "r", encoding="utf-8") as f:
                content = f.read()
            lines = content.splitlines()
            print(f"\n--- [VĂN BẢN: {doc['number']}] ---")
            print(f"- Tệp: {md_file.relative_to(BASE_DIR)}")
            print(f"- Tổng số dòng: {len(lines)}")
            print(f"- Dung lượng: {round(os.path.getsize(md_file) / 1024, 2)} KB")
            print("- Đoạn trích đầu tiên (50 dòng):")
            for l in lines[:50]:
                print("  " + l)
            print("  ...")
        else:
            print(f"[-] Tệp chưa được tạo: {md_file}")


def main():
    setup_directories()
    
    mode = "--all"
    if len(sys.argv) > 1:
        mode = sys.argv[1]
        
    print("=" * 80)
    print("KHỞI CHẠY TIẾN TRÌNH CRAWLER & CHUẨN HÓA 28 VĂN BẢN PHÁP LUẬT LÂM NGHIỆP")
    print(f"Chế độ: {mode} | BeautifulSoup4: {'Sẵn sàng' if HAS_BS4 else 'Fallback Regex'}")
    print("=" * 80)
    
    results = []
    
    if mode == "--test":
        # Chỉ chạy 2 văn bản đại diện
        test_ids = ["nd_42_2026_nd_cp", "tt_84_2025_tt_bnnmt"]
        test_docs = [d for d in DOCUMENTS if d["id"] in test_ids]
        for doc in test_docs:
            res = crawl_document(doc)
            results.append(res)
        inspect_representative_documents()
    elif mode == "--inspect":
        inspect_representative_documents()
    elif mode == "--doc-id" and len(sys.argv) > 2:
        target_id = sys.argv[2]
        doc = next((d for d in DOCUMENTS if d["id"] == target_id), None)
        if doc:
            res = crawl_document(doc)
            results.append(res)
        else:
            print(f"Không tìm thấy văn bản có id: {target_id}")
    else:
        # Chạy toàn bộ 28 văn bản
        for idx, doc in enumerate(DOCUMENTS, 1):
            print(f"\n({idx}/{len(DOCUMENTS)})")
            res = crawl_document(doc)
            results.append(res)
            
        save_documents_index(results)
        inspect_representative_documents()
        
    success_count = len([r for r in results if r["status"] == "success"])
    fail_count = len(results) - success_count
    print("\n" + "=" * 80)
    print(f"KẾT QUẢ HOÀN THÀNH: {success_count}/{len(results)} thành công, {fail_count} thất bại.")
    print("=" * 80)


if __name__ == "__main__":
    main()
