import unittest

import _support
from src.services.hybrid_ranker import (
    EXAMPLE_MARKER,
    HISTORY_MARKER,
    CorpusIndex,
    CorpusIndexError,
    RankingParams,
    article_ids,
    build_context,
    cited_targets,
    expand_articles,
    group_dense_hits,
    local_places,
    rank_chunks,
    select_top,
    top_k_for_tier,
)

PARAMS = RankingParams(min_similarity=0.45, min_lexical_coverage=0.5, rrf_k=60, lexical_candidates=40,
                       default_document_id="luat_16_2017_qh14")


def make_index() -> CorpusIndex:
    return CorpusIndex.from_rows(_support.sample_rows())


def cid(rows, document_id, article_key, clause_key):
    chunk_id = f"{document_id}::D{article_key}::{clause_key}"
    assert any(r["chunk_id"] == chunk_id for r in rows), chunk_id
    return chunk_id


class FusionTest(unittest.TestCase):
    def setUp(self):
        self.rows = _support.sample_rows()
        self.index = CorpusIndex.from_rows(self.rows)

    def test_group_dense_hits_keeps_best_window_per_chunk(self):
        hits = [("a", 0.5), ("b", 0.6), ("a", 0.7), ("b", 0.1)]
        self.assertEqual(group_dense_hits(hits), [("a", 0.7), ("b", 0.6)])

    def test_rrf_prefers_chunk_found_by_both_retrievers(self):
        fire = cid(self.rows, "luat_16_2017_qh14", "39", "K1")
        forest_types = cid(self.rows, "luat_16_2017_qh14", "5", "K1")
        question = "Chủ rừng phải xây dựng phương án phòng cháy và chữa cháy rừng không?"
        params = RankingParams(min_similarity=0.45, min_lexical_coverage=0.5, rrf_k=60, lexical_candidates=1)
        ranked = rank_chunks(question, [(forest_types, 0.80), (fire, 0.70)], self.index, params)
        self.assertEqual(ranked[0].chunk.chunk_id, fire)
        self.assertEqual(ranked[0].lexical_rank, 1)
        self.assertEqual(ranked[0].dense_rank, 2)
        self.assertTrue(ranked[0].title_match)
        self.assertAlmostEqual(ranked[0].rrf_score, 1 / 62 + 1 / 61 + 1 / 61)
        dense_only = next(c for c in ranked if c.chunk.chunk_id == forest_types)
        self.assertIsNone(dense_only.lexical_rank)
        self.assertFalse(dense_only.title_match)
        self.assertAlmostEqual(dense_only.rrf_score, 1 / 61)

    def test_unknown_chunk_from_milvus_is_an_error(self):
        with self.assertRaises(CorpusIndexError):
            rank_chunks("rừng", [("khong_co::D1::K1", 0.9)], self.index, PARAMS)

    def test_duplicate_chunk_id_rejected(self):
        rows = _support.sample_rows()
        with self.assertRaises(CorpusIndexError):
            CorpusIndex.from_rows(rows + [rows[0]])


class EvidenceThresholdTest(unittest.TestCase):
    def setUp(self):
        self.rows = _support.sample_rows()
        self.index = CorpusIndex.from_rows(self.rows)

    def test_out_of_scope_question_gives_empty_context(self):
        some = self.rows[0]["chunk_id"]
        ranked = rank_chunks("Thủ tục đăng ký kết hôn với người nước ngoài?", [(some, 0.21)], self.index, PARAMS)
        self.assertTrue(ranked, "vẫn có ứng viên, nhưng không đạt ngưỡng")
        self.assertEqual(select_top(ranked, 5), [])
        self.assertEqual(build_context([], {}), ("", []))

    def test_dense_threshold(self):
        target = cid(self.rows, "luat_16_2017_qh14", "4", "K2")
        question = "Hỗ trợ trồng cây bản địa ra sao?"
        passed = select_top(rank_chunks(question, [(target, 0.45)], self.index,
                                        RankingParams(min_similarity=0.45, min_lexical_coverage=1.0)), 5)
        self.assertIn("dense", next(c for c in passed if c.chunk.chunk_id == target).evidence)
        below = select_top(rank_chunks(question, [(target, 0.449)], self.index,
                                       RankingParams(min_similarity=0.45, min_lexical_coverage=1.0)), 5)
        self.assertNotIn(target, [c.chunk.chunk_id for c in below])

    def test_lexical_evidence_without_dense_hits(self):
        ranked = rank_chunks("Diện tích liền vùng của rừng tự nhiên từ bao nhiêu ha?", [], self.index, PARAMS)
        top = select_top(ranked, 5)
        self.assertEqual(top[0].chunk.chunk_id, "nd_156_2018_nd_cp::D4::K2")
        self.assertIn("lexical", top[0].evidence)
        self.assertGreaterEqual(top[0].lexical_coverage, 0.5)


