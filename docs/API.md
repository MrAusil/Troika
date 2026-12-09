# HTTP API

The listener defaults to `0.0.0.0:8080`.

| Path | Behavior |
| --- | --- |
| `GET /healthz` | Process liveness JSON |
| `GET /readyz` | 200 when at least one backend is healthy; otherwise 503 |
| `GET /admin/backends` | Backend snapshots and circuit state; requires `ADMIN_TOKEN` |
| `POST /admin/algorithm` | Change among the five supported algorithms; requires `ADMIN_TOKEN` |
| `PATCH /admin/backends/:id` | Change configured backend enabled state/weight; requires `ADMIN_TOKEN` |
| `GET /admin/events` | Bounded process-local operational event history; requires `ADMIN_TOKEN` |
| `GET /api/snapshot` | Current live metrics and backend snapshot |
| `GET /api/stream` | Server-sent snapshot and state-change events |
| `GET /metrics` | Prometheus text exposition, version 0.0.4 |
| Any other origin-form path | Streaming reverse proxy, preserving method, path/query, request body and upstream response |

When no backend is available, the proxy returns HTTP 503. Upstream timeout produces HTTP 504; connection errors produce HTTP 502; oversized request bodies produce HTTP 413. Proxy responses include `X-Request-Id` and `X-Troika-Backend` on upstream responses. Set a random `ADMIN_TOKEN` (at least 24 characters) to enable protected administrative routes. Telemetry and diagnostic endpoints remain unauthenticated; restrict them to a trusted network.

The simulator exposes `/health`, `/api/info`, `/api/slow?ms=N`, `/api/data`, and `/api/failure?fail=true`. The monitor's health path is set with `health.path` in the config.

## Metrics

`troika_requests_total`, `troika_request_failures_total`, `troika_backend_requests_total`, `troika_backend_connections_active`, `troika_backend_healthy`, `troika_circuit_breaker_open`, `troika_proxy_request_duration_seconds` histogram, and `troika_process_uptime_seconds` are emitted from live process state.
