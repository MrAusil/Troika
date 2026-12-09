# Testing

Run the strict TypeScript build and Vitest suite:

```sh
npm run build
npm test
```

Current tests cover strategy selection, registry accounting/draining, breaker transitions, config/metrics, HTTP proxying, health failover/recovery, and authenticated runtime algorithm control. There are no React component tests or Playwright end-to-end tests because the dashboard is not implemented.
