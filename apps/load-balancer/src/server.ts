import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { loadConfig } from './config/ConfigLoader.js';
import { BackendRegistry } from './registry/BackendRegistry.js';
import { createStrategies } from './algorithms/strategies.js';
import { CircuitBreaker } from './circuit-breaker/CircuitBreaker.js';
import { HealthMonitor } from './health/HealthMonitor.js';
import { MetricsCollector } from './metrics/MetricsCollector.js';
import { Logger } from './logging/Logger.js';
import { ProxyEngine } from './core/ProxyEngine.js';

export async function createLoadBalancer() {
  const config = await loadConfig();
  const logger = new Logger(config.logLevel as 'debug' | 'info' | 'warn' | 'error');
  const registry = new BackendRegistry(config.backends);
  const circuit = new CircuitBreaker(config.circuitBreaker.failureThreshold, config.circuitBreaker.openDurationMs);
  const metrics = new MetricsCollector();
  const monitor = new HealthMonitor(registry, config.health, logger);
  const strategy = createStrategies()[config.algorithm];
  const proxy = new ProxyEngine(registry, strategy, circuit, metrics, logger, { ...config.proxy, trustedProxies: config.trustedProxies });
  let algorithm = config.algorithm;
  const events: Array<{ id: string; time: string; type: string; message: string; details?: Record<string, unknown> }> = [];
  const clients = new Set<ServerResponse>();
  const previousStatuses = new Map(registry.list().map((backend) => [backend.id, backend.status]));
  const addEvent = (type: string, message: string, details?: Record<string, unknown>): void => {
    const event = { id: randomUUID(), time: new Date().toISOString(), type, message, ...(details ? { details } : {}) };
    events.push(event); if (events.length > 250) events.shift();
    const frame = `event: event\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of clients) if (!client.write(frame)) { clients.delete(client); client.end(); }
  };
  const publish = (): void => {
    const backends = registry.list();
    for (const backend of backends) {
      const prior = previousStatuses.get(backend.id);
      if (prior && prior !== backend.status) addEvent('backend_status', `Backend ${backend.id} changed from ${prior} to ${backend.status}`, { backendId: backend.id, from: prior, to: backend.status });
      previousStatuses.set(backend.id, backend.status);
    }
    const snapshot = { time: new Date().toISOString(), algorithm, metrics: metrics.snapshot(), backends: backends.map((backend) => ({ ...backend, responseTimesMs: undefined, circuit: circuit.state(backend.id) })) };
    for (const client of clients) if (!client.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`)) { clients.delete(client); client.end(); }
  };
  const streamTimer = setInterval(publish, 1000); streamTimer.unref();
  const server = createServer((req, res) => { void route(req, res, { proxy, registry, circuit, metrics, getAlgorithm: () => algorithm, setAlgorithm: (name) => { algorithm = name; proxy.setStrategy(createStrategies()[name]); addEvent('algorithm_changed', `Routing algorithm changed to ${name}`, { algorithm: name }); }, events, clients, addEvent }); });
  server.requestTimeout = config.proxy.timeoutMs + 1000;
  server.headersTimeout = Math.max(server.requestTimeout + 1000, 15_000);
  const close = async (): Promise<void> => {
    monitor.stop(); clearInterval(streamTimer); for (const client of clients) client.end(); clients.clear();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  };
  return { config, logger, registry, circuit, metrics, monitor, server, close };
}

interface RouteContext {
  proxy: ProxyEngine; registry: BackendRegistry;
  circuit: CircuitBreaker; metrics: MetricsCollector; getAlgorithm: () => import('./types.js').AlgorithmName;
  setAlgorithm: (name: import('./types.js').AlgorithmName) => void;
  events: Array<{ id: string; time: string; type: string; message: string; details?: Record<string, unknown> }>;
  clients: Set<ServerResponse>; addEvent: (type: string, message: string, details?: Record<string, unknown>) => void;
}

