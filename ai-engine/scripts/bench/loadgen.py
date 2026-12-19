#!/usr/bin/env python3
"""Đo tải một máy chủ OpenAI-compatible (vLLM) bằng các lời gọi mô hình thật của hệ thống."""

import argparse
import asyncio
import json
import random
import re
import time
from pathlib import Path

import aiohttp

METRIC_LINE = re.compile(r'^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([-+0-9.eE]+|NaN|\+Inf)$')


def build_messages(call):
    msgs = []
    if call.get("system"):
        msgs.append({"role": "system", "content": call["system"]})
    for h in call.get("history") or []:
        if h.get("content"):
            msgs.append({"role": h["role"], "content": h["content"]})
    msgs.append({"role": "user", "content": call["prompt"]})
    return msgs


def load_pool(paths):
    pool = []
    for p in paths:
        data = json.loads(Path(p).read_text(encoding="utf-8"))
        for item in data["items"]:
            for turn in item["turns"]:
                for c in turn["calls"]:
                    if c.get("prompt"):
                        pool.append({"role": c["role"], "messages": build_messages(c),
                                     "max_tokens": c.get("max_tokens") or 2048})
    return pool


def parse_metrics(text):
    out = {}
    for line in text.splitlines():
        m = METRIC_LINE.match(line)
        if not m:
            continue
        name, labels, val = m.group(1), m.group(2) or "", m.group(3)
        le = re.search(r'le="([^"]+)"', labels)
        key = name + (f'|{le.group(1)}' if le else "")
        try:
            out[key] = out.get(key, 0.0) + float(val)
        except ValueError:
            pass
    return out


async def scrape(session, url):
    try:
        async with session.get(url, timeout=aiohttp.ClientTimeout(total=5)) as r:
            return parse_metrics(await r.text())
    except Exception:  # noqa: BLE001
        return {}


async def one_request(session, url, model, call, timeout, thinking_flag):
    payload = {"model": model, "messages": call["messages"], "temperature": 0.2,
               "max_tokens": call["max_tokens"], "stream": True,
               "stream_options": {"include_usage": True}}
    if thinking_flag:
        payload["chat_template_kwargs"] = {"enable_thinking": False}
    rec = {"role": call["role"], "start": time.time(), "error": None, "ttft": None, "itl": [],
           "e2e": None, "in_tokens": None, "out_tokens": None}
    t0 = time.perf_counter()
    last = None
    try:
        async with session.post(url, json=payload, timeout=aiohttp.ClientTimeout(total=timeout)) as r:
            if r.status != 200:
                body = (await r.text())[:200]
                rec["error"] = f"http_{r.status}"
                rec["detail"] = body
                return rec
            async for raw in r.content:
                line = raw.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                obj = json.loads(data)
                if obj.get("usage"):
                    rec["in_tokens"] = obj["usage"].get("prompt_tokens")
                    rec["out_tokens"] = obj["usage"].get("completion_tokens")
                for ch in obj.get("choices") or []:
                    d = ch.get("delta") or {}
                    if d.get("content") or d.get("reasoning_content") or d.get("reasoning"):
                        now = time.perf_counter()
                        if rec["ttft"] is None:
                            rec["ttft"] = now - t0
                        else:
                            rec["itl"].append(now - last)
                        last = now
        rec["e2e"] = time.perf_counter() - t0
        if rec["ttft"] is None:
            rec["ttft"] = rec["e2e"]
    except asyncio.TimeoutError:
        rec["error"] = "timeout"
    except aiohttp.ClientError as e:
        rec["error"] = f"client_{type(e).__name__}"
    return rec


async def run_level(args, pool, conc, rng):
    n = max(args.min_requests, args.per_user * conc)
    queue = asyncio.Queue()
    for _ in range(n):
        queue.put_nowait(rng.choice(pool))
    results, kv_samples = [], []
    conn = aiohttp.TCPConnector(limit=conc + 4)
    async with aiohttp.ClientSession(connector=conn) as session:
        before = await scrape(session, args.metrics)
        stop = asyncio.Event()

        async def sampler():
            while not stop.is_set():
                m = await scrape(session, args.metrics)
                kv = m.get("vllm:kv_cache_usage_perc", m.get("vllm:gpu_cache_usage_perc"))
                kv_samples.append({"t": time.time(), "kv": kv, "running": m.get("vllm:num_requests_running"),
                                   "waiting": m.get("vllm:num_requests_waiting")})
                await asyncio.sleep(0.5)

        async def worker():
            while True:
                try:
                    call = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                results.append(await one_request(session, args.url, args.model, call, args.timeout, args.thinking_flag))

        st = asyncio.create_task(sampler())
        t_start = time.time()
        await asyncio.gather(*(worker() for _ in range(conc)))
        t_end = time.time()
        stop.set()
        await st
        after = await scrape(session, args.metrics)
    delta = {k: after.get(k, 0) - before.get(k, 0) for k in after if k.startswith("vllm:")}
    return {"concurrency": conc, "requests": n, "t_start": t_start, "t_end": t_end, "results": results,
            "kv_samples": kv_samples, "metrics_delta": delta}


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", required=True)
    ap.add_argument("--metrics", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--calls", nargs="+", required=True)
    ap.add_argument("--levels", default="1,2,4,8,16,32")
    ap.add_argument("--per-user", type=int, default=4)
    ap.add_argument("--min-requests", type=int, default=20)
    ap.add_argument("--timeout", type=float, default=120)
    ap.add_argument("--thinking-flag", action="store_true")
    ap.add_argument("--stop-error-rate", type=float, default=0.5)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    pool = load_pool(args.calls)
    rng = random.Random(20261216)
    levels = []
    for conc in [int(x) for x in args.levels.split(",")]:
        lv = await run_level(args, pool, conc, rng)
        levels.append(lv)
        errs = sum(1 for r in lv["results"] if r["error"])
        print(f"c={conc}: {len(lv['results'])} req, {errs} lỗi, {lv['t_end'] - lv['t_start']:.1f}s", flush=True)
        Path(args.out).write_text(json.dumps({"model": args.model, "pool_size": len(pool), "levels": levels}), encoding="utf-8")
        if errs / max(1, len(lv["results"])) >= args.stop_error_rate:
            break


if __name__ == "__main__":
    asyncio.run(main())
