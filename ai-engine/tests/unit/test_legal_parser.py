import unittest

import _support  # noqa: F401  (thêm scripts/ vào sys.path)
import legal_parser
from legal_parser import LegalParseError, parse_document, split_long_clause

AMENDING_DECREE = """---
document_id: nd_1_2025_nd_cp
document_number: 1/2025/NĐ-CP
---
NGHỊ ĐỊNH
Sửa đổi, bổ sung một số điều của Nghị định số 156/2018/NĐ-CP
Căn cứ Luật Lâm nghiệp ngày 15 tháng 11 năm 2017;
Chương I
QUY ĐỊNH CHUNG
Điều 1. Sửa đổi, bổ sung một số điều của Nghị định số 156/2018/NĐ-CP
1. Sửa đổi, bổ sung Điều 5 như sau:
“Điều 5. Tiêu chí rừng trồng
1. Rừng trồng có chiều cao trung bình từ 5 m trở lên.
2. Diện tích liền vùng từ 0,3 ha trở lên.”.
2. Bổ sung Điều 7a vào sau Điều 7 như sau:
“Điều 7a. Điều mới
Nội dung của Điều mới.”.
Điều 2. Hiệu lực thi hành
Nghị định này có hiệu lực từ ngày ký.
Nơi nhận:
- Ban Bí thư Trung ương Đảng;
TM. CHÍNH PHỦ
"""


LOCAL_DECISION = """---
articles_from_attachment: true
---
QUYẾT ĐỊNH
Ban hành Quy định về phòng cháy, chữa cháy rừng
Điều 1. Ban hành kèm theo Quyết định này Quy định về phòng cháy, chữa cháy rừng.
Điều 2. Quyết định này có hiệu lực từ ngày 01 tháng 7 năm 2026.
Nơi nhận:
- Như Điều 2;
TM. ỦY BAN NHÂN DÂN
QUY ĐỊNH
Về phòng cháy, chữa cháy rừng
(Ban hành kèm theo Quyết định số 49/2026/QĐ-UBND)
Chương I
QUY ĐỊNH CHUNG
Điều 1. Phạm vi điều chỉnh
Quy định này quy định về phòng cháy, chữa cháy rừng.
Điều 2. Đối tượng áp dụng
Chủ rừng trên địa bàn tỉnh.
"""