async function route(req: IncomingMessage, res: ServerResponse, ctx: RouteContext): Promise<void> {
  const path = req.url?.split('?')[0];
  const backends = (includeAddress = false): object[] => ctx.registry.list().map((backend) => {
    const { id, name, url, host, port, weight, enabled, status, activeConnections, totalRequests, failedRequests, lastSuccessfulHealthCheck, lastFailedHealthCheck } = backend;
    return { id, name, ...(includeAddress ? { url, host, port } : {}), weight, enabled, status, activeConnections, totalRequests, failedRequests, lastSuccessfulHealthCheck, lastFailedHealthCheck, circuit: ctx.circuit.state(id) };
  });
  if (path === '/healthz') { json(res, 200, { status: 'ok' }); return; }
  if (path === '/readyz') { const healthy = ctx.registry.getHealthy(); const available = healthy.filter((backend) => ctx.circuit.isAvailable(backend.id)); const ready = available.length > 0; json(res, ready ? 200 : 503, { status: ready ? 'ready' : 'not_ready', healthyBackends: healthy.length, availableBackends: available.length }); return; }
  if (path === '/metrics') {
    const states = new Map(ctx.registry.list().map((b) => [b.id, ctx.circuit.state(b.id)]));
    res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' }).end(ctx.metrics.exposition(ctx.registry.list(), states)); return;
  }
  if (path === '/api/snapshot' && req.method === 'GET') { json(res, 200, { time: new Date().toISOString(), algorithm: ctx.getAlgorithm(), metrics: ctx.metrics.snapshot(), backends: backends() }); return; }
  if (path === '/api/stream' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    ctx.clients.add(res); res.write(`event: snapshot\ndata: ${JSON.stringify({ time: new Date().toISOString(), algorithm: ctx.getAlgorithm(), metrics: ctx.metrics.snapshot(), backends: backends() })}\n\n`);
    const heartbeat = setInterval(() => { if (!res.write(': keepalive\n\n')) { clearInterval(heartbeat); ctx.clients.delete(res); } }, 15000); heartbeat.unref();
    res.on('close', () => { clearInterval(heartbeat); ctx.clients.delete(res); }); return;
  }
  if (path?.startsWith('/admin/')) {
    if (!authorized(req, process.env.ADMIN_TOKEN)) { json(res, process.env.ADMIN_TOKEN ? 401 : 503, { error: process.env.ADMIN_TOKEN ? 'unauthorized' : 'admin_controls_disabled' }); return; }
    if (path === '/admin/backends' && req.method === 'GET') { json(res, 200, { algorithm: ctx.getAlgorithm(), backends: backends(true) }); return; }
    if (path === '/admin/events' && req.method === 'GET') { json(res, 200, { events: ctx.events }); return; }
    if (path === '/admin/algorithm' && req.method === 'POST') {
      const body = await readJson(req, res); if (!body) return;
      const name = body.algorithm;
      if (typeof name !== 'string' || !['round-robin', 'weighted-round-robin', 'least-connections', 'random', 'ip-hash'].includes(name)) { json(res, 400, { error: 'invalid_algorithm' }); return; }
      ctx.setAlgorithm(name as import('./types.js').AlgorithmName); json(res, 200, { algorithm: ctx.getAlgorithm() }); return;
    }
    const match = path.match(/^\/admin\/backends\/([A-Za-z0-9._-]+)$/);
    if (match && req.method === 'PATCH') {
      const body = await readJson(req, res); if (!body) return;
      const current = ctx.registry.get(match[1]!); if (!current) { json(res, 404, { error: 'backend_not_found' }); return; }
      if (Object.keys(body).some((key) => !['enabled', 'weight'].includes(key)) || (body.enabled !== undefined && typeof body.enabled !== 'boolean') || (body.weight !== undefined && (typeof body.weight !== 'number' || !Number.isFinite(body.weight) || body.weight <= 0))) { json(res, 400, { error: 'invalid_backend_update' }); return; }
      const updated = ctx.registry.update(current.id, { ...(body.enabled === undefined ? {} : { enabled: body.enabled }), ...(body.weight === undefined ? {} : { weight: body.weight }) });
      ctx.addEvent('backend_updated', `Backend ${updated.id} updated`, { backendId: updated.id, enabled: updated.enabled, weight: updated.weight });
      json(res, 200, { backend: backends(true).find((backend) => (backend as { id: string }).id === updated.id) }); return;
    }
    json(res, 404, { error: 'not_found' }); return;
  }
  ctx.proxy.handle(req, res);
}

function json(res: ServerResponse, status: number, value: unknown): void { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(value)); }
function authorized(req: IncomingMessage, token: string | undefined): boolean {
  if (!token || token.length < 24) return false;
  const header = req.headers.authorization ?? '';
  if (!header.startsWith('Bearer ')) return false;
  const expected = createHash('sha256').update(token).digest(); const actual = createHash('sha256').update(header.slice(7)).digest();
  return timingSafeEqual(expected, actual) && header.slice(7).length === token.length;
}
async function readJson(req: IncomingMessage, res: ServerResponse): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = []; let length = 0;
  try {
    for await (const chunk of req) { const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk); length += data.length; if (length > 16_384) { json(res, 413, { error: 'request_too_large' }); return null; } chunks.push(data); }
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('object required'); return value as Record<string, unknown>;
  } catch { json(res, 400, { error: 'invalid_json' }); return null; }
}

export async function start(): Promise<void> {
  const app = await createLoadBalancer();
  app.monitor.start();
  await new Promise<void>((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(app.config.port, app.config.host, () => { app.server.removeListener('error', reject); resolve(); });
  });
  app.logger.info('TROIKA listening', { host: app.config.host, port: app.config.port, algorithm: app.config.algorithm, backendCount: app.config.backends.length });
  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return; shuttingDown = true;
    app.logger.info('graceful shutdown started', { signal });
    const force = setTimeout(() => { app.logger.error('shutdown deadline reached'); process.exit(1); }, 10_000); force.unref();
    void app.close().then(() => { clearTimeout(force); process.exit(0); }).catch((error: unknown) => { app.logger.error('shutdown failed', { error: String(error) }); process.exit(1); });
  };
  process.once('SIGINT', () => shutdown('SIGINT')); process.once('SIGTERM', () => shutdown('SIGTERM'));
}
