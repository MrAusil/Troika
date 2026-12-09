# Circuit Breaker Verification

Verified on 2026-12-09 with live simulator responses and Vitest integration tests.

## Live sequence

1. With all backends healthy and circuits CLOSED, requests were sent to `/api/failure?fail=true` until each backend reached its configured five failures. All three circuits reported OPEN.
2. While every circuit was OPEN, `/readyz` returned 503 and a proxied request returned 503 because no backend was admissible.
3. After the configured 10 s open interval, a delayed successful request was issued. The selected backend was observed in HALF_OPEN while its response was in flight.
4. The full 200 response body was consumed; the circuit transitioned to CLOSED. Other unprobed circuits remained OPEN.

## Defects fixed

- Audit testing found that completed successful proxy responses did not call `recordSuccess`; the accounting flag inherited `failed=false` and skipped the breaker transition. Upstream completion now records either success or failure explicitly. A live, fully consumed probe confirmed HALF_OPEN -> CLOSED.
- A client disconnect during HALF_OPEN previously left `probeInFlight=true` indefinitely. Cancellation now releases the probe slot without treating the client disconnect as an upstream failure. An integration regression test verifies connection count reaches zero and a subsequent successful probe closes the circuit.

## Other behavior

- 4xx backend responses remain 4xx, release connection accounting, do not increment `failedRequests`, and do not open the circuit (integration test).
- 5xx responses and upstream connection/timeouts count as failures. Health probes do not use the request circuit.
- Multiple concurrent calls are rejected while a HALF_OPEN probe is already in flight. This can produce 503s until the single trial finishes; this is the configured single-probe policy.
