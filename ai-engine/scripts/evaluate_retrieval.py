#!/usr/bin/env python3
"""
Đánh giá truy hồi trên bộ câu hỏi có nhãn (mặc định scripts/eval/retrieval_eval.jsonl).

Mỗi dòng của bộ câu hỏi: {"id", "kind", "question", "expected": [{"document_id", "article_no"}, ...]}
  kind = semantic      hỏi theo nội dung, không nêu số Điều;
  kind = citation      nêu rõ Điều (kèm hoặc không kèm văn bản);
  kind = out_of_scope  ngoài phạm vi pháp luật lâm nghiệp, "expected" rỗng: đúng là ngữ cảnh rỗng (từ chối).
Câu trong phạm vi được tính trúng khi một đoạn thuộc Điều nằm trong "expected" xuất hiện.

Hai chế độ:
  service  (mặc định) chạy trong container ai-service, dùng đúng rag_service.rank: Milvus + mô hình embedding
           + BM25 + RRF. Cần Milvus đã nạp collection MILVUS_COLLECTION và mô hình embedding.
  lexical  chạy ngoại tuyến trên file kho corpus/rag_corpus.json, chỉ có BM25 và trích dẫn (không mô hình,
           không Milvus), để hiệu chỉnh RAG_MIN_LEXICAL_COVERAGE.

Kết quả in ra:
  - xếp hạng (không xét ngưỡng): hit@1/3/5/top_k, MRR theo vị trí đoạn đúng đầu tiên;
  - theo ngưỡng hiện hành: tỉ lệ câu trong phạm vi có đoạn đúng trong top_k đoạn đạt ngưỡng,
    tỉ lệ câu trong phạm vi bị từ chối nhầm, tỉ lệ câu ngoài phạm vi bị từ chối đúng;
  - phân bố cosine/độ phủ của đoạn đúng và của đoạn tốt nhất ở câu ngoài phạm vi;
  - bảng quét ngưỡng RAG_MIN_SIMILARITY × RAG_MIN_LEXICAL_COVERAGE và vài cặp gợi ý.
Bộ câu hỏi nhỏ, nên kết quả là căn cứ để chọn ngưỡng chứ không phải số đo chính xác.

Chạy:
  docker compose exec ai-service python -X utf8 scripts/evaluate_retrieval.py [--json /tmp/eval.json]
  python -X utf8 scripts/evaluate_retrieval.py --mode lexical [--corpus corpus/rag_corpus.json]
Lỗi (thiếu file, nhãn trỏ tới Điều không có trong kho, Milvus chưa sẵn sàng) thì thoát mã 1.
"""

import argparse
import json
import statistics
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence, Set, Tuple

SCRIPTS_DIR = Path(__file__).resolve().parent
BASE_DIR = SCRIPTS_DIR.parent
for _path in (str(BASE_DIR), str(SCRIPTS_DIR)):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from src.services import corpus_store  # noqa: E402
from src.services.hybrid_ranker import (  # noqa: E402
    DEFAULT_DOCUMENT_ID,
    DEFAULT_MIN_LEXICAL_COVERAGE,
    DEFAULT_TOP_K_FREE,
    DEFAULT_TOP_K_PAID,
    Candidate,
    CorpusIndex,
    RankingParams,
    rank_chunks,
)

DEFAULT_EVAL = SCRIPTS_DIR / "eval" / "retrieval_eval.jsonl"
DEFAULT_CORPUS = corpus_store.DEFAULT_CORPUS_PATH
KINDS = ("semantic", "citation", "out_of_scope")
SIMILARITY_GRID = [round(0.30 + 0.05 * i, 2) for i in range(9)]  # 0.30 .. 0.70
COVERAGE_GRID = [round(0.40 + 0.05 * i, 2) for i in range(13)]  # 0.40 .. 1.00


class EvaluationError(RuntimeError):
    pass


@dataclass(frozen=True)
class EvalItem:
    id: str
    kind: str
    question: str
    expected: Tuple[Tuple[str, str], ...]

    @property
    def in_scope(self) -> bool:
        return self.kind != "out_of_scope"


