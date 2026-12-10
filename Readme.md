# TROIKA

TROIKA is a custom HTTP load balancer prototype built with Node.js and TypeScript. It streams requests to configured HTTP backends, applies five routing algorithms, monitors health, opens per-backend circuit breakers, and exposes Prometheus-compatible metrics and live SSE telemetry.

The repository contains the load-balancer engine, three-backend simulator, a read-only browser dashboard, authenticated runtime controls, and an HTTP benchmark client. It does **not** include Prometheus/Grafana servers, persistent benchmark history, or production deployment configuration.

## Verified capabilities

- Native HTTP streaming reverse proxy with request limits, timeout handling, request IDs, and backend response identity headers.
- Round Robin, Weighted Round Robin, Least Connections, Random, and IP Hash routing.
- Active health checks, unhealthy removal, automatic recovery, and per-backend circuit breakers.
- Runtime algorithm switching and configured-backend enable/disable and weight updates behind a shared bearer token.
- Public current-state snapshot and one-way SSE telemetry, plus Prometheus text output at `/metrics`.
- Three independent backend simulator processes and a CLI load benchmark.

The local verification results and limitations are in [docs/RELEASE-AUDIT.md](docs/RELEASE-AUDIT.md), [docs/FINAL-TEST-REPORT.md](docs/FINAL-TEST-REPORT.md), and [docs/FINAL-BENCHMARK-REPORT.md](docs/FINAL-BENCHMARK-REPORT.md).

## Requirements

- Node.js 20 or newer and npm
- Docker Desktop and Docker Compose only for the container workflow

Install the locked dependencies:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
```

## Run locally on PowerShell

Open three PowerShell terminals and start one simulator in each:

```powershell
$env:BACKEND_ID = 'backend-1'; $env:PORT = '3001'; npm.cmd run start:backends
```

```powershell
$env:BACKEND_ID = 'backend-2'; $env:PORT = '3002'; npm.cmd run start:backends
```

```powershell
$env:BACKEND_ID = 'backend-3'; $env:PORT = '3003'; npm.cmd run start:backends
```

In a fourth terminal, start TROIKA with a temporary administrative credential:

```powershell
$env:HOST = '127.0.0.1'
$env:PORT = '8080'
$env:BACKENDS = 'http://127.0.0.1:3001,http://127.0.0.1:3002,http://127.0.0.1:3003'
$env:ADMIN_TOKEN = (1..2 | ForEach-Object { [guid]::NewGuid().ToString('N') }) -join ''
npm.cmd start
```

Use `Ctrl+C` in each terminal to stop the service. `BACKENDS` creates IDs `backend-1`, `backend-2`, and `backend-3`; use those IDs with runtime controls. Keep the bearer token in the server environment and do not put it in a URL or commit it.

## API

Start the read-only browser dashboard with `npm.cmd run dashboard` and open `http://127.0.0.1:4173`. Its default load-balancer URL is `http://127.0.0.1:8080`; set `$env:TROIKA_API` first when the balancer uses another address. The dashboard shows live backend health, request counts, routing strategy, and telemetry.

Base URL in the local workflow: `http://127.0.0.1:8080`.

| Endpoint | Authentication | Purpose |
| --- | --- | --- |
| `GET /healthz` | None | Process liveness |
| `GET /readyz` | None | Ready only when at least one healthy backend circuit is available |
| `GET /api/snapshot` | None | Live counters, algorithm, and sanitized backend state |
| `GET /api/stream` | None | SSE snapshots and bounded operational events |
| `GET /metrics` | None | Prometheus text exposition |
| `GET /admin/backends` | Bearer token | Backend details including configured addresses |
| `GET /admin/events` | Bearer token | Up to 250 recent in-memory events |
| `POST /admin/algorithm` | Bearer token | Select one of the five known algorithms |
| `PATCH /admin/backends/:id` | Bearer token | Change configured backend `enabled` and/or positive `weight` |

Example PowerShell calls:

```powershell
Invoke-RestMethod http://127.0.0.1:8080/api/snapshot
Invoke-RestMethod http://127.0.0.1:8080/metrics
$headers = @{ Authorization = "Bearer $env:ADMIN_TOKEN" }
Invoke-RestMethod http://127.0.0.1:8080/admin/algorithm -Method Post -Headers $headers -ContentType 'application/json' -Body '{"algorithm":"weighted-round-robin"}'
```

Admin actions and event history are in memory and reset on restart. The shared token is not a user/role system. Health, telemetry, and metrics are unauthenticated; keep the listener on a trusted network or put it behind a secured TLS ingress.

## Benchmark

Against a running local instance:

```powershell
npm.cmd run benchmark -- --url=http://127.0.0.1:8080/api/info --duration=15 --concurrency=10
```

The client reports successful/failed requests, throughput, response-header backend distribution, and min/average/p50/p75/p90/p95/p99/max latency. Results print to stdout; there is no persisted benchmark job service. The repeatable local test matrix and limitations are in [docs/FINAL-BENCHMARK-REPORT.md](docs/FINAL-BENCHMARK-REPORT.md).

## Docker Compose

```powershell
docker compose config --quiet
docker compose up --build -d
docker compose ps
docker compose logs
docker compose down
```

The Docker CLI and Compose file are present. In the audit environment the Docker Desktop service was stopped and the Engine pipe unavailable, so a container build/run is **not verified**. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the exact host blocker and startup steps.

## Configuration and limitations

Edit `config/troika.config.json` or use `PORT`, `HOST`, `ALGORITHM`, `LOG_LEVEL`, `CONFIG_PATH`, and comma-separated `BACKENDS` environment overrides. `ADMIN_TOKEN` enables admin routes only when it is at least 24 characters. Backend targets must be configured HTTP origins; the application does not terminate TLS.

The browser dashboard is a read-only operational view. The project has no Prometheus server, Grafana dashboards, persistence, authentication identities/roles, or Playwright tests. Counters and event history are process-local. Do not describe it as production-ready.

## Project documentation

- [Architecture](docs/ARCHITECTURE.md) · [HTTP API](docs/API.md) · [Algorithms](docs/ALGORITHMS.md) · [Health monitoring](docs/HEALTH-MONITORING.md)
- [Release audit](docs/RELEASE-AUDIT.md) · [Routing verification](docs/ROUTING-VERIFICATION.md) · [Fault tolerance](docs/FAULT-TOLERANCE-REPORT.md) · [Circuit breaker verification](docs/CIRCUIT-BREAKER-VERIFICATION.md)
- [Security verification](docs/SECURITY-VERIFICATION.md) · [Telemetry verification](docs/TELEMETRY-VERIFICATION.md) · [Final tests](docs/FINAL-TEST-REPORT.md) · [Benchmark report](docs/FINAL-BENCHMARK-REPORT.md)
- [Demonstration guide](docs/DEMO-GUIDE.md) · [Release draft](docs/LINKEDIN-RELEASE-DRAFT.md)