class ParseDocumentTest(unittest.TestCase):
    def test_quoted_articles_are_not_own_articles(self):
        parsed = parse_document(AMENDING_DECREE)
        self.assertEqual(parsed.meta["document_id"], "nd_1_2025_nd_cp")
        self.assertEqual([a.number for a in parsed.articles], ["1", "2"])
        self.assertEqual(parsed.articles[0].chapter, "Chương I. QUY ĐỊNH CHUNG")
        first = parsed.articles[0]
        self.assertEqual([c.clause_id for c in first.clauses], ["Khoản 1", "Khoản 2"])
        self.assertIn("“Điều 5. Tiêu chí rừng trồng", first.clauses[0].text)
        self.assertIn("2. Diện tích liền vùng từ 0,3 ha trở lên.”.", first.clauses[0].text)
        self.assertTrue(first.clauses[1].text.startswith("2. Bổ sung Điều 7a"))

    def test_articles_from_attachment(self):
        parsed = parse_document(LOCAL_DECISION)
        self.assertEqual([a.title for a in parsed.articles], ["Điều 1. Phạm vi điều chỉnh", "Điều 2. Đối tượng áp dụng"])
        self.assertEqual(parsed.articles[0].chapter, "Chương I. QUY ĐỊNH CHUNG")
        self.assertEqual(len(parse_document(LOCAL_DECISION.replace("articles_from_attachment: true", "")).articles), 2)
        self.assertIn("Ban hành kèm theo", parse_document(LOCAL_DECISION.replace("articles_from_attachment: true", "")).articles[0].title)

    def test_tail_is_cut(self):
        parsed = parse_document(AMENDING_DECREE)
        self.assertEqual(parsed.tail_marker, "Nơi nhận:")
        last = parsed.articles[-1]
        self.assertEqual([c.clause_id for c in last.clauses], ["Phần dẫn"])
        self.assertEqual(last.clauses[0].text, "Nghị định này có hiệu lực từ ngày ký.")

    def test_broken_article_sequence_is_an_error(self):
        text = "Điều 1. Một\nNội dung.\nĐiều 3. Ba\nNội dung.\n"
        with self.assertRaises(LegalParseError):
            parse_document(text)

    def test_consolidated_text_allows_repealed_article_gaps(self):
        text = (
            "---\nallow_article_gaps: true\n---\n"
            "Chương I\nNHỮNG QUY ĐỊNH CHUNG\n"
            "Điều 1. Một\nNội dung.\nĐiều 1a. Một a\nNội dung.\n"
            "Chương II (được bãi bỏ)\n"
            "Chương III\nGIAO RỪNG\n"
            "Điều 4. Bốn\nNội dung.\n"
            "VĂN PHÒNG QUỐC HỘI Số: 1/VBHN-VPQH | XÁC THỰC VĂN BẢN HỢP NHẤT\n"
            "CHÚ THÍCH CỦA VĂN BẢN HỢP NHẤT\n[1] Điều này được bổ sung.\n"
        )
        parsed = parse_document(text)
        self.assertEqual([a.number for a in parsed.articles], ["1", "1a", "4"])
        self.assertEqual(parsed.articles[-1].chapter, "Chương III. GIAO RỪNG")
        self.assertEqual(parsed.articles[1].clauses[0].text, "Nội dung.")
        self.assertEqual(parsed.articles[-1].clauses[0].text, "Nội dung.")
        self.assertTrue(any("Điều 2-3" in w for w in parsed.warnings))

    def test_article_suffix_follows_vietnamese_alphabet(self):
        text = "Điều 1. Một\nNội dung.\nĐiều 1d. Một d\nNội dung.\nĐiều 1đ. Một đ\nNội dung.\nĐiều 1e. Một e\nNội dung.\n"
        self.assertEqual([a.number for a in parse_document(text).articles], ["1", "1d", "1đ", "1e"])

    def test_no_article_is_an_error(self):
        with self.assertRaises(LegalParseError):
            parse_document("Văn bản không có Điều nào.\n")

    def test_hard_wrapped_lines_are_joined(self):
        text = (
            "**Điều 1. Phạm vi điều chỉnh**\n"
            "Nghị định này quy định chi tiết\n"
            "một số điều của Luật Lâm nghiệp về\n"
            "quản lý rừng.\n"
            "**Điều 2. Đối tượng áp dụng**\n"
            "1. Cơ quan nhà nước có\n"
            "thẩm quyền.\n"
            "2. Tổ chức, cá nhân có\n"
            "liên quan.\n"
        )
        parsed = parse_document(text)
        self.assertTrue(parsed.hard_wrapped)
        self.assertEqual(parsed.articles[0].title, "Điều 1. Phạm vi điều chỉnh")
        self.assertEqual(
            parsed.articles[0].clauses[0].text,
            "Nghị định này quy định chi tiết một số điều của Luật Lâm nghiệp về quản lý rừng.",
        )
        self.assertEqual(
            [c.text for c in parsed.articles[1].clauses],
            ["1. Cơ quan nhà nước có thẩm quyền.", "2. Tổ chức, cá nhân có liên quan."],
        )


class SplitLongClauseTest(unittest.TestCase):
    def test_short_clause_unchanged(self):
        self.assertEqual(split_long_clause("1. Ngắn."), ["1. Ngắn."])

    def test_long_clause_split_at_quoted_articles_with_lead_in(self):
        lead = "3. Sửa đổi, bổ sung Mục 2 Chương III như sau:"
        articles = [
            f"“Điều {n}. Tiêu đề Điều {n}\n" + "\n".join(f"{k}. " + ("nội dung " * 40).strip() + "." for k in range(1, 4))
            for n in range(10, 16)
        ]
        text = "\n".join([lead, *articles])
        self.assertGreater(len(text), legal_parser.MAX_CHUNK_CHARS)
        parts = split_long_clause(text)
        self.assertGreater(len(parts), 1)
        self.assertTrue(parts[0].startswith(lead))
        for part in parts:
            self.assertLessEqual(len(part), legal_parser.MAX_CHUNK_CHARS)
        for part in parts[1:]:
            lines = part.split("\n")
            self.assertEqual(lines[0], lead)
            self.assertIn(legal_parser.OMISSION, lines[:3])
            self.assertTrue(part.split(f"{legal_parser.OMISSION}\n", 1)[1].startswith("“Điều"), "cắt ở đầu Điều được trích")
        bodies = [parts[0]] + [p.split(f"{legal_parser.OMISSION}\n", 1)[1] for p in parts[1:]]
        self.assertEqual("\n".join(bodies), text)


if __name__ == "__main__":
    unittest.main()
