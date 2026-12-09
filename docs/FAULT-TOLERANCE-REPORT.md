# Fault-Tolerance Verification

Verified on 2026-12-09 against the local proxy and three independently controlled Node simulator processes. Health settings were the repository defaults: 3 s normal interval, 1.5 s recovery interval, two failed checks, two successful recovery checks.

## Observations

| Scenario | Observation |
| --- | --- |
| Normal operation | All three backend records reported `HEALTHY`; 300 Round Robin requests reached all three (100 each). |
| One backend stopped under traffic | Health transitioned to `UNHEALTHY` in 4.29 s from process termination. Continuous traffic produced 26,315 successful responses and 5 errors before the traffic loop stopped at the detected transition. |
| One backend restarted | State returned to `HEALTHY` in 3.05 s after restart. |
| Two backends stopped | Health transitions completed in 6.01 s. The first 100-request concurrent sample included 99 HTTP 503 responses and one successful HALF_OPEN trial because the surviving backend's circuit was still OPEN from the previous failure burst. After that trial closed the circuit, a separate 100-request sample reached the single healthy backend successfully (100/100). |
| Complete outage | All three became `UNHEALTHY` in 6.12 s. `/readyz` returned 503; proxied traffic returned HTTP 503 with JSON `{ "error": "No healthy backend available", "requestId": ... }`. |
| Restart after complete outage | One restarted backend returned to `HEALTHY` in 2.96 s and proxied requests resumed with HTTP 200. |

The single-failure error count includes traffic during detection; health-check detection is distinct from request-level failover. Requests fail immediately if they are assigned to a stopped backend before the health monitor removes it or its breaker opens. Other healthy backends continued serving during this interval.

## Caveats

These were local process-stop tests, not container/network partition tests. Times are measured from the local controller's kill/restart calls to observed API state and have approximately 100 ms polling resolution. The 99-response HALF_OPEN result is expected circuit behavior when many concurrent callers arrive before the one allowed probe completes; it is not silent loss. Once the probe succeeds, subsequent requests pass.
