#!/usr/bin/env python3
"""Đánh giá mô hình sinh trên chính đồ thị đa tác tử và kho RAG của hệ thống.

  run:     chạy bộ câu hỏi với mô hình đang phục vụ tại TUNNEL_API_URL / TUNNEL_MODEL_NAME, ghi JSON.
  compare: gộp nhiều tệp JSON của lệnh run và in bảng Markdown các độ đo.
"""

import argparse
import asyncio
import contextvars
import json
import re
import statistics
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

SCRIPTS_DIR = Path(__file__).resolve().parent
BASE_DIR = SCRIPTS_DIR.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

RETRIEVAL_SET = SCRIPTS_DIR / "eval" / "retrieval_eval.jsonl"
DIALOGUE_SET = SCRIPTS_DIR / "eval" / "llm_eval_dialogues.jsonl"

CITE = re.compile(r"\bđiều\s+(\d+[a-z]?)\b", re.IGNORECASE)
REFUSAL = re.compile(
    r"không tìm thấy|không có quy định|không quy định|chưa có quy định|không đề cập|không có thông tin|"
    r"không có điều khoản|nằm ngoài phạm vi|ngoài phạm vi|chỉ tra cứu|không thuộc phạm vi|không chứa",
    re.IGNORECASE,
)
BOILERPLATE = re.compile(
    r"văn bản mới nhất|liên hệ (?:với )?cơ quan có thẩm quyền|pháp luật có thể đã thay đổi|tham khảo thêm",
    re.IGNORECASE,
)
RAW_HEADING = re.compile(r"^\s*\**(?:what|who|when|where|why|how)\**\s*:", re.IGNORECASE | re.MULTILINE)
CJK = re.compile(r"[぀-ヿ一-鿿가-힯]")
THINK_LEAK = re.compile(r"</?think>|<\|channel\|>|<\|start\|>|<start_of_turn>|<end_of_turn>")


def load_jsonl(path: Path) -> List[Dict[str, Any]]:
    with path.open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def cited_articles(text: str) -> List[str]:
    return [m.lower() for m in CITE.findall(text or "")]


def format_ok(answer: str) -> bool:
    if not answer or THINK_LEAK.search(answer):
        return False
    return (
        not BOILERPLATE.search(answer)
        and not RAW_HEADING.search(answer)
        and not CJK.search(answer)
    )


CURRENT_CALLS: contextvars.ContextVar = contextvars.ContextVar("eval_calls", default=None)


class CallRecorder:
    def __init__(self, service):
        self.service = service
        self.original = service.generate
        self.calls: List[Dict[str, Any]] = []
        service.generate = self.generate

    def generate(self, *args, **kwargs):
        started = time.perf_counter()
        result = self.original(*args, **kwargs)
        prompt = kwargs.get("prompt", args[0] if args else "")
        system = kwargs.get("system_instruction", args[1] if len(args) > 1 else "")
        bucket = CURRENT_CALLS.get()
        (bucket if bucket is not None else self.calls).append({
            "role": kwargs.get("role", "synthesis"),
            "system": system,
            "prompt": prompt,
            "history": kwargs.get("history") or [],
            "max_tokens": kwargs.get("max_tokens"),
            "text": result.text,
            "seconds": round(time.perf_counter() - started, 3),
            "prompt_tokens": result.prompt_tokens,
            "completion_tokens": result.completion_tokens,
            "finish_reason": result.finish_reason,
        })
        return result

    def take(self) -> List[Dict[str, Any]]:
        calls, self.calls = self.calls, []
        return calls


def retrieved_articles(rag_service, query: str, top_k: int) -> List[List[str]]:
    from src.services.hybrid_ranker import select_top

    selected = select_top(rag_service.rank(query), top_k)
    seen: List[List[str]] = []
    for cand in selected:
        pair = [cand.chunk.document_id, str(cand.chunk.article_no).lower()]
        if pair not in seen:
            seen.append(pair)
    return seen


def auditor_json_ok(text: str) -> bool:
    match = re.search(r"\{.*\}", text or "", re.DOTALL)
    if not match:
        return False
    try:
        return isinstance(json.loads(match.group(0)).get("passed"), bool)
    except (ValueError, AttributeError):
        return False


