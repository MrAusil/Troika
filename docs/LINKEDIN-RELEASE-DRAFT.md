# TROIKA Announcement Draft

I built TROIKA, a custom HTTP load balancer prototype in Node.js and TypeScript.

It includes a streaming reverse proxy, five routing strategies, active backend health checks, automatic failover and recovery, per-backend circuit breakers, authenticated runtime routing controls, SSE telemetry, and Prometheus-compatible metrics.

I verified the engine against three local backend processes. A local benchmark reached about 9.7k requests/sec at concurrency 10 with zero errors on my Windows development host. At concurrency 100, throughput fell to roughly 1.3k–1.8k requests/sec and tail latency rose sharply. These are same-machine loopback measurements, not production capacity claims. Failure testing also exposed and helped fix a HALF_OPEN circuit recovery bug and an in-flight probe edge case when clients disconnect.

The most useful lessons were that fault tolerance depends on lifecycle details—health recovery, circuit state, in-flight accounting, and client cancellation—and that small localhost requests can hide queueing behavior at higher concurrency.

TROIKA is still a prototype. Docker deployment could not be exercised in this environment, and the React dashboard, Prometheus server, Grafana, durable history, and production hardening remain future work.

## Short project description

TROIKA is a Node.js and TypeScript HTTP load balancer prototype with five routing strategies, active health monitoring, circuit breaking, runtime controls, SSE telemetry, and Prometheus-compatible metrics.

## Technical feature list

- Native streaming HTTP reverse proxy
- Round Robin, Weighted Round Robin, Least Connections, Random, and IP Hash
- Health checks with failure detection and recovery thresholds
- Per-backend CLOSED/OPEN/HALF_OPEN circuit breakers
- Bearer-token runtime algorithm and configured-backend controls
- Sanitized live snapshot API, bounded SSE event history, Prometheus text endpoint
- Local simulator and benchmark tooling

## Suggested GitHub repository description

Custom Node.js/TypeScript HTTP load balancer prototype with five routing algorithms, health-based failover, circuit breakers, runtime controls, SSE telemetry, and Prometheus metrics.

## Cover image concept

A restrained dark graphite technical diagram: one client stream entering a small TROIKA node, then splitting into three clearly labeled backend lanes. A subtle cyan path highlights the active route; a muted red lane marks a failed backend being bypassed. Avoid dashboard mockups or fabricated metrics.

## 45-second demonstration storyboard

1. (0–5 s) Start three simulator terminals and the proxy; show the ready endpoint.
2. (5–10 s) Send repeated requests and show backend IDs rotating.
3. (10–15 s) POST a runtime algorithm change with a bearer header.
4. (15–20 s) Show the real `/metrics` counters and SSE snapshots.
5. (20–30 s) Stop one simulator; show health transition and traffic continuing to the other backends.
6. (30–36 s) Restart the simulator; show recovery to HEALTHY.
7. (36–43 s) Run a short benchmark and show the measured JSON output, with host-local scope visible.
8. (43–45 s) End on the repository name and prototype status.

This draft is for review only. Nothing has been published.
