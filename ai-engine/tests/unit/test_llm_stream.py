"""Bộ lọc <think> và parser SSE dùng khi stream câu trả lời."""

import sys
import types
import unittest
from unittest import mock

import _support  # noqa: F401

config = types.ModuleType("src.config")
config.settings = types.SimpleNamespace()
with mock.patch.dict(sys.modules, {"src.config": config}):
    sys.modules.pop("src.services.llm_service", None)
    from src.services.llm_service import ReasoningFilter, iter_sse_data
    sys.modules.pop("src.services.llm_service", None)


def run(chunks):
    f = ReasoningFilter()
    return "".join(f.feed(c) for c in chunks) + f.flush()


class ReasoningFilterTest(unittest.TestCase):
    def test_plain_text_passes(self):
        self.assertEqual(run(["Điều ", "5 quy định"]), "Điều 5 quy định")

    def test_think_block_split_across_chunks(self):
        self.assertEqual(run(["<th", "ink>nháp", " dài</thi", "nk>\n\nTrả lời"]), "Trả lời")

    def test_unclosed_think_is_dropped(self):
        self.assertEqual(run(["<think>đang nghĩ"]), "")

    def test_partial_tag_at_end_is_kept_text(self):
        self.assertEqual(run(["a <th"]), "a <th")


class IterSseDataTest(unittest.TestCase):
    def test_parses_until_done(self):
        lines = [b'data: {"a": 1}\n', b"\n", b": ping\n", b'data: {"a": 2}\n', b"data: [DONE]\n", b'data: {"a": 3}\n']
        self.assertEqual([d["a"] for d in iter_sse_data(lines)], [1, 2])


if __name__ == "__main__":
    unittest.main()