async def one_turn(service, recorder, rag_service, top_k, question, history, session_id="llm-eval"):
    calls: List[Dict[str, Any]] = []
    CURRENT_CALLS.set(calls)
    started = time.perf_counter()
    error = None
    try:
        res = await service.chat(question=question, session_id=session_id, user_tier="paid", history=history)
    except Exception as e:  # noqa: BLE001
        res, error = {}, f"{type(e).__name__}: {e}"
    seconds = round(time.perf_counter() - started, 3)
    answer = res.get("answer", "")
    rewritten = res.get("rewritten_query") or question
    articles = retrieved_articles(rag_service, rewritten, top_k) if not error else []
    return {
        "question": question,
        "answer": answer,
        "rewritten_query": rewritten,
        "context": res.get("context", ""),
        "retrieved": articles,
        "error": error,
        "seconds": seconds,
        "calls": calls,
    }


def score_turn(turn: Dict[str, Any], kind: str, expected: Sequence[Dict[str, str]]) -> Dict[str, Any]:
    answer = turn["answer"]
    ok = not turn["error"] and bool(answer.strip())
    cites = cited_articles(answer)
    context = turn["context"]
    context_cites = set(cited_articles(context))
    expected_pairs = [[e["document_id"], str(e["article_no"]).lower()] for e in expected]
    in_context = any(pair in turn["retrieved"] for pair in expected_pairs)
    router = next((c["text"] for c in turn["calls"] if c["role"] == "router"), None)
    auditor = [c["text"] for c in turn["calls"] if c["role"] == "auditor"]
    s: Dict[str, Any] = {
        "ok": ok,
        "format_ok": ok and format_ok(answer),
        "cites": cites,
        "grounded": ok and all(c in context_cites for c in cites),
        "refused": ok and bool(REFUSAL.search(answer)),
        "expected_in_context": in_context,
        "cites_expected": ok and any(pair[1] in cites for pair in expected_pairs),
        "auditor_json": [auditor_json_ok(t) for t in auditor],
    }
    if router is not None:
        routed_chitchat = "chitchat" in router.lower() and "legal_qa" not in router.lower()
        s["router_ok"] = routed_chitchat == (kind == "chitchat")
        s["router_clean"] = router.strip().strip("'\".").lower() in ("legal_qa", "chitchat")
    return s


