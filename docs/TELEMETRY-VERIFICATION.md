# Telemetry Verification

Verified on 2026-12-09 using live HTTP requests against three simulator instances.

- `GET /api/snapshot` returned current algorithm, process counters/recent rate, backend health/request/connection state, timestamps, and circuit states. Public data omitted internal backend URLs/hosts/ports after the audit fix. Authenticated `/admin/backends` retained addresses.
- Two concurrent SSE subscribers both received the initial `snapshot` and a subsequent `algorithm_changed` event.
- Backend disable/re-enable changes were reflected in snapshots and events; health monitor recovery was observed.
- 260 algorithm changes were generated; `/admin/events` retained exactly the newest 250 events. This verifies the in-memory history bound.
- Closing the SSE readers completed client connections. The implementation removes clients on response close and shares one publisher timer across clients.
- SSE uses event types `snapshot` and `event`; it sends snapshots every second and keepalive comments every 15 seconds. There is no persisted event cursor or restart persistence.

Telemetry endpoints are unauthenticated, read-only, and should be network-restricted. The control token is never placed in the event stream or a URL.
