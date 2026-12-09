# TROIKA

Custom high-performance HTTP load balancer. The repository includes a TypeScript reverse proxy with configurable routing, active health checks, circuit breaking, Prometheus metrics, authenticated runtime controls, an SSE telemetry endpoint, and real backend simulators. The React dashboard and persistent benchmark platform remain unimplemented.

The original project objective is retained: distribute real HTTP requests across backend instances, identify and avoid unhealthy instances, recover them automatically, and expose useful operational measurements. This implementation uses Node.js native HTTP APIs, strict TypeScript, Vitest, Docker Compose, and Prometheus text format.

## Requirements

- Node.js 22 or newer (20+ supported by source)
- npm
- Docker Engine and Docker Compose for the container deployment

## Local development

```sh
npm install
npm run dev
```

In another terminal, start three backend simulators:

```sh
BACKEND_ID=backend-1 PORT=3001 npm run start:backends
BACKEND_ID=backend-2 PORT=3002 npm run start:backends
BACKEND_ID=backend-3 PORT=3003 npm run start:backends
```

On PowerShell, use `$env:BACKEND_ID='backend-1'; $env:PORT='3001'; npm.cmd run start:backends` in each terminal. The default config points to ports 3001–3003.

## Docker Compose

```sh
docker compose up --build
```

The proxy is published on port 8080, and three backend services communicate over the Compose network. The proxy starts before backends are ready and discovers them through repeated health checks. Use `docker compose down` to stop the stack.

## Configuration

Edit [config/troika.config.json](config/troika.config.json). It defines backends, health-check thresholds, proxy limits, circuit-breaker policy, trusted proxies, and the routing algorithm. `PORT`, `HOST`, `ALGORITHM`, `LOG_LEVEL`, `CONFIG_PATH`, and `BACKENDS` can override service settings. `BACKENDS` is a comma-separated list of HTTP origins. Supported algorithms are `round-robin`, `weighted-round-robin`, `least-connections`, `random`, and `ip-hash`.

The proxy accepts HTTP and does not terminate TLS. Configure TLS at an upstream ingress or reverse proxy. Set `ADMIN_TOKEN` to a randomly generated value of at least 24 characters to enable `/admin/*`; admin operations return 503 when it is unset. The token is a shared credential, not a user/role system. Telemetry and health endpoints remain unauthenticated and should stay on a trusted network.

## Endpoints

- `/healthz`, `/readyz`: process liveness/readiness
- `/admin/backends`: backend state and circuit state (bearer-token protected)
- `/admin/algorithm`: POST `{ "algorithm": "least-connections" }` to switch algorithms at runtime (protected)
- `/admin/backends/:id`: PATCH `{ "enabled": false }` or `{ "weight": 2 }` for a configured backend (protected)
- `/admin/events`: up to 250 in-memory operational events (protected)
- `/api/snapshot`, `/api/stream`: live snapshots and one-second SSE telemetry
- `/metrics`: Prometheus text exposition
- Other paths/methods: proxied to a selected healthy backend
- Simulator routes: `/health`, `/api/info`, `/api/slow?ms=500`, `/api/data`, `/api/failure?fail=true`

## Tests and build

```sh
npm test
npm run build
```

## Benchmark

Run the service and simulators, then:

```sh
npm run benchmark -- --url=http://localhost:8080/api/info --duration=10 --concurrency=20
```

The command prints observed totals, success/failure count, throughput, error rate, and p50/p90/p99 latency. No benchmark result is claimed until measured on a specified environment.

The initial measured baseline is recorded in [docs/BENCHMARKS.md](docs/BENCHMARKS.md), including host details and the conditions used. Benchmark output is currently stdout-only; there is no persistent history or cancellable job service.

## Design docs

See [Architecture](docs/ARCHITECTURE.md), [Algorithms](docs/ALGORITHMS.md), [Health Monitoring](docs/HEALTH-MONITORING.md), [API](docs/API.md), and [Development](docs/DEVELOPMENT.md).

Phase 2 integration status and follow-up documentation: [Architecture](docs/PHASE-2-ARCHITECTURE.md), [API contract](docs/PHASE-2-API-CONTRACT.md), [Dashboard](docs/DASHBOARD.md), [Prometheus](docs/PROMETHEUS.md), [Benchmarking](docs/BENCHMARKING.md), [Failure simulation](docs/FAILURE-SIMULATION.md), [Security](docs/SECURITY.md), [Deployment](docs/DEPLOYMENT.md), and [Testing](docs/TESTING.md).
