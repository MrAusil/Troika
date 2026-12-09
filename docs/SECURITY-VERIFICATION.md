# Security Verification

Verified locally on 2026-12-09. A temporary random `ADMIN_TOKEN` was held in the test process environment and was not written to tracked files.

| Check | Observed result |
| --- | --- |
| Protected request without credentials while token is configured | 401 |
| Invalid bearer token | 401 |
| Admin API when token is absent | 503 `admin_controls_disabled` (automated test) |
| Valid bearer token | Administrative reads and updates accepted |
| Unsupported algorithm | 400 |
| Unknown backend ID | 404 |
| Non-positive weight | 400 |
| Non-boolean enabled field | 400 |
| Malformed JSON | 400 |
| Body larger than 16 KiB | 413 |
| Public snapshot backend URL/host/port | Omitted after audit fix |
| Authenticated admin backend snapshot | Contains configured backend address |
| CORS | No `Access-Control-Allow-Origin` header is added |
| Secret logging | Logger filters authorization/token/secret-named fields; the temporary token did not appear in service logs |

## Code review

- Proxy targets come only from validated configured HTTP origins; incoming request paths are origin-form and do not control upstream hosts.
- Backend mutation accepts only known IDs and `enabled`/positive `weight`, not arbitrary URLs or commands.
- Proxy honors `X-Forwarded-For` only for a configured exact socket peer IP. Trusted and untrusted behavior has integration coverage.
- Bearer comparison uses SHA-256 digests and `timingSafeEqual`; tokens shorter than 24 characters cannot authorize.
- Public telemetry, `/metrics`, health, and readiness endpoints remain unauthenticated. They should be restricted to a trusted network. Admin token transport requires TLS at an ingress for non-local use.

## Limits

This is not a penetration test. The shared token has no user, role, expiry, or rotation facility. Runtime backend updates are in memory and there is no durable admin audit log. TLS is not implemented in the listener. Operators control static backend configuration and must treat its origins as trusted.
