# TROIKA Phase 2 Architecture

## Existing foundation

The service remains a single Node.js HTTP process. `apps/load-balancer/src/server.ts` constructs the config loader, `BackendRegistry`, five in-memory strategies, `CircuitBreaker`, `HealthMonitor`, `MetricsCollector`, and `ProxyEngine`. The proxy streams application requests directly to configured HTTP origins. `/metrics` emits Prometheus text directly from in-memory counters and backend state. A bearer-token control API and SSE telemetry feed are implemented. There is no Prometheus query client, database, or web application in the repository.

## Phase 2 boundaries

- **Data plane:** preserve `ProxyEngine`, registry, health monitor, circuit breaker, and strategies. The HTTP request path must not perform disk or database work.
- **Control plane:** the existing listener serves bounded administrative routes. Mutating routes require a configured bearer token and operate only on configured backends and known algorithm names.
- **Telemetry:** live snapshots are assembled from local registry and metrics state. Public snapshots/SSE omit backend addresses. Prometheus remains a scrape target; a Prometheus server is needed for historical PromQL analytics.
- **Events:** backend health-state and admin changes are bounded to 250 records in memory; restart clears this live stream because no durable event store is present.
- **Benchmarks:** the existing benchmark script generates real traffic against a caller-selected URL. Persistent job queue/history and cancellation are Phase 2 additions, not current capabilities.
- **Frontend:** a separate React/Vite application can consume authenticated control APIs and the one-way telemetry stream. No frontend dependencies or application currently exist.
- **Deployment:** Compose currently runs three backend simulators and the load balancer only. Prometheus, Grafana, dashboard, and history storage are not provisioned.

## Data flow

Clients -> native HTTP proxy -> configured backend origins. The health monitor probes origins independently. Prometheus scrapes `/metrics`. The control API reads and changes bounded in-process configuration. Dashboard telemetry is published from these same in-process sources. Benchmark requests traverse the ordinary proxy and use the actual backend responses.

## Constraints and open work

The service has no user identity system, so bearer-token access is the initial operator boundary. It is not a multi-user authorization system. Configured backend management cannot safely accept arbitrary targets without SSRF controls; runtime controls should be limited to enabling/disabling known IDs and changing the algorithm/weights. The first implementation should remain dependency-light and should not claim production readiness until TLS, secret rotation, durable audit history, and deployment hardening are addressed.
