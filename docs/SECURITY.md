# Security

Administrative routes require `ADMIN_TOKEN` with at least 24 characters. Generate a random secret, pass it only to the server environment, and send it in the `Authorization: Bearer` header. With no token, administrative operations return 503. Runtime backend actions only accept configured IDs and do not register arbitrary network targets. Request bodies are capped at 16 KiB and algorithm names are allowlisted.

The token is a single shared operator credential; there are no user accounts, roles, sessions, or audit persistence. `/api/snapshot`, `/api/stream`, `/healthz`, `/readyz`, and `/metrics` are unauthenticated and should remain on a trusted network. Terminate TLS at a trusted ingress. Do not expose the bearer token in logs or browser URLs. Review trusted proxy settings before accepting forwarded addresses.
