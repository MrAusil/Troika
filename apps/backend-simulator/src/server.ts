import { createServer } from 'node:http';
import { hostname } from 'node:os';

const id = process.env.BACKEND_ID ?? 'backend-local';
const port = Number(process.env.PORT ?? 3000);
const failMode = process.env.FAIL_MODE ?? 'off';
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const json = (status: number, value: unknown): void => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(value));
  };
  if (url.pathname === '/health') { json(200, { backendId: id, status: 'healthy' }); return; }
  if (url.pathname === '/api/info') { json(200, { backendId: id, hostname: hostname(), timestamp: new Date().toISOString(), status: 'success' }); return; }
  if (url.pathname === '/api/slow') {
    const ms = Math.min(30_000, Math.max(0, Number(url.searchParams.get('ms') ?? 500)));
    await new Promise((resolve) => setTimeout(resolve, ms)); json(200, { backendId: id, delayMs: ms, timestamp: new Date().toISOString(), status: 'success' }); return;
  }
  if (url.pathname === '/api/data') { json(200, { backendId: id, timestamp: new Date().toISOString(), status: 'success', data: { sequence: Date.now(), items: [{ id: 1, value: 'troika' }, { id: 2, value: 'load-balancer' }] } }); return; }
  if (url.pathname === '/api/failure') {
    const shouldFail = url.searchParams.get('fail') === 'true' || failMode === 'always';
    json(shouldFail ? 503 : 200, { backendId: id, timestamp: new Date().toISOString(), status: shouldFail ? 'failure' : 'success' }); return;
  }
  json(404, { backendId: id, error: 'not_found' });
});

server.listen(port, '0.0.0.0', () => process.stdout.write(`${JSON.stringify({ level: 'info', message: 'backend simulator listening', backendId: id, port })}\n`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(() => process.exit(0)));
