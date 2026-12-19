#!/usr/bin/env python3
"""Tổng hợp kết quả đo của run_model.sh: chất lượng, độ trễ, thông lượng, tài nguyên, khởi động lạnh."""

import csv
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from evaluate_llm import summarize  # noqa: E402

SLO_TTFT_P95 = 10.0
SLO_TPOT_P95 = 0.100
TPOT_MIN_TOKENS = 32


def pct(xs, q):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    k = (len(xs) - 1) * q
    lo, hi = int(k), min(int(k) + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def hist_pct(delta, name, q):
    buckets = sorted(((float(k.split('|')[1]) if k.split('|')[1] != '+Inf' else float('inf')), v)
                     for k, v in delta.items() if k.startswith(name + '_bucket|'))
    total = delta.get(name + '_count', 0)
    if not buckets or total <= 0:
        return None
    target = q * total
    prev_le, prev_c = 0.0, 0.0
    for le, c in buckets:
        if c >= target:
            if le == float('inf'):
                return prev_le
            return prev_le + (le - prev_le) * ((target - prev_c) / max(c - prev_c, 1e-9))
        prev_le, prev_c = le, c
    return prev_le


def read_sys(path):
    rows = []
    if path.exists():
        with path.open() as f:
            for r in csv.DictReader(f):
                rows.append({k: (float(v) if v not in ('', None) else None) for k, v in r.items()})
    return rows


def window(rows, a, b, key, fn):
    xs = [r[key] for r in rows if a <= r['t'] <= b and r.get(key) is not None]
    return fn(xs) if xs else None


def mean(xs):
    return sum(xs) / len(xs)


def level_stats(lv, sysrows):
    res = lv['results']
    ok = [r for r in res if not r['error']]
    dur = lv['t_end'] - lv['t_start']
    ttft = [r['ttft'] for r in ok]
    e2e = [r['e2e'] for r in ok]
    tpot = [(r['e2e'] - r['ttft']) / (r['out_tokens'] - 1) for r in ok if (r['out_tokens'] or 0) >= TPOT_MIN_TOKENS]
    itl = [x for r in ok for x in r['itl']]
    errs = {}
    for r in res:
        if r['error']:
            errs[r['error']] = errs.get(r['error'], 0) + 1
    d = lv['metrics_delta']
    kv = [s['kv'] for s in lv['kv_samples'] if s['kv'] is not None]
    waiting = [s['waiting'] for s in lv['kv_samples'] if s['waiting'] is not None]
    a, b = lv['t_start'], lv['t_end']
    out = {
        'concurrency': lv['concurrency'], 'requests': len(res), 'ok': len(ok), 'errors': errs,
        'error_rate': (len(res) - len(ok)) / max(1, len(res)), 'duration_s': dur,
        'rps': len(ok) / dur, 'in_tok_s': sum(r['in_tokens'] or 0 for r in ok) / dur,
        'out_tok_s': sum(r['out_tokens'] or 0 for r in ok) / dur,
        'user_out_tok_s': pct([(r['out_tokens'] or 0) / (r['e2e'] - r['ttft']) for r in ok
                               if (r['out_tokens'] or 0) > 1 and r['e2e'] > r['ttft']], 0.5),
        'in_tokens_p50': pct([r['in_tokens'] for r in ok], 0.5), 'out_tokens_p50': pct([r['out_tokens'] for r in ok], 0.5),
        'preemptions': d.get('vllm:num_preemptions_total', d.get('vllm:num_preemptions', 0)),
        'kv_max': max(kv) if kv else None, 'kv_mean': mean(kv) if kv else None,
        'waiting_max': max(waiting) if waiting else None,
    }
    for name, xs in (('ttft', ttft), ('tpot', tpot), ('itl', itl), ('e2e', e2e)):
        for q in (0.5, 0.95, 0.99):
            out[f'{name}_p{int(q * 100)}'] = pct(xs, q)
    for q in (0.5, 0.95, 0.99):
        out[f'queue_p{int(q * 100)}'] = hist_pct(d, 'vllm:request_queue_time_seconds', q)
    for key, fn, label in (('gpu_mem_mib', max, 'gpu_mem_max'), ('gpu_util', mean, 'gpu_util_mean'),
                           ('gpu_util', max, 'gpu_util_max'), ('gpu_temp', max, 'gpu_temp_max'),
                           ('gpu_power_w', mean, 'gpu_power_mean'), ('gpu_power_w', max, 'gpu_power_max'),
                           ('cpu_pct', mean, 'cpu_mean'), ('cpu_pct', max, 'cpu_max'), ('ram_mib', max, 'ram_max'),
                           ('disk_read_mbs', mean, 'disk_r_mean'), ('disk_write_mbs', mean, 'disk_w_mean'),
                           ('net_rx_mbs', mean, 'net_rx_mean'), ('net_tx_mbs', mean, 'net_tx_mean')):
        out[label] = window(sysrows, a, b, key, fn)
    out['slo_ok'] = (out['error_rate'] == 0 and (out['ttft_p95'] or 1e9) <= SLO_TTFT_P95
                     and (out['tpot_p95'] or 1e9) <= SLO_TPOT_P95)
    return out


def startup(d):
    info = {}
    cs = d / 'coldstart.txt'
    if cs.exists():
        for line in cs.read_text().split():
            k, v = line.split('=')
            info[k] = float(v)
    log = d / 'vllm_start.log'
    if log.exists():
        t = log.read_text(errors='replace')
        m = re.search(r'Model loading took ([\d.]+) GiB(?: memory)? and ([\d.]+) seconds', t)
        if m:
            info['weights_gib'], info['weights_load_s'] = float(m.group(1)), float(m.group(2))
        m = re.search(r'GPU KV cache size: ([\d,]+) tokens', t)
        if m:
            info['kv_tokens'] = int(m.group(1).replace(',', ''))
        m = re.search(r'Maximum concurrency for [\d,]+ tokens per request: ([\d.]+)x', t)
        if m:
            info['max_conc_16k'] = float(m.group(1))
        m = re.search(r'Available KV cache memory: ([\d.]+) GiB', t)
        if m:
            info['kv_gib'] = float(m.group(1))
        m = re.search(r'torch\.compile takes ([\d.]+) s', t) or re.search(r'Compilation finished in ([\d.]+)', t)
        if m:
            info['compile_s'] = float(m.group(1))
        m = re.search(r'Graph capturing finished in ([\d.]+) secs', t)
        if m:
            info['graph_s'] = float(m.group(1))
    return info


def main():
    out = {}
    for d in sorted(Path(sys.argv[1]).iterdir()):
        if not d.is_dir() or '.try' in d.name:
            continue
        row = {'tag': d.name, 'startup': startup(d)}
        if (d / 'eval.json').exists():
            row['quality'] = summarize(json.loads((d / 'eval.json').read_text(encoding='utf-8')))
        if (d / 'load.json').exists():
            load = json.loads((d / 'load.json').read_text(encoding='utf-8'))
            sysrows = read_sys(d / 'sys_load.csv')
            row['load'] = [level_stats(lv, sysrows) for lv in load['levels']]
            row['max_conc_slo'] = 0
            for lv in sorted(row['load'], key=lambda x: x['concurrency']):
                if not lv['slo_ok']:
                    break
                row['max_conc_slo'] = lv['concurrency']
        evrows = read_sys(d / 'sys_eval.csv')
        if evrows:
            row['eval_sys'] = {'gpu_mem_max': max(r['gpu_mem_mib'] or 0 for r in evrows),
                               'gpu_power_mean': mean([r['gpu_power_w'] for r in evrows if r['gpu_power_w']]),
                               'gpu_temp_max': max(r['gpu_temp'] or 0 for r in evrows)}
        out[d.name] = row
    Path(sys.argv[2]).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    for tag, row in out.items():
        q = row.get('quality', {})
        print(tag, row['startup'], {k: q.get(k) for k in ('citation', 'grounded', 'refusal', 'format', 'router',
                                                          'auditor_json', 'rewrite', 'median_seconds', 'errors')},
              'maxconc', row.get('max_conc_slo'))
        for lv in row.get('load', []):
            print('  c=%d ok=%d/%d rps=%.2f out=%.0f tok/s ttft50=%.2f ttft95=%.2f tpot95=%s e2e95=%.1f q95=%s kv=%s pre=%s gpu=%s W=%s' % (
                lv['concurrency'], lv['ok'], lv['requests'], lv['rps'], lv['out_tok_s'], lv['ttft_p50'] or -1,
                lv['ttft_p95'] or -1, lv['tpot_p95'] and round(lv['tpot_p95'], 3), lv['e2e_p95'] or -1,
                lv['queue_p95'] and round(lv['queue_p95'], 2), lv['kv_max'] and round(lv['kv_max'], 2),
                lv['preemptions'], lv['gpu_mem_max'], lv['gpu_power_mean'] and round(lv['gpu_power_mean'])))


if __name__ == '__main__':
    main()
