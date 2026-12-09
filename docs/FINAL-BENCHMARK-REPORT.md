# Final Benchmark Report

Run date: 2026-12-09. These are actual local measurements from the verification session, not production capacity claims.

## Environment and method

- Host: `DESKTOP-I0B5SF1`, Windows 10.0.26300
- Node.js: v24.13.1; TROIKA TypeScript compiled to `dist`
- CPU: 12th Gen Intel Core i5-12450HX, 12 logical processors
- Memory visible to Node: 11.7 GiB
- One TROIKA proxy on loopback port 18080 and three independent simulator processes on ports 3101–3103
- Endpoint: `/api/info`; payload is small JSON with a real simulator identity and timestamp
- Each scenario had a 3 s warm-up, followed by the requested 15 s or 30 s measurement at fixed concurrency
- Throughput divides completed request count by measured wall time, including drain of in-flight requests
- Latency is measured by the included Node HTTP client. Backend distribution is counted from actual `X-Troika-Backend` response headers.
- Weighted Round Robin used configured weights 5:3:2; other scenarios used 1:1:1. All three backends served identical simulator behavior.
- CPU utilization was not sampled during runs. A post-run process working-set snapshot was about 203 MB for TROIKA and 450 MB combined for proxy plus three simulator processes; this is not a peak or per-scenario memory measurement.

## Results

Latency columns are milliseconds. Distribution is backend 1 / backend 2 / backend 3.

| Algorithm | Concurrency | Requests | RPS | Errors | Min | Avg | P50 | P75 | P90 | P95 | P99 | Max | Backend distribution |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Round Robin | 10 | 133,641 | 8,908.92 | 0 | 0.35 | 1.11 | 1.00 | 1.25 | 1.57 | 1.81 | 2.36 | 17.18 | 44,547 / 44,547 / 44,547 |
| Weighted Round Robin | 10 | 145,555 | 9,703.21 | 0 | 0.39 | 1.02 | 0.93 | 1.10 | 1.34 | 1.55 | 2.06 | 11.49 | 72,777 / 43,667 / 29,111 |
| Least Connections | 10 | 134,713 | 8,980.43 | 0 | 0.39 | 1.11 | 0.99 | 1.22 | 1.54 | 1.79 | 2.42 | 12.22 | 51,773 / 45,066 / 37,874 |
| Random | 10 | 130,123 | 8,674.46 | 0 | 0.37 | 1.14 | 1.00 | 1.24 | 1.64 | 1.94 | 2.77 | 18.58 | 43,650 / 43,065 / 43,408 |
| IP Hash | 10 | 143,331 | 9,554.91 | 0 | 0.40 | 1.04 | 0.95 | 1.09 | 1.35 | 1.58 | 2.11 | 11.89 | 143,331 / 0 / 0 |
| Round Robin | 50 | 265,771 | 8,858.10 | 0 | 0.34 | 5.64 | 5.39 | 5.87 | 6.53 | 7.20 | 9.51 | 40.88 | 88,590 / 88,591 / 88,590 |
| Weighted Round Robin | 50 | 267,633 | 8,920.31 | 0 | 1.53 | 5.60 | 5.41 | 5.88 | 6.47 | 7.00 | 8.82 | 33.31 | 133,816 / 80,290 / 53,527 |
| Least Connections | 50 | 94,469 | 3,134.88 | 0 | 1.88 | 15.91 | 6.38 | 19.73 | 40.70 | 48.43 | 87.52 | 480.70 | 32,762 / 31,431 / 30,276 |
| Round Robin | 100 | 52,744 | 1,754.80 | 0 | 5.71 | 56.89 | 53.29 | 71.03 | 92.67 | 120.19 | 206.73 | 378.84 | 17,582 / 17,581 / 17,581 |
| Least Connections | 100 | 39,376 | 1,310.99 | 0 | 34.51 | 76.18 | 70.21 | 81.15 | 104.51 | 150.47 | 208.33 | 301.10 | 13,379 / 13,125 / 12,872 |

All ten cases completed with zero errors. The largest measured throughput was 9,703.21 RPS at concurrency 10. At concurrency 100, the matrix slowed sharply: 1,310.99–1,754.80 RPS with p50 latency of 53–70 ms and p99 of about 207–208 ms. IP Hash sent all requests from this one local client identity to one backend, as expected.

Two additional warmed concurrency-100 repetitions were run: Round Robin produced 1,540.28 RPS (p50 57.99 ms, p99 174.04 ms, max 296.08 ms); Least Connections produced 1,402.69 RPS (p50 65.03 ms, p99 138.60 ms, max 275.89 ms). The slowdown repeated, so it is reported as a material observed limit. CPU utilization was not collected; host contention or runtime saturation is plausible but unproven.

## Interpretation and limits

The benchmark client, proxy, and backends all ran on the same Windows host, so this is a loopback engineering baseline that includes client/server CPU contention and local scheduling. It does not establish external-network capacity, production tail latency, CPU saturation, or behavior under realistic payloads, TLS, slow clients, heterogeneous backend service times, or container limits. Each case was run once in this matrix; do not infer statistically significant differences among algorithms from small RPS gaps. Repeat on target hardware and with representative traffic before capacity planning.

The separate continuous-traffic single-backend failure sample is documented in [FAULT-TOLERANCE-REPORT.md](FAULT-TOLERANCE-REPORT.md); it was not a full 15/30 s benchmark run under fault.
