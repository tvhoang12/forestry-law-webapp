#!/usr/bin/env python3
"""Ghi tài nguyên máy chủ mỗi giây ra CSV: GPU (nvidia-smi), CPU, RAM, đĩa, mạng."""

import re
import subprocess
import sys
import time


def cpu():
    with open("/proc/stat") as f:
        v = [int(x) for x in f.readline().split()[1:]]
    idle = v[3] + v[4]
    return sum(v), idle


def mem():
    d = {}
    with open("/proc/meminfo") as f:
        for line in f:
            k, v = line.split(":")
            d[k] = int(v.split()[0])
    return (d["MemTotal"] - d["MemAvailable"]) / 1024


def disk():
    r = w = 0
    with open("/proc/diskstats") as f:
        for line in f:
            p = line.split()
            if re.fullmatch(r"nvme\d+n\d+|xvd[a-z]|sd[a-z]", p[2]):
                r += int(p[5]) * 512
                w += int(p[9]) * 512
    return r, w


def net():
    rx = tx = 0
    with open("/proc/net/dev") as f:
        for line in f.readlines()[2:]:
            name, data = line.split(":", 1)
            if name.strip() in ("lo",) or name.strip().startswith(("veth", "br-", "docker")):
                continue
            p = data.split()
            rx += int(p[0])
            tx += int(p[8])
    return rx, tx


def gpu():
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,utilization.gpu,temperature.gpu,power.draw",
                              "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5).stdout
        return [x.strip() for x in out.strip().split(",")]
    except Exception:  # noqa: BLE001
        return ["", "", "", ""]


def main():
    out = open(sys.argv[1], "a", buffering=1)
    if out.tell() == 0:
        out.write("t,gpu_mem_mib,gpu_util,gpu_temp,gpu_power_w,cpu_pct,ram_mib,disk_read_mbs,disk_write_mbs,net_rx_mbs,net_tx_mbs\n")
    c0, d0, n0, t0 = cpu(), disk(), net(), time.time()
    while True:
        time.sleep(1)
        c1, d1, n1, t1 = cpu(), disk(), net(), time.time()
        dt = t1 - t0
        busy = 100 * (1 - (c1[1] - c0[1]) / max(1, c1[0] - c0[0]))
        g = gpu()
        out.write(f"{t1:.1f},{g[0]},{g[1]},{g[2]},{g[3]},{busy:.1f},{mem():.0f},"
                  f"{(d1[0]-d0[0])/dt/1e6:.2f},{(d1[1]-d0[1])/dt/1e6:.2f},"
                  f"{(n1[0]-n0[0])/dt/1e6:.3f},{(n1[1]-n0[1])/dt/1e6:.3f}\n")
        c0, d0, n0, t0 = c1, d1, n1, t1


if __name__ == "__main__":
    main()
