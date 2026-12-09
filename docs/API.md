# HTTP API

The listener defaults to `0.0.0.0:8080`.

| Path | Behavior |
| --- | --- |
| `GET /healthz` | Process liveness JSON |
| `GET /readyz` | Process readiness JSON |
| `GET /admin/backends` | Read-only backend snapshots and circuit state |
| `GET /metrics` | Prometheus text exposition, version 0.0.4 |
| Any other origin-form path | Streaming reverse proxy, preserving method, path/query, request body and upstream response |

No backend produces HTTP 503. Upstream timeout produces HTTP 504; connection errors produce HTTP 502; oversized request bodies produce HTTP 413. Proxy responses include `X-Request-Id` and `X-Troika-Backend` on upstream responses. HTTPS termination and authentication for diagnostic endpoints are not implemented in Phase 1.

The simulator exposes `/health`, `/api/info`, `/api/slow?ms=N`, `/api/data`, and `/api/failure?fail=true`. The monitor's health path is set with `health.path` in the config.

## Metrics

`troika_requests_total`, `troika_request_failures_total`, `troika_backend_requests_total`, `troika_backend_connections_active`, `troika_backend_healthy`, `troika_circuit_breaker_open`, `troika_proxy_request_duration_seconds` histogram, and `troika_process_uptime_seconds` are emitted from live process state.