@dataclass
class QuestionResult:
    item: EvalItem
    candidates: List[Candidate]
    rank: Optional[int] = None  # vị trí (từ 1) của đoạn đúng đầu tiên trong danh sách xếp hạng
    relevant: Optional[Candidate] = None
    notes: List[str] = field(default_factory=list)


# ------------------------------------------------------------
# Bộ câu hỏi
# ------------------------------------------------------------

def load_eval_set(path: Path) -> List[EvalItem]:
    if not path.is_file():
        raise EvaluationError(f"Không tìm thấy bộ câu hỏi {path}.")
    items: List[EvalItem] = []
    seen: Set[str] = set()
    with path.open(encoding="utf-8") as stream:
        for line_no, line in enumerate(stream, start=1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError as e:
                raise EvaluationError(f"{path}:{line_no}: JSON không hợp lệ ({e}).") from e
            item_id = str(row.get("id") or "").strip()
            kind = row.get("kind")
            question = str(row.get("question") or "").strip()
            expected = row.get("expected")
            if not item_id or item_id in seen:
                raise EvaluationError(f"{path}:{line_no}: id rỗng hoặc trùng ({item_id!r}).")
            if kind not in KINDS:
                raise EvaluationError(f"{path}:{line_no}: kind phải là một trong {KINDS}.")
            if not question:
                raise EvaluationError(f"{path}:{line_no}: question rỗng.")
            if not isinstance(expected, list):
                raise EvaluationError(f"{path}:{line_no}: expected phải là mảng.")
            pairs = []
            for entry in expected:
                doc_id = str((entry or {}).get("document_id") or "").strip()
                article_no = str((entry or {}).get("article_no") or "").strip()
                if not doc_id or not article_no:
                    raise EvaluationError(f"{path}:{line_no}: mỗi phần tử expected cần document_id và article_no.")
                pairs.append((doc_id, article_no))
            if kind == "out_of_scope" and pairs:
                raise EvaluationError(f"{path}:{line_no}: câu out_of_scope không được có expected.")
            if kind != "out_of_scope" and not pairs:
                raise EvaluationError(f"{path}:{line_no}: câu {kind} cần ít nhất một Điều trong expected.")
            seen.add(item_id)
            items.append(EvalItem(item_id, kind, question, tuple(pairs)))
    if not items:
        raise EvaluationError(f"Bộ câu hỏi {path} rỗng.")
    return items


def check_labels(items: Sequence[EvalItem], index: CorpusIndex) -> List[str]:
    """Nhãn trỏ tới Điều không có trong kho thì bộ câu hỏi lệch kho: báo lỗi thay vì tính là trượt."""
    errors = []
    for item in items:
        for doc_id, article_no in item.expected:
            if (doc_id, article_no) not in index.by_article:
                errors.append(f"{item.id}: không có Điều {article_no} của {doc_id} trong kho.")
    return errors


# ------------------------------------------------------------
# Tính toán
# ------------------------------------------------------------

def passes(cand: Candidate, min_similarity: Optional[float], min_coverage: float) -> bool:
    """Cùng quy tắc bằng chứng với hybrid_ranker.rank_chunks, nhưng với ngưỡng tùy chọn để quét."""
    if cand.citation_level:
        return True
    if min_similarity is not None and cand.dense_score is not None and cand.dense_score >= min_similarity:
        return True
    return cand.lexical_coverage >= min_coverage


def is_relevant(item: EvalItem, cand: Candidate) -> bool:
    return (cand.chunk.document_id, cand.chunk.article_no) in item.expected


def evaluate(items: Sequence[EvalItem], ranker: Callable[[str], List[Candidate]]) -> List[QuestionResult]:
    results = []
    for item in items:
        candidates = ranker(item.question)
        result = QuestionResult(item=item, candidates=candidates)
        for position, cand in enumerate(candidates, start=1):
            if is_relevant(item, cand):
                result.rank = position
                result.relevant = cand
                break
        results.append(result)
    return results


def selected(result: QuestionResult, min_similarity: Optional[float], min_coverage: float, top_k: int) -> List[Candidate]:
    return [c for c in result.candidates if passes(c, min_similarity, min_coverage)][:top_k]


def ranking_metrics(results: Sequence[QuestionResult], ks: Sequence[int]) -> Dict[str, float]:
    scoped = [r for r in results if r.item.in_scope]
    if not scoped:
        return {}
    metrics = {f"hit@{k}": sum(1 for r in scoped if r.rank and r.rank <= k) / len(scoped) for k in ks}
    metrics["mrr"] = sum(1.0 / r.rank for r in scoped if r.rank) / len(scoped)
    metrics["questions"] = len(scoped)
    return metrics


def threshold_metrics(
    results: Sequence[QuestionResult], min_similarity: Optional[float], min_coverage: float, top_k: int
) -> Dict[str, float]:
    scoped = [r for r in results if r.item.in_scope]
    outside = [r for r in results if not r.item.in_scope]
    hit = rejected = 0
    for r in scoped:
        chosen = selected(r, min_similarity, min_coverage, top_k)
        if not chosen:
            rejected += 1
        elif any(is_relevant(r.item, c) for c in chosen):
            hit += 1
    outside_rejected = sum(1 for r in outside if not selected(r, min_similarity, min_coverage, top_k))
    return {
        "in_scope_hit": hit / len(scoped) if scoped else 0.0,
        "in_scope_rejected": rejected / len(scoped) if scoped else 0.0,
        "out_of_scope_rejected": outside_rejected / len(outside) if outside else 0.0,
    }


def sweep(
    results: Sequence[QuestionResult], similarities: Sequence[Optional[float]], coverages: Sequence[float], top_k: int
) -> List[Dict[str, float]]:
    rows = []
    for sim in similarities:
        for cov in coverages:
            row = {"min_similarity": sim, "min_lexical_coverage": cov}
            row.update(threshold_metrics(results, sim, cov, top_k))
            rows.append(row)
    return rows


def suggestions(rows: Sequence[Dict[str, float]], limit: int = 5) -> List[Dict[str, float]]:
    """Ưu tiên từ chối đúng câu ngoài phạm vi, rồi tỉ lệ trúng; hòa thì chọn ngưỡng chặt hơn."""
    return sorted(
        rows,
        key=lambda r: (
            -(r["out_of_scope_rejected"] + r["in_scope_hit"]),
            -r["out_of_scope_rejected"],
            -(r["min_similarity"] or 0.0),
            -r["min_lexical_coverage"],
        ),
    )[:limit]


def _distribution(values: Sequence[float]) -> str:
    if not values:
        return "không có"
    return (
        f"n={len(values)} min={min(values):.3f} p50={statistics.median(values):.3f} "
        f"max={max(values):.3f}"
    )


def _fmt(value: Optional[float]) -> str:
    return "-" if value is None else f"{value:.3f}"


# ------------------------------------------------------------
# Nguồn xếp hạng
# ------------------------------------------------------------

def lexical_ranker(corpus: Dict[str, object], min_coverage: float):
    """Kho dựng từ file kho rag_corpus_v3, đúng các trường mà dòng window_index = 0 của Milvus mang."""
    import json_to_milvus

    rows = [json_to_milvus.row_values(chunk, 0, 1, "") for chunk in corpus["chunks"]]
    index = CorpusIndex.from_rows(rows)
    params = RankingParams(min_similarity=1.0, min_lexical_coverage=min_coverage, default_document_id=DEFAULT_DOCUMENT_ID)
    return index, (lambda question: rank_chunks(question, [], index, params))


def service_ranker():
    from src.services.embedding_service import embedding_service
    from src.services.rag_service import rag_service

    embedding_service.initialize()
    if not embedding_service.is_ready:
        raise EvaluationError("Mô hình embedding chưa nạp xong.")
    if not rag_service.ensure_milvus_connected() or not rag_service.ensure_collection_loaded():
        raise EvaluationError(f"Collection Milvus chưa sẵn sàng: {rag_service.health.get('corpus_error')}")
    return rag_service.corpus_index(), rag_service.rank


# ------------------------------------------------------------
# Báo cáo
# ------------------------------------------------------------

def print_report(
    results: Sequence[QuestionResult],
    mode: str,
    min_similarity: Optional[float],
    min_coverage: float,
    top_k_free: int,
    top_k_paid: int,
    rows: Sequence[Dict[str, float]],
) -> None:
    print(f"\n=== Từng câu (chế độ {mode}; ngưỡng cosine {_fmt(min_similarity)}, độ phủ {min_coverage:.2f}) ===")
    for r in results:
        top = r.candidates[0] if r.candidates else None
        chosen = selected(r, min_similarity, min_coverage, top_k_free)
        if r.item.in_scope:
            rel = r.relevant
            status = "TRÚNG" if any(is_relevant(r.item, c) for c in chosen) else ("TỪ CHỐI" if not chosen else "TRƯỢT")
            print(
                f"[{r.item.id}] {status:<8} hạng={r.rank or '-':<3} "
                f"cos={_fmt(rel.dense_score if rel else None)} phủ={_fmt(rel.lexical_coverage if rel else None)} "
                f"đầu={top.chunk.chunk_id if top else '-'} | {r.item.question}"
            )
        else:
            best_dense = max((c.dense_score for c in r.candidates if c.dense_score is not None), default=None)
            best_cov = max((c.lexical_coverage for c in r.candidates), default=None)
            status = "TỪ CHỐI" if not chosen else f"LỌT {len(chosen)} đoạn"
            print(
                f"[{r.item.id}] {status:<8} cos_max={_fmt(best_dense)} phủ_max={_fmt(best_cov)} "
                f"đầu={chosen[0].chunk.chunk_id if chosen else '-'} | {r.item.question}"
            )

    ks = sorted({1, 3, 5, top_k_free, top_k_paid})
    print("\n=== Xếp hạng (không xét ngưỡng), câu trong phạm vi ===")
    for kind in ("all", "semantic", "citation"):
        subset = [r for r in results if r.item.in_scope and (kind == "all" or r.item.kind == kind)]
        metrics = ranking_metrics(subset, ks)
        if metrics:
            parts = " ".join(f"{name}={metrics[name]:.3f}" for name in [f"hit@{k}" for k in ks] + ["mrr"])
            print(f"{kind:<9} n={int(metrics['questions']):<3} {parts}")

    print("\n=== Theo ngưỡng hiện hành ===")
    for top_k in sorted({top_k_free, top_k_paid}):
        m = threshold_metrics(results, min_similarity, min_coverage, top_k)
        print(
            f"top_k={top_k}: trúng {m['in_scope_hit']:.3f}, từ chối nhầm {m['in_scope_rejected']:.3f}, "
            f"từ chối đúng câu ngoài phạm vi {m['out_of_scope_rejected']:.3f}"
        )

    rel_dense = [r.relevant.dense_score for r in results if r.item.in_scope and r.relevant and r.relevant.dense_score is not None]
    rel_cov = [r.relevant.lexical_coverage for r in results if r.item.in_scope and r.relevant]
    oos = [r for r in results if not r.item.in_scope]
    oos_dense = [d for d in (max((c.dense_score for c in r.candidates if c.dense_score is not None), default=None) for r in oos) if d is not None]
    oos_cov = [max((c.lexical_coverage for c in r.candidates), default=0.0) for r in oos]
    print("\n=== Phân bố điểm ===")
    print(f"cosine của đoạn đúng (trong phạm vi):     {_distribution(rel_dense)}")
    print(f"cosine cao nhất (ngoài phạm vi):          {_distribution(oos_dense)}")
    print(f"độ phủ của đoạn đúng (trong phạm vi):     {_distribution(rel_cov)}")
    print(f"độ phủ cao nhất (ngoài phạm vi):          {_distribution(oos_cov)}")

    print(f"\n=== Quét ngưỡng (top_k={top_k_free}) ===")
    print("cosine  độ_phủ  trúng  từ_chối_nhầm  từ_chối_đúng_ngoài_phạm_vi")
    for row in rows:
        print(
            f"{_fmt(row['min_similarity']):>6}  {row['min_lexical_coverage']:.2f}    {row['in_scope_hit']:.3f}  "
            f"{row['in_scope_rejected']:.3f}         {row['out_of_scope_rejected']:.3f}"
        )
    print("\nGợi ý (ưu tiên từ chối đúng + trúng, hòa thì chặt hơn):")
    for row in suggestions(rows):
        print(
            f"  RAG_MIN_SIMILARITY={_fmt(row['min_similarity'])} RAG_MIN_LEXICAL_COVERAGE={row['min_lexical_coverage']:.2f} "
            f"-> trúng {row['in_scope_hit']:.3f}, từ chối đúng {row['out_of_scope_rejected']:.3f}"
        )


def results_json(results: Sequence[QuestionResult], top_n: int = 5) -> List[Dict[str, object]]:
    payload = []
    for r in results:
        payload.append({
            "id": r.item.id,
            "kind": r.item.kind,
            "question": r.item.question,
            "expected": [{"document_id": d, "article_no": a} for d, a in r.item.expected],
            "rank": r.rank,
            "relevant": r.relevant.as_match() if r.relevant else None,
            "top": [c.as_match() for c in r.candidates[:top_n]],
        })
    return payload


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Đánh giá truy hồi: hit@k, MRR, quét ngưỡng bằng chứng.")
    parser.add_argument("--mode", choices=("service", "lexical"), default="service")
    parser.add_argument("--eval", type=Path, default=DEFAULT_EVAL, help="Bộ câu hỏi JSONL có nhãn.")
    parser.add_argument("--corpus", type=Path, default=DEFAULT_CORPUS, help="File kho rag_corpus_v3 (chế độ lexical).")
    parser.add_argument("--json", type=Path, help="Ghi chi tiết từng câu và bảng quét ra file JSON.")
    args = parser.parse_args(argv)

    try:
        items = load_eval_set(args.eval)
        if args.mode == "service":
            from src.config import settings

            min_similarity: Optional[float] = settings.RAG_MIN_SIMILARITY
            min_coverage = settings.RAG_MIN_LEXICAL_COVERAGE
            top_k_free, top_k_paid = settings.RAG_TOP_K_FREE, settings.RAG_TOP_K_PAID
            index, ranker = service_ranker()
            similarities: List[Optional[float]] = list(SIMILARITY_GRID)
        else:
            min_similarity = None
            min_coverage = DEFAULT_MIN_LEXICAL_COVERAGE
            top_k_free, top_k_paid = DEFAULT_TOP_K_FREE, DEFAULT_TOP_K_PAID
            import json_to_milvus

            try:
                corpus = json_to_milvus.load_corpus(args.corpus)
            except json_to_milvus.IngestError as e:
                raise EvaluationError(str(e)) from e
            index, ranker = lexical_ranker(corpus, min_coverage)
            similarities = [None]
        errors = check_labels(items, index)
        if errors:
            raise EvaluationError("Bộ câu hỏi lệch kho:\n  " + "\n  ".join(errors))
        results = evaluate(items, ranker)
    except EvaluationError as e:
        print(f"LỖI: {e}", file=sys.stderr)
        return 1

    rows = sweep(results, similarities, COVERAGE_GRID, top_k_free)
    print_report(results, args.mode, min_similarity, min_coverage, top_k_free, top_k_paid, rows)
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        with args.json.open("w", encoding="utf-8") as stream:
            json.dump(
                {
                    "mode": args.mode,
                    "min_similarity": min_similarity,
                    "min_lexical_coverage": min_coverage,
                    "top_k_free": top_k_free,
                    "top_k_paid": top_k_paid,
                    "questions": results_json(results),
                    "sweep": list(rows),
                },
                stream,
                ensure_ascii=False,
                indent=2,
            )
        print(f"\nĐã ghi chi tiết: {args.json}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
