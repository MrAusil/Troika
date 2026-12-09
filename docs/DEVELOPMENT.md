# Development

Install the locked dependencies with `npm ci`, run `npm run dev`, compile with `npm run build`, and run unit/integration coverage with `npm test`. In PowerShell, start each simulator in a separate terminal, for example `$env:BACKEND_ID='backend-1'; $env:PORT='3001'; npm.cmd run start:backends` (repeat for backend-2/3002 and backend-3/3003). The default JSON config expects three local backends.

Use `docker compose up --build` to run the local cluster. Health-check probing allows delayed backend startup. To generate a measurement, run `npm run benchmark -- --url=http://localhost:8080/api/info --duration=10 --concurrency=20`. Record Node version, machine, Docker settings, backend count, algorithm, concurrency, and duration alongside output; the benchmark reports only its actual run.

`ALGORITHM` allows selecting a strategy at process startup. Registry and breaker state are in memory. Only HTTP backend origins are accepted. The health endpoint path is configurable as `health.path` and defaults to `/health`.
