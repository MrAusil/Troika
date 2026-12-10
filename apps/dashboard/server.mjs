import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const api = process.env.TROIKA_API ?? 'http://127.0.0.1:8080';
const port = Number(process.env.DASHBOARD_PORT ?? 4173);
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
]);
const proxyPaths = new Set(['/api/snapshot', '/api/stream', '/api/info', '/readyz', '/metrics']);

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (proxyPaths.has(url.pathname)) {
    try {
      const upstream = await fetch(new URL(`${url.pathname}${url.search}`, api), { method: request.method, headers: request.headers });
      response.writeHead(upstream.status, {
        'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      if (upstream.body) {
        for await (const chunk of upstream.body) {
          if (!response.write(chunk)) await new Promise((resolve) => response.once('drain', resolve));
        }
      }
      response.end();
    } catch {
      response.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'load_balancer_unavailable' }));
    }
    return;
  }

  const asset = assets.get(url.pathname);
  if (!asset) {
    response.writeHead(404).end('Not found');
    return;
  }
  const path = resolve(root, asset[0]);
  response.writeHead(200, { 'content-type': asset[1], 'cache-control': 'no-store' });
  createReadStream(path).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`TROIKA dashboard listening at http://127.0.0.1:${port}\n`);
});
