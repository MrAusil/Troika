# Phase 2 API Contract

## Existing endpoints

| Method/path | Current behavior |
| --- | --- |
| GET `/healthz` | Returns `{status:"ok"}` while the listener responds. |
| GET `/readyz` | Returns 200 when a healthy backend has an available circuit; otherwise 503. |
| GET `/admin/backends` | Returns `{algorithm, backends}` with registry snapshots and circuit state; requires bearer token. |
| GET `/metrics` | Returns Prometheus text format 0.0.4 from actual in-memory process metrics. |
| Other origin-form requests | Stream through the configured routing strategy to an eligible backend. |

## Implemented additions

| Method/path | Behavior |
| --- | --- |
| GET `/api/snapshot` | Current algorithm, process counters/recent rate, and sanitized backend snapshots/circuit states. |
| GET `/api/stream` | SSE `snapshot` events every second and `event` records when state changes; keepalive comments every 15 seconds. |
| GET `/admin/backends` | Backend snapshots; requires bearer token. |
| GET `/admin/events` | Bounded in-memory event history (up to 250); requires bearer token. |
| POST `/admin/algorithm` | JSON `{ "algorithm": "least-connections" }`; requires bearer token. |
| PATCH `/admin/backends/:id` | JSON with `enabled` boolean and/or positive `weight`; requires bearer token and configured backend ID. |

Set `ADMIN_TOKEN` to a random secret of at least 24 characters to enable administrative routes. Missing token disables admin access (503); invalid credentials return 401. Do not put the token in a URL. Live stream data, `/api/snapshot`, liveness/readiness, and metrics are read-only and unauthenticated. Public snapshots omit backend URLs/hosts/ports. No route accepts a free-form command or arbitrary backend URL. `/readyz` also returns 503 when all healthy backends are blocked by their circuits.

Backend updates are in-memory and are lost on restart. SSE clients should reconnect and regard snapshots as current state because the event history is bounded.
