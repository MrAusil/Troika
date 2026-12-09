# Deployment

Current Compose deployment starts one load balancer and three backend simulators:

```sh
docker compose up --build
```

The proxy is available at `http://localhost:8080`; simulator ports 3001–3003 are also published for local development. Set `ADMIN_TOKEN` in the deployment environment before using `/admin/*`. `/readyz` returns 503 until at least one backend is healthy. Stop with `docker compose down`.

Compose does not yet provision a dashboard, Prometheus, Grafana, or persistent history volume. Docker image/Compose validation must be reported from an actual build/run, not inferred from the file contents.
