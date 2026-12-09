import { request } from 'node:http';
import { performance } from 'node:perf_hooks';

const args = new Map(process.argv.slice(2).map((arg) => { const [key, value] = arg.replace(/^--/, '').split('='); return [key ?? '', value ?? '']; }));
const url = new URL(args.get('url') ?? 'http://localhost:8080/api/info');
const durationSeconds = Number(args.get('duration') ?? 10);
const concurrency = Number(args.get('concurrency') ?? 20);
if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || !Number.isInteger(concurrency) || concurrency < 1) throw new Error('Use positive --duration and integer --concurrency values');
let total = 0; let successful = 0; let failed = 0; const latencies: number[] = []; const deadline = performance.now() + durationSeconds * 1000;
const worker = async (): Promise<void> => {
  while (performance.now() < deadline) {
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const req = request(url, { method: 'GET', timeout: 15_000 }, (res) => {
        res.resume(); res.on('end', () => { total++; if ((res.statusCode ?? 500) < 500) successful++; else failed++; latencies.push(performance.now() - start); resolve(); });
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', () => { total++; failed++; latencies.push(performance.now() - start); resolve(); });
      req.end();
    });
  }
};
await Promise.all(Array.from({ length: concurrency }, worker));
latencies.sort((a, b) => a - b);
const percentile = (p: number): number => latencies.length ? latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * p) - 1)] ?? 0 : 0;
process.stdout.write(`${JSON.stringify({ url: url.toString(), durationSeconds, concurrency, totalRequests: total, successfulRequests: successful, failedRequests: failed, throughputRequestsPerSecond: +(total / durationSeconds).toFixed(2), errorRate: total ? +(failed / total).toFixed(4) : 0, latencyMs: { p50: +percentile(0.5).toFixed(2), p90: +percentile(0.9).toFixed(2), p99: +percentile(0.99).toFixed(2) } }, null, 2)}\n`);
