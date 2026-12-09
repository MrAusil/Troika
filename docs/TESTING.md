# Testing

Run the strict TypeScript build and Vitest suite:

```sh
npm run build
npm test
```

Current suite: 17 tests across four Vitest files. Coverage includes strategy selection, registry accounting/draining, breaker transitions/probe release, config/metrics, HTTP proxying, health failover/recovery, authenticated runtime controls, and telemetry privacy. There are no React component tests or Playwright end-to-end tests because the dashboard is not implemented.
