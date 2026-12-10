# TROIKA dashboard

The repository includes a lightweight, read-only browser dashboard in `apps/dashboard`. It displays live request totals and rates, failed requests, backend health, and routing distribution. It consumes `/api/snapshot` and `/api/stream`; those values come from the running load-balancer process.

Start the dashboard on its default local API target (`http://127.0.0.1:8080`) with:

```powershell
npm.cmd run dashboard
```

If the load balancer uses another port, set its base URL before starting the dashboard:

```powershell
$env:TROIKA_API = 'http://127.0.0.1:8081'
npm.cmd run dashboard
```

Open `http://127.0.0.1:4173`. The small Node server serves the page and proxies its telemetry requests to the configured load balancer, so no frontend package install or CORS configuration is needed. The UI is read-only and does not handle the admin bearer token.

The stream has no persisted cursor; reconnect by consuming the next snapshot. The dashboard shows a reconnecting state when the stream or snapshot endpoint is unavailable. No React build or browser automation tests are included.
