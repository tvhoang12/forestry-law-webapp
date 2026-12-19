#!/usr/bin/env python3
"""Tổng hợp kết quả sysload.sh: độ trễ, thông lượng mỗi mức c, CPU và bộ nhớ của từng container, tài nguyên máy chủ."""

import csv
import json
import re
import sys
from pathlib import Path

UNIT = {'B': 1 / 2**20, 'KiB': 1 / 1024, 'MiB': 1, 'GiB': 1024, 'kB': 1 / 1024, 'MB': 1, 'GB': 1024}


def mib(s):
    m = re.match(r'([\d.]+)\s*([A-Za-z]+)', s.strip())
    return float(m.group(1)) * UNIT.get(m.group(2), 1) if m else None


def docker_rows(path):
    rows = []
    if not path.exists():
        return rows
    for line in path.read_text().splitlines():
        parts = line.split(',')
        if len(parts) < 4:
            continue
        rows.append({'t': float(parts[0]), 'name': parts[1], 'cpu': float(parts[2].rstrip('%') or 0),
                     'mem': mib(parts[3].split('/')[0])})
    return rows


def sys_rows(path):
    if not path.exists():
        return []
    with open(path) as f:
        return [{k: (float(v) if v not in ('', None) else None) for k, v in r.items()} for r in csv.DictReader(f)]


def mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def summarize(out):
    res = {}
    for phase in ('web', 'search', 'chat'):
        f = out / f'{phase}.json'
        if not f.exists():
            continue
        levels = json.loads(f.read_text(encoding='utf-8'))
        dk, sy = docker_rows(out / f'docker_{phase}.csv'), sys_rows(out / f'sys_{phase}.csv')
        for lv in levels:
            a, b = lv['t_start'], lv['t_end']
            win = [r for r in dk if a <= r['t'] <= b]
            per = {}
            for r in win:
                per.setdefault(r['name'], []).append(r)
            lv['containers'] = {n: {'cpu_mean': mean([x['cpu'] for x in rs]), 'cpu_max': max(x['cpu'] for x in rs),
                                    'mem_max': max(x['mem'] or 0 for x in rs)} for n, rs in per.items()}
            sw = [r for r in sy if a <= r['t'] <= b]
            lv['host'] = {'cpu_mean': mean([r['cpu_pct'] for r in sw]), 'ram_max': max((r['ram_mib'] or 0 for r in sw), default=None),
                          'gpu_util_mean': mean([r['gpu_util'] for r in sw]), 'gpu_mem_max': max((r['gpu_mem_mib'] or 0 for r in sw), default=None),
                          'gpu_power_mean': mean([r['gpu_power_w'] for r in sw]), 'gpu_temp_max': max((r['gpu_temp'] or 0 for r in sw), default=None),
                          'net_rx_mean': mean([r['net_rx_mbs'] for r in sw]), 'net_tx_mean': mean([r['net_tx_mbs'] for r in sw]),
                          'disk_r_mean': mean([r['disk_read_mbs'] for r in sw]), 'disk_w_mean': mean([r['disk_write_mbs'] for r in sw])}
        res[phase] = levels
    idle = out / 'idle_stats.csv'
    if idle.exists():
        res['idle'] = {line.split(',')[0]: {'cpu': line.split(',')[1], 'mem': mib(line.split(',')[2].split('/')[0])}
                       for line in idle.read_text().splitlines() if line.count(',') >= 2}
    gpu = out / 'idle_gpu.csv'
    if gpu.exists():
        res['idle_gpu'] = gpu.read_text().splitlines()[-1]
    return res


if __name__ == '__main__':
    out = Path(sys.argv[1])
    res = summarize(out)
    Path(sys.argv[2]).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
    for phase in ('web', 'search', 'chat'):
        for lv in res.get(phase, []):
            top = sorted(lv['containers'].items(), key=lambda kv: -(kv[1]['cpu_mean'] or 0))[:4]
            print(phase, lv['concurrency'], 'ok %d/%d' % (lv['ok'], lv['requests']), 'rps', lv['rps'], 'p50', lv['p50'],
                  'p95', lv['p95'], 'p99', lv['p99'], 'err', lv['errors'],
                  ' | ' + ', '.join('%s %.0f%%' % (n, v['cpu_mean'] or 0) for n, v in top),
                  '| host cpu %.0f%%' % (lv['host']['cpu_mean'] or 0))
