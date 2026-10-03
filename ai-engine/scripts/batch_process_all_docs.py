#!/usr/bin/env python3
"""
Script xử lý hàng loạt toàn bộ 28 văn bản pháp luật lâm nghiệp:
Chuyển đổi các tệp .doc thô trong ai-engine/data/raw_crawled/*.doc sang:
1. Markdown sạch (.md) có Frontmatter trong:
   - data/raw_crawled/luat/
   - data/raw_crawled/nghi_dinh/
   - data/raw_crawled/thong_tu/
2. Cập nhật chỉ mục tổng thể: data/raw_crawled/documents_index.json
"""

import os
import sys
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from html import unescape

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw_crawled"
LUAT_DIR = RAW_DIR / "luat"
NGHI_DINH_DIR = RAW_DIR / "nghi_dinh"
THONG_TU_DIR = RAW_DIR / "thong_tu"

DOC_MAPPING = [
    # ------------------ 03 VĂN BẢN LUẬT ------------------
    {
        "id": "luat_146_2025_qh15",
        "doc_file": "146_2025_QH15_m_675259.doc",
        "type": "luat",
        "category": "Luật sửa đổi liên quan trực tiếp",
        "number": "146/2025/QH15",
        "title": "Luật sửa đổi, bổ sung một số điều của 15 Luật trong lĩnh vực Nông nghiệp và Môi trường 2025",
        "issued_date": "2025-12-11",
        "effective_date": "2026-01-01",
        "issuing_authority": "Quốc hội",
        "forestry_focus": "Điều 8: Sửa đổi, bổ sung 32 điều của Luật Lâm nghiệp 2017, bãi bỏ Điều 10-13, bổ sung Điều 9a."
    },
    {
        "id": "luat_31_2024_qh15",
        "doc_file": "31_2024_QH15_m_523642.doc",
        "type": "luat",
        "category": "Luật liên quan",
        "number": "31/2024/QH15",
        "title": "Luật Đất đai 2024",
        "issued_date": "2024-01-18",
        "effective_date": "2024-08-01",
        "issuing_authority": "Quốc hội",
        "forestry_focus": "Điều 248: Sửa đổi, bổ sung các quy định về đất rừng, giao đất rừng, chuyển mục đích sử dụng rừng trong Luật Lâm nghiệp."
    },
    {
        "id": "luat_16_2023_qh15",
        "doc_file": "16_2023_QH15_m_519324.doc",
        "type": "luat",
        "category": "Luật liên quan",
        "number": "16/2023/QH15",
        "title": "Luật Giá 2023",
        "issued_date": "2023-06-19",
        "effective_date": "2024-07-01",
        "issuing_authority": "Quốc hội",
        "forestry_focus": "Điều 73: Bãi bỏ quy định về khung giá rừng tại Điều 90 Luật Lâm nghiệp số 16/2017/QH14 để thực hiện thống nhất theo Luật Giá."
    },

    # ------------------ 14 NGHỊ ĐỊNH ------------------
    {
        "id": "nd_42_2026_nd_cp",
        "doc_file": "42_2026_ND-CP_m_692509.doc",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi mới nhất",
        "number": "42/2026/NĐ-CP",
        "title": "Nghị định sửa đổi, bổ sung một số điều của các Nghị định trong lĩnh vực lâm nghiệp và kiểm lâm",
        "issued_date": "2026-01-26",
        "effective_date": "2026-01-26",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: sửa đổi đồng bộ NĐ 156/2018, NĐ 01/2019, NĐ 91/2024 phù hợp Luật 146/2025/QH15."
    },
    {
        "id": "nd_136_2025_nd_cp",
        "doc_file": "136_2025_ND-CP_m_660612.doc",
        "type": "nghi_dinh",
        "category": "Nghị định phân cấp, phân quyền",
        "number": "136/2025/NĐ-CP",
        "title": "Nghị định quy định phân quyền, phân cấp trong lĩnh vực nông nghiệp và môi trường",
        "issued_date": "2025-06-12",
        "effective_date": "2025-07-01",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Phân quyền chuyển mục đích sử dụng rừng và quy hoạch lâm nghiệp cho địa phương."
    },
    {
        "id": "nd_131_2025_nd_cp",
        "doc_file": "131_2025_ND-CP_m_660659.doc",
        "type": "nghi_dinh",
        "category": "Nghị định phân định thẩm quyền",
        "number": "131/2025/NĐ-CP",
        "title": "Nghị định quy định phân định thẩm quyền của chính quyền địa phương 02 cấp trong lĩnh vực quản lý Nhà nước của Bộ Nông nghiệp và Môi trường",
        "issued_date": "2025-06-12",
        "effective_date": "2025-07-01",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Phân định rõ thẩm quyền cấp tỉnh và cấp huyện/xã về quản lý rừng, theo dõi diễn biến rừng."
    },
    {
        "id": "nd_227_2025_nd_cp",
        "doc_file": "227_2025_ND-CP_m_669511.doc",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi NĐ 156",
        "number": "227/2025/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 156/2018/NĐ-CP hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: sửa đổi trình tự thủ tục giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng."
    },
    {
        "id": "nd_183_2025_nd_cp",
        "doc_file": "183_2025_ND-CP_m_663546.doc",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi NĐ 156",
        "number": "183/2025/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 156/2018/NĐ-CP hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: quy định về chi trả dịch vụ môi trường rừng và dịch vụ lưu giữ carbon."
    },
    {
        "id": "nd_9_2025_nd_cp",
        "doc_file": "9_2025_ND-CP_m_513342.doc",
        "type": "nghi_dinh",
        "category": "Nghị định hỗ trợ thiệt hại",
        "number": "9/2025/NĐ-CP",
        "title": "Nghị định quy định về chính sách hỗ trợ sản xuất nông nghiệp để khôi phục sản xuất vùng bị thiệt hại do thiên tai, dịch hại thực vật",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Hỗ trợ cây giống lâm nghiệp, diện tích rừng trồng bị thiệt hại do thiên tai, bão lũ."
    },
    {
        "id": "nd_159_2024_nd_cp",
        "doc_file": "159_2024_ND-CP_m_623201.doc",
        "type": "nghi_dinh",
        "category": "Nghị định Kiểm lâm",
        "number": "159/2024/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 01/2019/NĐ-CP về Kiểm lâm và Lực lượng chuyên trách bảo vệ rừng",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: tổ chức, chế độ, trang bị và thẩm quyền của Kiểm lâm và Lực lượng bảo vệ rừng."
    },
    {
        "id": "nd_120_2024_nd_cp",
        "doc_file": "120_2024_ND-CP_m_626080.doc",
        "type": "nghi_dinh",
        "category": "Nghị định Gỗ hợp pháp",
        "number": "120/2024/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 102/2020/NĐ-CP quy định Hệ thống bảo đảm gỗ hợp pháp Việt Nam",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: quản lý truy xuất nguồn gốc gỗ xuất nhập khẩu, phân loại doanh nghiệp chế biến gỗ."
    },
    {
        "id": "nd_91_2024_nd_cp",
        "doc_file": "91_2024_ND-CP_m_617947.doc",
        "type": "nghi_dinh",
        "category": "Nghị định sửa đổi NĐ 156",
        "number": "91/2024/NĐ-CP",
        "title": "Nghị định sửa đổi Nghị định 156/2018/NĐ-CP hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2024-07-18",
        "effective_date": "2024-07-18",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: trồng rừng thay thế, cho thuê môi trường rừng kinh doanh du lịch sinh thái."
    },
    {
        "id": "nd_58_2024_nd_cp",
        "doc_file": "58_2024_ND-CP_m_611308.doc",
        "type": "nghi_dinh",
        "category": "Nghị định Đầu tư Lâm nghiệp",
        "number": "58/2024/NĐ-CP",
        "title": "Nghị định về chính sách đầu tư trong lâm nghiệp",
        "issued_date": "2024-05-24",
        "effective_date": "2024-07-15",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: chính sách hỗ trợ vốn, tín dụng đầu tư bảo vệ rừng, trồng rừng gỗ lớn."
    },
    {
        "id": "nd_07_2022_nd_cp",
        "doc_file": "07_2022_ND-CP_m_500253.doc",
        "type": "nghi_dinh",
        "category": "Nghị định Xử phạt vi phạm",
        "number": "07/2022/NĐ-CP",
        "title": "Nghị định sửa đổi các Nghị định về xử phạt vi phạm hành chính trong lĩnh vực lâm nghiệp; bảo vệ và kiểm dịch thực vật; thú y; chăn nuôi",
        "issued_date": "2022-01-10",
        "effective_date": "2022-01-10",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Điều 1: Sửa đổi mức xử phạt và biện pháp khắc phục hậu quả hành vi phá rừng, khai thác rừng trái phép."
    },
    {
        "id": "nd_102_2020_nd_cp",
        "doc_file": "102_2020_ND-CP_m_451590.doc",
        "type": "nghi_dinh",
        "category": "Nghị định Gỗ hợp pháp",
        "number": "102/2020/NĐ-CP",
        "title": "Nghị định quy định về Hệ thống bảo đảm gỗ hợp pháp Việt Nam",
        "issued_date": "2020-09-01",
        "effective_date": "2020-10-30",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: khung pháp lý cốt lõi về Hệ thống bảo đảm gỗ hợp pháp Việt Nam (VNTLAS/FLEGT)."
    },
    {
        "id": "nd_01_2019_nd_cp",
        "doc_file": "01_2019_ND-CP_m_404090.doc",
        "type": "nghi_dinh",
        "category": "Nghị định Kiểm lâm",
        "number": "01/2019/NĐ-CP",
        "title": "Nghị định về Kiểm lâm và Lực lượng chuyên trách bảo vệ rừng",
        "issued_date": "2019-01-05",
        "effective_date": "2019-02-15",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: chức năng, nhiệm vụ, tổ chức và thẩm quyền của Kiểm lâm và Lực lượng bảo vệ rừng."
    },
    {
        "id": "nd_156_2018_nd_cp",
        "doc_file": "156_2018_ND-CP_m_379366.doc",
        "type": "nghi_dinh",
        "category": "Nghị định hướng dẫn gốc",
        "number": "156/2018/NĐ-CP",
        "title": "Nghị định hướng dẫn Luật Lâm nghiệp",
        "issued_date": "2018-11-16",
        "effective_date": "2019-01-01",
        "issuing_authority": "Chính phủ",
        "forestry_focus": "Toàn văn: Nghị định xương sống hướng dẫn thi hành các chương của Luật Lâm nghiệp 2017."
    },

    # ------------------ 11 THÔNG TƯ ------------------
    {
        "id": "tt_84_2025_tt_bnnmt",
        "doc_file": "84_2025_TT-BNNMT_m_687991.doc",
        "type": "thong_tu",
        "category": "Thông tư hướng dẫn mới nhất",
        "number": "84/2025/TT-BNNMT",
        "title": "Thông tư hướng dẫn Luật Lâm nghiệp và sửa đổi một số Thông tư trong lĩnh vực lâm nghiệp và kiểm lâm",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "forestry_focus": "Toàn văn: hướng dẫn Luật Lâm nghiệp mới nhất và sửa đổi các thông tư liên quan."
    },
    {
        "id": "tt_85_2025_tt_bnnmt",
        "doc_file": "85_2025_TT-BNNMT_m_688464.doc",
        "type": "thong_tu",
        "category": "Thông tư Động thực vật rừng",
        "number": "85/2025/TT-BNNMT",
        "title": "Thông tư quy định về quản lý loài nguy cấp, quý, hiếm, loài động vật rừng thông thường và thực thi Công ước CITES",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "forestry_focus": "Toàn văn: danh mục và điều kiện quản lý, nuôi trồng động vật thực vật rừng nguy cấp."
    },
    {
        "id": "tt_26_2025_tt_bnnmt",
        "doc_file": "26_2025_TT-BNNMT_m_662945.doc",
        "type": "thong_tu",
        "category": "Thông tư Quản lý lâm sản",
        "number": "26/2025/TT-BNNMT",
        "title": "Thông tư quy định về quản lý lâm sản; xử lý lâm sản, thủy sản là tài sản được xác lập quyền sở hữu toàn dân",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "forestry_focus": "Quy định về lập hồ sơ lâm sản hợp pháp, trình tự xử lý, bảo quản, định giá tang vật lâm sản."
    },
    {
        "id": "tt_16_2025_tt_bnnmt",
        "doc_file": "16_2025_TT-BNNMT_m_662204.doc",
        "type": "thong_tu",
        "category": "Thông tư Phân quyền",
        "number": "16/2025/TT-BNNMT",
        "title": "Thông tư quy định về phân quyền, phân cấp, phân định thẩm quyền quản lý nhà nước và một số nội dung trong lĩnh vực lâm nghiệp và kiểm lâm",
        "issued_date": "2025",
        "effective_date": "2025",
        "issuing_authority": "Bộ Nông nghiệp và Môi trường",
        "forestry_focus": "Toàn văn: hướng dẫn phân quyền thẩm quyền phê duyệt phương án quản lý rừng, xác nhận lâm sản."
    },
    {
        "id": "tt_23_2024_tt_bnnptnt",
        "doc_file": "23_2024_TT-BNNPTNT_m_636938.doc",
        "type": "thong_tu",
        "category": "Thông tư Ranh giới rừng",
        "number": "23/2024/TT-BNNPTNT",
        "title": "Thông tư quy định về Định mức kinh tế - kỹ thuật phân định ranh giới rừng",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: tiêu chuẩn kỹ thuật đóng mốc, ranh giới rừng đặc dụng, phòng hộ, sản xuất."
    },
    {
        "id": "tt_11_2024_tt_bnnptnt",
        "doc_file": "11_2024_TT-BNNPTNT_m_623647.doc",
        "type": "thong_tu",
        "category": "Thông tư Kiểm kê rừng",
        "number": "11/2024/TT-BNNPTNT",
        "title": "Thông tư quy định định mức kinh tế - kỹ thuật kiểm kê rừng, theo dõi diễn biến rừng",
        "issued_date": "2024",
        "effective_date": "2024",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: quy trình kiểm kê, điều tra diện tích, trữ lượng rừng và theo dõi biến động rừng."
    },
    {
        "id": "tt_21_2023_tt_bnnptnt",
        "doc_file": "21_2023_TT-BNNPTNT_m_592413.doc",
        "type": "thong_tu",
        "category": "Thông tư Định mức lâm nghiệp",
        "number": "21/2023/TT-BNNPTNT",
        "title": "Thông tư về Quy định định mức kinh tế - kỹ thuật về Lâm nghiệp",
        "issued_date": "2023",
        "effective_date": "2023",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: định mức lao động, máy móc, vật tư phục vụ trồng, chăm sóc và khoanh nuôi rừng."
    },
    {
        "id": "tt_20_2023_tt_bnnptnt",
        "doc_file": "20_2023_TT-BNNPTNT_m_592411.doc",
        "type": "thong_tu",
        "category": "Thông tư Định giá rừng",
        "number": "20/2023/TT-BNNPTNT",
        "title": "Thông tư quy định về phương pháp định giá rừng; hướng dẫn định khung giá rừng",
        "issued_date": "2023",
        "effective_date": "2023",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: phương pháp định giá rừng tự nhiên, rừng trồng và các loại dịch vụ môi trường rừng."
    },
    {
        "id": "tt_22_2023_tt_bnnptnt",
        "doc_file": "22_2023_TT-BNNPTNT_m_578234.doc",
        "type": "thong_tu",
        "category": "Thông tư sửa đổi",
        "number": "22/2023/TT-BNNPTNT",
        "title": "Thông tư sửa đổi các Thông tư trong lĩnh vực lâm nghiệp",
        "issued_date": "2023",
        "effective_date": "2023",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: sửa đổi hồ sơ thủ tục khai thác thực vật rừng thông thường và loài CITES."
    },
    {
        "id": "tt_17_2022_tt_bnnptnt",
        "doc_file": "17_2022_TT-BNNPTNT_m_535557.doc",
        "type": "thong_tu",
        "category": "Thông tư Biện pháp lâm sinh",
        "number": "17/2022/TT-BNNPTNT",
        "title": "Thông tư sửa đổi Thông tư 29/2018/TT-BNNPTNT quy định về biện pháp lâm sinh",
        "issued_date": "2022",
        "effective_date": "2022",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: sửa đổi tiêu chuẩn khoanh nuôi tái sinh rừng, tỉa thưa nuôi dưỡng rừng."
    },
    {
        "id": "tt_29_2018_tt_bnnptnt",
        "doc_file": "29_2018_TT-BNNPTNT_m_402850.doc",
        "type": "thong_tu",
        "category": "Thông tư Biện pháp lâm sinh",
        "number": "29/2018/TT-BNNPTNT",
        "title": "Thông tư quy định về biện pháp lâm sinh",
        "issued_date": "2018-11-16",
        "effective_date": "2019-01-01",
        "issuing_authority": "Bộ Nông nghiệp và Phát triển nông thôn",
        "forestry_focus": "Toàn văn: hướng dẫn kỹ thuật các biện pháp lâm sinh cơ bản."
    }
]


