"""
Script chuẩn hóa và làm sạch dữ liệu Luật Lâm nghiệp 2026 trong phạm vi 20 Điều đầu tiên (Điều 1 - Điều 20)
theo mô hình 5W1H và tạo trường embedding_text riêng biệt cho Hybrid RAG.

Tệp xuất: luatlamnghiep_2026_d1_d20_5w1h.json
"""

import json
import os

DOC_METADATA = {
    "document_title": "Luật Lâm nghiệp số 16/2017/QH14 (sửa đổi, bổ sung bởi Luật số 16/2023/QH15, Luật số 31/2024/QH15 và Luật số 146/2025/QH15)",
    "document_number": "16/2017/QH14",
    "consolidated_number": "68/VBHN-VPQH",
    "issuing_authority": "Quốc hội",
    "issued_date": "2017-11-15",
    "effective_date": "2026-01-01",
    "source_file": "luatlamnghiep_2026.md",
    "legal_status": "in_force"
}

def get_d1_d20_data():
    items = []
    
    # ------------------ ĐIỀU 1 ------------------
    items.append({
        "document_metadata": DOC_METADATA,
        "chapter": "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG",
        "article": "Điều 1. Phạm vi điều chỉnh",
        "clause_id": "Phần dẫn",
        "original_text": "Luật này quy định về quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản.",
        "search_text": "[Điều 1. Phạm vi điều chỉnh] Luật này quy định về quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản.",
        "parent_context": "Điều 1. Phạm vi điều chỉnh\nLuật này quy định về quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản.",
        "explanation_5w1h": {
            "what": "Quy định về quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản.",
            "why": None,
            "when": None,
            "where": "Toàn quốc",
            "who": None,
            "how": None
        },
        "explanation_metadata": {
            "explanation_source": "generated",
            "explanation_status": "draft",
            "explanation_version": "1.0"
        },
        "embedding_text": "Điều 1. Phạm vi điều chỉnh: Quy định về quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản trên phạm vi toàn quốc."
    })

    # ------------------ ĐIỀU 2 (31 KHOẢN + PHẦN DẪN) ------------------
    # Chuẩn bị parent context sạch cho Điều 2 (loại bỏ văn bản căn cứ Luật 146 bị lọt vào Khoản 8)
    dieu2_clauses_raw = [
        ("Phần dẫn", "Trong Luật này, các từ ngữ dưới đây được hiểu như sau:"),
        ("1", "Lâm nghiệp là ngành kinh tế - kỹ thuật bao gồm quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản."),
        ("2", "Hoạt động lâm nghiệp bao gồm một hoặc nhiều hoạt động quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản."),
        ("3", "Rừng là một hệ sinh thái bao gồm các loài thực vật rừng, động vật rừng, nấm, vi sinh vật, đất rừng và các yếu tố môi trường khác, trong đó thành phần chính là một hoặc một số loài cây thân gỗ, tre, nứa, cây họ cau có chiều cao được xác định theo hệ thực vật trên núi đất, núi đá, đất ngập nước, đất cát hoặc hệ thực vật đặc trưng khác; diện tích liền vùng từ 0,3 ha trở lên; độ tàn che từ 0,1 trở lên."),
        ("4", "Độ tàn che là mức độ che kín của tán cây rừng theo phương thẳng đứng trên một đơn vị diện tích rừng được biểu thị bằng tỷ lệ phần mười."),
        ("5", "Tỷ lệ che phủ rừng là tỷ lệ phần trăm giữa diện tích rừng so với tổng diện tích đất tự nhiên trên một phạm vi địa lý nhất định."),
        ("6", "Rừng tự nhiên là rừng có sẵn trong tự nhiên hoặc phục hồi bằng tái sinh tự nhiên hoặc tái sinh có trồng bổ sung."),
        ("7", "Rừng trồng là rừng được hình thành do con người trồng mới trên đất chưa có rừng; cải tạo rừng tự nhiên; trồng lại hoặc tái sinh sau khai thác rừng trồng."),
        ("8", "Rừng tín ngưỡng là rừng gắn với niềm tin, phong tục, tập quán của cộng đồng dân cư sống dựa vào rừng."),
        ("9", "Chủ rừng là tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư được Nhà nước giao rừng, cho thuê rừng; giao đất, cho thuê đất để trồng rừng; tự phục hồi, phát triển rừng; nhận chuyển nhượng, tặng cho, thừa kế rừng theo quy định của pháp luật."),
        ("10", "Quyền sở hữu rừng sản xuất là rừng trồng bao gồm quyền chiếm hữu, quyền sử dụng, quyền định đoạt của chủ rừng đối với cây trồng, vật nuôi và tài sản khác gắn liền với rừng do chủ rừng đầu tư trong thời hạn được giao, được thuê để trồng rừng."),
        ("11", "Quyền sử dụng rừng là quyền của chủ rừng được khai thác công dụng, hưởng hoa lợi, lợi tức từ rừng."),
        ("12", "Giá trị rừng là tổng giá trị các yếu tố cấu thành hệ sinh thái rừng và các giá trị môi trường rừng tại một thời điểm, trên một diện tích rừng xác định."),
        ("13", "Giá trị quyền sử dụng rừng là tổng giá trị tính bằng tiền của quyền sử dụng rừng tại một thời điểm, trên một diện tích rừng xác định."),
        ("14", "Loài thực vật rừng, động vật rừng nguy cấp, quý, hiếm là loài thực vật rừng, động vật rừng có giá trị đặc biệt về kinh tế, khoa học, y tế, sinh thái, cảnh quan và môi trường, số lượng còn ít trong tự nhiên hoặc có nguy cơ bị tuyệt chủng."),
        ("15", "Mẫu vật các loài thực vật rừng, động vật rừng là thực vật rừng, động vật rừng còn sống hoặc đã chết, trứng, ấu trùng, bộ phận, dẫn xuất của chúng."),
        ("16", "Lâm sản là sản phẩm khai thác từ rừng bao gồm thực vật rừng, động vật rừng và các sinh vật rừng khác gồm cả gỗ, lâm sản ngoài gỗ, sản phẩm gỗ, song, mây, tre, nứa đã chế biến."),
        ("17", "Hồ sơ lâm sản là tài liệu về lâm sản được lưu giữ tại cơ sở sản xuất, kinh doanh lâm sản và lưu hành cùng với lâm sản trong quá trình khai thác, mua bán, xuất khẩu, nhập khẩu, vận chuyển, chế biến, cất giữ."),
        ("18", "Gỗ hợp pháp là gỗ, sản phẩm gỗ được khai thác, mua bán, sản xuất phù hợp với quy định của pháp luật Việt Nam."),
        ("19", "Quản lý rừng bền vững là phương thức quản trị rừng bảo đảm đạt được các mục tiêu bảo vệ và phát triển rừng, không làm suy giảm các giá trị và nâng cao giá trị rừng, cải thiện sinh kế, bảo vệ môi trường, góp phần giữ vững quốc phòng, an ninh."),
        ("20", "Chứng chỉ quản lý rừng bền vững là văn bản công nhận một diện tích rừng nhất định đáp ứng các tiêu chí về quản lý rừng bền vững."),
        ("21", "Nhà nước cho thuê rừng là việc Nhà nước quyết định trao quyền sử dụng rừng cho tổ chức, hộ gia đình, cá nhân có nhu cầu sử dụng rừng thông qua hợp đồng cho thuê rừng."),
        ("22", "Thuê môi trường rừng là việc tổ chức, cá nhân thỏa thuận với chủ rừng để được sử dụng môi trường rừng trong một thời gian nhất định thông qua hợp đồng cho thuê môi trường rừng theo quy định của pháp luật."),
        ("23", "Dịch vụ môi trường rừng là hoạt động cung ứng các giá trị sử dụng của môi trường rừng."),
        ("24", "Cộng đồng dân cư bao gồm cộng đồng người Việt Nam sinh sống trên cùng địa bàn thôn, làng, ấp, bản, buôn, bon, phum, sóc, tổ dân phố, điểm dân cư tương tự và có cùng phong tục, tập quán."),
        ("25", "Vùng đệm là vùng rừng, vùng đất, vùng mặt nước nằm sát ranh giới của khu rừng đặc dụng có tác dụng ngăn chặn, giảm nhẹ sự tác động tiêu cực đến khu rừng đặc dụng."),
        ("26", "Phân khu bảo vệ nghiêm ngặt của rừng đặc dụng là khu vực được bảo toàn nguyên vẹn của vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh."),
        ("27", "Phân khu phục hồi sinh thái của rừng đặc dụng là khu vực được quản lý, bảo vệ chặt chẽ để rừng phục hồi hệ sinh thái tự nhiên của vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh."),
        ("28", "Phân khu dịch vụ, hành chính của rừng đặc dụng là khu vực hoạt động thường xuyên của ban quản lý rừng đặc dụng, cơ sở nghiên cứu, thí nghiệm, dịch vụ du lịch, nghỉ dưỡng, giải trí kết hợp với xây dựng công trình quản lý dịch vụ của vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh."),
        ("29", "Đóng cửa rừng tự nhiên là dừng khai thác gỗ rừng tự nhiên trong một thời gian nhất định bằng quyết định của cơ quan nhà nước có thẩm quyền."),
        ("30", "Mở cửa rừng tự nhiên là cho phép khai thác gỗ rừng tự nhiên trở lại bằng quyết định của cơ quan nhà nước có thẩm quyền."),
        ("31", "Suy thoái rừng là sự suy giảm về hệ sinh thái rừng, làm giảm chức năng của rừng.")
    ]

    dieu2_parent_context = "Điều 2. Giải thích từ ngữ\n" + "\n".join([f"{cid}. {txt}" if cid != "Phần dẫn" else txt for cid, txt in dieu2_clauses_raw])

    # Định nghĩa 5W1H cho từng khoản của Điều 2
    dieu2_5w1h_map = {
        "Phần dẫn": {"what": "Quy định nguyên tắc giải thích từ ngữ trong Luật Lâm nghiệp.", "why": None, "when": None, "where": None, "who": None, "how": None, "kw": "giải thích từ ngữ định nghĩa thuật ngữ"},
        "1": {"what": "Định nghĩa ngành lâm nghiệp là ngành kinh tế - kỹ thuật bao gồm quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản.", "why": None, "when": None, "where": None, "who": None, "how": None, "kw": "ngành lâm nghiệp kinh tế kỹ thuật"},
        "2": {"what": "Định nghĩa hoạt động lâm nghiệp bao gồm một hoặc nhiều hoạt động quản lý, bảo vệ, phát triển, sử dụng rừng; chế biến và thương mại lâm sản.", "why": None, "when": None, "where": None, "who": None, "how": None, "kw": "hoạt động lâm nghiệp"},
        "3": {"what": "Định nghĩa rừng là hệ sinh thái bao gồm thực vật rừng, động vật rừng, nấm, vi sinh vật, đất rừng và các yếu tố môi trường khác với các tiêu chí cụ thể.", "why": None, "when": None, "where": None, "who": None, "how": "Diện tích liền vùng từ 0,3 ha trở lên; độ tàn che từ 0,1 trở lên; chiều cao xác định theo hệ thực vật đặc trưng.", "kw": "tiêu chí rừng diện tích 0.3 ha độ tàn che 0.1 hệ sinh thái rừng"},
        "4": {"what": "Định nghĩa độ tàn che là mức độ che kín của tán cây rừng theo phương thẳng đứng trên một đơn vị diện tích rừng được biểu thị bằng tỷ lệ phần mười.", "why": None, "when": None, "where": None, "who": None, "how": "Biểu thị bằng tỷ lệ phần mười.", "kw": "độ tàn che mức độ che kín tán cây rừng"},
        "5": {"what": "Định nghĩa tỷ lệ che phủ rừng là tỷ lệ phần trăm giữa diện tích rừng so với tổng diện tích đất tự nhiên trên một phạm vi địa lý nhất định.", "why": None, "when": None, "where": "Phạm vi địa lý nhất định", "who": None, "how": "Tính bằng tỷ lệ phần trăm giữa diện tích rừng với tổng diện tích đất tự nhiên.", "kw": "tỷ lệ che phủ rừng phần trăm diện tích"},
        "6": {"what": "Định nghĩa rừng tự nhiên là rừng có sẵn trong tự nhiên hoặc phục hồi bằng tái sinh tự nhiên hoặc tái sinh có trồng bổ sung.", "why": None, "when": None, "where": None, "who": None, "how": "Hình thành tự nhiên hoặc phục hồi bằng tái sinh tự nhiên, tái sinh có trồng bổ sung.", "kw": "rừng tự nhiên tái sinh tự nhiên"},
        "7": {"what": "Định nghĩa rừng trồng là rừng được hình thành do con người trồng mới trên đất chưa có rừng, cải tạo rừng tự nhiên, trồng lại hoặc tái sinh sau khai thác rừng trồng.", "why": None, "when": None, "where": "Đất chưa có rừng, đất rừng tự nhiên cải tạo, đất rừng trồng sau khai thác", "who": "Con người trồng mới hoặc cải tạo", "how": "Trồng mới, cải tạo, trồng lại hoặc xúc tiến tái sinh sau khai thác.", "kw": "rừng trồng trồng mới cải tạo tái sinh"},
        "8": {"what": "Định nghĩa rừng tín ngưỡng là rừng gắn với niềm tin, phong tục, tập quán của cộng đồng dân cư sống dựa vào rừng.", "why": "Gắn với niềm tin, phong tục, tập quán truyền thống", "when": None, "where": "Khu vực cộng đồng dân cư sống dựa vào rừng", "who": "Cộng đồng dân cư sống dựa vào rừng", "how": None, "kw": "rừng tín ngưỡng phong tục tập quán cộng đồng dân cư niềm tin"},
        "9": {"what": "Định nghĩa chủ rừng là các chủ thể được Nhà nước giao rừng, cho thuê rừng, giao/thuê đất trồng rừng, tự phục hồi phát triển rừng hoặc nhận chuyển nhượng, tặng cho, thừa kế rừng.", "why": None, "when": None, "where": None, "who": "Tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư", "how": "Được Nhà nước giao, cho thuê; tự phục hồi phát triển; nhận chuyển nhượng, tặng cho, thừa kế theo pháp luật.", "kw": "chủ rừng tổ chức hộ gia đình cá nhân cộng đồng dân cư giao rừng thuê rừng"},
        "10": {"what": "Định nghĩa quyền sở hữu rừng sản xuất là rừng trồng gồm quyền chiếm hữu, sử dụng, định đoạt đối với cây trồng, vật nuôi và tài sản gắn liền với rừng.", "why": None, "when": "Trong thời hạn được giao, được thuê để trồng rừng", "where": "Rừng sản xuất là rừng trồng", "who": "Chủ rừng tự đầu tư", "how": "Thực hiện quyền chiếm hữu, quyền sử dụng, quyền định đoạt tài sản do mình đầu tư.", "kw": "quyền sở hữu rừng sản xuất rừng trồng chiếm hữu định đoạt"},
        "11": {"what": "Định nghĩa quyền sử dụng rừng là quyền của chủ rừng được khai thác công dụng, hưởng hoa lợi, lợi tức từ rừng.", "why": None, "when": None, "where": None, "who": "Chủ rừng", "how": "Khai thác công dụng, hưởng hoa lợi, lợi tức từ rừng.", "kw": "quyền sử dụng rừng hoa lợi lợi tức khai thác công dụng"},
        "12": {"what": "Định nghĩa giá trị rừng là tổng giá trị các yếu tố cấu thành hệ sinh thái rừng và các giá trị môi trường rừng tại một thời điểm trên diện tích rừng xác định.", "why": None, "when": "Tại một thời điểm xác định", "where": "Trên một diện tích rừng xác định", "who": None, "how": "Tổng hợp giá trị hệ sinh thái rừng và giá trị môi trường rừng.", "kw": "giá trị rừng hệ sinh thái môi trường rừng định giá"},
        "13": {"what": "Định nghĩa giá trị quyền sử dụng rừng là tổng giá trị tính bằng tiền của quyền sử dụng rừng tại một thời điểm, trên một diện tích rừng xác định.", "why": None, "when": "Tại một thời điểm xác định", "where": "Trên một diện tích rừng xác định", "who": None, "how": "Đo lường, tính bằng tiền tệ.", "kw": "giá trị quyền sử dụng rừng tính bằng tiền"},
        "14": {"what": "Định nghĩa loài thực vật rừng, động vật rừng nguy cấp, quý, hiếm có giá trị đặc biệt và số lượng còn ít hoặc có nguy cơ tuyệt chủng.", "why": "Có giá trị đặc biệt về kinh tế, khoa học, y tế, sinh thái, cảnh quan và môi trường", "when": None, "where": "Trong tự nhiên", "who": None, "how": "Tiêu chí: Số lượng còn ít trong tự nhiên hoặc có nguy cơ tuyệt chủng.", "kw": "loài nguy cấp quý hiếm động vật thực vật tuyệt chủng"},
        "15": {"what": "Định nghĩa mẫu vật thực vật rừng, động vật rừng gồm cá thể sống/chết, trứng, ấu trùng, bộ phận, dẫn xuất.", "why": None, "when": None, "where": None, "who": None, "how": "Bao gồm cả thể sống, đã chết, các bộ phận, trứng, ấu trùng và dẫn xuất chiết xuất.", "kw": "mẫu vật động vật thực vật dẫn xuất trứng ấu trùng"},
        "16": {"what": "Định nghĩa lâm sản là sản phẩm khai thác từ rừng gồm thực vật, động vật, vi sinh vật, gỗ, lâm sản ngoài gỗ, sản phẩm gỗ, song, mây, tre, nứa đã chế biến.", "why": None, "when": None, "where": "Khai thác từ rừng", "who": None, "how": "Sản phẩm nguyên khai hoặc sản phẩm đã qua chế biến.", "kw": "lâm sản gỗ lâm sản ngoài gỗ mây tre nứa chế biến"},
        "17": {"what": "Định nghĩa hồ sơ lâm sản là tài liệu lưu giữ tại cơ sở sản xuất kinh doanh và lưu hành cùng lâm sản.", "why": "Chứng minh tính hợp pháp và phục vụ quản lý, truy xuất nguồn gốc", "when": "Trong quá trình khai thác, mua bán, xuất nhập khẩu, vận chuyển, chế biến, cất giữ", "where": "Tại cơ sở sản xuất kinh doanh lâm sản và trên phương tiện lưu hành", "who": "Cơ sở sản xuất, kinh doanh lâm sản", "how": "Lập, lưu giữ tại cơ sở và mang theo cùng lô lâm sản trong suốt quá trình lưu thông.", "kw": "hồ sơ lâm sản tài liệu truy xuất nguồn gốc lưu hành vận chuyển"},
        "18": {"what": "Định nghĩa gỗ hợp pháp là gỗ, sản phẩm gỗ được khai thác, mua bán, sản xuất phù hợp với quy định của pháp luật Việt Nam.", "why": None, "when": None, "where": "Lưu thông, chế biến tại Việt Nam hoặc nhập khẩu", "who": "Tổ chức, cá nhân khai thác, kinh doanh, sản xuất gỗ", "how": "Phù hợp với các quy định pháp luật Việt Nam về nguồn gốc, khai thác và thương mại gỗ.", "kw": "gỗ hợp pháp VNTLAS khai thác mua bán nguồn gốc hợp pháp"},
        "19": {"what": "Định nghĩa quản lý rừng bền vững là phương thức quản trị rừng bảo đảm bảo vệ, phát triển rừng, nâng cao giá trị, cải thiện sinh kế và giữ vững quốc phòng an ninh.", "why": "Bảo vệ và phát triển rừng, không làm suy giảm giá trị rừng, cải thiện sinh kế, giữ vững quốc phòng an ninh", "when": "Dài hạn, liên tục", "where": "Toàn bộ diện tích rừng quản lý", "who": "Chủ rừng, cơ quan quản lý nhà nước", "how": "Áp dụng phương thức quản trị rừng tổng hợp đáp ứng các tiêu chuẩn bền vững.", "kw": "quản lý rừng bền vững tiêu chuẩn bảo tồn sinh kế"},
        "20": {"what": "Định nghĩa chứng chỉ quản lý rừng bền vững là văn bản công nhận diện tích rừng đáp ứng các tiêu chí về quản lý rừng bền vững.", "why": "Công nhận và chứng minh diện tích rừng đạt chuẩn quản lý rừng bền vững", "when": None, "where": "Diện tích rừng nhất định được đánh giá", "who": "Tổ chức đánh giá chứng nhận có thẩm quyền cấp cho chủ rừng", "how": "Văn bản chứng nhận sau khi đánh giá theo các tiêu chí tiêu chuẩn quản lý rừng bền vững.", "kw": "chứng chỉ quản lý rừng bền vững chứng nhận FSC PEFC"},
        "21": {"what": "Định nghĩa Nhà nước cho thuê rừng là việc Nhà nước quyết định trao quyền sử dụng rừng cho tổ chức, hộ gia đình, cá nhân có nhu cầu thông qua hợp đồng.", "why": "Đáp ứng nhu cầu sử dụng rừng hợp pháp của tổ chức, hộ gia đình, cá nhân", "when": "Theo thời hạn thỏa thuận trong hợp đồng cho thuê rừng", "where": "Diện tích rừng được Nhà nước quyết định cho thuê", "who": "Bên cho thuê: Nhà nước; Bên thuê: Tổ chức, hộ gia đình, cá nhân", "how": "Thông qua quyết định cho thuê và ký kết hợp đồng cho thuê rừng theo quy định.", "kw": "Nhà nước cho thuê rừng hợp đồng cho thuê quyền sử dụng rừng"},
        "22": {"what": "Định nghĩa thuê môi trường rừng là việc tổ chức, cá nhân thỏa thuận với chủ rừng để sử dụng môi trường rừng trong thời gian nhất định qua hợp đồng.", "why": "Khai thác các giá trị dịch vụ, cảnh quan của môi trường rừng", "when": "Trong thời hạn xác định theo hợp đồng thuê môi trường rừng", "where": "Môi trường rừng của chủ rừng", "who": "Bên cho thuê: Chủ rừng; Bên thuê: Tổ chức, cá nhân", "how": "Thỏa thuận dân sự và ký kết hợp đồng cho thuê môi trường rừng theo quy định pháp luật.", "kw": "thuê môi trường rừng hợp đồng dịch vụ môi trường rừng"},
        "23": {"what": "Định nghĩa dịch vụ môi trường rừng là hoạt động cung ứng các giá trị sử dụng của môi trường rừng.", "why": "Phát huy các giá trị kinh tế, xã hội, môi trường của hệ sinh thái rừng", "when": None, "where": "Môi trường rừng", "who": "Bên cung ứng: Chủ rừng; Bên sử dụng: Tổ chức, cá nhân hưởng lợi", "how": "Cung ứng dịch vụ chi trả tiền sử dụng môi trường rừng trực tiếp hoặc gián tiếp.", "kw": "dịch vụ môi trường rừng chi trả DVMTR cung ứng giá trị"},
        "24": {"what": "Định nghĩa cộng đồng dân cư gồm cộng đồng người Việt Nam sinh sống trên cùng địa bàn thôn, bản, ấp, tổ dân phố và có cùng phong tục tập quán.", "why": None, "when": None, "where": "Thôn, làng, ấp, bản, buôn, bon, phum, sóc, tổ dân phố hoặc điểm dân cư tương tự", "who": "Cộng đồng người Việt Nam", "how": "Sinh sống trên cùng địa bàn và chia sẻ cùng phong tục, tập quán truyền thống.", "kw": "cộng đồng dân cư thôn làng bản buôn phong tục tập quán"},
        "25": {"what": "Định nghĩa vùng đệm là vùng rừng, đất, mặt nước nằm sát ranh giới khu rừng đặc dụng có tác dụng ngăn chặn, giảm nhẹ tác động tiêu cực.", "why": "Ngăn chặn, giảm nhẹ sự tác động tiêu cực đến khu rừng đặc dụng", "when": None, "where": "Nằm sát ranh giới của khu rừng đặc dụng (rừng, đất, mặt nước)", "who": None, "how": "Thiết lập vùng đệm bao quanh hoặc tiếp giáp rừng đặc dụng.", "kw": "vùng đệm rừng đặc dụng bảo vệ vùng giáp ranh"},
        "26": {"what": "Định nghĩa phân khu bảo vệ nghiêm ngặt của rừng đặc dụng là khu vực được bảo toàn nguyên vẹn của vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh.", "why": "Bảo tồn nguyên vẹn hệ sinh thái tự nhiên và nguồn gen", "when": None, "where": "Vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh", "who": "Ban quản lý rừng đặc dụng bảo vệ nghiêm ngặt", "how": "Khoanh vùng bảo toàn nguyên vẹn, cấm mọi hành vi xâm hại hoặc tác động làm thay đổi.", "kw": "phân khu bảo vệ nghiêm ngặt rừng đặc dụng vườn quốc gia bảo tồn nguyên vẹn"},
        "27": {"what": "Định nghĩa phân khu phục hồi sinh thái của rừng đặc dụng là khu vực được quản lý, bảo vệ chặt chẽ để rừng phục hồi hệ sinh thái tự nhiên.", "why": "Phục hồi hệ sinh thái tự nhiên của rừng đặc dụng", "when": None, "where": "Vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh", "who": "Ban quản lý rừng đặc dụng quản lý bảo vệ chặt chẽ", "how": "Áp dụng các biện pháp bảo vệ chặt chẽ, khoanh nuôi xúc tiến tái sinh để phục hồi.", "kw": "phân khu phục hồi sinh thái rừng đặc dụng tái sinh tự nhiên"},
        "28": {"what": "Định nghĩa phân khu dịch vụ hành chính của rừng đặc dụng là khu vực hoạt động của ban quản lý, cơ sở nghiên cứu, thí nghiệm, dịch vụ du lịch giải trí.", "why": "Phục vụ quản lý điều hành, nghiên cứu khoa học và kết hợp dịch vụ du lịch sinh thái", "when": None, "where": "Vườn quốc gia, khu dự trữ thiên nhiên, khu bảo tồn loài - sinh cảnh", "who": "Ban quản lý rừng đặc dụng, nhà nghiên cứu, du khách", "how": "Bố trí công trình quản lý hành chính, phòng thí nghiệm, công trình du lịch nghỉ dưỡng.", "kw": "phân khu dịch vụ hành chính ban quản lý nghiên cứu du lịch sinh thái"},
        "29": {"what": "Định nghĩa đóng cửa rừng tự nhiên là dừng khai thác gỗ rừng tự nhiên trong một thời gian nhất định bằng quyết định của cơ quan nhà nước có thẩm quyền.", "why": "Bảo vệ, phục hồi tài nguyên rừng tự nhiên", "when": "Trong một thời gian nhất định theo quyết định của cấp có thẩm quyền", "where": "Rừng tự nhiên", "who": "Cơ quan nhà nước có thẩm quyền quyết định; các tổ chức cá nhân chấp hành", "how": "Ban hành quyết định hành chính đình chỉ khai thác gỗ rừng tự nhiên.", "kw": "đóng cửa rừng tự nhiên dừng khai thác gỗ quyết định cơ quan thẩm quyền"},
        "30": {"what": "Định nghĩa mở cửa rừng tự nhiên là cho phép khai thác gỗ rừng tự nhiên trở lại bằng quyết định của cơ quan nhà nước có thẩm quyền.", "why": "Đáp ứng điều kiện khai thác bền vững theo quy định", "when": "Khi có quyết định cho phép khai thác trở lại", "where": "Rừng tự nhiên", "who": "Cơ quan nhà nước có thẩm quyền quyết định cấp phép", "how": "Ban hành quyết định hành chính cho phép khai thác gỗ rừng tự nhiên trở lại.", "kw": "mở cửa rừng tự nhiên cho phép khai thác gỗ trở lại quyết định thẩm quyền"},
        "31": {"what": "Định nghĩa suy thoái rừng là sự suy giảm về hệ sinh thái rừng, làm giảm chức năng của rừng.", "why": None, "when": None, "where": "Hệ sinh thái rừng", "who": None, "how": "Thể hiện qua sự suy giảm về cấu trúc hệ sinh thái và làm sụt giảm các chức năng phòng hộ, đặc dụng, sản xuất.", "kw": "suy thoái rừng suy giảm hệ sinh thái giảm chức năng rừng"}
    }

    for cid, txt in dieu2_clauses_raw:
        m = dieu2_5w1h_map.get(cid, {})
        search_prefix = f"[Điều 2. Giải thích từ ngữ] Khoản {cid}: {cid}. " if cid != "Phần dẫn" else "[Điều 2. Giải thích từ ngữ] "
        items.append({
            "document_metadata": DOC_METADATA,
            "chapter": "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG",
            "article": "Điều 2. Giải thích từ ngữ",
            "clause_id": cid,
            "original_text": txt,
            "search_text": f"{search_prefix}{txt}",
            "parent_context": dieu2_parent_context,
            "explanation_5w1h": {
                "what": m.get("what"),
                "why": m.get("why"),
                "when": m.get("when"),
                "where": m.get("where"),
                "who": m.get("who"),
                "how": m.get("how")
            },
            "explanation_metadata": {
                "explanation_source": "generated",
                "explanation_status": "draft",
                "explanation_version": "1.0"
            },
            "embedding_text": f"Điều 2 Khoản {cid}. Định nghĩa: {txt} Từ khóa tra cứu: {m.get('kw', '')}"
        })

    # Helper function to append items
    def add_article_clauses(chapter, article, clauses_list, parent_ctx):
        for cid, txt, what, why, when, where, who, how, kw in clauses_list:
            search_prefix = f"[{article}] Khoản {cid}: {cid}. " if cid != "Phần dẫn" else f"[{article}] "
            items.append({
                "document_metadata": DOC_METADATA,
                "chapter": chapter,
                "article": article,
                "clause_id": str(cid),
                "original_text": txt,
                "search_text": f"{search_prefix}{txt}",
                "parent_context": parent_ctx,
                "explanation_5w1h": {
                    "what": what, "why": why, "when": when, "where": where, "who": who, "how": how
                },
                "explanation_metadata": {
                    "explanation_source": "generated", "explanation_status": "draft", "explanation_version": "1.0"
                },
                "embedding_text": f"{article} Khoản {cid}. {what or txt} {('Chủ thể: ' + who) if who else ''} {('Phạm vi: ' + where) if where else ''} {('Phương thức: ' + how) if how else ''}".strip()
            })

    # ------------------ ĐIỀU 3 (5 KHOẢN) ------------------
    dieu3_parent = """Điều 3. Nguyên tắc hoạt động lâm nghiệp
1. Rừng được quản lý bền vững về diện tích và chất lượng, bảo đảm hài hòa các mục tiêu phát triển kinh tế - xã hội, quốc phòng, an ninh, bảo tồn đa dạng sinh học, nâng cao tỷ lệ che phủ rừng, giá trị dịch vụ môi trường rừng và ứng phó với biến đổi khí hậu.
2. Xã hội hóa hoạt động lâm nghiệp; bảo đảm hài hòa giữa lợi ích của Nhà nước với lợi ích của chủ rừng, tổ chức, cá nhân hoạt động lâm nghiệp.
3. Bảo đảm tổ chức liên kết theo chuỗi từ bảo vệ rừng, phát triển rừng, sử dụng rừng đến chế biến và thương mại lâm sản để nâng cao giá trị rừng.
4. Bảo đảm công khai, minh bạch, sự tham gia của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư liên quan trong hoạt động lâm nghiệp.
5. Tuân thủ điều ước quốc tế liên quan đến lâm nghiệp mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên; trường hợp điều ước quốc tế mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên có quy định khác với quy định của Luật này hoặc văn bản quy phạm pháp luật Việt Nam chưa có quy định thì thực hiện theo quy định của điều ước quốc tế đó."""

    dieu3_clauses = [
        ("1", "Rừng được quản lý bền vững về diện tích và chất lượng, bảo đảm hài hòa các mục tiêu phát triển kinh tế - xã hội, quốc phòng, an ninh, bảo tồn đa dạng sinh học, nâng cao tỷ lệ che phủ rừng, giá trị dịch vụ môi trường rừng và ứng phó với biến đổi khí hậu.",
         "Nguyên tắc quản lý rừng bền vững về diện tích và chất lượng, bảo đảm hài hòa phát triển kinh tế - xã hội, quốc phòng, an ninh, bảo tồn đa dạng sinh học và ứng phó biến đổi khí hậu.",
         "Bảo đảm hài hòa các mục tiêu phát triển kinh tế - xã hội, quốc phòng, an ninh, bảo tồn đa dạng sinh học, nâng cao tỷ lệ che phủ rừng và ứng phó biến đổi khí hậu.",
         None, "Toàn bộ diện tích rừng cả nước", "Cơ quan quản lý, chủ rừng", "Quản lý bền vững diện tích và chất lượng rừng.", "quản lý bền vững diện tích chất lượng đa dạng sinh học"),
        ("2", "Xã hội hóa hoạt động lâm nghiệp; bảo đảm hài hòa giữa lợi ích của Nhà nước với lợi ích của chủ rừng, tổ chức, cá nhân hoạt động lâm nghiệp.",
         "Nguyên tắc xã hội hóa hoạt động lâm nghiệp và bảo đảm hài hòa lợi ích giữa Nhà nước, chủ rừng, tổ chức, cá nhân.",
         "Bảo đảm hài hòa giữa lợi ích của Nhà nước với lợi ích của chủ rừng, tổ chức, cá nhân hoạt động lâm nghiệp.",
         None, None, "Nhà nước, chủ rừng, tổ chức, cá nhân hoạt động lâm nghiệp", "Huy động nguồn lực xã hội hóa tham gia hoạt động lâm nghiệp.", "xã hội hóa lâm nghiệp hài hòa lợi ích"),
        ("3", "Bảo đảm tổ chức liên kết theo chuỗi từ bảo vệ rừng, phát triển rừng, sử dụng rừng đến chế biến và thương mại lâm sản để nâng cao giá trị rừng.",
         "Nguyên tắc tổ chức liên kết chuỗi giá trị từ bảo vệ, phát triển, sử dụng rừng đến chế biến và thương mại lâm sản.",
         "Nâng cao giá trị rừng và hiệu quả chuỗi cung ứng lâm sản.",
         None, None, "Tổ chức, cá nhân trong chuỗi sản xuất kinh doanh lâm nghiệp", "Liên kết theo chuỗi giá trị khép kín từ trồng rừng đến chế biến thương mại.", "chuỗi giá trị lâm nghiệp liên kết chuỗi chế biến thương mại"),
        ("4", "Bảo đảm công khai, minh bạch, sự tham gia của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư liên quan trong hoạt động lâm nghiệp.",
         "Nguyên tắc công khai, minh bạch và bảo đảm sự tham gia của các bên liên quan trong hoạt động lâm nghiệp.",
         "Bảo đảm tính minh bạch và quyền tham gia của người dân, cộng đồng.",
         None, "Địa bàn triển khai hoạt động lâm nghiệp", "Tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư liên quan", "Công khai, minh bạch thông tin và tạo điều kiện cho người dân tham gia.", "công khai minh bạch cộng đồng dân cư tham gia"),
        ("5", "Tuân thủ điều ước quốc tế liên quan đến lâm nghiệp mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên; trường hợp điều ước quốc tế mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên có quy định khác với quy định của Luật này hoặc văn bản quy phạm pháp luật Việt Nam chưa có quy định thì thực hiện theo quy định của điều ước quốc tế đó.",
         "Nguyên tắc tuân thủ điều ước quốc tế và ưu tiên áp dụng điều ước quốc tế khi có sự khác biệt với luật trong nước.",
         "Thực hiện cam kết quốc tế của Nhà nước Việt Nam.",
         None, None, "Cơ quan nhà nước, tổ chức, cá nhân áp dụng pháp luật", "Tuân thủ điều ước quốc tế; ưu tiên áp dụng quy định của điều ước quốc tế nếu có sự khác biệt.", "điều ước quốc tế ưu tiên áp dụng cam kết quốc tế")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 3. Nguyên tắc hoạt động lâm nghiệp", dieu3_clauses, dieu3_parent)

    # ------------------ ĐIỀU 4 (6 KHOẢN) ------------------
    dieu4_parent = """Điều 4. Chính sách của Nhà nước về lâm nghiệp
1. Nhà nước có chính sách đầu tư và huy động nguồn lực xã hội cho hoạt động lâm nghiệp gắn liền, đồng bộ với chính sách phát triển kinh tế - xã hội, quốc phòng, an ninh.
2. Nhà nước bảo đảm nguồn lực cho hoạt động quản lý, bảo vệ và phát triển rừng đặc dụng, rừng phòng hộ.
3. Nhà nước bảo vệ quyền và lợi ích hợp pháp của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư hoạt động lâm nghiệp.
4. Nhà nước tổ chức, hỗ trợ quản lý, bảo vệ và phát triển rừng sản xuất; giống cây trồng lâm nghiệp, phục hồi rừng, trồng rừng mới; nghiên cứu, ứng dụng khoa học, công nghệ cao, công nghệ tiên tiến, công nghệ mới; đào tạo nguồn nhân lực; thực hiện dịch vụ môi trường rừng; trồng rừng gỗ lớn, chuyển hóa rừng trồng gỗ nhỏ sang rừng trồng gỗ lớn; kết cấu hạ tầng; quản lý rừng bền vững; chế biến và thương mại lâm sản; hợp tác quốc tế về lâm nghiệp.
5. Nhà nước khuyến khích sản xuất lâm, nông, ngư nghiệp kết hợp; sản xuất lâm nghiệp hữu cơ; bảo hiểm rừng sản xuất là rừng trồng.
6. Nhà nước bảo đảm cho đồng bào dân tộc thiểu số, cộng đồng dân cư sinh sống phụ thuộc vào rừng được giao rừng gắn với giao đất để sản xuất lâm, nông, ngư nghiệp kết hợp; được hợp tác, liên kết bảo vệ và phát triển rừng với chủ rừng, chia sẻ lợi ích từ rừng; được thực hành văn hóa, tín ngưỡng gắn với rừng theo quy định của Chính phủ."""

    dieu4_clauses = [
        ("1", "Nhà nước có chính sách đầu tư và huy động nguồn lực xã hội cho hoạt động lâm nghiệp gắn liền, đồng bộ với chính sách phát triển kinh tế - xã hội, quốc phòng, an ninh.",
         "Chính sách đầu tư và huy động nguồn lực xã hội cho lâm nghiệp đồng bộ với phát triển kinh tế - xã hội, quốc phòng, an ninh.", None, None, "Toàn quốc", "Nhà nước", "Đầu tư ngân sách và ban hành cơ chế huy động vốn xã hội.", "chính sách đầu tư huy động nguồn lực quốc phòng an ninh"),
        ("2", "Nhà nước bảo đảm nguồn lực cho hoạt động quản lý, bảo vệ và phát triển rừng đặc dụng, rừng phòng hộ.",
         "Nhà nước bảo đảm ngân sách và nguồn lực cho rừng đặc dụng và rừng phòng hộ.", "Bảo vệ hệ sinh thái xung yếu và bảo tồn thiên nhiên", None, "Rừng đặc dụng, rừng phòng hộ", "Nhà nước", "Bố trí kinh phí ngân sách nhà nước và nguồn lực quản lý.", "bảo đảm nguồn lực rừng đặc dụng rừng phòng hộ ngân sách"),
        ("3", "Nhà nước bảo vệ quyền và lợi ích hợp pháp của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư hoạt động lâm nghiệp.",
         "Nhà nước bảo vệ quyền và lợi ích hợp pháp của các chủ thể hoạt động lâm nghiệp.", None, None, None, "Nhà nước; tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư", "Bảo vệ pháp lý bằng hệ thống pháp luật và cơ quan bảo vệ pháp luật.", "bảo vệ quyền lợi ích hợp pháp chủ rừng"),
        ("4", "Nhà nước tổ chức, hỗ trợ quản lý, bảo vệ và phát triển rừng sản xuất; giống cây trồng lâm nghiệp, phục hồi rừng, trồng rừng mới; nghiên cứu, ứng dụng khoa học, công nghệ cao, công nghệ tiên tiến, công nghệ mới; đào tạo nguồn nhân lực; thực hiện dịch vụ môi trường rừng; trồng rừng gỗ lớn, chuyển hóa rừng trồng gỗ nhỏ sang rừng trồng gỗ lớn; kết cấu hạ tầng; quản lý rừng bền vững; chế biến và thương mại lâm sản; hợp tác quốc tế về lâm nghiệp.",
         "Nhà nước tổ chức, hỗ trợ phát triển rừng sản xuất, giống cây trồng, KHCN, đào tạo, trồng rừng gỗ lớn, hạ tầng, chế biến và thương mại lâm sản.", None, None, "Rừng sản xuất và cơ sở chế biến, hạ tầng lâm nghiệp", "Nhà nước, tổ chức, doanh nghiệp, cá nhân", "Hỗ trợ tài chính, kỹ thuật, chuyển giao công nghệ, đào tạo và chính sách ưu đãi.", "hỗ trợ rừng sản xuất giống cây trồng rừng gỗ lớn KHCN"),
        ("5", "Nhà nước khuyến khích sản xuất lâm, nông, ngư nghiệp kết hợp; sản xuất lâm nghiệp hữu cơ; bảo hiểm rừng sản xuất là rừng trồng.",
         "Nhà nước khuyến khích mô hình lâm nông ngư kết hợp, lâm nghiệp hữu cơ và bảo hiểm rừng trồng.", None, None, "Rừng sản xuất, vùng canh tác lâm nghiệp", "Nhà nước, tổ chức, cá nhân, doanh nghiệp bảo hiểm", "Cơ chế khuyến khích, ưu đãi chính sách và phát triển bảo hiểm rừng trồng.", "khuyến khích lâm nông ngư kết hợp lâm nghiệp hữu cơ bảo hiểm rừng trồng"),
        ("6", "Nhà nước bảo đảm cho đồng bào dân tộc thiểu số, cộng đồng dân cư sinh sống phụ thuộc vào rừng được giao rừng gắn với giao đất để sản xuất lâm, nông, ngư nghiệp kết hợp; được hợp tác, liên kết bảo vệ và phát triển rừng với chủ rừng, chia sẻ lợi ích từ rừng; được thực hành văn hóa, tín ngưỡng gắn với rừng theo quy định của Chính phủ.",
         "Nhà nước bảo đảm giao rừng gắn với giao đất, chia sẻ lợi ích và thực hành văn hóa tín ngưỡng cho đồng bào dân tộc thiểu số và cộng đồng sống phụ thuộc vào rừng.", "Bảo đảm sinh kế, không gian sinh tồn và văn hóa tín ngưỡng của cộng đồng sống phụ thuộc vào rừng", None, "Vùng đồng bào dân tộc thiểu số và miền núi có rừng", "Nhà nước, đồng bào dân tộc thiểu số, cộng đồng dân cư, chủ rừng", "Giao rừng gắn với đất, cơ chế liên kết chia sẻ lợi ích theo quy định của Chính phủ.", "đồng bào dân tộc thiểu số giao rừng gắn với giao đất chia sẻ lợi ích tín ngưỡng")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 4. Chính sách của Nhà nước về lâm nghiệp", dieu4_clauses, dieu4_parent)

    # ------------------ ĐIỀU 5 (6 KHOẢN) ------------------
    dieu5_parent = """Điều 5. Phân loại rừng
1. Căn cứ vào mục đích sử dụng chủ yếu, rừng tự nhiên và rừng trồng được phân thành 03 loại như sau: a) Rừng đặc dụng; b) Rừng phòng hộ; c) Rừng sản xuất.
2. Rừng đặc dụng được sử dụng chủ yếu để bảo tồn hệ sinh thái rừng tự nhiên, nguồn gen sinh vật rừng, nghiên cứu khoa học, bảo tồn di tích lịch sử - văn hóa, tín ngưỡng, danh lam thắng cảnh kết hợp du lịch sinh thái; nghỉ dưỡng, giải trí trừ phân khu bảo vệ nghiêm ngặt của rừng đặc dụng; cung ứng dịch vụ môi trường rừng bao gồm: a) Vườn quốc gia; b) Khu dự trữ thiên nhiên; c) Khu bảo tồn loài - sinh cảnh; d) Khu bảo vệ cảnh quan bao gồm rừng bảo tồn di tích lịch sử - văn hóa, danh lam thắng cảnh; rừng tín ngưỡng; rừng bảo vệ môi trường đô thị, khu công nghiệp, khu chế xuất, khu kinh tế, khu công nghệ cao; đ) Khu rừng nghiên cứu, thực nghiệm khoa học; vườn thực vật quốc gia; rừng giống quốc gia.
3. Rừng phòng hộ được sử dụng chủ yếu để bảo vệ nguồn nước, bảo vệ đất, chống xói mòn, sạt lở, lũ quét, lũ ống, chống sa mạc hóa, hạn chế thiên tai, điều hòa khí hậu, góp phần bảo vệ môi trường, quốc phòng, an ninh, kết hợp du lịch sinh thái, nghỉ dưỡng, giải trí; cung ứng dịch vụ môi trường rừng; được phân theo mức độ xung yếu bao gồm: a) Rừng phòng hộ đầu nguồn; rừng bảo vệ nguồn nước của cộng đồng dân cư; rừng phòng hộ biên giới; b) Rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển.
4. Rừng sản xuất được sử dụng chủ yếu để cung cấp lâm sản; sản xuất, kinh doanh lâm, nông, ngư nghiệp kết hợp; du lịch sinh thái, nghỉ dưỡng, giải trí; cung ứng dịch vụ môi trường rừng.
5. Chính phủ quy định chi tiết về tiêu chí xác định rừng, phân loại rừng và Quy chế quản lý rừng.
6. Bộ trưởng Bộ Nông nghiệp và Môi trường quy định chi tiết tiêu chí xác định mức độ xung yếu của rừng phòng hộ."""

    dieu5_clauses = [
        ("1", "Căn cứ vào mục đích sử dụng chủ yếu, rừng tự nhiên và rừng trồng được phân thành 03 loại như sau: a) Rừng đặc dụng; b) Rừng phòng hộ; c) Rừng sản xuất.",
         "Phân loại rừng thành 03 loại: Rừng đặc dụng, Rừng phòng hộ, Rừng sản xuất dựa vào mục đích sử dụng chủ yếu.", "Căn cứ vào mục đích sử dụng chủ yếu", None, "Toàn bộ diện tích rừng", None, "Phân loại theo 03 nhóm mục đích sử dụng.", "phân loại rừng 3 loại rừng đặc dụng rừng phòng hộ rừng sản xuất"),
        ("2", "Rừng đặc dụng được sử dụng chủ yếu để bảo tồn hệ sinh thái rừng tự nhiên, nguồn gen sinh vật rừng, nghiên cứu khoa học, bảo tồn di tích lịch sử - văn hóa, tín ngưỡng, danh lam thắng cảnh kết hợp du lịch sinh thái; nghỉ dưỡng, giải trí trừ phân khu bảo vệ nghiêm ngặt của rừng đặc dụng; cung ứng dịch vụ môi trường rừng bao gồm: a) Vườn quốc gia; b) Khu dự trữ thiên nhiên; c) Khu bảo tồn loài - sinh cảnh; d) Khu bảo vệ cảnh quan bao gồm rừng bảo tồn di tích lịch sử - văn hóa, danh lam thắng cảnh; rừng tín ngưỡng; rừng bảo vệ môi trường đô thị, khu công nghiệp, khu chế xuất, khu kinh tế, khu công nghệ cao; đ) Khu rừng nghiên cứu, thực nghiệm khoa học; vườn thực vật quốc gia; rừng giống quốc gia.",
         "Quy định mục đích sử dụng chủ yếu và các loại hình của rừng đặc dụng (Vườn quốc gia, khu dự trữ thiên nhiên, bảo tồn loài - sinh cảnh, khu bảo vệ cảnh quan, rừng nghiên cứu thực nghiệm).", "Bảo tồn hệ sinh thái, nguồn gen, nghiên cứu khoa học, di tích danh thắng, du lịch sinh thái", None, "Rừng đặc dụng", "Ban quản lý rừng đặc dụng, tổ chức nghiên cứu", "Phân chia thành các khu bảo tồn, vườn quốc gia, khu cảnh quan.", "mục đích rừng đặc dụng vườn quốc gia khu dự trữ thiên nhiên bảo tồn"),
        ("3", "Rừng phòng hộ được sử dụng chủ yếu để bảo vệ nguồn nước, bảo vệ đất, chống xói mòn, sạt lở, lũ quét, lũ ống, chống sa mạc hóa, hạn chế thiên tai, điều hòa khí hậu, góp phần bảo vệ môi trường, quốc phòng, an ninh, kết hợp du lịch sinh thái, nghỉ dưỡng, giải trí; cung ứng dịch vụ môi trường rừng; được phân theo mức độ xung yếu bao gồm: a) Rừng phòng hộ đầu nguồn; rừng bảo vệ nguồn nước của cộng đồng dân cư; rừng phòng hộ biên giới; b) Rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển.",
         "Quy định mục đích bảo vệ nguồn nước, đất, chống thiên tai và các loại hình rừng phòng hộ theo mức độ xung yếu (đầu nguồn, biên giới, chắn gió, chắn sóng lấn biển).", "Bảo vệ nguồn nước, đất, chống thiên tai, điều hòa khí hậu, quốc phòng an ninh", None, "Rừng phòng hộ", "Ban quản lý rừng phòng hộ, lực lượng vũ trang, cộng đồng", "Phân loại theo mức độ xung yếu và vị trí địa lý.", "mục đích rừng phòng hộ phòng hộ đầu nguồn chắn gió chắn cát chắn sóng"),
        ("4", "Rừng sản xuất được sử dụng chủ yếu để cung cấp lâm sản; sản xuất, kinh doanh lâm, nông, ngư nghiệp kết hợp; du lịch sinh thái, nghỉ dưỡng, giải trí; cung ứng dịch vụ môi trường rừng.",
         "Quy định mục đích sử dụng chủ yếu của rừng sản xuất: Cung cấp lâm sản, sản xuất kinh doanh kết hợp, du lịch và cung ứng dịch vụ môi trường rừng.", "Cung cấp lâm sản và phát triển kinh tế lâm nghiệp", None, "Rừng sản xuất", "Chủ rừng sản xuất", "Tổ chức sản xuất kinh doanh lâm sản, kết hợp nông ngư nghiệp và du lịch.", "mục đích rừng sản xuất cung cấp lâm sản kết hợp du lịch dịch vụ môi trường"),
        ("5", "Chính phủ quy định chi tiết về tiêu chí xác định rừng, phân loại rừng và Quy chế quản lý rừng.",
         "Giao Chính phủ quy định chi tiết tiêu chí xác định rừng, phân loại rừng và Quy chế quản lý rừng.", None, None, None, "Chính phủ", "Ban hành Nghị định hướng dẫn thi hành.", "Chính phủ quy định chi tiết tiêu chí xác định rừng quy chế quản lý"),
        ("6", "Bộ trưởng Bộ Nông nghiệp và Môi trường quy định chi tiết tiêu chí xác định mức độ xung yếu của rừng phòng hộ.",
         "Giao Bộ trưởng Bộ Nông nghiệp và Môi trường quy định chi tiết tiêu chí xác định mức độ xung yếu của rừng phòng hộ.", None, None, "Rừng phòng hộ", "Bộ trưởng Bộ Nông nghiệp và Môi trường", "Ban hành Thông tư quy định tiêu chí mức độ xung yếu.", "Bộ trưởng Bộ Nông nghiệp và Môi trường tiêu chí mức độ xung yếu")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 5. Phân loại rừng", dieu5_clauses, dieu5_parent)

    # ------------------ ĐIỀU 6 (2 KHOẢN) ------------------
    dieu6_parent = """Điều 6. Phân định ranh giới rừng
1. Rừng được phân định ranh giới cụ thể trên thực địa, trên bản đồ và lập hồ sơ quản lý rừng. Hệ thống phân định ranh giới rừng thống nhất trên phạm vi cả nước theo tiểu khu, khoảnh, lô rừng.
2. Bộ trưởng Bộ Nông nghiệp và Môi trường quy định chi tiết Điều này."""

    dieu6_clauses = [
        ("1", "Rừng được phân định ranh giới cụ thể trên thực địa, trên bản đồ và lập hồ sơ quản lý rừng. Hệ thống phân định ranh giới rừng thống nhất trên phạm vi cả nước theo tiểu khu, khoảnh, lô rừng.",
         "Quy định yêu cầu phân định ranh giới rừng trên thực địa, bản đồ, lập hồ sơ quản lý rừng thống nhất theo tiểu khu, khoảnh, lô.", "Thống nhất quản lý rừng trên toàn quốc", None, "Toàn bộ diện tích rừng trên cả nước", "Cơ quan kiểm lâm, cơ quan quản lý nhà nước về lâm nghiệp, chủ rừng", "Phân định trên thực địa, thể hiện trên bản đồ và phân chia theo tiểu khu, khoảnh, lô.", "phân định ranh giới rừng thực địa bản đồ tiểu khu khoảnh lô"),
        ("2", "Bộ trưởng Bộ Nông nghiệp và Môi trường quy định chi tiết Điều này.",
         "Giao Bộ trưởng Bộ Nông nghiệp và Môi trường quy định chi tiết việc phân định ranh giới rừng.", None, None, None, "Bộ trưởng Bộ Nông nghiệp và Môi trường", "Ban hành Thông tư hướng dẫn kỹ thuật phân định ranh giới rừng.", "Bộ trưởng Bộ Nông nghiệp và Môi trường quy định phân định ranh giới")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 6. Phân định ranh giới rừng", dieu6_clauses, dieu6_parent)

    # ------------------ ĐIỀU 7 (2 KHOẢN) ------------------
    dieu7_parent = """Điều 7. Sở hữu rừng
1. Nhà nước là đại diện chủ sở hữu đối với rừng thuộc sở hữu toàn dân bao gồm: a) Rừng tự nhiên; b) Rừng trồng do Nhà nước đầu tư toàn bộ; c) Rừng trồng do Nhà nước thu hồi, được tặng cho hoặc trường hợp chuyển quyền sở hữu rừng trồng khác theo quy định của pháp luật.
2. Tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư sở hữu rừng sản xuất là rừng trồng bao gồm: a) Rừng do tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư đầu tư; b) Rừng được nhận chuyển nhượng, tặng cho, thừa kế rừng từ chủ rừng khác theo quy định của pháp luật."""

    dieu7_clauses = [
        ("1", "Nhà nước là đại diện chủ sở hữu đối với rừng thuộc sở hữu toàn dân bao gồm: a) Rừng tự nhiên; b) Rừng trồng do Nhà nước đầu tư toàn bộ; c) Rừng trồng do Nhà nước thu hồi, được tặng cho hoặc trường hợp chuyển quyền sở hữu rừng trồng khác theo quy định của pháp luật.",
         "Quy định Nhà nước là đại diện chủ sở hữu đối với rừng sở hữu toàn dân (gồm rừng tự nhiên, rừng trồng do Nhà nước đầu tư hoặc thu hồi/tặng cho).", "Bảo đảm quyền sở hữu toàn dân về tài nguyên rừng", None, "Rừng tự nhiên, rừng trồng do Nhà nước đầu tư hoặc thu hồi", "Nhà nước (đại diện chủ sở hữu)", "Quản lý đại diện chủ sở hữu theo quy định của pháp luật.", "sở hữu rừng toàn dân Nhà nước đại diện chủ sở hữu rừng tự nhiên"),
        ("2", "Tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư sở hữu rừng sản xuất là rừng trồng bao gồm: a) Rừng do tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư đầu tư; b) Rừng được nhận chuyển nhượng, tặng cho, thừa kế rừng từ chủ rừng khác theo quy định của pháp luật.",
         "Quy định quyền sở hữu rừng sản xuất là rừng trồng của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư (do tự đầu tư hoặc nhận chuyển nhượng, tặng cho, thừa kế).", "Bảo vệ quyền sở hữu tài sản của chủ đầu tư rừng trồng", None, "Rừng sản xuất là rừng trồng", "Tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư", "Tự đầu tư hoặc nhận chuyển nhượng, tặng cho, thừa kế theo pháp luật.", "sở hữu rừng sản xuất rừng trồng tổ chức cá nhân đầu tư thừa kế")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 7. Sở hữu rừng", dieu7_clauses, dieu7_parent)

    # ------------------ ĐIỀU 8 (7 KHOẢN) ------------------
    dieu8_parent = """Điều 8. Chủ rừng
1. Ban quản lý rừng đặc dụng, ban quản lý rừng phòng hộ.
2. Tổ chức kinh tế bao gồm doanh nghiệp, hợp tác xã, liên hiệp hợp tác xã và tổ chức kinh tế khác được thành lập và hoạt động theo quy định của pháp luật, trừ trường hợp quy định tại khoản 7 Điều này.
3. Đơn vị thuộc lực lượng vũ trang nhân dân được giao rừng (sau đây gọi là đơn vị vũ trang).
4. Tổ chức khoa học và công nghệ, đào tạo, giáo dục nghề nghiệp về lâm nghiệp.
5. Hộ gia đình, cá nhân trong nước.
6. Cộng đồng dân cư.
7. Doanh nghiệp có vốn đầu tư nước ngoài được Nhà nước cho thuê đất để trồng rừng sản xuất."""

    dieu8_clauses = [
        ("1", "Ban quản lý rừng đặc dụng, ban quản lý rừng phòng hộ.", "Xác định Ban quản lý rừng đặc dụng, ban quản lý rừng phòng hộ là chủ rừng.", None, None, "Rừng đặc dụng, rừng phòng hộ", "Ban quản lý rừng đặc dụng, ban quản lý rừng phòng hộ", "Được Nhà nước thành lập và giao quản lý rừng.", "chủ rừng ban quản lý rừng đặc dụng phòng hộ"),
        ("2", "Tổ chức kinh tế bao gồm doanh nghiệp, hợp tác xã, liên hiệp hợp tác xã và tổ chức kinh tế khác được thành lập và hoạt động theo quy định của pháp luật, trừ trường hợp quy định tại khoản 7 Điều này.", "Xác định các tổ chức kinh tế trong nước (doanh nghiệp, hợp tác xã) là chủ rừng.", None, None, "Diện tích rừng được giao hoặc thuê", "Tổ chức kinh tế (doanh nghiệp, hợp tác xã, liên hiệp HTX)", "Thành lập và hoạt động theo pháp luật, được giao hoặc thuê rừng.", "chủ rừng tổ chức kinh tế doanh nghiệp hợp tác xã"),
        ("3", "Đơn vị thuộc lực lượng vũ trang nhân dân được giao rừng (sau đây gọi là đơn vị vũ trang).", "Xác định đơn vị lực lượng vũ trang nhân dân được giao rừng là chủ rừng.", None, None, "Diện tích rừng được giao", "Đơn vị vũ trang", "Được Nhà nước giao rừng để quản lý, bảo vệ kết hợp nhiệm vụ quốc phòng an ninh.", "chủ rừng đơn vị lực lượng vũ trang đơn vị vũ trang"),
        ("4", "Tổ chức khoa học và công nghệ, đào tạo, giáo dục nghề nghiệp về lâm nghiệp.", "Xác định các tổ chức KHCN, cơ sở đào tạo lâm nghiệp là chủ rừng.", None, None, "Diện tích rừng nghiên cứu, thực nghiệm, đào tạo", "Tổ chức khoa học công nghệ, cơ sở đào tạo giáo dục nghề nghiệp lâm nghiệp", "Được giao rừng để nghiên cứu, đào tạo thực nghiệm.", "chủ rừng tổ chức nghiên cứu khoa học đào tạo lâm nghiệp"),
        ("5", "Hộ gia đình, cá nhân trong nước.", "Xác định hộ gia đình, cá nhân trong nước là chủ rừng.", None, None, "Diện tích rừng được giao, cho thuê hoặc tự trồng", "Hộ gia đình, cá nhân trong nước", "Được Nhà nước giao rừng, cho thuê rừng hoặc công nhận quyền sở hữu rừng trồng.", "chủ rừng hộ gia đình cá nhân trong nước"),
        ("6", "Cộng đồng dân cư.", "Xác định cộng đồng dân cư là chủ rừng.", None, None, "Rừng tín ngưỡng, rừng phòng hộ, rừng sản xuất được giao", "Cộng đồng dân cư", "Được Nhà nước giao rừng theo truyền thống, phong tục tập quán.", "chủ rừng cộng đồng dân cư thôn bản"),
        ("7", "Doanh nghiệp có vốn đầu tư nước ngoài được Nhà nước cho thuê đất để trồng rừng sản xuất.", "Xác định doanh nghiệp có vốn đầu tư nước ngoài được thuê đất trồng rừng sản xuất là chủ rừng.", None, None, "Đất được thuê để trồng rừng sản xuất", "Doanh nghiệp có vốn đầu tư nước ngoài (FDI)", "Được Nhà nước cho thuê đất để trồng rừng sản xuất.", "chủ rừng doanh nghiệp vốn đầu tư nước ngoài FDI trồng rừng sản xuất")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 8. Chủ rừng", dieu8_clauses, dieu8_parent)

    # ------------------ ĐIỀU 9 (9 KHOẢN) ------------------
    dieu9_parent = """Điều 9. Các hành vi bị nghiêm cấm trong hoạt động lâm nghiệp
1. Chặt, phá, khai thác, lấn, chiếm rừng trái quy định của pháp luật.
2. Đưa chất thải, hóa chất độc, chất nổ, chất cháy, chất dễ cháy, công cụ, phương tiện vào rừng trái quy định của pháp luật; chăn, dắt, thả gia súc, vật nuôi vào phân khu bảo vệ nghiêm ngặt của rừng đặc dụng, rừng mới trồng.
3. Săn, bắt, nuôi, nhốt, giết, tàng trữ, vận chuyển, buôn bán động vật rừng, thu thập mẫu vật các loài thực vật rừng, động vật rừng trái quy định của pháp luật.
4. Hủy hoại tài nguyên rừng, hệ sinh thái rừng, công trình bảo vệ và phát triển rừng.
5. Vi phạm quy định về phòng cháy và chữa cháy rừng; phòng, trừ sinh vật gây hại rừng; quản lý các loài ngoại lai xâm hại; dịch vụ môi trường rừng.
6. Tàng trữ, mua bán, vận chuyển, chế biến, quảng cáo, trưng bày, xuất khẩu, nhập khẩu, tạm nhập, tái xuất, tạm xuất, tái nhập, quá cảnh lâm sản trái quy định của pháp luật Việt Nam và điều ước quốc tế mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên.
7. Khai thác tài nguyên thiên nhiên, tài nguyên khoáng sản, môi trường rừng trái quy định của pháp luật; xây dựng, đào, bới, đắp đập, ngăn dòng chảy tự nhiên và các hoạt động khác trái quy định của pháp luật làm thay đổi cấu trúc cảnh quan tự nhiên của hệ sinh thái rừng.
8. Giao rừng, cho thuê rừng, thu hồi rừng, chuyển loại rừng, chuyển mục đích sử dụng rừng trái quy định của pháp luật; cho phép khai thác, vận chuyển lâm sản trái quy định của pháp luật; chuyển đổi diện tích rừng, chuyển nhượng, thừa kế, tặng cho, thế chấp, góp vốn bằng giá trị quyền sử dụng rừng, quyền sở hữu rừng sản xuất là rừng trồng trái quy định của pháp luật; phân biệt đối xử về tôn giáo, tín ngưỡng và giới trong giao rừng, cho thuê rừng.
9. Sử dụng nguyên liệu trong chế biến lâm sản trái quy định của pháp luật."""

    dieu9_clauses = [
        ("1", "Chặt, phá, khai thác, lấn, chiếm rừng trái quy định của pháp luật.", "Nghiêm cấm hành vi chặt, phá, khai thác, lấn, chiếm rừng trái pháp luật.", "Bảo vệ diện tích và tính toàn vẹn của rừng", None, "Toàn bộ diện tích rừng", "Mọi tổ chức, cá nhân", "Cấm thực hiện dưới mọi hình thức trái quy định.", "hành vi bị nghiêm cấm chặt phá khai thác lấn chiếm rừng trái phép"),
        ("2", "Đưa chất thải, hóa chất độc, chất nổ, chất cháy, chất dễ cháy, công cụ, phương tiện vào rừng trái quy định của pháp luật; chăn, dắt, thả gia súc, vật nuôi vào phân khu bảo vệ nghiêm ngặt của rừng đặc dụng, rừng mới trồng.", "Nghiêm cấm đưa chất độc, chất nổ, chất cháy vào rừng và chăn thả gia súc vào phân khu nghiêm ngặt, rừng mới trồng.", "Phòng chống ô nhiễm, cháy rừng và bảo vệ cây non, bảo tồn nghiêm ngặt", None, "Rừng, phân khu bảo vệ nghiêm ngặt rừng đặc dụng, rừng mới trồng", "Mọi tổ chức, cá nhân", "Cấm mang chất độc cháy nổ vào rừng; cấm chăn thả gia súc vật nuôi sai quy định.", "cấm chất thải hóa chất độc chất cháy nổ chăn thả gia súc rừng đặc dụng rừng mới trồng"),
        ("3", "Săn, bắt, nuôi, nhốt, giết, tàng trữ, vận chuyển, buôn bán động vật rừng, thu thập mẫu vật các loài thực vật rừng, động vật rừng trái quy định của pháp luật.", "Nghiêm cấm săn bắt, nuôi nhốt, giết, tàng trữ, vận chuyển, buôn bán động vật rừng và thu thập mẫu vật trái phép.", "Bảo tồn đa dạng sinh học và động vật rừng", None, "Môi trường tự nhiên và mọi địa bàn", "Mọi tổ chức, cá nhân", "Cấm thực hiện mọi hành vi săn bắt buôn bán mẫu vật trái phép.", "cấm săn bắt nuôi nhốt giết vận chuyển buôn bán động vật rừng mẫu vật"),
        ("4", "Hủy hoại tài nguyên rừng, hệ sinh thái rừng, công trình bảo vệ và phát triển rừng.", "Nghiêm cấm hành vi hủy hoại tài nguyên rừng, hệ sinh thái và công trình lâm nghiệp.", "Bảo toàn tài nguyên thiên nhiên và cơ sở hạ tầng lâm nghiệp", None, "Khu vực rừng và các công trình lâm nghiệp", "Mọi tổ chức, cá nhân", "Cấm mọi hành vi cố ý phá hoại, hủy hoại công trình và hệ sinh thái.", "cấm hủy hoại tài nguyên rừng hệ sinh thái công trình bảo vệ phát triển rừng"),
        ("5", "Vi phạm quy định về phòng cháy và chữa cháy rừng; phòng, trừ sinh vật gây hại rừng; quản lý các loài ngoại lai xâm hại; dịch vụ môi trường rừng.", "Nghiêm cấm vi phạm quy định PCCC rừng, phòng trừ sinh vật hại rừng, quản lý sinh vật ngoại lai và dịch vụ môi trường rừng.", "Bảo đảm an toàn PCCC rừng và an toàn sinh học", None, "Các khu vực rừng", "Mọi tổ chức, cá nhân", "Cấm vi phạm các quy chuẩn, quy định kỹ thuật về an toàn lâm nghiệp.", "cấm vi phạm phòng cháy chữa cháy PCCC sinh vật gây hại loài ngoại lai xâm hại"),
        ("6", "Tàng trữ, mua bán, vận chuyển, chế biến, quảng cáo, trưng bày, xuất khẩu, nhập khẩu, tạm nhập, tái xuất, tạm xuất, tái nhập, quá cảnh lâm sản trái quy định của pháp luật Việt Nam và điều ước quốc tế mà nước Cộng hòa xã hội chủ nghĩa Việt Nam là thành viên.", "Nghiêm cấm tàng trữ, thương mại, chế biến, quảng cáo, xuất nhập khẩu lâm sản trái pháp luật và điều ước quốc tế.", "Ngăn chặn gian lận thương mại và buôn lậu lâm sản trái phép", None, "Toàn quốc và cửa khẩu xuất nhập khẩu", "Mọi tổ chức, cá nhân", "Cấm lưu thông thương mại lâm sản không có nguồn gốc hợp pháp.", "cấm tàng trữ mua bán vận chuyển chế biến xuất nhập khẩu lâm sản trái phép"),
        ("7", "Khai thác tài nguyên thiên nhiên, tài nguyên khoáng sản, môi trường rừng trái quy định của pháp luật; xây dựng, đào, bới, đắp đập, ngăn dòng chảy tự nhiên và các hoạt động khác trái quy định của pháp luật làm thay đổi cấu trúc cảnh quan tự nhiên của hệ sinh thái rừng.", "Nghiêm cấm khai thác khoáng sản, xây dựng, đào bới, đắp đập ngăn dòng chảy làm biến đổi cấu trúc cảnh quan tự nhiên của rừng.", "Bảo tồn nguyên vẹn cấu trúc cảnh quan sinh thái rừng", None, "Khu vực rừng", "Mọi tổ chức, cá nhân", "Cấm mọi hoạt động đào xới, xây dựng, ngăn dòng trái thẩm quyền.", "cấm khai thác khoáng sản đào bới đắp đập ngăn dòng thay đổi cảnh quan rừng"),
        ("8", "Giao rừng, cho thuê rừng, thu hồi rừng, chuyển loại rừng, chuyển mục đích sử dụng rừng trái quy định của pháp luật; cho phép khai thác, vận chuyển lâm sản trái quy định của pháp luật; chuyển đổi diện tích rừng, chuyển nhượng, thừa kế, tặng cho, thế chấp, góp vốn bằng giá trị quyền sử dụng rừng, quyền sở hữu rừng sản xuất là rừng trồng trái quy định của pháp luật; phân biệt đối xử về tôn giáo, tín ngưỡng và giới trong giao rừng, cho thuê rừng.", "Nghiêm cấm giao, thuê, thu hồi, chuyển loại, chuyển mục đích rừng trái phép; thực hiện giao dịch quyền sử dụng rừng sai luật; phân biệt đối xử tôn giáo, giới.", "Ngăn ngừa tham nhũng, sai phạm quản lý đất rừng và bảo đảm công bằng xã hội", None, "Toàn quốc", "Người có thẩm quyền, cán bộ công chức, chủ rừng, tổ chức cá nhân", "Cấm ban hành quyết định hành chính trái luật hoặc giao dịch phi pháp.", "cấm giao rừng cho thuê thu hồi trái phép chuyển mục đích phân biệt đối xử"),
        ("9", "Sử dụng nguyên liệu trong chế biến lâm sản trái quy định của pháp luật.", "Nghiêm cấm việc sử dụng nguồn gỗ, lâm sản bất hợp pháp làm nguyên liệu chế biến.", "Bảo đảm nguồn gốc gỗ hợp pháp trong chuỗi chế biến lâm sản", None, "Các cơ sở chế biến lâm sản", "Tổ chức, cá nhân, cơ sở chế biến lâm sản", "Cấm nhập và đưa vào dây chuyền sản xuất nguyên liệu không rõ nguồn gốc hợp pháp.", "cấm nguyên liệu chế biến lâm sản trái phép gỗ lậu")
    ]
    add_article_clauses("CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG", "Điều 9. Các hành vi bị nghiêm cấm trong hoạt động lâm nghiệp", dieu9_clauses, dieu9_parent)

    # ------------------ ĐIỀU 9a (1 BẢN GHI PHẦN DẪN) ------------------
    items.append({
        "document_metadata": DOC_METADATA,
        "chapter": "CHƯƠNG I. NHỮNG QUY ĐỊNH CHUNG",
        "article": "Điều 9a. Quy hoạch lâm nghiệp",
        "clause_id": "Phần dẫn",
        "original_text": "Nội dung, thẩm quyền, trình tự lập, thẩm định, phê duyệt, công bố và điều chỉnh quy hoạch lâm nghiệp thực hiện theo quy định của pháp luật về quy hoạch.",
        "search_text": "[Điều 9a. Quy hoạch lâm nghiệp] Nội dung, thẩm quyền, trình tự lập, thẩm định, phê duyệt, công bố và điều chỉnh quy hoạch lâm nghiệp thực hiện theo quy định của pháp luật về quy hoạch.",
        "parent_context": "Điều 9a. Quy hoạch lâm nghiệp\nNội dung, thẩm quyền, trình tự lập, thẩm định, phê duyệt, công bố và điều chỉnh quy hoạch lâm nghiệp thực hiện theo quy định của pháp luật về quy hoạch.",
        "explanation_5w1h": {
            "what": "Quy định việc lập, thẩm định, phê duyệt, công bố và điều chỉnh quy hoạch lâm nghiệp phải tuân thủ pháp luật về quy hoạch.",
            "why": "Thống nhất hệ thống quy hoạch quốc gia theo Luật Quy hoạch",
            "when": None,
            "where": "Toàn quốc",
            "who": "Cơ quan lập, thẩm định, phê duyệt quy hoạch lâm nghiệp",
            "how": "Thực hiện theo nội dung, thẩm quyền, trình tự của pháp luật về quy hoạch."
        },
        "explanation_metadata": {
            "explanation_source": "generated", "explanation_status": "draft", "explanation_version": "1.0"
        },
        "embedding_text": "Điều 9a. Quy hoạch lâm nghiệp. Nội dung, thẩm quyền, trình tự lập, thẩm định, phê duyệt, công bố và điều chỉnh quy hoạch lâm nghiệp thực hiện theo quy định của pháp luật về quy hoạch."
    })

    # ------------------ CHƯƠNG II (ĐIỀU 10, 11, 12, 13 - ĐÃ BÃI BỎ) ------------------
    items.append({
        "document_metadata": DOC_METADATA,
        "chapter": "CHƯƠNG II. QUY HOẠCH LÂM NGHIỆP (ĐÃ BÃI BỎ)",
        "article": "Điều 10, 11, 12, 13 (Chương II)",
        "clause_id": "Ghi chú bãi bỏ",
        "original_text": "Toàn bộ Chương II bao gồm các Điều 10, 11, 12 và 13 quy định về Quy hoạch lâm nghiệp đã được bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15 sửa đổi, bổ sung một số điều của 15 luật trong lĩnh vực nông nghiệp và môi trường, có hiệu lực kể từ ngày 01 tháng 01 năm 2026.",
        "search_text": "[Chương II. Điều 10, 11, 12, 13] Đã bãi bỏ theo khoản 19 Điều 8 Luật số 146/2025/QH15 kể từ ngày 01/01/2026.",
        "parent_context": "Chương II bao gồm các điều 10, 11, 12 và 13 được bãi bỏ theo quy định tại khoản 19 Điều 8 của Luật số 146/2025/QH15 sửa đổi, bổ sung một số điều của 15 luật trong lĩnh vực nông nghiệp và môi trường, có hiệu lực kể từ ngày 01 tháng 01 năm 2026.",
        "explanation_5w1h": {
            "what": "Bãi bỏ toàn bộ Chương II gồm các Điều 10, 11, 12, 13 của Luật Lâm nghiệp 2017.",
            "why": "Để thống nhất thực hiện theo quy định của pháp luật về quy hoạch (đã được dẫn chiếu tại Điều 9a bổ sung mới).",
            "when": "Có hiệu lực kể từ ngày 01 tháng 01 năm 2026.",
            "where": "Toàn quốc",
            "who": "Quốc hội ban hành",
            "how": "Căn cứ khoản 19 Điều 8 Luật số 146/2025/QH15."
        },
        "explanation_metadata": {
            "explanation_source": "generated", "explanation_status": "draft", "explanation_version": "1.0"
        },
        "embedding_text": "Chương II Điều 10 11 12 13 Quy hoạch lâm nghiệp đã bị bãi bỏ bởi Luật số 146/2025/QH15 từ ngày 01/01/2026, chuyển tiếp thực hiện theo Luật Quy hoạch và Điều 9a."
    })

    # ------------------ ĐIỀU 14 (8 KHOẢN ĐỘC LẬP - ĐÃ LÀM SẠCH) ------------------
    dieu14_parent = """Điều 14. Nguyên tắc giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng
1. Phù hợp với quy hoạch lâm nghiệp hoặc quy hoạch tỉnh hoặc quy hoạch sử dụng đất theo quy định của pháp luật về đất đai. Chỉ giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác đối với diện tích rừng đủ tiêu chí thành rừng.
2. Không chuyển mục đích sử dụng rừng tự nhiên sang mục đích khác, trừ các dự án sau đây: dự án quan trọng quốc gia; dự án phục vụ quốc phòng, an ninh; dự án cấp thiết khác theo tiêu chí do Chính phủ quy định.
3. Không giao, cho thuê diện tích rừng đang có tranh chấp.
4. Chủ rừng không được cho tổ chức, hộ gia đình, cá nhân khác thuê diện tích rừng tự nhiên, rừng trồng do Nhà nước đầu tư.
5. Thống nhất, đồng bộ với giao đất, cho thuê đất, chuyển mục đích sử dụng đất, thu hồi đất. Trường hợp không phải thực hiện trình tự, thủ tục chuyển mục đích sử dụng đất theo quy định của pháp luật về đất đai đối với đất có rừng sản xuất là rừng trồng thì không phải thực hiện trình tự, thủ tục chuyển mục đích sử dụng rừng sang mục đích khác nhưng phải trồng rừng thay thế.
6. Thời hạn, hạn mức giao rừng, cho thuê rừng phù hợp với thời hạn, hạn mức giao đất, cho thuê đất.
7. Bảo đảm công khai, minh bạch, có sự tham gia của người dân địa phương; không phân biệt đối xử về tôn giáo, tín ngưỡng và giới trong giao rừng, cho thuê rừng.
8. Tôn trọng không gian sinh tồn, phong tục, tập quán của cộng đồng dân cư; ưu tiên giao rừng cho đồng bào dân tộc thiểu số, hộ gia đình, cá nhân, cộng đồng dân cư có phong tục, tập quán, văn hóa, tín ngưỡng, truyền thống gắn bó với rừng, có hương ước, quy ước phù hợp với quy định của pháp luật."""

    dieu14_clauses = [
        ("1", "Phù hợp với quy hoạch lâm nghiệp hoặc quy hoạch tỉnh hoặc quy hoạch sử dụng đất theo quy định của pháp luật về đất đai. Chỉ giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác đối với diện tích rừng đủ tiêu chí thành rừng.",
         "Nguyên tắc giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng phải phù hợp quy hoạch và diện tích rừng phải đủ tiêu chí thành rừng.", "Bảo đảm quy hoạch thống nhất và quản lý đúng tiêu chí rừng", None, "Diện tích rừng dự kiến giao, thuê, chuyển mục đích", "Cơ quan có thẩm quyền giao rừng, cho thuê rừng", "Đối chiếu quy hoạch lâm nghiệp, quy hoạch tỉnh hoặc quy hoạch sử dụng đất và kiểm tra tiêu chí thành rừng.", "nguyên tắc giao rừng cho thuê chuyển mục đích phù hợp quy hoạch tiêu chí thành rừng"),
        ("2", "Không chuyển mục đích sử dụng rừng tự nhiên sang mục đích khác, trừ các dự án sau đây: dự án quan trọng quốc gia; dự án phục vụ quốc phòng, an ninh; dự án cấp thiết khác theo tiêu chí do Chính phủ quy định.",
         "Nguyên tắc cấm chuyển mục đích sử dụng rừng tự nhiên sang mục đích khác, trừ 03 trường hợp: Dự án quan trọng quốc gia, dự án quốc phòng an ninh và dự án cấp thiết do Chính phủ quy định.", "Bảo tồn nghiêm ngặt rừng tự nhiên quốc gia", None, "Rừng tự nhiên", "Cơ quan quyết định chủ trương đầu tư và chủ trương chuyển mục đích", "Chỉ xem xét chấp thuận đối với dự án quan trọng quốc gia, dự án quốc phòng an ninh, dự án cấp thiết theo tiêu chí Chính phủ.", "cấm chuyển mục đích rừng tự nhiên ngoại lệ dự án quan trọng quốc gia quốc phòng an ninh cấp thiết"),
        ("3", "Không giao, cho thuê diện tích rừng đang có tranh chấp.",
         "Nghiêm cấm việc giao rừng, cho thuê diện tích rừng đang có tranh chấp.", "Tránh phát sinh khiếu kiện và bảo đảm quyền lợi hợp pháp", None, "Diện tích rừng đang có tranh chấp", "Cơ quan giao rừng, cho thuê rừng", "Xác minh tình trạng tranh chấp trước khi ban hành quyết định giao, cho thuê.", "không giao cho thuê rừng tranh chấp"),
        ("4", "Chủ rừng không được cho tổ chức, hộ gia đình, cá nhân khác thuê diện tích rừng tự nhiên, rừng trồng do Nhà nước đầu tư.",
         "Cấm chủ rừng cho tổ chức, hộ gia đình, cá nhân khác thuê lại diện tích rừng tự nhiên và rừng trồng do Nhà nước đầu tư.", "Bảo toàn tài sản công và quyền quản lý của Nhà nước", None, "Rừng tự nhiên, rừng trồng do Nhà nước đầu tư", "Chủ rừng được Nhà nước giao rừng", "Nghiêm cấm cho thuê lại dưới mọi hình thức hợp đồng.", "chủ rừng không được cho thuê lại rừng tự nhiên rừng trồng vốn nhà nước"),
        ("5", "Thống nhất, đồng bộ với giao đất, cho thuê đất, chuyển mục đích sử dụng đất, thu hồi đất. Trường hợp không phải thực hiện trình tự, thủ tục chuyển mục đích sử dụng đất theo quy định của pháp luật về đất đai đối với đất có rừng sản xuất là rừng trồng thì không phải thực hiện trình tự, thủ tục chuyển mục đích sử dụng rừng sang mục đích khác nhưng phải trồng rừng thay thế.",
         "Nguyên tắc đồng bộ giữa giao/thuê/thu hồi rừng với đất đai; miễn thủ tục chuyển mục đích rừng sản xuất là rừng trồng nếu pháp luật đất đai không yêu cầu thủ tục chuyển mục đích đất nhưng bắt buộc nộp tiền trồng rừng thay thế.", "Bảo đảm đồng bộ giữa Luật Đất đai và Luật Lâm nghiệp, cải cách thủ tục hành chính", None, "Đất lâm nghiệp và rừng sản xuất là rừng trồng", "Cơ quan quản lý đất đai và lâm nghiệp, chủ đầu tư dự án", "Thực hiện đồng bộ thủ tục đất đai và lâm nghiệp; nộp tiền trồng rừng thay thế.", "đồng bộ giao đất giao rừng chuyển mục đích đất trồng rừng thay thế"),
        ("6", "Thời hạn, hạn mức giao rừng, cho thuê rừng phù hợp với thời hạn, hạn mức giao đất, cho thuê đất.",
         "Thời hạn và hạn mức giao, cho thuê rừng phải thống nhất phù hợp với thời hạn, hạn mức giao, cho thuê đất.", "Bảo đảm tính đồng bộ với Luật Đất đai", "Theo thời hạn giao đất, cho thuê đất", None, "Cơ quan giao rừng, cho thuê rừng và chủ rừng", "Căn cứ vào quyết định giao đất, cho thuê đất để xác định thời hạn và hạn mức rừng.", "thời hạn hạn mức giao rừng thuê rừng phù hợp đất đai"),
        ("7", "Bảo đảm công khai, minh bạch, có sự tham gia của người dân địa phương; không phân biệt đối xử về tôn giáo, tín ngưỡng và giới trong giao rừng, cho thuê rừng.",
         "Nguyên tắc công khai minh bạch, có sự tham gia của người dân địa phương và không phân biệt đối xử tôn giáo, tín ngưỡng, giới.", "Bảo đảm công bằng xã hội và bình đẳng giới", None, "Địa bàn cấp xã nơi có rừng giao, cho thuê", "Cơ quan có thẩm quyền, người dân địa phương", "Công khai phương án, lấy ý kiến cộng đồng và bảo đảm quyền bình đẳng.", "công khai minh bạch không phân biệt đối xử tôn giáo tín ngưỡng giới"),
        ("8", "Tôn trọng không gian sinh tồn, phong tục, tập quán của cộng đồng dân cư; ưu tiên giao rừng cho đồng bào dân tộc thiểu số, hộ gia đình, cá nhân, cộng đồng dân cư có phong tục, tập quán, văn hóa, tín ngưỡng, truyền thống gắn bó với rừng, có hương ước, quy ước phù hợp với quy định của pháp luật.",
         "Tôn trọng không gian sinh tồn, văn hóa tín ngưỡng và ưu tiên giao rừng cho đồng bào dân tộc thiểu số, cộng đồng có truyền thống gắn bó với rừng.", "Bảo tồn văn hóa, ổn định đời sống đồng bào dân tộc thiểu số và bảo vệ rừng dựa vào cộng đồng", None, "Vùng đồng bào dân tộc thiểu số, khu vực rừng gắn với cộng đồng", "Nhà nước, đồng bào dân tộc thiểu số, cộng đồng dân cư", "Ưu tiên xét duyệt giao rừng gắn với hương ước, quy ước cộng đồng hợp pháp.", "ưu tiên giao rừng đồng bào dân tộc thiểu số không gian sinh tồn hương ước quy ước")
    ]
    add_article_clauses("CHƯƠNG III. QUẢN LÝ RỪNG", "Điều 14. Nguyên tắc giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác, thu hồi rừng", dieu14_clauses, dieu14_parent)

    # ------------------ ĐIỀU 15 (4 KHOẢN ĐỘC LẬP - ĐÃ LÀM SẠCH) ------------------
    dieu15_parent = """Điều 15. Căn cứ giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác
1. Kế hoạch giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác của Ủy ban nhân dân cấp xã được Ủy ban nhân dân cấp tỉnh phê duyệt hoặc kế hoạch sử dụng đất hằng năm cấp xã được cơ quan có thẩm quyền phê duyệt.
2. Diện tích rừng, đất quy hoạch để trồng rừng.
3. Nhu cầu sử dụng rừng thể hiện trong dự án đầu tư đối với tổ chức; đề nghị giao rừng, thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác đối với hộ gia đình, cá nhân, cộng đồng dân cư.
4. Năng lực quản lý rừng bền vững của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư."""

    dieu15_clauses = [
        ("1", "Kế hoạch giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác của Ủy ban nhân dân cấp xã được Ủy ban nhân dân cấp tỉnh phê duyệt hoặc kế hoạch sử dụng đất hằng năm cấp xã được cơ quan có thẩm quyền phê duyệt.",
         "Căn cứ kế hoạch giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng của UBND cấp xã được UBND cấp tỉnh phê duyệt hoặc kế hoạch sử dụng đất hàng năm cấp xã.", "Bảo đảm tính pháp lý và tuân thủ kế hoạch được cấp có thẩm quyền phê duyệt", "Hằng năm", "Địa bàn cấp xã, cấp tỉnh", "UBND cấp xã lập, UBND cấp tỉnh phê duyệt", "Phê duyệt kế hoạch giao thuê rừng và kế hoạch sử dụng đất hàng năm.", "căn cứ giao rừng cho thuê kế hoạch UBND cấp xã cấp tỉnh phê duyệt"),
        ("2", "Diện tích rừng, đất quy hoạch để trồng rừng.",
         "Căn cứ vào diện tích hiện trạng rừng và quỹ đất đã được quy hoạch để trồng rừng.", "Bảo đảm có quỹ rừng, quỹ đất thực tế để giao, cho thuê", None, "Quỹ đất và rừng quy hoạch", "Cơ quan quản lý nhà nước", "Đo đạc, kiểm kê xác định hiện trạng diện tích rừng và đất lâm nghiệp.", "căn cứ diện tích rừng đất quy hoạch trồng rừng"),
        ("3", "Nhu cầu sử dụng rừng thể hiện trong dự án đầu tư đối với tổ chức; đề nghị giao rừng, thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác đối với hộ gia đình, cá nhân, cộng đồng dân cư.",
         "Căn cứ vào nhu cầu sử dụng rừng trong dự án đầu tư (đối với tổ chức) hoặc văn bản đề nghị giao/thuê/chuyển mục đích rừng (đối với hộ gia đình, cá nhân, cộng đồng).", "Xuất phát từ nhu cầu thực tế và mục đích sử dụng hợp pháp", None, None, "Tổ chức có dự án đầu tư; hộ gia đình, cá nhân, cộng đồng dân cư có đơn đề nghị", "Lập dự án đầu tư hoặc nộp đơn đề nghị giao, thuê, chuyển mục đích rừng.", "căn cứ nhu cầu sử dụng rừng dự án đầu tư đơn đề nghị"),
        ("4", "Năng lực quản lý rừng bền vững của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư.",
         "Căn cứ vào năng lực quản lý rừng bền vững của đối tượng xin giao, thuê rừng.", "Bảo đảm chủ rừng có đủ năng lực tài chính, kỹ thuật để bảo vệ và phát triển rừng", None, None, "Tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư", "Thẩm định phương án quản lý rừng bền vững và năng lực thực tế của người xin giao, thuê rừng.", "căn cứ năng lực quản lý rừng bền vững")
    ]
    add_article_clauses("CHƯƠNG III. QUẢN LÝ RỪNG", "Điều 15. Căn cứ giao rừng, cho thuê rừng, chuyển mục đích sử dụng rừng sang mục đích khác", dieu15_clauses, dieu15_parent)

    # ------------------ ĐIỀU 16 (3 KHOẢN - ĐÃ LÀM SẠCH) ------------------
    dieu16_parent = """Điều 16. Giao rừng
1. Nhà nước giao rừng đặc dụng không thu tiền sử dụng rừng cho các đối tượng sau đây: a) Ban quản lý rừng đặc dụng đối với vườn quốc gia; khu dự trữ thiên nhiên; khu bảo tồn loài - sinh cảnh; khu bảo vệ cảnh quan bao gồm rừng bảo tồn di tích lịch sử - văn hóa, danh lam thắng cảnh, rừng bảo vệ môi trường đô thị, khu công nghiệp, khu chế xuất, khu kinh tế, khu công nghệ cao; rừng giống quốc gia; vườn thực vật quốc gia; b) Tổ chức khoa học và công nghệ, đào tạo, giáo dục nghề nghiệp về lâm nghiệp đối với rừng nghiên cứu, thực nghiệm khoa học, vườn thực vật quốc gia; c) Ban quản lý rừng phòng hộ, tổ chức kinh tế, đơn vị vũ trang đối với khu bảo vệ cảnh quan bao gồm rừng bảo tồn di tích lịch sử - văn hóa, danh lam thắng cảnh; rừng bảo vệ môi trường đô thị, khu công nghiệp, khu chế xuất, khu kinh tế, khu công nghệ cao xen kẽ trong diện tích rừng được giao; d) Cộng đồng dân cư đối với khu rừng tín ngưỡng mà họ đang quản lý và sử dụng theo truyền thống; đ) Tổ chức kinh tế, tổ chức khoa học và công nghệ, đào tạo, giáo dục nghề nghiệp về lâm nghiệp trong nước đối với rừng giống quốc gia xen kẽ trong diện tích rừng được giao.
2. Nhà nước giao rừng phòng hộ không thu tiền sử dụng rừng cho các đối tượng sau đây: a) Ban quản lý rừng phòng hộ, đơn vị vũ trang đối với rừng phòng hộ đầu nguồn, rừng phòng hộ biên giới; rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển; b) Tổ chức kinh tế đối với rừng phòng hộ xen kẽ trong diện tích rừng sản xuất của tổ chức đó; c) Cá nhân cư trú hợp pháp trên địa bàn cấp xã nơi có rừng phòng hộ đối với rừng phòng hộ đầu nguồn; rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển; d) Cộng đồng dân cư cư trú hợp pháp trên địa bàn cấp xã nơi có rừng phòng hộ đối với rừng phòng hộ đầu nguồn; rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển; rừng bảo vệ nguồn nước của cộng đồng dân cư đó; đ) Ban quản lý rừng đặc dụng đối với rừng phòng hộ xen kẽ trong diện tích rừng đặc dụng.
3. Nhà nước giao rừng sản xuất không thu tiền sử dụng rừng cho các đối tượng sau đây: a) Cá nhân, cộng đồng dân cư cư trú hợp pháp trên địa bàn cấp xã nơi có diện tích rừng; đơn vị vũ trang; b) Ban quản lý rừng đặc dụng, ban quản lý rừng phòng hộ đối với diện tích rừng sản xuất xen kẽ trong diện tích rừng đặc dụng, rừng phòng hộ được giao cho ban quản lý rừng đó."""

    dieu16_clauses = [
        ("1", "Nhà nước giao rừng đặc dụng không thu tiền sử dụng rừng cho các đối tượng sau đây: a) Ban quản lý rừng đặc dụng đối với vườn quốc gia; khu dự trữ thiên nhiên; khu bảo tồn loài - sinh cảnh; khu bảo vệ cảnh quan bao gồm rừng bảo tồn di tích lịch sử - văn hóa, danh lam thắng cảnh, rừng bảo vệ môi trường đô thị, khu công nghiệp, khu chế xuất, khu kinh tế, khu công nghệ cao; rừng giống quốc gia; vườn thực vật quốc gia; b) Tổ chức khoa học và công nghệ, đào tạo, giáo dục nghề nghiệp về lâm nghiệp đối với rừng nghiên cứu, thực nghiệm khoa học, vườn thực vật quốc gia; c) Ban quản lý rừng phòng hộ, tổ chức kinh tế, đơn vị vũ trang đối với khu bảo vệ cảnh quan bao gồm rừng bảo tồn di tích lịch sử - văn hóa, danh lam thắng cảnh; rừng bảo vệ môi trường đô thị, khu công nghiệp, khu chế xuất, khu kinh tế, khu công nghệ cao xen kẽ trong diện tích rừng được giao; d) Cộng đồng dân cư đối với khu rừng tín ngưỡng mà họ đang quản lý và sử dụng theo truyền thống; đ) Tổ chức kinh tế, tổ chức khoa học và công nghệ, đào tạo, giáo dục nghề nghiệp về lâm nghiệp trong nước đối với rừng giống quốc gia xen kẽ trong diện tích rừng được giao.",
         "Quy định các đối tượng được Nhà nước giao rừng đặc dụng không thu tiền sử dụng rừng (Ban quản lý, tổ chức KHCN đào tạo, đơn vị vũ trang, cộng đồng dân cư đối với rừng tín ngưỡng).", "Phục vụ bảo tồn, nghiên cứu khoa học và văn hóa tín ngưỡng cộng đồng", None, "Rừng đặc dụng", "Nhà nước giao; Ban quản lý rừng đặc dụng, tổ chức KHCN đào tạo, cộng đồng dân cư, đơn vị vũ trang nhận giao", "Giao không thu tiền sử dụng rừng theo quyết định của cơ quan nhà nước có thẩm quyền.", "giao rừng đặc dụng không thu tiền sử dụng rừng ban quản lý tổ chức KHCN cộng đồng rừng tín ngưỡng"),
        ("2", "Nhà nước giao rừng phòng hộ không thu tiền sử dụng rừng cho các đối tượng sau đây: a) Ban quản lý rừng phòng hộ, đơn vị vũ trang đối với rừng phòng hộ đầu nguồn, rừng phòng hộ biên giới; rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển; b) Tổ chức kinh tế đối với rừng phòng hộ xen kẽ trong diện tích rừng sản xuất của tổ chức đó; c) Cá nhân cư trú hợp pháp trên địa bàn cấp xã nơi có rừng phòng hộ đối với rừng phòng hộ đầu nguồn; rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển; d) Cộng đồng dân cư cư trú hợp pháp trên địa bàn cấp xã nơi có rừng phòng hộ đối với rừng phòng hộ đầu nguồn; rừng phòng hộ chắn gió, chắn cát bay; rừng phòng hộ chắn sóng, lấn biển; rừng bảo vệ nguồn nước của cộng đồng dân cư đó; đ) Ban quản lý rừng đặc dụng đối với rừng phòng hộ xen kẽ trong diện tích rừng đặc dụng.",
         "Quy định đối tượng được giao rừng phòng hộ không thu tiền sử dụng rừng: Ban quản lý, đơn vị vũ trang, tổ chức kinh tế, cá nhân cư trú hợp pháp tại cấp xã và cộng đồng dân cư.", "Bảo vệ chức năng phòng hộ xung yếu và bảo vệ nguồn nước", None, "Rừng phòng hộ đầu nguồn, biên giới, chắn gió, chắn sóng lấn biển", "Ban quản lý, đơn vị vũ trang, cá nhân cư trú tại xã có rừng, cộng đồng dân cư", "Giao rừng không thu tiền sử dụng rừng.", "giao rừng phòng hộ không thu tiền cá nhân cư trú tại xã cộng đồng dân cư đơn vị vũ trang"),
        ("3", "Nhà nước giao rừng sản xuất không thu tiền sử dụng rừng cho các đối tượng sau đây: a) Cá nhân, cộng đồng dân cư cư trú hợp pháp trên địa bàn cấp xã nơi có diện tích rừng; đơn vị vũ trang; b) Ban quản lý rừng đặc dụng, ban quản lý rừng phòng hộ đối với diện tích rừng sản xuất xen kẽ trong diện tích rừng đặc dụng, rừng phòng hộ được giao cho ban quản lý rừng đó.",
         "Quy định đối tượng được giao rừng sản xuất không thu tiền sử dụng rừng: Cá nhân, cộng đồng dân cư cư trú hợp pháp tại xã có rừng, đơn vị vũ trang và ban quản lý rừng đối với diện tích rừng sản xuất xen kẽ.", "Tạo sinh kế cho người dân địa phương và tối ưu hóa quản lý rừng xen kẽ", None, "Rừng sản xuất", "Cá nhân, cộng đồng cư trú hợp pháp tại xã, đơn vị vũ trang, Ban quản lý rừng", "Giao rừng không thu tiền sử dụng rừng.", "giao rừng sản xuất không thu tiền cá nhân cộng đồng cư trú tại xã đơn vị vũ trang")
    ]
    add_article_clauses("CHƯƠNG III. QUẢN LÝ RỪNG", "Điều 16. Giao rừng", dieu16_clauses, dieu16_parent)

    # ------------------ ĐIỀU 17 (1 BẢN GHI PHẦN DẪN - ĐÃ LÀM SẠCH) ------------------
    items.append({
        "document_metadata": DOC_METADATA,
        "chapter": "CHƯƠNG III. QUẢN LÝ RỪNG",
        "article": "Điều 17. Cho thuê rừng sản xuất",
        "clause_id": "Phần dẫn",
        "original_text": "Nhà nước cho tổ chức kinh tế, cá nhân thuê rừng sản xuất là rừng tự nhiên, rừng sản xuất là rừng trồng trả tiền thuê rừng một lần hoặc hằng năm để sản xuất lâm nghiệp; sản xuất lâm, nông, ngư nghiệp kết hợp; kinh doanh du lịch sinh thái, nghỉ dưỡng, giải trí.",
        "search_text": "[Điều 17. Cho thuê rừng sản xuất] Nhà nước cho tổ chức kinh tế, cá nhân thuê rừng sản xuất là rừng tự nhiên, rừng sản xuất là rừng trồng trả tiền thuê rừng một lần hoặc hằng năm để sản xuất lâm nghiệp; sản xuất lâm, nông, ngư nghiệp kết hợp; kinh doanh du lịch sinh thái, nghỉ dưỡng, giải trí.",
        "parent_context": "Điều 17. Cho thuê rừng sản xuất\nNhà nước cho tổ chức kinh tế, cá nhân thuê rừng sản xuất là rừng tự nhiên, rừng sản xuất là rừng trồng trả tiền thuê rừng một lần hoặc hằng năm để sản xuất lâm nghiệp; sản xuất lâm, nông, ngư nghiệp kết hợp; kinh doanh du lịch sinh thái, nghỉ dưỡng, giải trí.",
        "explanation_5w1h": {
            "what": "Quy định Nhà nước cho tổ chức kinh tế, cá nhân thuê rừng sản xuất (rừng tự nhiên hoặc rừng trồng) trả tiền một lần hoặc hằng năm để sản xuất lâm nghiệp, nông lâm ngư kết hợp hoặc du lịch sinh thái.",
            "why": "Phát triển kinh tế lâm nghiệp và huy động nguồn lực kinh doanh",
            "when": "Trả tiền thuê một lần hoặc hằng năm theo hợp đồng thuê rừng",
            "where": "Rừng sản xuất là rừng tự nhiên, rừng sản xuất là rừng trồng",
            "who": "Bên cho thuê: Nhà nước; Bên thuê: Tổ chức kinh tế, cá nhân",
            "how": "Quyết định cho thuê và ký hợp đồng thuê rừng; hình thức nộp tiền một lần hoặc hằng năm."
        },
        "explanation_metadata": {
            "explanation_source": "generated", "explanation_status": "draft", "explanation_version": "1.0"
        },
        "embedding_text": "Điều 17. Cho thuê rừng sản xuất. Nhà nước cho tổ chức kinh tế, cá nhân thuê rừng sản xuất tự nhiên hoặc rừng trồng trả tiền một lần hoặc hằng năm để sản xuất kinh doanh lâm nông ngư kết hợp, du lịch sinh thái nghỉ dưỡng giải trí."
    })

    # ------------------ ĐIỀU 18 (3 KHOẢN ĐỘC LẬP - ĐÃ BÓC TÁCH) ------------------
    dieu18_parent = """Điều 18. Chuyển loại rừng
1. Việc chuyển loại rừng này sang loại rừng khác phải đáp ứng các điều kiện sau đây: a) Phù hợp với quy hoạch lâm nghiệp; b) Đáp ứng các tiêu chí phân loại rừng; c) Có phương án chuyển loại rừng.
2. Thẩm quyền quyết định chuyển loại rừng được quy định như sau: a) Bộ trưởng Bộ Nông nghiệp và Môi trường quyết định chuyển loại rừng đối với khu rừng do Bộ Nông nghiệp và Môi trường quản lý; b) Chủ tịch Ủy ban nhân dân cấp tỉnh quyết định chuyển loại rừng không thuộc trường hợp quy định tại điểm a khoản này.
3. Chính phủ quy định chi tiết Điều này."""

    dieu18_clauses = [
        ("1", "Việc chuyển loại rừng này sang loại rừng khác phải đáp ứng các điều kiện sau đây: a) Phù hợp với quy hoạch lâm nghiệp; b) Đáp ứng các tiêu chí phân loại rừng; c) Có phương án chuyển loại rừng.",
         "Quy định 03 điều kiện bắt buộc để chuyển loại rừng: Phù hợp quy hoạch lâm nghiệp, đáp ứng tiêu chí phân loại rừng và có phương án chuyển loại rừng.", "Bảo đảm quy hoạch và tiêu chí khoa học khi thay đổi chức năng rừng", None, "Diện tích rừng đề nghị chuyển loại", "Chủ rừng lập phương án, cơ quan có thẩm quyền thẩm định", "Lập phương án chuyển loại rừng chứng minh phù hợp quy hoạch và tiêu chí phân loại.", "điều kiện chuyển loại rừng phù hợp quy hoạch tiêu chí phân loại phương án chuyển loại"),
        ("2", "Thẩm quyền quyết định chuyển loại rừng được quy định như sau: a) Bộ trưởng Bộ Nông nghiệp và Môi trường quyết định chuyển loại rừng đối với khu rừng do Bộ Nông nghiệp và Môi trường quản lý; b) Chủ tịch Ủy ban nhân dân cấp tỉnh quyết định chuyển loại rừng không thuộc trường hợp quy định tại điểm a khoản này.",
         "Phân định thẩm quyền quyết định chuyển loại rừng: Bộ trưởng Bộ Nông nghiệp và Môi trường quyết định khu rừng do Bộ quản lý; Chủ tịch UBND cấp tỉnh quyết định các trường hợp còn lại trên địa bàn tỉnh.", "Phân cấp, phân quyền rõ ràng giữa Trung ương và địa phương", None, "Rừng do Bộ quản lý hoặc rừng trên địa bàn tỉnh", "Bộ trưởng Bộ Nông nghiệp và Môi trường, Chủ tịch UBND cấp tỉnh", "Ban hành quyết định hành chính chuyển loại rừng theo thẩm quyền phân định.", "thẩm quyền chuyển loại rừng Bộ trưởng Bộ Nông nghiệp và Môi trường Chủ tịch UBND cấp tỉnh"),
        ("3", "Chính phủ quy định chi tiết Điều này.",
         "Giao Chính phủ quy định chi tiết trình tự, thủ tục và hồ sơ chuyển loại rừng.", None, None, None, "Chính phủ", "Ban hành Nghị định quy định chi tiết thi hành Điều 18.", "Chính phủ quy định chi tiết chuyển loại rừng")
    ]
    add_article_clauses("CHƯƠNG III. QUẢN LÝ RỪNG", "Điều 18. Chuyển loại rừng", dieu18_clauses, dieu18_parent)

    # ------------------ ĐIỀU 19 (4 KHOẢN ĐỘC LẬP - ĐÃ LÀM SẠCH) ------------------
    dieu19_parent = """Điều 19. Chuyển mục đích sử dụng rừng sang mục đích khác, tạm sử dụng rừng
1. Điều kiện chuyển mục đích sử dụng rừng sang mục đích khác: a) Phù hợp với quy hoạch lâm nghiệp hoặc quy hoạch tỉnh hoặc quy hoạch sử dụng đất theo quy định của pháp luật về đất đai; b) Được cơ quan nhà nước có thẩm quyền quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác theo quy định tại khoản 1 Điều 20 của Luật này; c) Hoàn thành nghĩa vụ nộp tiền trồng rừng thay thế.
2. Đối với diện tích rừng đã được cấp có thẩm quyền quyết định chủ trương hoặc quyết định chuyển mục đích sử dụng rừng sang mục đích khác để thực hiện dự án nhưng dự án không có nhu cầu sử dụng hoặc sử dụng một phần diện tích rừng đã được quyết định chủ trương hoặc quyết định chuyển mục đích sử dụng rừng sang mục đích khác thì Chủ tịch Ủy ban nhân dân cấp tỉnh hoặc Chủ tịch Ủy ban nhân dân cấp xã phải đưa diện tích rừng này trở lại loại rừng tương ứng trước đó để quản lý theo quy định của pháp luật về lâm nghiệp.
3. Công trình kết cấu hạ tầng phục vụ bảo vệ và phát triển rừng quy định tại các khoản 1, 2, 3 và 4 Điều 51 của Luật này thì không phải thực hiện trình tự, thủ tục chuyển mục đích sử dụng rừng sang mục đích khác.
4. Tạm sử dụng rừng là việc sử dụng rừng để thực hiện công trình tạm phục vụ thi công dự án phát triển kinh tế - xã hội vì lợi ích quốc gia, công cộng được cấp có thẩm quyền phê duyệt. Việc tạm sử dụng rừng được thực hiện theo quy định sau đây: a) Diện tích tạm sử dụng rừng thì không được chuyển mục đích sử dụng rừng sang mục đích khác; b) Chủ đầu tư dự án xây dựng phương án tạm sử dụng rừng trình cấp có thẩm quyền phê duyệt và thực hiện nghĩa vụ trồng lại rừng tại vị trí tạm sử dụng rừng. Trường hợp rừng trồng là rừng sản xuất thuộc sở hữu của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư thì không phải xây dựng phương án tạm sử dụng rừng nhưng chủ đầu tư dự án phải thỏa thuận với tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư về việc tạm sử dụng rừng và trồng lại rừng."""

    dieu19_clauses = [
        ("1", "Điều kiện chuyển mục đích sử dụng rừng sang mục đích khác: a) Phù hợp với quy hoạch lâm nghiệp hoặc quy hoạch tỉnh hoặc quy hoạch sử dụng đất theo quy định của pháp luật về đất đai; b) Được cơ quan nhà nước có thẩm quyền quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác theo quy định tại khoản 1 Điều 20 của Luật này; c) Hoàn thành nghĩa vụ nộp tiền trồng rừng thay thế.",
         "Quy định 03 điều kiện chuyển mục đích sử dụng rừng: Phù hợp quy hoạch, có quyết định chủ trương của cấp thẩm quyền và hoàn thành nghĩa vụ nộp tiền trồng rừng thay thế.", "Kiểm soát chặt chẽ việc chuyển đổi rừng và bảo đảm trồng rừng thay thế", None, "Diện tích rừng xin chuyển mục đích sử dụng", "Chủ đầu tư dự án, cơ quan nhà nước có thẩm quyền phê duyệt", "Thẩm định quy hoạch, quyết định chủ trương và chứng từ hoàn thành nộp tiền trồng rừng thay thế.", "điều kiện chuyển mục đích sử dụng rừng phù hợp quy hoạch quyết định chủ trương nộp tiền trồng rừng thay thế"),
        ("2", "Đối với diện tích rừng đã được cấp có thẩm quyền quyết định chủ trương hoặc quyết định chuyển mục đích sử dụng rừng sang mục đích khác để thực hiện dự án nhưng dự án không có nhu cầu sử dụng hoặc sử dụng một phần diện tích rừng đã được quyết định chủ trương hoặc quyết định chuyển mục đích sử dụng rừng sang mục đích khác thì Chủ tịch Ủy ban nhân dân cấp tỉnh hoặc Chủ tịch Ủy ban nhân dân cấp xã phải đưa diện tích rừng này trở lại loại rừng tương ứng trước đó để quản lý theo quy định của pháp luật về lâm nghiệp.",
         "Quy định xử lý diện tích rừng đã quyết định chủ trương chuyển mục đích nhưng dự án không sử dụng hoặc sử dụng một phần: Chủ tịch UBND tỉnh hoặc xã phải đưa trở lại loại rừng cũ để quản lý.", "Tránh lãng phí, bỏ hoang tài nguyên rừng khi dự án không triển khai", "Khi dự án không sử dụng hoặc chỉ sử dụng một phần diện tích rừng đã duyệt", "Diện tích rừng không sử dụng của dự án", "Chủ tịch UBND cấp tỉnh, Chủ tịch UBND cấp xã", "Ban hành quyết định đưa diện tích rừng trở lại loại rừng ban đầu để quản lý.", "trả lại loại rừng cũ dự án không sử dụng Chủ tịch UBND cấp tỉnh cấp xã"),
        ("3", "Công trình kết cấu hạ tầng phục vụ bảo vệ và phát triển rừng quy định tại các khoản 1, 2, 3 và 4 Điều 51 của Luật này thì không phải thực hiện trình tự, thủ tục chuyển mục đích sử dụng rừng sang mục đích khác.",
         "Miễn trình tự, thủ tục chuyển mục đích sử dụng rừng đối với các công trình kết cấu hạ tầng phục vụ bảo vệ và phát triển rừng theo Điều 51.", "Tạo điều kiện thuận lợi xây dựng hạ tầng kiểm lâm, tháp canh, đường băng cản lửa bảo vệ rừng", None, "Khu vực xây dựng hạ tầng bảo vệ phát triển rừng", "Chủ rừng, đơn vị thi công hạ tầng lâm nghiệp", "Áp dụng miễn thủ tục hành chính chuyển mục đích sử dụng rừng theo luật định.", "miễn thủ tục chuyển mục đích rừng công trình hạ tầng bảo vệ phát triển rừng Điều 51"),
        ("4", "Tạm sử dụng rừng là việc sử dụng rừng để thực hiện công trình tạm phục vụ thi công dự án phát triển kinh tế - xã hội vì lợi ích quốc gia, công cộng được cấp có thẩm quyền phê duyệt. Việc tạm sử dụng rừng được thực hiện theo quy định sau đây: a) Diện tích tạm sử dụng rừng thì không được chuyển mục đích sử dụng rừng sang mục đích khác; b) Chủ đầu tư dự án xây dựng phương án tạm sử dụng rừng trình cấp có thẩm quyền phê duyệt và thực hiện nghĩa vụ trồng lại rừng tại vị trí tạm sử dụng rừng. Trường hợp rừng trồng là rừng sản xuất thuộc sở hữu của tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư thì không phải xây dựng phương án tạm sử dụng rừng nhưng chủ đầu tư dự án phải thỏa thuận với tổ chức, hộ gia đình, cá nhân, cộng đồng dân cư về việc tạm sử dụng rừng và trồng lại rừng.",
         "Quy định khái niệm và điều kiện tạm sử dụng rừng phục vụ thi công công trình công cộng: Không được chuyển mục đích, phải có phương án tạm sử dụng được duyệt và bắt buộc trồng lại rừng sau khi hoàn thành thi công.", "Tạo thuận lợi thi công dự án quốc gia đồng thời bảo đảm hoàn trả diện tích rừng sau thi công", "Thời gian thi công công trình tạm", "Khu vực thi công công trình tạm", "Chủ đầu tư dự án, cấp có thẩm quyền phê duyệt, chủ rừng", "Lập phương án tạm sử dụng rừng trình duyệt hoặc thỏa thuận dân sự với chủ rừng sản xuất; trồng lại rừng tại chỗ.", "tạm sử dụng rừng công trình tạm thi công trồng lại rừng phương án tạm sử dụng")
    ]
    add_article_clauses("CHƯƠNG III. QUẢN LÝ RỪNG", "Điều 19. Chuyển mục đích sử dụng rừng sang mục đích khác, tạm sử dụng rừng", dieu19_clauses, dieu19_parent)

    # ------------------ ĐIỀU 20 (2 KHOẢN - ĐÃ LÀM SẠCH) ------------------
    dieu20_parent = """Điều 20. Chủ trương chuyển mục đích sử dụng rừng sang mục đích khác
1. Thẩm quyền quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác: a) Hội đồng nhân dân cấp tỉnh quyết định chủ trương, điều chỉnh chủ trương chuyển mục đích sử dụng rừng sang mục đích khác, trừ trường hợp quy định tại điểm b khoản này; b) Trường hợp dự án thuộc thẩm quyền của Quốc hội, Thủ tướng Chính phủ, Hội đồng nhân dân cấp tỉnh chấp thuận, quyết định chủ trương đầu tư theo quy định của Luật Đầu tư, Luật Đầu tư công, Luật Đầu tư theo phương thức đối tác công tư, Luật Dầu khí thì văn bản chấp thuận hoặc quyết định chủ trương đầu tư dự án đồng thời là chủ trương chuyển mục đích sử dụng rừng sang mục đích khác.
2. Sau 24 tháng kể từ ngày dự án được quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác, nhưng chưa được cấp có thẩm quyền quyết định chuyển mục đích sử dụng rừng sang mục đích khác thì phải thực hiện lại trình tự, thủ tục quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác."""

    dieu20_clauses = [
        ("1", "Thẩm quyền quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác: a) Hội đồng nhân dân cấp tỉnh quyết định chủ trương, điều chỉnh chủ trương chuyển mục đích sử dụng rừng sang mục đích khác, trừ trường hợp quy định tại điểm b khoản này; b) Trường hợp dự án thuộc thẩm quyền của Quốc hội, Thủ tướng Chính phủ, Hội đồng nhân dân cấp tỉnh chấp thuận, quyết định chủ trương đầu tư theo quy định của Luật Đầu tư, Luật Đầu tư công, Luật Đầu tư theo phương thức đối tác công tư, Luật Dầu khí thì văn bản chấp thuận hoặc quyết định chủ trương đầu tư dự án đồng thời là chủ trương chuyển mục đích sử dụng rừng sang mục đích khác.",
         "Quy định thẩm quyền quyết định chủ trương chuyển mục đích sử dụng rừng: HĐND cấp tỉnh quyết định chủ trương; trường hợp dự án đã có chấp thuận chủ trương đầu tư của Quốc hội, Thủ tướng, HĐND tỉnh thì văn bản đó đồng thời là chủ trương chuyển mục đích rừng.", "Phân định rõ thẩm quyền và đơn giản hóa thủ tục hành chính liên thông với Luật Đầu tư, Đầu tư công", None, "Địa bàn cấp tỉnh hoặc phạm vi dự án đầu tư", "HĐND cấp tỉnh, Quốc hội, Thủ tướng Chính phủ", "Ban hành Nghị quyết HĐND tỉnh hoặc tích hợp trong quyết định chủ trương đầu tư dự án.", "thẩm quyền quyết định chủ trương chuyển mục đích sử dụng rừng HĐND cấp tỉnh Quốc hội Thủ tướng liên thông đầu tư"),
        ("2", "Sau 24 tháng kể từ ngày dự án được quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác, nhưng chưa được cấp có thẩm quyền quyết định chuyển mục đích sử dụng rừng sang mục đích khác thì phải thực hiện lại trình tự, thủ tục quyết định chủ trương chuyển mục đích sử dụng rừng sang mục đích khác.",
         "Quy định thời hạn hiệu lực của chủ trương chuyển mục đích sử dụng rừng là 24 tháng; quá 24 tháng mà chưa có quyết định chuyển mục đích thì bắt buộc phải làm lại thủ tục từ đầu.", "Chống găm giữ dự án, treo quy hoạch đất rừng và cập nhật hiện trạng rừng", "Sau 24 tháng kể từ ngày có quyết định chủ trương", "Dự án chuyển mục đích sử dụng rừng", "Chủ đầu tư dự án, cơ quan thẩm quyền", "Hết thời hạn 24 tháng phải lập lại hồ sơ và trình duyệt lại từ đầu.", "thời hạn 24 tháng chủ trương chuyển mục đích sử dụng rừng hết hạn làm lại thủ tục")
    ]
    add_article_clauses("CHƯƠNG III. QUẢN LÝ RỪNG", "Điều 20. Chủ trương chuyển mục đích sử dụng rừng sang mục đích khác", dieu20_clauses, dieu20_parent)

    return items

if __name__ == "__main__":
    data = get_d1_d20_data()
    output_path = os.path.join(os.path.dirname(__file__), "luatlamnghiep_2026_d1_d20_5w1h.json")
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"✅ Đã tạo thành công tệp sạch: {output_path} với {len(data)} bản ghi chuẩn 5W1H!")
