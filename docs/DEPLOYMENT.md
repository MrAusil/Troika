# Deployment

Current Compose deployment starts one load balancer and three backend simulators:

```sh
docker compose up --build
```

The proxy is available at `http://localhost:8080`; simulator ports 3001–3003 are also published for local development. Set `ADMIN_TOKEN` in the deployment environment before using `/admin/*`. `/readyz` returns 503 until at least one backend is healthy. Stop with `docker compose down`.

Compose does not yet provision a dashboard, Prometheus, Grafana, or persistent history volume.

## Verification host result

Docker CLI 29.2.1 and Compose 5.0.2 are installed. `docker compose config --quiet` succeeds. Docker Desktop executable is present, but the `com.docker.service` Windows service is `Stopped` (Manual); the Engine named pipe `//./pipe/docker_engine` is absent. `wsl.exe --status` is denied by the host environment. `docker compose build` could not connect to the daemon, so no image build, container startup, health check, or container-network validation is claimed.

To continue on this Windows machine, start **Docker Desktop** from the Start menu and wait until its status says the engine is running. Then open a new PowerShell window and run `docker context ls`, `docker info`, `docker compose config --quiet`, and `docker compose up --build -d`. Confirm all four services with `docker compose ps`, inspect startup with `docker compose logs`, and check `http://localhost:8080/readyz`. If Desktop reports that WSL2 is unavailable, resolve the Windows/WSL access policy with the machine administrator; this verification session did not bypass it or start the stopped service.
