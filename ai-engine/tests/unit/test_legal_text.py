import unittest
from collections import Counter

import _support  # noqa: F401  (đặt đường dẫn import)
from src.services.legal_text import (
    LEAD_IN_CLAUSE,
    QUESTION_WORDS,
    article_key,
    clause_display,
    clause_key,
    dieu_node_id,
    document_label,
    embedded_article_source,
    embedding_header,
    extract_vbhn_footnotes,
    find_full_doc_numbers,
    full_doc_number,
    make_chunk_id,
    make_citation,
    normalize_legal_text,
    parse_article_refs,
    parse_typed_numbers,
    query_terms,
    strip_example_request,
)


class NormalizeTextTest(unittest.TestCase):
    def test_splits_glued_headword_only_after_lowercase(self):
        stats = Counter()
        self.assertEqual(normalize_legal_text("được sửa đổi, bổ sungĐiều 4 Luật này", stats), "được sửa đổi, bổ sung Điều 4 Luật này")
        self.assertEqual(stats["glued_words_split"], 1)
        self.assertEqual(normalize_legal_text("Nghị định số 156/2018/NĐ-CP"), "Nghị định số 156/2018/NĐ-CP")

    def test_spaces_quotes_and_punctuation(self):
        raw = "Rừng đặc  dụng ,​ rừng «phòng hộ» .\r\n\r\n\r\nRừng sản xuất"
        self.assertEqual(normalize_legal_text(raw), "Rừng đặc dụng, rừng “phòng hộ”.\nRừng sản xuất")

    def test_none_is_empty(self):
        self.assertEqual(normalize_legal_text(None), "")

    def test_extracts_vbhn_footnote_inside_sentence(self):
        text = (
            "Ủy ban nhân dân cấp tỉnh điều chỉnh 22 Điều này được sửa đổi, bổ sung theo quy định tại khoản 7 "
            "Điều 8 của Luật số 146/2025/QH15, có hiệu lực kể từ ngày 01 tháng 01 năm 2026.\nranh giới rừng."
        )
        cleaned, notes = extract_vbhn_footnotes(text)
        self.assertEqual(cleaned, "Ủy ban nhân dân cấp tỉnh điều chỉnh ranh giới rừng.")
        self.assertEqual(len(notes), 1)
        self.assertTrue(notes[0].startswith("Điều này được sửa đổi, bổ sung"))

    def test_text_without_footnote_unchanged(self):
        text = "Khoản 2 Điều 8 của Luật này quy định chủ rừng."
        self.assertEqual(extract_vbhn_footnotes(text), (text, []))


