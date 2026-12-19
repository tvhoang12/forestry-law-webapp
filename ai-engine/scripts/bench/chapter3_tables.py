#!/usr/bin/env python3
"""Bảng so sánh mô hình cho chương 3 từ out/<tag>/ của run_model.sh.

Dùng: chapter3_tables.py <thư mục out> <tệp .md> tag[=Tên|Định dạng] ...
"""

import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from evaluate_llm import pct, summarize  # noqa: E402
from summarize_bench import SLO_TPOT_P95, SLO_TTFT_P95, level_stats, read_sys, startup  # noqa: E402

WEIGHTS = {"citation": 25, "grounded": 20, "refusal": 15, "format": 10, "protocol": 10, "rewrite": 10, "speed": 10}


def vn(x, nd=1):
    if x is None:
        return "—"
    s = f"{x:,.{nd}f}"
    return s.replace(",", "_").replace(".", ",").replace("_", ".")


def frac(c):
    return f"{c[0]}/{c[1]}" if c and c[1] else "—"


def turn_stats(data):
    turns = [t for i in data["items"] for t in i["turns"]]
    legal = [t for t in turns if any(c["role"] == "synthesis" for c in t["calls"])]
    regen = sum(1 for t in legal if sum(c["role"] == "synthesis" for c in t["calls"]) >= 2)
    return {
        "p90": pct([t["seconds"] for t in turns], 0.9),
        "out_tok_turn": statistics.mean(sum(c["completion_tokens"] or 0 for c in t["calls"]) for t in turns),
        "in_tok_turn": statistics.mean(sum(c["prompt_tokens"] or 0 for c in t["calls"]) for t in turns),
        "regen_pct": 100 * regen / len(legal) if legal else None,
        "regen": [regen, len(legal)],
    }


def collect(out_dir, tag):
    d = out_dir / tag
    row = {"tag": tag, "start": startup(d)}
    data = json.loads((d / "eval.json").read_text(encoding="utf-8"))
    row["q"] = summarize(data)
    row["t"] = turn_stats(data)
    ev = read_sys(d / "sys_eval.csv")
    row["gpu_total_gib"] = max(r["gpu_mem_mib"] or 0 for r in ev) / 1024 if ev else None
    row["power"] = statistics.mean(r["gpu_power_w"] for r in ev if r["gpu_power_w"]) if ev else None
    row["load"] = []
    if (d / "load.json").exists():
        load = json.loads((d / "load.json").read_text(encoding="utf-8"))
        sysrows = read_sys(d / "sys_load.csv")
        row["load"] = sorted((level_stats(lv, sysrows) for lv in load["levels"]), key=lambda x: x["concurrency"])
    row["max_conc"] = 0
    for lv in row["load"]:
        if not lv["slo_ok"]:
            break
        row["max_conc"] = lv["concurrency"]
    return row


