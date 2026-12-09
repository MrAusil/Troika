# Final Test Report

Verification date: 2026-12-09.

## Automated results

| Check | Result |
| --- | --- |
| `npm run build` | Passed (strict TypeScript compile) |
| `npm test` | Passed: 17 tests across 4 files; 0 failed, 0 skipped |
| Latest Vitest duration | 2.11 s |
| `git diff --check` | Passed after source and documentation edits |
| `npm ls --depth=0` | Passed; installed top-level dependencies match package.json |
| `docker compose config --quiet` | Passed after the optional ADMIN_TOKEN Compose mapping |
| `docker compose build` | Not run successfully: Docker Engine could not be reached |

The 17 tests cover all five strategy implementations, deterministic random selection, IPv4/IPv6 IP Hash stability, config validation, registry accounting/draining, breaker state and probe cancellation, successful recovery through HALF_OPEN, client 4xx handling, trusted/untrusted forwarded identity, proxy method/path/query/body/header behavior, timeouts, health transitions, protected controls, readiness, and public snapshot sanitization.

## Live HTTP verification

Ran one TROIKA process on `127.0.0.1:18080` and three independent simulators on ports 3101–3103. Confirmed `/healthz` 200, `/readyz` 200 with three healthy/available backends, `/metrics` 200 with Prometheus exposition, public `/api/snapshot`, SSE snapshots/events, query preservation on `/api/slow?ms=7`, response request/backend headers, runtime algorithm changes, backend disable/re-enable, and recovery.

Control API cases returned the expected status: unauthorized/bad token 401, missing server token 503, invalid algorithm 400, unknown ID 404, invalid weight/enabled 400, malformed JSON 400, and >16 KiB body 413. The same token-authenticated tests passed in Vitest.

The proxy integration tests verify POST method/body/header forwarding and response propagation using an actual local echo backend. The live public simulator does not have an echo endpoint, so that detail was not inferred from `/api/info`.

## Not covered

No browser/E2E suite exists. No Docker container, external network, TLS, large payload, long-duration soak, or production-grade penetration test was executed. See the individual routing, fault, security, telemetry, and benchmark reports for measurements and limits.
