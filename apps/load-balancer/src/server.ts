import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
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
  const server = createServer((req, res) => route(req, res, proxy, registry, circuit, metrics, strategy.name));
  server.requestTimeout = config.proxy.timeoutMs + 1000;
  server.headersTimeout = Math.max(server.requestTimeout + 1000, 15_000);
  const close = async (): Promise<void> => {
    monitor.stop();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  };
  return { config, logger, registry, circuit, metrics, monitor, server, close };
}

function route(req: IncomingMessage, res: ServerResponse, proxy: ProxyEngine, registry: BackendRegistry, circuit: CircuitBreaker, metrics: MetricsCollector, algorithm: string): void {
  if (req.url === '/healthz' || req.url === '/readyz') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ status: 'ok' })); return;
  }
  if (req.url === '/metrics') {
    const states = new Map(registry.list().map((b) => [b.id, circuit.state(b.id)]));
    res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' }).end(metrics.exposition(registry.list(), states)); return;
  }
  if (req.url === '/admin/backends') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ algorithm, backends: registry.list().map((b) => ({ ...b, responseTimesMs: undefined, circuit: circuit.state(b.id) })) })); return;
  }
  proxy.handle(req, res);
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
