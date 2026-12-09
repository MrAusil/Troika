import { createServer, request as httpRequest, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendRegistry } from '../../apps/load-balancer/src/registry/BackendRegistry.js';
import { RoundRobinStrategy } from '../../apps/load-balancer/src/algorithms/strategies.js';
import { CircuitBreaker } from '../../apps/load-balancer/src/circuit-breaker/CircuitBreaker.js';
import { MetricsCollector } from '../../apps/load-balancer/src/metrics/MetricsCollector.js';
import { Logger } from '../../apps/load-balancer/src/logging/Logger.js';
import { ProxyEngine } from '../../apps/load-balancer/src/core/ProxyEngine.js';

const servers: Server[] = [];
function listen(server: Server): Promise<number> { servers.push(server); return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port))); }
afterEach(async () => { await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve())))); });

describe('HTTP reverse proxy', () => {
  it('streams requests and preserves method, path, query, headers and response', async () => {
    const backend = createServer((req, res) => {
      const chunks: Buffer[] = []; req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => { res.writeHead(201, { 'x-backend-test': 'preserved', 'content-type': 'application/json' }); res.end(JSON.stringify({ method: req.method, url: req.url, body: Buffer.concat(chunks).toString(), header: req.headers['x-check'], forwardedFor: req.headers['x-forwarded-for'] })); });
    });
    const port = await listen(backend); const registry = new BackendRegistry([{ id: 'one', name: 'one', url: `http://127.0.0.1:${port}`, weight: 1 }]); registry.setStatus('one', 'HEALTHY');
    const proxy = createServer((req, res) => new ProxyEngine(registry, new RoundRobinStrategy(), new CircuitBreaker(5, 500), new MetricsCollector(), new Logger('error'), { timeoutMs: 1000, maxRequestBytes: 1000, trustedProxies: [] }).handle(req, res));
    const frontPort = await listen(proxy);
    const response = await fetch(`http://127.0.0.1:${frontPort}/echo?q=hello`, { method: 'POST', headers: { 'x-check': 'yes', 'content-type': 'text/plain', 'x-forwarded-for': '203.0.113.99' }, body: 'payload' });
    expect(response.status).toBe(201); expect(response.headers.get('x-backend-test')).toBe('preserved');
    expect(await response.json()).toMatchObject({ method: 'POST', url: '/echo?q=hello', body: 'payload', header: 'yes', forwardedFor: '127.0.0.1' });
  });

  it('returns 503 when no backend is eligible', async () => {
    const registry = new BackendRegistry([{ id: 'one', name: 'one', url: 'http://127.0.0.1:1', weight: 1 }]);
    const proxy = createServer((req, res) => new ProxyEngine(registry, new RoundRobinStrategy(), new CircuitBreaker(5, 500), new MetricsCollector(), new Logger('error'), { timeoutMs: 1000, maxRequestBytes: 1000, trustedProxies: [] }).handle(req, res));
    const port = await listen(proxy); const response = await fetch(`http://127.0.0.1:${port}/`);
    expect(response.status).toBe(503);
  });

  it('preserves dot segments in the request target', async () => {
    const backend = createServer((req, res) => res.end(req.url));
    const port = await listen(backend); const registry = new BackendRegistry([{ id: 'path', name: 'path', url: `http://127.0.0.1:${port}`, weight: 1 }]); registry.setStatus('path', 'HEALTHY');
    const proxy = createServer((req, res) => new ProxyEngine(registry, new RoundRobinStrategy(), new CircuitBreaker(5, 500), new MetricsCollector(), new Logger('error'), { timeoutMs: 1000, maxRequestBytes: 1000, trustedProxies: [] }).handle(req, res));
    const frontPort = await listen(proxy);
    const result = await new Promise<string>((resolve, reject) => {
      const req = httpRequest({ host: '127.0.0.1', port: frontPort, path: '/a/../b?q=1' }, (res) => {
        const chunks: Buffer[] = []; res.on('data', (chunk: Buffer) => chunks.push(chunk)); res.on('end', () => resolve(Buffer.concat(chunks).toString()));
      });
      req.on('error', reject); req.end();
    });
    expect(result).toBe('/a/../b?q=1');
  });

  it('times out a hung backend and releases its connection count', async () => {
    const backend = createServer(() => { /* Deliberately hold the response until the proxy timeout closes the socket. */ });
    const port = await listen(backend); const registry = new BackendRegistry([{ id: 'slow', name: 'slow', url: `http://127.0.0.1:${port}`, weight: 1 }]); registry.setStatus('slow', 'HEALTHY');
    const proxy = createServer((req, res) => new ProxyEngine(registry, new RoundRobinStrategy(), new CircuitBreaker(5, 500), new MetricsCollector(), new Logger('error'), { timeoutMs: 50, maxRequestBytes: 1000, trustedProxies: [] }).handle(req, res));
    const frontPort = await listen(proxy); const response = await fetch(`http://127.0.0.1:${frontPort}/slow`);
    expect(response.status).toBe(504);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(registry.get('slow')?.activeConnections).toBe(0);
  });
});