def main():
    out_dir, md = Path(sys.argv[1]), Path(sys.argv[2])
    rows = []
    for spec in sys.argv[3:]:
        tag, _, rest = spec.partition("=")
        name, _, fmt = rest.partition("|")
        r = collect(out_dir, tag)
        r["name"], r["fmt"] = name or tag, fmt or "—"
        rows.append(r)

    fastest = min(r["q"]["median_seconds"] for r in rows)
    for r in rows:
        q = r["q"]
        q["speed"] = fastest / q["median_seconds"]
        r["score"] = sum(WEIGHTS[k] * (q[k] or 0) for k in WEIGHTS)
        r["score_no_speed"] = sum(WEIGHTS[k] * (q[k] or 0) for k in WEIGHTS if k != "speed") / 0.9
    rows.sort(key=lambda r: r["score"], reverse=True)

    def cell(r, key, nd=3):
        v = r["q"][key]
        b = max((x["q"][key] for x in rows if x["q"][key] is not None), default=None)
        s = vn(v, nd)
        return f"**{s}**" if v is not None and v == b else s

    L = []
    L.append("| Mô hình | Trích dẫn | Bám ngữ cảnh | Từ chối | Định dạng | Giao thức | Viết lại | Điểm | Tốc độ phản hồi (s) |")
    L.append("|---|---|---|---|---|---|---|---|---|")
    top = max(r["score"] for r in rows)
    for r in rows:
        sp = vn(r["q"]["median_seconds"], 2)
        if r["q"]["median_seconds"] == fastest:
            sp = f"**{sp}**"
        sc = vn(r["score"], 1)
        L.append(f"| {r['name']} | {cell(r, 'citation')} | {cell(r, 'grounded')} | {cell(r, 'refusal')} | "
                 f"{cell(r, 'format')} | {cell(r, 'protocol')} | {cell(r, 'rewrite')} | "
                 f"{'**' + sc + '**' if r['score'] == top else sc} | {sp} |")
    L.append("")
    L.append("| Mô hình | Định dạng | VRAM trọng số / Tổng (GiB) | TTFT trung vị (giây) | Độ trễ P50 / P90 (giây) | "
             "Tốc độ sinh (token/s) | Token TB / lượt | Tỉ lệ sinh lại (%) |")
    L.append("|---|---|---|---|---|---|---|---|")
    for r in rows:
        c1 = r["load"][0] if r["load"] and r["load"][0]["concurrency"] == 1 else None
        L.append(f"| {r['name']} | {r['fmt']} | {vn(r['start'].get('weights_gib'), 2)} / {vn(r['gpu_total_gib'], 2)} | "
                 f"{vn(c1 and c1['ttft_p50'], 2)} | {vn(r['q']['median_seconds'], 2)} / {vn(r['t']['p90'], 2)} | "
                 f"{vn(c1 and c1['user_out_tok_s'], 1)} | {vn(r['t']['out_tok_turn'], 0)} | {vn(r['t']['regen_pct'], 1)} |")
    L.append("")
    L.append("| Mô hình | Trích dẫn đúng | Từ chối nhầm | Phân loại đúng | JSON kiểm duyệt hợp lệ | Viết lại đúng | "
             "Lượt lỗi | Lời gọi bị cắt | Sinh lại | Từ / câu trả lời (trung vị) | Token vào TB / lượt |")
    L.append("|---|---|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        c = r["q"]["counts"]
        L.append(f"| {r['name']} | {frac(c['citation'])} | {frac(c['false_refusal'])} | {frac(c['router'])} | "
                 f"{frac(c['auditor_json'])} | {frac(c['rewrite'])} | {r['q']['errors']}/{r['q']['turns']} | "
                 f"{r['q']['length_cut']}/{r['q']['llm_calls']} | {frac(r['t']['regen'])} | "
                 f"{vn(r['q']['words_median'], 0)} | {vn(r['t']['in_tok_turn'], 0)} |")
    L.append("")
    L.append("| Mô hình | KV cache (token) | Yêu cầu 16k vừa KV | Khởi động nguội (s) | Đồng thời tối đa đạt SLO | "
             "RPS cao nhất | Token ra/s cao nhất | TPOT p95 ở c=1 (ms) | Công suất GPU TB (W) | Điểm bỏ tốc độ |")
    L.append("|---|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        s, ld = r["start"], r["load"]
        c1 = ld[0] if ld else None
        L.append(f"| {r['name']} | {vn(s.get('kv_tokens'), 0)} | {vn(s.get('max_conc_16k'), 2)} | "
                 f"{vn(s.get('cold_start_seconds'), 0)} | {r['max_conc'] if ld else '—'} | "
                 f"{vn(max((x['rps'] for x in ld), default=None), 2)} | {vn(max((x['out_tok_s'] for x in ld), default=None), 0)} | "
                 f"{vn(c1 and c1['tpot_p95'] and c1['tpot_p95'] * 1000, 1)} | {vn(r['power'], 0)} | {vn(r['score_no_speed'], 1)} |")
    md.write_text("\n".join(L) + "\n", encoding="utf-8")
    json.dump([{k: v for k, v in r.items() if k != "load"} | {"load": r["load"]} for r in rows],
              open(md.with_suffix(".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1, default=str)
    print("\n".join(L))
    print(f"SLO: TTFT p95 <= {SLO_TTFT_P95}s, TPOT p95 <= {SLO_TPOT_P95 * 1000:.0f}ms")


if __name__ == "__main__":
    main()
