#!/usr/bin/env python3
"""Đo tải vòng kín cho một hoặc nhiều endpoint HTTP: độ trễ p50/p95/p99, RPS, tỉ lệ lỗi theo từng mức đồng thời."""

import argparse
import asyncio
import json
import random
import time
import uuid
from pathlib import Path

import aiohttp


def pct(xs, q):
    xs = sorted(xs)
    if not xs:
        return None
    k = (len(xs) - 1) * q
    lo, hi = int(k), min(int(k) + 1, len(xs) - 1)
    return round(xs[lo] + (xs[hi] - xs[lo]) * (k - lo), 4)


async def one(session, target, timeout):
    body = target.get("body")
    if body is not None and target.get("unique_session"):
        body = dict(body, session_id="load-" + uuid.uuid4().hex[:16])
    t0 = time.perf_counter()
    try:
        async with session.request(target["method"], target["url"], json=body,
                                   timeout=aiohttp.ClientTimeout(total=timeout)) as r:
            body = await r.read()
            return {"name": target["name"], "status": r.status, "latency": time.perf_counter() - t0,
                    "bytes": len(body), "start": time.time()}
    except asyncio.TimeoutError:
        return {"name": target["name"], "status": "timeout", "latency": time.perf_counter() - t0}
    except aiohttp.ClientError as e:
        return {"name": target["name"], "status": type(e).__name__, "latency": time.perf_counter() - t0}


async def level(targets, conc, duration, max_requests, timeout, rng):
    results = []
    stop_at = time.time() + duration
    counter = {"n": 0}
    async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(limit=conc + 4)) as session:
        async def worker():
            while time.time() < stop_at and (not max_requests or counter["n"] < max_requests):
                counter["n"] += 1
                results.append(await one(session, rng.choice(targets), timeout))

        t0 = time.time()
        await asyncio.gather(*(worker() for _ in range(conc)))
        t1 = time.time()
    ok = [r for r in results if r["status"] == 200]
    lat = [r["latency"] for r in ok]
    errs = {}
    for r in results:
        if r["status"] != 200:
            errs[str(r["status"])] = errs.get(str(r["status"]), 0) + 1
    by_name = {}
    for name in sorted({r["name"] for r in results}):
        rs = [r for r in results if r["name"] == name]
        ls = [r["latency"] for r in rs if r["status"] == 200]
        by_name[name] = {"requests": len(rs), "ok": len(ls), "p50": pct(ls, 0.5), "p95": pct(ls, 0.95),
                         "p99": pct(ls, 0.99)}
    return {"concurrency": conc, "t_start": t0, "t_end": t1, "requests": len(results), "ok": len(ok),
            "by_name": by_name,
            "errors": errs, "error_rate": round((len(results) - len(ok)) / max(1, len(results)), 4),
            "rps": round(len(ok) / (t1 - t0), 3), "p50": pct(lat, 0.5), "p95": pct(lat, 0.95),
            "p99": pct(lat, 0.99), "max": round(max(lat), 3) if lat else None}


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--targets", required=True, help="JSON: [{name, method, url, body?}]")
    ap.add_argument("--levels", default="1,2,4,8,16,32,64")
    ap.add_argument("--duration", type=float, default=30)
    ap.add_argument("--max-requests", type=int, default=0)
    ap.add_argument("--timeout", type=float, default=30)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    targets = json.loads(Path(args.targets).read_text(encoding="utf-8"))
    rng = random.Random(20261216)
    out = []
    for c in [int(x) for x in args.levels.split(",")]:
        lv = await level(targets, c, args.duration, args.max_requests, args.timeout, rng)
        out.append(lv)
        print(json.dumps({k: v for k, v in lv.items() if k not in ("t_start", "t_end")}, ensure_ascii=False), flush=True)
        Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    asyncio.run(main())
