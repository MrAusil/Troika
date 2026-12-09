import { readFile } from 'node:fs/promises';
import type { AlgorithmName, AppConfig, BackendConfig } from '../types.js';

const algorithms: AlgorithmName[] = ['round-robin', 'weighted-round-robin', 'least-connections', 'random', 'ip-hash'];
function positive(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new Error(`${label} must be a positive number`);
  return value;
}

export function validateConfig(input: unknown): AppConfig {
  if (!input || typeof input !== 'object') throw new Error('Configuration must be a JSON object');
  const value = input as Record<string, unknown>;
  const port = positive(value.port ?? 8080, 'port');
  if (!Number.isInteger(port) || port > 65535) throw new Error('port must be an integer from 1 to 65535');
  const algorithm = value.algorithm ?? 'round-robin';
  if (typeof algorithm !== 'string' || !algorithms.includes(algorithm as AlgorithmName)) throw new Error(`Unsupported routing algorithm: ${String(algorithm)}`);
  const rawBackends = value.backends;
  if (!Array.isArray(rawBackends) || rawBackends.length === 0) throw new Error('At least one backend must be configured');
  const ids = new Set<string>();
  const backends = rawBackends.map((raw, index): BackendConfig => {
    if (!raw || typeof raw !== 'object') throw new Error(`Backend ${index} must be an object`);
    const item = raw as Record<string, unknown>;
    for (const key of ['id', 'name', 'url'] as const) if (typeof item[key] !== 'string' || !item[key]) throw new Error(`Backend ${index} requires ${key}`);
    const id = item.id as string;
    if (ids.has(id)) throw new Error(`Duplicate backend id: ${id}`); ids.add(id);
    const url = new URL(item.url as string);
    if (url.protocol !== 'http:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error(`Backend ${id} URL must be an HTTP origin without credentials, path, query, or fragment`);
    return { id, name: item.name as string, url: url.origin, weight: positive(item.weight ?? 1, `Backend ${id} weight`), ...(item.enabled === false ? { enabled: false } : {}) };
  });
  const health = (value.health ?? {}) as Record<string, unknown>;
  const proxy = (value.proxy ?? {}) as Record<string, unknown>;
  const breaker = (value.circuitBreaker ?? {}) as Record<string, unknown>;
  const expected = health.expectedStatusCodes ?? [200];
  if (!Array.isArray(expected) || expected.length === 0 || expected.some((n) => !Number.isInteger(n) || n < 100 || n > 599)) throw new Error('health.expectedStatusCodes must contain HTTP status codes');
  const trusted = value.trustedProxies ?? [];
  if (!Array.isArray(trusted) || trusted.some((v) => typeof v !== 'string')) throw new Error('trustedProxies must be a list of IP addresses');
  const level = value.logLevel ?? 'info';
  if (typeof level !== 'string' || !['debug', 'info', 'warn', 'error'].includes(level)) throw new Error('logLevel must be debug, info, warn, or error');
  const healthPath = health.path ?? '/health';
  let healthOrigin = '';
  if (typeof healthPath === 'string') {
    try { healthOrigin = new URL(healthPath, 'http://troika.invalid').origin; } catch { /* rejected below */ }
  }
  if (typeof healthPath !== 'string' || !healthPath.startsWith('/') || healthPath.startsWith('//') || healthPath.includes('\\') || healthPath.includes('#') || healthOrigin !== 'http://troika.invalid') throw new Error('health.path must be an origin-relative path');
  return {
    port, host: typeof value.host === 'string' ? value.host : '0.0.0.0',
    algorithm: algorithm as AlgorithmName, logLevel: level,
    backends,
    health: {
      path: healthPath,
      intervalMs: positive(health.intervalMs ?? 3000, 'health.intervalMs'), timeoutMs: positive(health.timeoutMs ?? 1000, 'health.timeoutMs'),
      failureThreshold: positive(health.failureThreshold ?? 2, 'health.failureThreshold'), successThreshold: positive(health.successThreshold ?? 2, 'health.successThreshold'),
      recoveryIntervalMs: positive(health.recoveryIntervalMs ?? 1500, 'health.recoveryIntervalMs'), expectedStatusCodes: expected as number[]
    },
    proxy: { timeoutMs: positive(proxy.timeoutMs ?? 10000, 'proxy.timeoutMs'), maxRequestBytes: positive(proxy.maxRequestBytes ?? 10_485_760, 'proxy.maxRequestBytes') },
    circuitBreaker: { failureThreshold: positive(breaker.failureThreshold ?? 5, 'circuitBreaker.failureThreshold'), openDurationMs: positive(breaker.openDurationMs ?? 10000, 'circuitBreaker.openDurationMs') },
    trustedProxies: trusted as string[]
  };
}

export async function loadConfig(path = process.env.CONFIG_PATH ?? 'config/troika.config.json'): Promise<AppConfig> {
  const parsed: unknown = JSON.parse(await readFile(path, 'utf8'));
  const config = validateConfig(parsed);
  if (process.env.PORT) config.port = positive(Number(process.env.PORT), 'PORT');
  if (process.env.HOST) config.host = process.env.HOST;
  if (process.env.ALGORITHM) {
    if (!algorithms.includes(process.env.ALGORITHM as AlgorithmName)) throw new Error(`Unsupported routing algorithm: ${process.env.ALGORITHM}`);
    config.algorithm = process.env.ALGORITHM as AlgorithmName;
  }
  if (process.env.LOG_LEVEL) {
    if (!['debug', 'info', 'warn', 'error'].includes(process.env.LOG_LEVEL)) throw new Error('Invalid LOG_LEVEL');
    config.logLevel = process.env.LOG_LEVEL;
  }
  if (process.env.BACKENDS) {
    config.backends = process.env.BACKENDS.split(',').map((url, index) => ({ id: `backend-${index + 1}`, name: `Backend ${index + 1}`, url: new URL(url.trim()).origin, weight: 1 }));
    validateConfig({ ...config, backends: config.backends });
  }
  return config;
}
