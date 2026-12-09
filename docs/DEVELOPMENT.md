# Development

Install dependencies with `npm install`, run `npm run dev`, compile with `npm run build`, and run unit/integration coverage with `npm test`. Start backend simulators with `BACKEND_ID=backend-1 PORT=3001 npm run start:backends` (repeat in separate terminals). The default JSON config expects three local backends.

Use `docker compose up --build` to run the local cluster. Health-check probing allows delayed backend startup. To generate a measurement, run `npm run benchmark -- --url=http://localhost:8080/api/info --duration=10 --concurrency=20`. Record Node version, machine, Docker settings, backend count, algorithm, concurrency, and duration alongside output; the benchmark reports only its actual run.

`ALGORITHM` allows selecting a strategy at process startup. Registry and breaker state are in memory. Only HTTP backend origins are accepted. The health endpoint path is configurable as `health.path` and defaults to `/health`.