class CitationTest(unittest.TestCase):
    def setUp(self):
        self.rows = _support.sample_rows()
        self.index = CorpusIndex.from_rows(self.rows)

    def test_article_with_document_number_boosts_that_document_only(self):
        ranked = rank_chunks("Điều 4 Nghị định 156/2018/NĐ-CP quy định gì?", [], self.index, PARAMS)
        cited = [c for c in ranked if c.citation_level]
        self.assertEqual({c.chunk.document_id for c in cited}, {"nd_156_2018_nd_cp"})
        self.assertEqual(ranked[0].chunk.document_id, "nd_156_2018_nd_cp")
        self.assertIn("citation", ranked[0].evidence)

    def test_clause_reference_ranks_clause_first(self):
        ranked = rank_chunks("Khoản 2 Điều 4 Nghị định 156 quy định gì?", [], self.index, PARAMS)
        self.assertEqual(ranked[0].chunk.chunk_id, "nd_156_2018_nd_cp::D4::K2")
        self.assertEqual(ranked[0].citation_level, 2)

    def test_article_without_document_uses_default_document(self):
        levels = cited_targets("Điều 4 quy định gì?", self.index, "luat_16_2017_qh14")
        self.assertEqual({self.index.chunks[i].document_id for i in levels}, {"luat_16_2017_qh14"})
        self.assertEqual(cited_targets("Điều 4 quy định gì?", self.index, ""), {})

    def test_embedded_article_matches_only_its_source_law(self):
        price = cited_targets("Điều 75 Luật Giá quy định chuyển tiếp thế nào?", self.index, "luat_16_2017_qh14")
        self.assertEqual({self.index.chunks[i].article_key for i in price}, {"75@luat_16_2023_qh15"})
        forestry = cited_targets("Điều 75 quy định gì?", self.index, "luat_16_2017_qh14")
        self.assertEqual({self.index.chunks[i].article_key for i in forestry}, {"75"})