class IdentifierTest(unittest.TestCase):
    def test_full_doc_numbers_keep_suffix(self):
        text = "Luật số 31/2018/QH14 và Thông tư số 31/2018/TT-BNNPTNT, Nghị định 06/2022/nđ-cp"
        self.assertEqual(find_full_doc_numbers(text), ["31/2018/QH14", "31/2018/TT-BNNPTNT", "6/2022/ND-CP"])
        self.assertEqual(full_doc_number("06/2022/NĐ-CP"), "6/2022/ND-CP")
        self.assertIsNone(full_doc_number("không có số"))

    def test_clause_keys(self):
        self.assertEqual(clause_key(LEAD_IN_CLAUSE), "PD")
        self.assertEqual(clause_key("Khoản 2"), "K2")
        self.assertEqual(clause_key("Khoản 2 Điểm a"), "K2.a")
        with self.assertRaises(ValueError):
            clause_key("Mục 3")

    def test_ids_include_document(self):
        key = article_key("75", "luat_16_2023_qh15")
        self.assertEqual(key, "75@luat_16_2023_qh15")
        self.assertEqual(make_chunk_id("luat_16_2017_qh14", key, "K2"), "luat_16_2017_qh14::D75@luat_16_2023_qh15::K2")
        self.assertEqual(dieu_node_id("nd_156_2018_nd_cp", "5"), "nd_156_2018_nd_cp::D5")
        self.assertNotEqual(dieu_node_id("nd_156_2018_nd_cp", "5"), dieu_node_id("luat_16_2017_qh14", "5"))

    def test_embedded_article_source(self):
        self.assertEqual(
            embedded_article_source("Điều 75 (Luật Giá số 16/2023/QH15). Quy định chuyển tiếp"), "Luật Giá số 16/2023/QH15"
        )
        self.assertIsNone(embedded_article_source("Điều 75. Quyền và nghĩa vụ"))

    def test_labels_and_citations(self):
        self.assertEqual(
            document_label("Luật", "16/2017/QH14", "Luật Lâm nghiệp 2017 (sửa đổi, bổ sung bởi Luật số 16/2023/QH15)"),
            "Luật Lâm nghiệp số 16/2017/QH14",
        )
        self.assertEqual(document_label("Nghị định", "156/2018/NĐ-CP", "Nghị định quy định chi tiết"), "Nghị định số 156/2018/NĐ-CP")
        self.assertEqual(
            document_label("Luật", "146/2025/QH15", "Luật sửa đổi, bổ sung một số điều của 15 Luật"), "Luật số 146/2025/QH15"
        )
        self.assertEqual(
            make_citation("Khoản 2 Điểm a", "Điều 20. Thẩm quyền", "Luật Lâm nghiệp số 16/2017/QH14"),
            "Điểm a Khoản 2 Điều 20 Luật Lâm nghiệp số 16/2017/QH14",
        )
        self.assertEqual(embedding_header("L", "Điều 5. Phân loại rừng", LEAD_IN_CLAUSE), "L | Điều 5. Phân loại rừng")
        self.assertEqual(embedding_header("L", "Điều 5. Phân loại rừng", "Khoản 1"), "L | Điều 5. Phân loại rừng | Khoản 1")

    def test_clause_display_does_not_repeat_number(self):
        self.assertEqual(clause_display("Khoản 2", "2. Diện tích liền vùng"), "2. Diện tích liền vùng")
        self.assertEqual(clause_display("Khoản 2", "Diện tích liền vùng"), "Khoản 2: Diện tích liền vùng")
        self.assertEqual(clause_display(LEAD_IN_CLAUSE, "Căn cứ"), "Căn cứ")


class QuestionParsingTest(unittest.TestCase):
    def test_article_refs(self):
        self.assertEqual(parse_article_refs("Khoản 2 Điều 20 và Điều 9a quy định gì?"), [("20", "2"), ("9a", None)])
        self.assertEqual(parse_article_refs("Rừng phòng hộ là gì?"), [])

    def test_typed_numbers(self):
        self.assertEqual(parse_typed_numbers("Theo Nghị định 156 thì sao?"), [("nghị định", 156)])
        self.assertEqual(parse_typed_numbers("Nghị định 156/2018/NĐ-CP"), [])

    def test_query_terms_drop_question_words(self):
        terms = query_terms("Rừng được phân thành những loại nào?")
        self.assertIn("phân_thành", terms)
        self.assertIn("loại", terms)
        for word in ("những", "nào", "những_loại", "loại_nào"):
            self.assertNotIn(word, terms)
        self.assertTrue(QUESTION_WORDS.isdisjoint(t for t in terms if "_" not in t))

    def test_query_terms_drop_example_request(self):
        plain = query_terms("khai thác gỗ rừng trồng")
        for question in (
            "Cho tôi ví dụ về khai thác gỗ rừng trồng",
            "Ví dụ minh họa khai thác gỗ rừng trồng",
            "Hãy nêu một tình huống cụ thể về khai thác gỗ rừng trồng",
        ):
            self.assertEqual(query_terms(question), plain, question)

    def test_strip_example_request_keeps_legal_wording(self):
        self.assertIn("tình huống khẩn cấp", strip_example_request("Trong tình huống khẩn cấp thì sao?"))
        self.assertIn("cho thuê rừng", strip_example_request("Cho thuê rừng là gì?"))
        self.assertIn("điều 20", strip_example_request("Cho ví dụ về Điều 20"))


if __name__ == "__main__":
    unittest.main()
