# TROIKA Phase 2 Implementation Plan

## Inspection findings

The repository contains a strict TypeScript Node.js proxy, five routing strategies, active health checks, per-backend circuit breakers, Prometheus text exposition, a simulator, a short benchmark script, and Vitest unit/integration/fault-tolerance suites. Algorithm selection is startup-only because `ProxyEngine` captures a strategy. `/readyz` currently always returns 200; `/admin/backends` is unauthenticated and read-only. Metrics are process-local counters and histograms. Compose has three simulators and one proxy.

## Work order

1. Preserve the data plane and establish architecture/API contracts.
2. Add authenticated runtime algorithm/backend controls and truthful readiness.
3. Add bounded live telemetry and operational events, with connection cleanup.
4. Extend real benchmark collection and persist results with restart-safe storage.
5. Add controlled simulator failure actions only in an explicitly enabled test environment.
6. Add React monitoring and control UI using actual APIs, with disconnected/stale states.
7. Provision Prometheus/Grafana and complete deployment wiring.
8. Run the existing and new verification suites, real HTTP scenarios, and report environment limits.

No feature is considered implemented solely because it appears in this plan. Each milestone must be validated against the actual server and must not use fabricated telemetry.
