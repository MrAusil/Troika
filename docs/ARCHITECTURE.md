# Architecture

TROIKA runs one Node.js HTTP server. Its route handler serves health and metrics endpoints locally and sends application traffic to the `ProxyEngine`. The proxy chooses among the registry's healthy enabled records, applies the configured strategy and circuit breaker, and streams request and response bodies with native HTTP. The simulator is a separate HTTP process.

## Module responsibilities

- `registry/BackendRegistry`: owns backend records and request/health statistics. Mutations are synchronous and atomic within Node's event loop; callers receive snapshots.
- `algorithms/strategies`: pure backend selection policies, unaware of sockets and monitoring.
- `core/ProxyEngine`: HTTP forwarding, request limits, disconnect handling, timeouts, status propagation, and accounting.
- `health/HealthMonitor`: independent periodic HTTP probes and threshold-driven health transitions.
- `circuit-breaker/CircuitBreaker`: per-backend CLOSED / OPEN / HALF_OPEN request admission.
- `metrics/MetricsCollector`: real request counters, active backend gauges, status/circuit gauges, and duration histograms in Prometheus text format.
- `config/ConfigLoader`: reads and validates JSON and environment overrides before binding.
- `logging/Logger`: JSON operational events with sensitive field filtering.

## Request lifecycle

1. The server handles health, readiness, telemetry, metrics, and authenticated `/admin/*` routes locally.
2. Proxy requests receive a generated request ID and are checked for origin-form target and configured body size.
3. The caller IP is taken from the socket. `X-Forwarded-For` is considered only when the immediate peer matches an explicitly trusted proxy.
4. Healthy backends with an eligible circuit are passed to the routing strategy.
5. The registry increments the active count before the upstream request starts. The incoming stream pipes to `http.request`; the response stream pipes to the client.
6. Completion, upstream errors, timeouts, or client disconnects close accounting exactly once.

Backends are statically configured; no dynamic registration endpoint accepts arbitrary targets. Authenticated controls can change a configured backend's enabled state and weight, or change among known routing algorithms. Updates are in memory and reset on restart. Public snapshots/SSE omit backend addresses; protected admin snapshots include them.

## Docker topology

Compose starts one proxy plus three independent simulator processes on a private network. Port 8080 is published to the host. Service startup does not imply readiness; the proxy initially registers backends as unhealthy and admits traffic only after successful health probes.

The first HTTP deployment does not perform TLS termination. Put TLS at an ingress/reverse proxy when needed.
