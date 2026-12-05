import re
import unittest

import _support
import json_to_milvus
from json_to_milvus import IngestError, TokenizerAdapter, chunk_windows, plan_windows, row_values, split_windows


class WhitespaceTokenizer(TokenizerAdapter):
    """Tokenizer giả: mỗi cụm không chứa khoảng trắng là một token, cộng 2 token đặc biệt (như [CLS] [SEP])."""

    SPECIAL = 2

    def spans(self, text):
        return [(m.start(), m.end()) for m in re.finditer(r"\S+", text)]

    def count(self, text):
        return len(self.spans(text)) + self.SPECIAL


TOK = WhitespaceTokenizer()
HEADER = "Luật Lâm nghiệp số 16/2017/QH14 | Điều 20. Thẩm quyền | Khoản 2"


def body_of(window, header=HEADER):
    prefix = f"{header}\n"
    assert window.startswith(prefix), window[:80]
    return window[len(prefix):].split()


class SplitWindowsTest(unittest.TestCase):
    def test_short_chunk_is_one_window(self):
        body = "Chủ rừng phải bảo vệ rừng."
        self.assertEqual(split_windows(HEADER, body, TOK, max_tokens=128), [f"{HEADER}\n{body}"])

    def test_long_chunk_windows_fit_limit_overlap_and_cover_all_tokens(self):
        words = [f"từ{i}" for i in range(300)]
        body = " ".join(words)
        max_tokens, overlap = 40, 8
        windows = split_windows(HEADER, body, TOK, max_tokens=max_tokens, overlap=overlap)
        self.assertGreater(len(windows), 1)
        rebuilt = []
        for i, window in enumerate(windows):
            self.assertLessEqual(TOK.count(window), max_tokens)
            part = body_of(window)
            if i:
                previous = body_of(windows[i - 1])
                self.assertEqual(part[:overlap], previous[-overlap:], "hai cửa sổ liền nhau gối đúng overlap token")
                part = part[overlap:]
            rebuilt.extend(part)
        self.assertEqual(rebuilt, words, "không token nào bị mất")

    def test_long_header_is_shortened(self):
        header = " ".join(f"h{i}" for i in range(80))
        windows = split_windows(header, " ".join(["x"] * 200), TOK, max_tokens=64, overlap=4, max_header_tokens=10)
        short = " ".join(f"h{i}" for i in range(10)) + "…"
        for window in windows:
            self.assertTrue(window.startswith(short + "\n"))
            self.assertLessEqual(TOK.count(window), 64)

    def test_budget_smaller_than_overlap_is_an_error(self):
        with self.assertRaises(IngestError):
            split_windows(HEADER, " ".join(["x"] * 100), TOK, max_tokens=20, overlap=16)

    def test_empty_body_is_an_error(self):
        with self.assertRaises(IngestError):
            split_windows(HEADER, "   ", TOK, max_tokens=128)


class PlanTest(unittest.TestCase):
    def test_embedding_text_must_match_header_and_text(self):
        chunk = _support.sample_rows()[0]
        chunk_windows(chunk, TOK, 128, 32)
        chunk["embedding_text"] = "khác"
        with self.assertRaises(IngestError):
            chunk_windows(chunk, TOK, 128, 32)

    def test_plan_stats(self):
        rows = _support.sample_rows()
        rows[0]["text"] = " ".join(["rừng"] * 100)
        rows[0]["embedding_text"] = f"{rows[0]['embedding_text'].split(chr(10))[0]}\n{rows[0]['text']}"
        plan, stats = plan_windows(rows, TOK, max_tokens=48, overlap=8)
        self.assertEqual(stats["chunks"], len(rows))
        self.assertEqual(stats["windows"], len(plan))
        self.assertEqual(stats["chunks_over_limit"], 1)
        self.assertGreater(stats["windows"], len(rows))
        first = [p for p in plan if p[0]["chunk_id"] == rows[0]["chunk_id"]]
        self.assertEqual([p[1] for p in first], list(range(len(first))))
        self.assertTrue(all(p[2] == len(first) for p in first))

    def test_real_corpus_windows_fit(self):
        chunks = _support.real_corpus()["corpus"]["chunks"]
        plan, stats = plan_windows(chunks, TOK, max_tokens=128, overlap=32)
        self.assertEqual({p[0]["chunk_id"] for p in plan}, {c["chunk_id"] for c in chunks})
        for _, _, _, text in plan:
            self.assertLessEqual(TOK.count(text), 128)


class RowValuesTest(unittest.TestCase):
    def test_row_has_window_fields(self):
        chunk = _support.sample_rows()[0]
        row = row_values(chunk, 1, 3, "cửa sổ")
        self.assertEqual((row["window_index"], row["window_count"], row["window_text"]), (1, 3, "cửa sổ"))
        self.assertEqual(row["chunk_id"], chunk["chunk_id"])
        self.assertEqual(row["issuing_authority"], "")
        self.assertEqual(set(json_to_milvus.CHUNK_VARCHAR_FIELDS) - set(row), set())

    def test_oversized_field_is_an_error(self):
        chunk = _support.sample_rows()[0]
        chunk["citation"] = "x" * 3000
        with self.assertRaises(IngestError):
            row_values(chunk, 0, 1, "")


if __name__ == "__main__":
    unittest.main()
