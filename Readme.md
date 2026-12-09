# TROIKA

Custom high-performance HTTP load balancer. Phase 1 provides a TypeScript reverse proxy with configurable routing, active health checks, circuit breaking, operational metrics, and a real backend simulator. The React dashboard and performance visualization experience remain Phase 2 work.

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

The proxy accepts HTTP and does not terminate TLS. Configure TLS at an upstream ingress or reverse proxy. Diagnostic endpoints currently have no authentication, so keep port 8080 on a trusted network.

## Endpoints

- `/healthz`, `/readyz`: process liveness/readiness
- `/admin/backends`: backend state and circuit state (read-only)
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

The initial measured baseline is recorded in [docs/BENCHMARKS.md](docs/BENCHMARKS.md), including host details and the conditions used.

## Design docs

See [Architecture](docs/ARCHITECTURE.md), [Algorithms](docs/ALGORITHMS.md), [Health Monitoring](docs/HEALTH-MONITORING.md), [API](docs/API.md), and [Development](docs/DEVELOPMENT.md).