def setup_dirs():
    for d in [RAW_DIR, LUAT_DIR, NGHI_DINH_DIR, THONG_TU_DIR]:
        d.mkdir(parents=True, exist_ok=True)


def extract_text_from_doc_file(file_path: Path) -> str:
    """
    Trích xuất text từ tệp .doc bằng các chiến lược đa tầng:
    1. Kiểm tra nếu có libreoffice / antiword / catdoc
    2. Fallback: Trích xuất stream nhị phân (UTF-16LE / CP1258 / UTF-8)
    """
    # Chiến lược 1: LibreOffice
    libreoffice_bin = shutil.which("libreoffice") or shutil.which("soffice")
    if libreoffice_bin:
        with tempfile.TemporaryDirectory() as tmp_dir:
            try:
                cmd = [libreoffice_bin, "--headless", "--convert-to", "txt:Text", str(file_path), "--outdir", tmp_dir]
                res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=45)
                if res.returncode == 0:
                    txt_files = list(Path(tmp_dir).glob("*.txt"))
                    if txt_files:
                        with open(txt_files[0], "r", encoding="utf-8", errors="replace") as f:
                            text = f.read()
                            if len(text.strip()) > 100:
                                return clean_extracted_text(text)
            except Exception as e:
                pass

    # Chiến lược 2: Antiword
    antiword_bin = shutil.which("antiword")
    if antiword_bin:
        try:
            res = subprocess.run([antiword_bin, "-m", "UTF-8", str(file_path)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
            if res.returncode == 0 and res.stdout:
                text = res.stdout.decode("utf-8", errors="replace")
                if len(text.strip()) > 100:
                    return clean_extracted_text(text)
        except Exception:
            pass

    # Chiến lược 3: Catdoc
    catdoc_bin = shutil.which("catdoc")
    if catdoc_bin:
        try:
            res = subprocess.run([catdoc_bin, "-d", "utf-8", str(file_path)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
            if res.returncode == 0 and res.stdout:
                text = res.stdout.decode("utf-8", errors="replace")
                if len(text.strip()) > 100:
                    return clean_extracted_text(text)
        except Exception:
            pass

    # Chiến lược 4: Pure Python Stream Extraction
    # Trong file Word binary (.doc), text được lưu theo từng đoạn UTF-16LE hoặc CP1258
    with open(file_path, "rb") as f:
        data = f.read()

    # Thử trích xuất các chuỗi UTF-16LE có nghĩa
    # Ký tự tiếng Việt trong UTF-16LE có dạng [byte_thap, byte_cao]
    utf16_chunks = []
    # Tìm các đoạn liên tiếp >= 4 ký tự UTF-16 in được
    # Regex tìm các chuỗi UTF-16LE
    pattern = re.compile(rb'(?:[\x20-\x7e\xa0-\xff\x00-\x05][\x00-\x04]|\x0d\x00|\x0a\x00){4,}')
    matches = pattern.findall(data)
    for m in matches:
        try:
            decoded = m.decode("utf-16le", errors="ignore")
            decoded = decoded.strip()
            if len(decoded) > 10:
                utf16_chunks.append(decoded)
        except Exception:
            pass

    if utf16_chunks:
        full_text = "\n\n".join(utf16_chunks)
        if len(full_text) > 500:
            return clean_extracted_text(full_text)

    # Thử decode CP1258
    cp1258_chunks = []
    pattern_8bit = re.compile(rb'[\x20-\x7e\xa0-\xff\x0d\x0a]{10,}')
    matches_8bit = pattern_8bit.findall(data)
    for m in matches_8bit:
        try:
            decoded = m.decode("cp1258", errors="ignore").strip()
            if len(decoded) > 10 and not decoded.startswith("WordDocument") and not decoded.startswith("CompObj"):
                cp1258_chunks.append(decoded)
        except Exception:
            pass

    return clean_extracted_text("\n\n".join(cp1258_chunks))


def clean_extracted_text(raw_text: str) -> str:
    """Làm sạch các ký tự điều khiển binary và chuẩn hóa cấu trúc văn bản."""
    # Loại bỏ control characters
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', raw_text)
    
    # Loại bỏ các chuỗi rác của Word
    text = re.sub(r'Root Entry.*?(?=CHÍNH PHỦ|BỘ NÔNG NGHIỆP|QUỐC HỘI|CỘNG HÒA)', '', text, flags=re.DOTALL)
    text = re.sub(r'Data\s+1Table\s+WordDocument.*', '', text)
    
    # Chuẩn hóa ngắt dòng
    lines = []
    for l in text.splitlines():
        line = l.strip()
        # Loại bỏ các dòng metadata rác của Word OLE
        if line and len(line) > 1:
            if not any(junk in line for junk in ["Normal.dotm", "Microsoft Word", "Title", "Subject", "Author"]):
                line = re.sub(r'\s+', ' ', line)
                lines.append(line)
                
    return "\n\n".join(lines)


def get_target_path(doc_info: dict) -> Path:
    doc_type = doc_info["type"]
    if doc_type == "luat":
        return LUAT_DIR / f"{doc_info['id']}.md"
    elif doc_type == "nghi_dinh":
        return NGHI_DINH_DIR / f"{doc_info['id']}.md"
    elif doc_type == "thong_tu":
        return THONG_TU_DIR / f"{doc_info['id']}.md"
    return RAW_DIR / f"{doc_info['id']}.md"


def convert_document(doc_info: dict) -> dict:
    """Chuyển đổi 1 tài liệu sang Markdown sạch có Frontmatter."""
    doc_id = doc_info["id"]
    doc_filename = doc_info["doc_file"]
    doc_file_path = RAW_DIR / doc_filename
    target_md_path = get_target_path(doc_info)
    
    # Nếu file markdown đã được xử lý (như NĐ 42 hoặc TT 84), kiểm tra nếu đã có nội dung tốt
    if target_md_path.exists() and target_md_path.stat().st_size > 10000:
        line_count = len(target_md_path.read_text(encoding="utf-8").splitlines())
        size_kb = round(target_md_path.stat().st_size / 1024, 2)
        print(f"[*] [{doc_info['number']}] Đã có Markdown chuẩn từ trước ({line_count} dòng, {size_kb} KB)")
        return {
            "id": doc_id,
            "status": "success",
            "md_path": str(target_md_path.relative_to(BASE_DIR)),
            "line_count": line_count,
            "size_kb": size_kb
        }
        
    print(f"[*] Đang xử lý: [{doc_info['number']}] từ tệp {doc_filename}...")
    
    if not doc_file_path.exists():
        print(f"    [!] Không tìm thấy tệp thô: {doc_file_path}")
        return {"id": doc_id, "status": "missing_file", "md_path": None, "line_count": 0, "size_kb": 0}
        
    body_text = extract_text_from_doc_file(doc_file_path)
    
    # Tạo Frontmatter chuẩn
    md_content = f"""---
document_id: "{doc_info['id']}"
document_type: "{doc_info['type'].upper()}"
document_number: "{doc_info['number']}"
document_title: "{doc_info['title']}"
category: "{doc_info['category']}"
issuing_authority: "{doc_info['issuing_authority']}"
issued_date: "{doc_info['issued_date']}"
effective_date: "{doc_info['effective_date']}"
legal_status: "in_force"
source_file: "{doc_filename}"
forestry_focus: "{doc_info['forestry_focus']}"
---

# {doc_info['number']} - {doc_info['title']}

> **Cơ quan ban hành**: {doc_info['issuing_authority']} | **Ngày ban hành**: {doc_info['issued_date']} | **Hiệu lực**: {doc_info['effective_date']}  
> **Trọng tâm Lâm nghiệp**: {doc_info['forestry_focus']}

---

## TOÀN VĂN NỘI DUNG

{body_text}
"""
    with open(target_md_path, "w", encoding="utf-8") as f:
        f.write(md_content)
        
    line_count = len(md_content.splitlines())
    size_kb = round(target_md_path.stat().st_size / 1024, 2)
    print(f"    [+] Thành công! Tạo: {target_md_path.relative_to(BASE_DIR)} ({line_count} dòng, {size_kb} KB)")
    
    return {
        "id": doc_id,
        "status": "success",
        "md_path": str(target_md_path.relative_to(BASE_DIR)),
        "line_count": line_count,
        "size_kb": size_kb
    }


def update_documents_index(results: list):
    """Cập nhật tệp chỉ mục tổng thể documents_index.json."""
    index_file = RAW_DIR / "documents_index.json"
    res_map = {r["id"]: r for r in results}
    
    index_data = {
        "total_documents": len(DOC_MAPPING),
        "total_laws": len([d for d in DOC_MAPPING if d["type"] == "luat"]),
        "total_decrees": len([d for d in DOC_MAPPING if d["type"] == "nghi_dinh"]),
        "total_circulars": len([d for d in DOC_MAPPING if d["type"] == "thong_tu"]),
        "last_updated": subprocess.check_output(["date", "+%Y-%m-%d %H:%M:%S"]).decode().strip(),
        "documents": []
    }
    
    for doc in DOC_MAPPING:
        res = res_map.get(doc["id"], {})
        index_data["documents"].append({
            **doc,
            "status": res.get("status", "pending"),
            "md_path": res.get("md_path"),
            "line_count": res.get("line_count", 0),
            "size_kb": res.get("size_kb", 0)
        })
        
    with open(index_file, "w", encoding="utf-8") as f:
        json.dump(index_data, f, ensure_ascii=False, indent=2)
        
    print(f"\n[+] Đã cập nhật tệp chỉ mục: {index_file.relative_to(BASE_DIR)}")


def main():
    setup_dirs()
    print("=" * 80)
    print("BẮT ĐẦU XỬ LÝ HÀNG LOẠT TOÀN BỘ 28 VĂN BẢN PHÁP LUẬT LÂM NGHIỆP")
    print(f"Tổng số văn bản cần xử lý: {len(DOC_MAPPING)}")
    print("=" * 80)
    
    results = []
    for idx, doc in enumerate(DOC_MAPPING, 1):
        print(f"\n({idx}/{len(DOC_MAPPING)})")
        res = convert_document(doc)
        results.append(res)
        
    update_documents_index(results)
    
    success = len([r for r in results if r["status"] == "success"])
    print("\n" + "=" * 80)
    print(f"KẾT QUẢ: Đã xử lý {success}/{len(DOC_MAPPING)} văn bản thành công.")
    print("=" * 80)


if __name__ == "__main__":
    main()
