# Phase 2 API Contract

## Phase 1 endpoints verified in source

| Method/path | Current behavior |
| --- | --- |
| GET `/healthz` | Always returns `{status:"ok"}` while the listener responds. |
| GET `/readyz` | Currently identical to liveness; readiness semantics need implementation. |
| GET `/admin/backends` | Returns `{algorithm, backends}` with registry snapshots and circuit state. It is currently unauthenticated. |
| GET `/metrics` | Returns Prometheus text format 0.0.4 from actual in-memory process metrics. |
| Other origin-form requests | Stream through the configured routing strategy to an eligible backend. |

## Implemented additions

| Method/path | Behavior |
| --- | --- |
| GET `/api/snapshot` | Current algorithm, cumulative process counters/rate, backend snapshots, and circuit states. |
| GET `/api/stream` | SSE `snapshot` events every second and `event` records when state changes; keepalive comments every 15 seconds. |
| GET `/admin/backends` | Backend snapshots; requires bearer token. |
| GET `/admin/events` | Bounded in-memory event history (up to 250); requires bearer token. |
| POST `/admin/algorithm` | JSON `{ "algorithm": "least-connections" }`; requires bearer token. |
| PATCH `/admin/backends/:id` | JSON with `enabled` boolean and/or positive `weight`; requires bearer token and configured backend ID. |

Set `ADMIN_TOKEN` to a random secret of at least 24 characters to enable administrative routes. Missing token disables admin access (503); invalid credentials return 401. Do not put the token in a URL. Live stream data and `/api/snapshot` are read-only and unauthenticated. No route accepts a free-form command or arbitrary backend URL.

Backend updates are in-memory and are lost on restart. SSE clients should reconnect and regard snapshots as current state because the event history is bounded.
