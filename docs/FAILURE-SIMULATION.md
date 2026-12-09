# Failure simulation

The backend simulator can return HTTP 503 from `/api/failure?fail=true`, and it can be configured with `FAIL_MODE=always`. This exercises proxy error accounting and circuit breaker behavior, but does not stop the backend process or independently change its `/health` result. Health failover can be exercised by stopping a simulator process and observing the monitor's configured failure/recovery thresholds.

There is no authenticated simulation control API or measured failover-duration report yet. Keep simulators on a development/test network.
