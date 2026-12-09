# Phase 1 benchmark baseline

Measured with the included benchmark script against the final TypeScript build and three local backend simulator processes. These are short local baseline runs, not production capacity claims.

## Environment

- Date: 2026-12-09
- Node.js: 24.13.1
- OS: Windows 10.0.26300 (win32)
- CPU: 12th Gen Intel Core i5-12450HX, 12 logical processors
- Memory visible to Node: 11.7 GiB
- Host: DESKTOP-I0B5SF1
- Backends: three Node.js simulators on local ports 3001–3003
- Proxy: local loopback port 18080, warn log level
- Endpoint: `/api/info`
- Per run: 3 seconds, concurrency 10
- Docker: not used for these measurements

## Results

| Algorithm | Requests | Success | Failure | Requests/sec | Error rate | p50 ms | p90 ms | p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Round Robin | 20,494 | 20,494 | 0 | 6,831.33 | 0% | 1.24 | 1.98 | 4.68 |
| Weighted Round Robin | 20,519 | 20,519 | 0 | 6,839.67 | 0% | 1.27 | 1.98 | 4.08 |
| Least Connections | 21,314 | 21,314 | 0 | 7,104.67 | 0% | 1.24 | 1.83 | 3.93 |

Benchmark observations vary with host load, warm-up, and local process scheduling. Repeat for longer durations and in the intended Docker/host environment before using these values for capacity planning.
