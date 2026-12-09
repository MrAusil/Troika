import { request as httpRequest, type IncomingMessage, type ServerResponse, type OutgoingHttpHeaders } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { BackendRegistry } from '../registry/BackendRegistry.js';
import type { LoadBalancingStrategy } from '../types.js';
import type { CircuitBreaker } from '../circuit-breaker/CircuitBreaker.js';
import type { MetricsCollector } from '../metrics/MetricsCollector.js';
import type { Logger } from '../logging/Logger.js';

export interface ProxyOptions { timeoutMs: number; maxRequestBytes: number; trustedProxies: string[] }

export class ProxyEngine {
  constructor(
    private readonly registry: BackendRegistry,
    private strategy: LoadBalancingStrategy,
    private readonly circuit: CircuitBreaker,
    private readonly metrics: MetricsCollector,
    private readonly logger: Logger,
    private readonly options: ProxyOptions
  ) {}

  setStrategy(strategy: LoadBalancingStrategy): void { this.strategy = strategy; }

  handle(req: IncomingMessage, res: ServerResponse): void {
    const started = Date.now(); const requestId = randomUUID();
    res.setHeader('x-request-id', requestId);
    const path = req.url ?? '/';
    let targetOrigin: string;
    try { targetOrigin = new URL(path, 'http://troika.invalid').origin; }
    catch { targetOrigin = ''; }
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || targetOrigin !== 'http://troika.invalid') {
      res.writeHead(400).end('Invalid request target'); return;
    }
    const length = Number(req.headers['content-length'] ?? 0);
    if (length > this.options.maxRequestBytes) { res.writeHead(413).end('Request body too large'); return; }

    const remoteIp = normalizeIp(req.socket.remoteAddress ?? '');
    const trustedPeer = this.options.trustedProxies.includes(remoteIp);
    const forwardedHeader = trustedPeer ? req.headers['x-forwarded-for']?.toString() : undefined;
    const forwarded = forwardedHeader?.split(',')[0]?.trim();
    const clientIp = normalizeIp(forwarded || remoteIp);
    const safePath = path.split('?')[0] ?? '/';
    const pool = this.registry.getHealthy().filter((backend) => this.circuit.isEligible(backend.id));
    let backend = null;
    const remaining = [...pool];
    while (remaining.length > 0) {
      const candidate = this.strategy.selectBackend(remaining, { clientIp });
      if (!candidate) break;
      if (this.circuit.canRequest(candidate.id)) { backend = candidate; break; }
      const index = remaining.findIndex((item) => item.id === candidate.id);
      if (index >= 0) remaining.splice(index, 1);
    }
    if (!backend) {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'retry-after': '1' });
      res.end(JSON.stringify({ error: 'No healthy backend available', requestId }));
      this.logger.warn('request rejected: no healthy backend', { requestId, method: req.method, path: safePath, algorithm: this.strategy.name });
      return;
    }

    this.registry.beginRequest(backend.id);
    let completed = false; let byteCount = 0;
    const finish = (failed: boolean, category: string, countsForCircuit = failed): void => {
      if (completed) return; completed = true;
      const duration = Date.now() - started;
      this.registry.endRequest(backend.id, failed, duration);
      this.metrics.recordRequest(backend.id, duration, failed);
      if (countsForCircuit) {
        if (failed) this.circuit.recordFailure(backend.id); else this.circuit.recordSuccess(backend.id);
      } else this.circuit.releaseProbe(backend.id);
      this.logger.info('proxy request completed', {
        requestId, backendId: backend.id, algorithm: this.strategy.name, method: req.method,
        path: safePath, status: res.statusCode, durationMs: duration, failureCategory: failed ? category : undefined
      });
    };

    const headers: OutgoingHttpHeaders = stripHopByHop(req.headers);
    headers.host = new URL(backend.url).host;
    headers['x-request-id'] = requestId;
    headers['x-forwarded-for'] = forwardedHeader ? `${forwardedHeader}, ${remoteIp}` : remoteIp;
    headers['x-forwarded-proto'] = 'http';
    const upstream = httpRequest({
      protocol: 'http:', hostname: backend.host, port: backend.port, path,
      method: req.method, headers, timeout: this.options.timeoutMs
    }, (upstreamResponse) => {
      const status = upstreamResponse.statusCode ?? 502;
      const failed = status >= 500;
      const responseHeaders = stripHopByHop(upstreamResponse.headers);
      responseHeaders['x-request-id'] = requestId;
      responseHeaders['x-troika-backend'] = backend.id;
      res.writeHead(status, responseHeaders);
      upstreamResponse.pipe(res);
      const responseFailed = (): void => {
        if (completed) return;
        if (!res.headersSent) res.writeHead(502);
        res.destroy(); finish(true, 'upstream_response');
      };
      upstreamResponse.on('error', responseFailed);
      upstreamResponse.on('aborted', responseFailed);
      upstreamResponse.on('close', () => { if (!upstreamResponse.complete) responseFailed(); });
      res.on('finish', () => finish(failed, failed ? 'upstream_5xx' : '', true));
    });

    const timeout = setTimeout(() => upstream.destroy(Object.assign(new Error('Upstream timeout'), { code: 'ETIMEDOUT' })), this.options.timeoutMs);
    timeout.unref();
    upstream.on('close', () => clearTimeout(timeout));
    upstream.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timeout);
      if (completed) return;
      if (!res.headersSent && !res.destroyed) {
        const timedOut = error.code === 'ETIMEDOUT';
        res.writeHead(timedOut ? 504 : 502, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: timedOut ? 'Backend timeout' : 'Backend connection failed', requestId }));
      }
      finish(true, error.code === 'ETIMEDOUT' ? 'timeout' : 'connection');
    });
    req.on('data', (chunk: Buffer) => {
      byteCount += chunk.length;
      if (byteCount > this.options.maxRequestBytes) {
        req.unpipe(upstream); upstream.destroy();
        if (!res.headersSent) res.writeHead(413).end('Request body too large');
        finish(true, 'request_too_large', false);
      }
    });
    req.on('aborted', () => { upstream.destroy(); finish(true, 'client_aborted', false); });
    res.on('close', () => { if (!res.writableEnded) { upstream.destroy(); finish(true, 'client_disconnected', false); } });
    req.pipe(upstream);
  }
}

function normalizeIp(ip: string): string { return ip.startsWith('::ffff:') ? ip.slice(7) : ip; }

function stripHopByHop(headers: IncomingMessage['headers']): OutgoingHttpHeaders {
  const removed = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
  for (const token of (headers.connection ?? '').split(',')) if (token.trim()) removed.add(token.trim().toLowerCase());
  const result: OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(headers)) if (!removed.has(key.toLowerCase()) && value !== undefined) result[key] = value;
  return result;
}
