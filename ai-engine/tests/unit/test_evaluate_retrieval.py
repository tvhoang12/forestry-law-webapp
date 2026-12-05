import json
import tempfile
import unittest
from pathlib import Path

import _support
import evaluate_retrieval as ev


class EvalSetTest(unittest.TestCase):
    def write(self, rows):
        handle = tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False, encoding="utf-8")
        with handle:
            for row in rows:
                handle.write(json.dumps(row, ensure_ascii=False) + "\n")
        self.addCleanup(Path(handle.name).unlink)
        return Path(handle.name)

    def test_bundled_eval_set_is_valid(self):
        items = ev.load_eval_set(ev.DEFAULT_EVAL)
        kinds = {i.kind for i in items}
        self.assertEqual(kinds, set(ev.KINDS))
        self.assertGreaterEqual(len(items), 30)

    def test_rejects_bad_rows(self):
        good = {"id": "a", "kind": "semantic", "question": "Rừng là gì?", "expected": [{"document_id": "d", "article_no": "1"}]}
        with self.assertRaises(ev.EvaluationError):
            ev.load_eval_set(self.write([good, dict(good)]))  # id trùng
        with self.assertRaises(ev.EvaluationError):
            ev.load_eval_set(self.write([dict(good, kind="out_of_scope")]))  # ngoài phạm vi mà có nhãn
        with self.assertRaises(ev.EvaluationError):
            ev.load_eval_set(self.write([dict(good, expected=[])]))  # trong phạm vi mà không có nhãn


class LexicalEvaluationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = ev.load_eval_set(ev.DEFAULT_EVAL)
        cls.index, ranker = ev.lexical_ranker(_support.real_corpus()["corpus"], ev.DEFAULT_MIN_LEXICAL_COVERAGE)
        cls.results = ev.evaluate(cls.items, ranker)

    def test_labels_exist_in_corpus(self):
        self.assertEqual(ev.check_labels(self.items, self.index), [])

    def test_out_of_scope_questions_get_empty_context(self):
        metrics = ev.threshold_metrics(self.results, None, ev.DEFAULT_MIN_LEXICAL_COVERAGE, ev.DEFAULT_TOP_K_FREE)
        self.assertEqual(metrics["out_of_scope_rejected"], 1.0)

    def test_citation_questions_rank_cited_article_first(self):
        for result in self.results:
            if result.item.kind == "citation":
                self.assertEqual(result.rank, 1, result.item.id)

    def test_sweep_covers_grid(self):
        rows = ev.sweep(self.results, [None], ev.COVERAGE_GRID, ev.DEFAULT_TOP_K_FREE)
        self.assertEqual(len(rows), len(ev.COVERAGE_GRID))
        rejected = [r["out_of_scope_rejected"] for r in rows]
        self.assertEqual(rejected, sorted(rejected), "ngưỡng càng chặt càng từ chối nhiều")


if __name__ == "__main__":
    unittest.main()
