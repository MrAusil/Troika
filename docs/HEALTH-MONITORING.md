# Health and fault tolerance

The monitor probes the configured `health.path` (default `/health`) on every enabled backend independently of request traffic. Probe timeout, interval, expected codes, failure/success thresholds, and recovery interval are configurable. A failing backend becomes `UNHEALTHY` after the configured consecutive failures and is immediately removed from the request pool. On its first successful probe it enters `RECOVERING`; after the success threshold it returns to `HEALTHY`.

States are `HEALTHY`, `UNHEALTHY`, `RECOVERING`, `DRAINING`, and `DISABLED`. A disabled backend cannot be selected. Health check timestamps are retained in registry snapshots.

Each backend circuit opens after the configured number of failed proxied requests, blocks requests for its open duration, then allows one `HALF_OPEN` probe request. Success closes the circuit; failure reopens it. HTTP 5xx responses and proxy transport failures count as failures. Health checks do not flow through the request circuit.

The registry keeps active request counts clamped at zero, including on failed requests and client cancellation. Process restart clears in-memory counters and circuit state.
