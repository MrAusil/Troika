# TROIKA Demonstration Guide

This demo uses four PowerShell terminals and actual local processes. It is a prototype demonstration, not a production deployment.

## Scene 1 — Start three backends and TROIKA

In three terminals:

```powershell
$env:BACKEND_ID = 'backend-1'; $env:PORT = '3001'; npm.cmd run start:backends
```

```powershell
$env:BACKEND_ID = 'backend-2'; $env:PORT = '3002'; npm.cmd run start:backends
```

```powershell
$env:BACKEND_ID = 'backend-3'; $env:PORT = '3003'; npm.cmd run start:backends
```

In terminal 4:

```powershell
$env:HOST = '127.0.0.1'
$env:PORT = '8080'
$env:BACKENDS = 'http://127.0.0.1:3001,http://127.0.0.1:3002,http://127.0.0.1:3003'
$env:ADMIN_TOKEN = (1..2 | ForEach-Object { [guid]::NewGuid().ToString('N') }) -join ''
npm.cmd start
```

Expected: structured startup log and a listener on `127.0.0.1:8080`.

## Scene 2 — Show healthy backends

In a fifth terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8080/readyz
Invoke-RestMethod http://127.0.0.1:8080/api/snapshot | ConvertTo-Json -Depth 5
```

Expected: three backend records eventually show `HEALTHY`, and readiness reports three available backends.

## Scene 3 — Show live routing

```powershell
1..9 | ForEach-Object { Invoke-RestMethod http://127.0.0.1:8080/api/info | Select-Object backendId }
```

Expected with default Round Robin: backend identities rotate among all three.

## Scene 4 — Switch algorithms with authentication

```powershell
$headers = @{ Authorization = "Bearer $env:ADMIN_TOKEN" }
Invoke-RestMethod http://127.0.0.1:8080/admin/algorithm -Method Post -Headers $headers -ContentType 'application/json' -Body '{"algorithm":"weighted-round-robin"}'
Invoke-RestMethod http://127.0.0.1:8080/admin/backends -Headers $headers
```

Expected: response names `weighted-round-robin`; admin backend details include configured addresses.

## Scene 5 — Show actual metrics and telemetry

```powershell
Invoke-RestMethod http://127.0.0.1:8080/metrics
curl.exe -N http://127.0.0.1:8080/api/stream
```

Expected: Prometheus counters/histograms and SSE snapshots from process state. The stream is public and should be used only on this trusted local interface.

## Scene 6 — Stop one backend and observe failover

In the backend 2 terminal press `Ctrl+C`. In the observation terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:8080/api/snapshot | ConvertTo-Json -Depth 5
```

Expected after the configured consecutive failed probes: backend 2 becomes `UNHEALTHY`; new traffic avoids it. A request already selected before detection can fail, and circuit breaker behavior can delay re-admission after restart.

## Scene 7 — Restart and observe recovery

Restart backend 2 in its terminal:

```powershell
$env:BACKEND_ID = 'backend-2'; $env:PORT = '3002'; npm.cmd run start:backends
```

Expected: after successful recovery probes, backend 2 returns to `HEALTHY` and becomes eligible. `/admin/events` shows bounded status changes.

## Scene 8 — Run a real benchmark

```powershell
npm.cmd run benchmark -- --url=http://127.0.0.1:8080/api/info --duration=15 --concurrency=10
```

Expected: actual counts, latency percentiles, errors, and backend distribution. Results vary by host load. Do not call these production capacity figures.

## Stop

Press `Ctrl+C` in the load balancer terminal and each backend terminal. The Docker version of this demo is not verified in the audit host; see [DEPLOYMENT.md](DEPLOYMENT.md).
