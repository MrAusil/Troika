# Dashboard status

No React application is implemented in this repository yet. The server exposes `/api/snapshot` and `/api/stream` for a future dashboard. Snapshots use the in-process counters, health states, and circuit breaker states. They are not synthetic. The current stream is server-sent events and is read-only.

The stream has no persisted cursor; reconnect by consuming the next snapshot. Display a disconnected or stale state if the browser's EventSource/fetch stream closes. Use a streaming `fetch` client if the dashboard must attach credentials to admin requests; never put `ADMIN_TOKEN` in a query string.

No dashboard URL, React build, browser test, or UI controls are available yet.
