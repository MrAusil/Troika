# Benchmarking status

`npm run benchmark -- --url=http://localhost:8080/api/info --duration=10 --concurrency=20` sends real GET traffic and reports throughput, errors, and p50/p90/p99 latency. The target must be a trusted TROIKA URL; only run against infrastructure you control. Current script results are printed to stdout and are not persisted or cancellable while running. There is no job queue, target allowlist, comparative results API, or SQLite history yet.

The recorded Phase 1 local measurements are in [BENCHMARKS.md](BENCHMARKS.md). They are observations from the stated environment, not a capacity promise. CPU and memory utilization are not measured by the script.