class TopKAndContextTest(unittest.TestCase):
    def setUp(self):
        self.rows = _support.sample_rows()
        self.index = CorpusIndex.from_rows(self.rows)

    def test_select_top_honors_top_k_without_other_cap(self):
        hits = [(r["chunk_id"], 0.9) for r in self.rows]
        ranked = rank_chunks("rừng", hits, self.index, PARAMS)
        self.assertEqual(len(select_top(ranked, 8)), 8)
        self.assertEqual(len(select_top(ranked, 5)), 5)
        self.assertEqual(len(select_top(ranked, 20)), len(self.rows))
        with self.assertRaises(ValueError):
            select_top(ranked, 0)

    def test_top_k_for_tier(self):
        self.assertEqual(top_k_for_tier("paid", 5, 8), 8)
        self.assertEqual(top_k_for_tier("free", 5, 8), 5)
        self.assertEqual(top_k_for_tier(None, 5, 8), 5)

    def test_context_groups_clauses_by_article_in_document_order(self):
        k3 = cid(self.rows, "luat_16_2017_qh14", "5", "K3")
        lead = cid(self.rows, "luat_16_2017_qh14", "5", "PD")
        decree = cid(self.rows, "nd_156_2018_nd_cp", "4", "K1")
        ranked = rank_chunks("rừng sản xuất", [(k3, 0.9), (decree, 0.8), (lead, 0.7)], self.index,
                             RankingParams(min_similarity=0.5, min_lexical_coverage=1.0))
        selected = [c for c in select_top(ranked, 3)]
        self.assertEqual({c.chunk.chunk_id for c in selected}, {k3, lead, decree})
        notes = {"luat_16_2017_qh14::D5": "Điều này được sửa đổi bởi Luật số 16/2023/QH15."}
        context, references = build_context(selected, notes)
        law_block = context.split("📌 ")[1]
        self.assertTrue(law_block.startswith("[Luật Lâm nghiệp số 16/2017/QH14] Điều 5. Phân loại rừng:"))
        self.assertLess(law_block.index("Căn cứ vào mục đích"), law_block.index("Rừng sản xuất."))
        self.assertIn(HISTORY_MARKER, law_block)
        self.assertNotIn(HISTORY_MARKER, context.split("📌 ")[2])
        self.assertNotIn(EXAMPLE_MARKER, context)

        examples = {"luat_16_2017_qh14::D5": "Ông A trồng keo để bán gỗ."}
        with_example, _ = build_context(selected, notes, examples)
        law_block = with_example.split("📌 ")[1]
        self.assertLess(law_block.index(HISTORY_MARKER), law_block.index(EXAMPLE_MARKER))
        self.assertIn(f"{EXAMPLE_MARKER}:\nÔng A trồng keo để bán gỗ.", law_block)
        self.assertNotIn(EXAMPLE_MARKER, with_example.split("📌 ")[2])
        self.assertEqual(references, [
            "Điều 5. Phân loại rừng (Luật Lâm nghiệp số 16/2017/QH14)",
            "Điều 4. Tiêu chí rừng tự nhiên (Nghị định số 156/2018/NĐ-CP)",
        ])

    def test_short_article_expanded_to_all_clauses(self):
        k3 = cid(self.rows, "luat_16_2017_qh14", "5", "K3")
        all_ids = [r["chunk_id"] for r in self.rows if r["document_id"] == "luat_16_2017_qh14" and r["article_key"] == "5"]
        selected = select_top(rank_chunks("rừng sản xuất", [(k3, 0.9)], self.index,
                                          RankingParams(min_similarity=0.5, min_lexical_coverage=1.0)), 1)
        groups = expand_articles(selected, self.index)
        self.assertEqual({c.chunk_id for c in groups[("luat_16_2017_qh14", "5")]}, set(all_ids))
        kept = expand_articles(selected, self.index, article_max_chars=10)
        self.assertEqual([c.chunk_id for c in kept[("luat_16_2017_qh14", "5")]], [k3])
        self.assertEqual([c.chunk_id for c in expand_articles(selected, None)[("luat_16_2017_qh14", "5")]], [k3])
        context, _ = build_context(selected, {}, corpus=self.index)
        self.assertIn("Căn cứ vào mục đích", context)

    def test_consolidated_amending_articles_skipped_unless_document_named(self):
        amending = dict(_support.DECREE, document_id="nd_42_2026_nd_cp", document_number="42/2026/NĐ-CP",
                        document_label="Nghị định số 42/2026/NĐ-CP", legal_status="amendment_consolidated")
        row = _support.chunk_row(amending, "Điều 44. Sửa đổi, bổ sung khoản 3 Điều 19", "Phần dẫn",
                                 "Mức kinh phí khoán bảo vệ rừng bình quân 1.000.000 đồng/ha/năm.", 1)
        index = CorpusIndex.from_rows(self.rows + [row])
        self.assertEqual(index.superseded, {len(self.rows)})
        params = RankingParams(min_similarity=0.5, min_lexical_coverage=0.5)
        plain = rank_chunks("mức kinh phí khoán bảo vệ rừng", [(row["chunk_id"], 0.9)], index, params)
        self.assertNotIn(row["chunk_id"], [c.chunk.chunk_id for c in plain])
        named = rank_chunks("Nghị định 42/2026 quy định mức kinh phí khoán bảo vệ rừng", [(row["chunk_id"], 0.9)], index, params)
        self.assertEqual(select_top(named, 1)[0].chunk.chunk_id, row["chunk_id"])

    def test_future_and_related_domain_documents_rank_below_forestry_in_force(self):
        future = dict(_support.DECREE, document_id="tt_63_2026_tt_bnnmt", document_number="63/2026/TT-BNNMT",
                      document_label="Thông tư số 63/2026/TT-BNNMT", document_title="Quy định chi tiết Luật Lâm nghiệp",
                      legal_status="not_yet_in_force")
        other = dict(_support.DECREE, document_id="luat_72_2020_qh14", document_number="72/2020/QH14",
                     document_label="Luật Bảo vệ môi trường", document_title="Luật Bảo vệ môi trường")
        rows = [_support.chunk_row(d, "Điều 9. Khoán bảo vệ", "Khoản 1", "Mức khoán bảo vệ bình quân hằng năm.", 80 + i)
                for i, d in enumerate([future, other])]
        index = CorpusIndex.from_rows(self.rows + rows)
        target = cid(self.rows, "luat_16_2017_qh14", "4", "K1")
        hits = [(rows[0]["chunk_id"], 0.95), (rows[1]["chunk_id"], 0.94), (target, 0.90)]
        order = [c.chunk.chunk_id for c in rank_chunks("qqq", hits, index, PARAMS)]
        self.assertLess(order.index(target), order.index(rows[0]["chunk_id"]))
        self.assertLess(order.index(target), order.index(rows[1]["chunk_id"]))

    def test_expired_and_reference_documents_rank_below_in_force(self):
        docs = [dict(_support.DECREE, document_id=f"tt_{n}_2023_tt_bnnptnt", document_number=f"{n}/2023/TT-BNNPTNT",
                     document_label=f"Thông tư số {n}/2023/TT-BNNPTNT", document_title="Quy định về lâm nghiệp",
                     legal_status=status)
                for n, status in ((20, "expired"), (21, "reference"))]
        rows = [_support.chunk_row(d, "Điều 9. Khoán bảo vệ", "Khoản 1", "Mức khoán bảo vệ bình quân hằng năm.", 80 + i)
                for i, d in enumerate(docs)]
        index = CorpusIndex.from_rows(self.rows + rows)
        target = cid(self.rows, "luat_16_2017_qh14", "4", "K1")
        hits = [(rows[0]["chunk_id"], 0.95), (rows[1]["chunk_id"], 0.94), (target, 0.90)]
        order = [c.chunk.chunk_id for c in rank_chunks("qqq", hits, index, PARAMS)]
        self.assertLess(order.index(target), order.index(rows[0]["chunk_id"]))
        self.assertLess(order.index(target), order.index(rows[1]["chunk_id"]))

    def test_asked_province_ranks_first_and_other_provinces_last(self):
        docs = [dict(_support.DECREE, document_id=f"nq_{n}_2025_nq_hdnd_{slug}", document_number=f"{n}/2025/NQ-HĐND",
                     document_label=f"Nghị quyết số {n}/2025/NQ-HĐND của Hội đồng nhân dân tỉnh {name}",
                     document_title="Quy định về rừng trồng", province=name)
                for n, slug, name in ((15, "dong_nai", "Đồng Nai"), (73, "ha_tinh", "Hà Tĩnh"))]
        rows = [_support.chunk_row(d, "Điều 2. Rừng trồng", "Khoản 1", "Quy định về rừng trồng trên địa bàn.", 90 + i)
                for i, d in enumerate(docs)]
        index = CorpusIndex.from_rows(self.rows + rows)
        target = cid(self.rows, "luat_16_2017_qh14", "4", "K1")
        hits = [(rows[1]["chunk_id"], 0.95), (target, 0.94), (rows[0]["chunk_id"], 0.90)]
        order = [c.chunk.chunk_id for c in rank_chunks("Ở Đồng Nai quy định gì về rừng trồng?", hits, index, PARAMS)]
        self.assertLess(order.index(rows[0]["chunk_id"]), order.index(target))
        self.assertLess(order.index(target), order.index(rows[1]["chunk_id"]))

    def test_title_head_phrase_in_question_is_evidence(self):
        doc = dict(_support.DECREE, document_id="nd_9_2026_nd_cp", document_number="9/2026/NĐ-CP",
                   document_label="Nghị định số 9/2026/NĐ-CP", document_title="Quy định về lâm nghiệp")
        row = _support.chunk_row(doc, "Điều 23. Thẩm quyền giao rừng, cho thuê rừng, thu hồi rừng", "Khoản 2",
                                 "Chủ tịch Ủy ban nhân dân cấp xã quyết định.", 95)
        index = CorpusIndex.from_rows(self.rows + [row])
        ranked = {c.chunk.chunk_id: c for c in rank_chunks("Thẩm quyền giao rừng cho hộ gia đình thuộc về ai?", [], index, PARAMS)}
        self.assertIn("title", ranked[row["chunk_id"]].evidence)

    def test_title_shared_by_many_documents_is_not_a_title_match(self):
        docs = [_support.LAW, _support.DECREE, _support.PRICE_LAW]
        extra = [_support.chunk_row(d, "Điều 2. Đối tượng áp dụng", "Khoản 1", "Luật này áp dụng đối với cơ quan, tổ chức.", 90 + i)
                 for i, d in enumerate(docs)]
        index = CorpusIndex.from_rows(self.rows + extra)
        self.assertFalse(any(index.position_of[r["chunk_id"]] in index.title_terms for r in extra))
        ranked = rank_chunks("Khoanh nuôi áp dụng cho đối tượng nào?", [], index, PARAMS)
        self.assertFalse(any(c.title_match for c in ranked))

    def test_article_ids_include_document(self):
        hits = [(cid(self.rows, "luat_16_2017_qh14", "4", "K1"), 0.9), (cid(self.rows, "nd_156_2018_nd_cp", "4", "K1"), 0.9)]
        selected = select_top(rank_chunks("qqq", hits, self.index, PARAMS), 5)
        self.assertEqual(set(article_ids(selected)), {"luat_16_2017_qh14::D4", "nd_156_2018_nd_cp::D4"})


class LocalPlacesTest(unittest.TestCase):
    def test_places_from_authority_and_title(self):
        self.assertEqual(local_places("Nghị quyết số 02/2025/NQ-HĐND của Hội đồng nhân dân tỉnh Hải Dương",
                                      "Thanh lý rừng trồng trên địa bàn tỉnh Hải Dương (nay thuộc thành phố Hải Phòng)"),
                         ("hải dương", "hải phòng"))
        self.assertIn("tp hcm", local_places("Quyết định số 57/2026/QĐ-CTUBND của Chủ tịch Ủy ban nhân dân thành phố Hồ Chí Minh "
                                             "(hết hiệu lực một phần)", "Phòng cháy rừng"))
        self.assertEqual(local_places("Nghị định số 156/2018/NĐ-CP", "Quy định chi tiết Luật Lâm nghiệp"), ())


if __name__ == "__main__":
    unittest.main()
