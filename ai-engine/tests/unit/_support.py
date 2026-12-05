"""
Tiện ích chung cho bộ kiểm thử ngoại tuyến (không Milvus, Neo4j, mô hình hay mạng).

Chạy từ thư mục ai-engine:
  python -X utf8 -m unittest discover -s tests/unit -v
"""

import functools
import sys
from pathlib import Path
from typing import Any, Dict, Optional

AI_ENGINE_DIR = Path(__file__).resolve().parents[2]
SCRIPTS_DIR = AI_ENGINE_DIR / "scripts"
for _path in (str(AI_ENGINE_DIR), str(SCRIPTS_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from src.services.legal_text import (  # noqa: E402
    article_key,
    clause_key,
    embedding_header,
    format_chunk_context,
    make_chunk_id,
    make_citation,
)


@functools.lru_cache(maxsize=1)
def real_corpus() -> Dict[str, Any]:
    """File kho corpus/rag_corpus.json trong repo, đã kiểm sha256 và mở rộng đủ trường; đọc một lần cho mọi test."""
    from src.services import corpus_store

    corpus = corpus_store.load_corpus(corpus_store.DEFAULT_CORPUS_PATH)
    return {"corpus": corpus, "report": corpus["report"]}


@functools.lru_cache(maxsize=1)
def rebuilt_corpus() -> Dict[str, Any]:
    """Kho dựng lại từ data_RAG_new.zip (trong bộ nhớ, dạng gọn, không ghi file); chậm, dùng cho test tái lập."""
    import build_rag_corpus

    corpus, report = build_rag_corpus.build_corpus(
        build_rag_corpus.ZipSource(build_rag_corpus.DEFAULT_ZIP), build_rag_corpus.DEFAULT_AMENDMENTS
    )
    if corpus is None:
        raise AssertionError(f"Dựng kho thất bại: {report['errors'][:5]}")
    return {"corpus": corpus, "report": report}


LAW = {
    "document_id": "luat_16_2017_qh14",
    "document_type": "Luật",
    "document_number": "16/2017/QH14",
    "document_label": "Luật Lâm nghiệp số 16/2017/QH14",
    "document_title": "Luật Lâm nghiệp 2017 (sửa đổi, bổ sung bởi Luật số 16/2023/QH15)",
}
DECREE = {
    "document_id": "nd_156_2018_nd_cp",
    "document_type": "Nghị định",
    "document_number": "156/2018/NĐ-CP",
    "document_label": "Nghị định số 156/2018/NĐ-CP",
    "document_title": "Nghị định quy định chi tiết thi hành một số điều của Luật Lâm nghiệp",
}
PRICE_LAW = {
    "document_id": "luat_16_2023_qh15",
    "document_type": "Luật",
    "document_number": "16/2023/QH15",
    "document_label": "Luật Giá số 16/2023/QH15",
    "document_title": "Luật Giá 2023",
}


def chunk_row(
    doc: Dict[str, str],
    article_title: str,
    clause_id: str,
    text: str,
    position: int,
    source_doc: Optional[str] = None,
    chapter: str = "",
) -> Dict[str, Any]:
    """Một đoạn đủ trường của lược đồ rag_corpus_v3 (các trường của dòng Milvus window_index = 0, kèm embedding_text)."""
    article_no = article_title.split()[1].rstrip(".").lower()
    art_key = article_key(article_no, source_doc)
    cl_key = clause_key(clause_id)
    return {
        "chunk_id": make_chunk_id(doc["document_id"], art_key, cl_key),
        "document_id": doc["document_id"],
        "document_type": doc["document_type"],
        "document_number": doc["document_number"],
        "document_label": doc["document_label"],
        "document_title": doc["document_title"],
        "chapter": chapter,
        "article_no": article_no,
        "article_key": art_key,
        "article_title": article_title,
        "article_source_doc": source_doc or "",
        "clause_id": clause_id,
        "clause_key": cl_key,
        "position": position,
        "citation": make_citation(clause_id, article_title, doc["document_label"]),
        "text": text,
        "embedding_text": f"{embedding_header(doc['document_label'], article_title, clause_id)}\n{text}",
        "context_text": format_chunk_context(doc["document_label"], chapter, article_title, clause_id, text),
    }


def sample_rows():
    """Kho nhỏ: hai văn bản cùng có Điều 4, một Điều của Luật Giá chép trong văn bản hợp nhất."""
    rows = [
        chunk_row(LAW, "Điều 4. Chính sách của Nhà nước về lâm nghiệp", "Khoản 1",
                  "Nhà nước có chính sách đầu tư bảo vệ và phát triển rừng đặc dụng, rừng phòng hộ.", 10),
        chunk_row(LAW, "Điều 4. Chính sách của Nhà nước về lâm nghiệp", "Khoản 2",
                  "Nhà nước hỗ trợ đầu tư trồng rừng sản xuất bằng loài cây bản địa.", 11),
        chunk_row(LAW, "Điều 5. Phân loại rừng", "Phần dẫn",
                  "Căn cứ vào mục đích sử dụng chủ yếu, rừng tự nhiên và rừng trồng được phân thành 03 loại như sau:", 12),
        chunk_row(LAW, "Điều 5. Phân loại rừng", "Khoản 1",
                  "Rừng đặc dụng;", 13),
        chunk_row(LAW, "Điều 5. Phân loại rừng", "Khoản 2",
                  "Rừng phòng hộ;", 14),
        chunk_row(LAW, "Điều 5. Phân loại rừng", "Khoản 3",
                  "Rừng sản xuất.", 15),
        chunk_row(LAW, "Điều 39. Phòng cháy và chữa cháy rừng", "Khoản 1",
                  "Chủ rừng phải xây dựng và thực hiện phương án phòng cháy và chữa cháy rừng.", 20),
        chunk_row(LAW, "Điều 39. Phòng cháy và chữa cháy rừng", "Khoản 2",
                  "Ủy ban nhân dân các cấp chỉ đạo, kiểm tra công tác phòng cháy và chữa cháy rừng.", 21),
        chunk_row(LAW, "Điều 75 (Luật Giá số 16/2023/QH15). Quy định chuyển tiếp", "Khoản 2",
                  "Các hồ sơ định giá đã nộp trước ngày Luật này có hiệu lực tiếp tục thực hiện.", 30,
                  source_doc="luat_16_2023_qh15"),
        chunk_row(LAW, "Điều 75. Quyền và nghĩa vụ của ban quản lý rừng đặc dụng", "Khoản 1",
                  "Ban quản lý rừng đặc dụng được hưởng chính sách đầu tư.", 40),
        chunk_row(DECREE, "Điều 4. Tiêu chí rừng tự nhiên", "Khoản 1",
                  "1. Độ tàn che của cây rừng là thành phần chính của rừng tự nhiên từ 0,1 trở lên.", 1),
        chunk_row(DECREE, "Điều 4. Tiêu chí rừng tự nhiên", "Khoản 2",
                  "2. Diện tích liền vùng từ 0,3 ha trở lên.", 2),
        chunk_row(PRICE_LAW, "Điều 1. Phạm vi điều chỉnh", "Phần dẫn",
                  "Luật này quy định về quyền và nghĩa vụ của tổ chức, cá nhân trong hoạt động về giá.", 1),
    ]
    return rows