async def run(args) -> Dict[str, Any]:
    from src.config import settings
    from src.services.llm_service import llm_service
    from src.services.multi_agent_graph import multi_agent_service
    from src.services.rag_service import rag_service

    rag_service.initialize()
    multi_agent_service.initialize()
    recorder = CallRecorder(llm_service)
    top_k = settings.RAG_TOP_K_PAID
    sem = asyncio.Semaphore(max(1, args.workers))

    async def single(row):
        async with sem:
            turn = await one_turn(multi_agent_service, recorder, rag_service, top_k, row["question"], [],
                                  f"llm-eval-{row['id']}")
        print(f"{row['id']}: {turn['seconds']}s {'ERR ' + turn['error'] if turn['error'] else ''}", flush=True)
        return {"id": row["id"], "kind": row["kind"], "expected": row["expected"], "turns": [turn],
                "score": score_turn(turn, row["kind"], row["expected"])}

    async def dialogue(row):
        history: List[Dict[str, str]] = []
        turns = []
        async with sem:
            for question in row["turns"]:
                turn = await one_turn(multi_agent_service, recorder, rag_service, top_k, question, list(history),
                                      f"llm-eval-{row['id']}")
                turns.append(turn)
                history += [{"role": "user", "content": question},
                            {"role": "assistant", "content": turn["answer"] or "..."}]
        print(f"{row['id']}: {sum(t['seconds'] for t in turns):.1f}s", flush=True)
        return {"id": row["id"], "kind": row["kind"], "expected": row["expected"], "turns": turns,
                "score": score_turn(turns[-1], row["kind"], row["expected"])}

    items = await asyncio.gather(*([single(r) for r in load_jsonl(RETRIEVAL_SET)]
                                   + [dialogue(r) for r in load_jsonl(DIALOGUE_SET)]))

    return {"workers": args.workers, "model": settings.TUNNEL_MODEL_NAME, "finished_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "top_k": top_k, "items": items}


def ratio(values: List[bool]) -> Optional[float]:
    return round(sum(values) / len(values), 4) if values else None


def pct(values: Sequence[float], q: float) -> Optional[float]:
    xs = sorted(values)
    if not xs:
        return None
    k = (len(xs) - 1) * q
    lo, hi = int(k), min(int(k) + 1, len(xs) - 1)
    return round(xs[lo] + (xs[hi] - xs[lo]) * (k - lo), 2)


def summarize(data: Dict[str, Any]) -> Dict[str, Any]:
    items = data["items"]
    legal = [i for i in items if i["kind"] in ("semantic", "citation")]
    oos = [i for i in items if i["kind"] == "out_of_scope"]
    follow = [i for i in items if i["kind"] == "followup"]
    chit = [i for i in items if i["kind"] == "chitchat"]
    answered = [i for i in items if i["kind"] != "chitchat"]
    turns = [t for i in items for t in i["turns"]]
    synth = [c for t in turns for c in t["calls"] if c["role"] == "synthesis" and c["seconds"] > 0]
    citable = [i for i in legal + follow if i["score"]["expected_in_context"]]
    routed = [i["score"]["router_ok"] for i in items if "router_ok" in i["score"]]
    audits = [ok for i in items for ok in i["score"]["auditor_json"]]
    def cnt(values: List[bool]) -> List[int]:
        return [sum(1 for v in values if v), len(values)]

    counts = {
        "citation": cnt([i["score"]["cites_expected"] for i in citable]),
        "grounded": cnt([i["score"]["grounded"] for i in answered]),
        "refusal": cnt([i["score"]["refused"] for i in oos]),
        "false_refusal": cnt([i["score"]["refused"] and not i["score"]["cites"] for i in citable]),
        "format": cnt([i["score"]["format_ok"] for i in answered]),
        "router": cnt(routed),
        "auditor_json": cnt(audits),
        "rewrite": cnt([i["score"]["expected_in_context"] for i in follow]),
        "chitchat_clean": cnt([i["score"]["ok"] and not i["score"]["cites"] for i in chit]),
    }
    return {
        "counts": counts,
        "model": data["model"],
        "questions": len(items),
        "turns": len(turns),
        "errors": sum(1 for t in turns if t["error"]),
        "citation": ratio([i["score"]["cites_expected"] for i in citable]),
        "citable": len(citable),
        "grounded": ratio([i["score"]["grounded"] for i in answered]),
        "refusal": ratio([i["score"]["refused"] for i in oos]),
        "false_refusal": ratio([i["score"]["refused"] and not i["score"]["cites"] for i in citable]),
        "format": ratio([i["score"]["format_ok"] for i in answered]),
        "router": ratio(routed),
        "auditor_json": ratio(audits),
        "protocol": round(((ratio(routed) or 0) + (ratio(audits) or 0)) / 2, 4),
        "rewrite": ratio([i["score"]["expected_in_context"] for i in follow]),
        "chitchat_clean": ratio([i["score"]["ok"] and not i["score"]["cites"] for i in chit]),
        "median_seconds": pct([t["seconds"] for t in turns], 0.5),
        "p95_seconds": pct([t["seconds"] for t in turns], 0.95),
        "p99_seconds": pct([t["seconds"] for t in turns], 0.99),
        "llm_calls": sum(len(t["calls"]) for t in turns),
        "length_cut": sum(1 for t in turns for c in t["calls"] if c["finish_reason"] == "length"),
        "tokens_per_second": round(
            sum(c["completion_tokens"] for c in synth) / sum(c["seconds"] for c in synth), 1) if synth else None,
        "words_median": statistics.median(len(i["turns"][-1]["answer"].split()) for i in answered),
    }


def compare(paths: Sequence[Path]) -> List[Dict[str, Any]]:
    rows = [summarize(json.loads(p.read_text(encoding="utf-8"))) for p in paths]
    return sorted(rows, key=lambda r: (r["citation"] or 0, r["grounded"] or 0), reverse=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_run = sub.add_parser("run")
    p_run.add_argument("--out", type=Path, required=True)
    p_run.add_argument("--workers", type=int, default=1)
    p_cmp = sub.add_parser("compare")
    p_cmp.add_argument("files", type=Path, nargs="+")
    p_cmp.add_argument("--json", type=Path)
    args = parser.parse_args()

    if args.cmd == "run":
        data = asyncio.run(run(args))
        args.out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        print(json.dumps(summarize(data), ensure_ascii=False, indent=1))
        return 0

    rows = compare(args.files)
    if args.json:
        args.json.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    cols = ["model", "citation", "grounded", "refusal", "false_refusal", "format", "router", "auditor_json", "rewrite",
            "median_seconds", "p95_seconds", "tokens_per_second", "words_median", "errors"]
    print("| " + " | ".join(cols) + " |")
    print("|" + "---|" * len(cols))
    for r in rows:
        print("| " + " | ".join(str(r.get(c)) for c in cols) + " |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
