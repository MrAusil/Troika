const buckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
export class MetricsCollector {
  private requests = 0; private failures = 0; private readonly byBackend = new Map<string, number>();
  private readonly duration = new Map<string, { count: number; sum: number; buckets: number[] }>();
  private readonly started = Date.now();
  private readonly recent = Array.from({ length: 10 }, () => ({ second: -1, count: 0 }));
  snapshot(): { requests: number; failures: number; requestsPerSecond: number; uptimeSeconds: number } {
    const uptimeSeconds = Math.max(0.001, (Date.now() - this.started) / 1000);
    const second = Math.floor(Date.now() / 1000);
    const recentCount = this.recent.reduce((sum, bucket) => sum + (second - bucket.second < 10 ? bucket.count : 0), 0);
    return { requests: this.requests, failures: this.failures, requestsPerSecond: recentCount / 10, uptimeSeconds };
  }
  recordRequest(backendId: string, durationMs: number, failed: boolean): void {
    this.requests++; if (failed) this.failures++;
    const second = Math.floor(Date.now() / 1000); const bucket = this.recent[second % this.recent.length]!;
    if (bucket.second !== second) { bucket.second = second; bucket.count = 0; } bucket.count++;
    this.byBackend.set(backendId, (this.byBackend.get(backendId) ?? 0) + 1);
    let h = this.duration.get(backendId); if (!h) { h = { count: 0, sum: 0, buckets: buckets.map(() => 0) }; this.duration.set(backendId, h); }
    const seconds = durationMs / 1000; h.count++; h.sum += seconds;
    buckets.forEach((bound, index) => { if (seconds <= bound) h.buckets[index] = (h.buckets[index] ?? 0) + 1; });
  }
  exposition(backends: readonly { id: string; status: string; activeConnections: number }[], circuits: ReadonlyMap<string, string>): string {
    const lines = ['# HELP troika_requests_total Total proxied requests', '# TYPE troika_requests_total counter', `troika_requests_total ${this.requests}`, '# HELP troika_request_failures_total Failed proxied requests', '# TYPE troika_request_failures_total counter', `troika_request_failures_total ${this.failures}`, '# HELP troika_backend_requests_total Requests sent to each backend', '# TYPE troika_backend_requests_total counter'];
    for (const [id, count] of this.byBackend) lines.push(`troika_backend_requests_total{backend="${escapeLabel(id)}"} ${count}`);
    lines.push('# HELP troika_backend_connections_active Active upstream requests', '# TYPE troika_backend_connections_active gauge');
    for (const b of backends) lines.push(`troika_backend_connections_active{backend="${escapeLabel(b.id)}"} ${b.activeConnections}`);
    lines.push('# HELP troika_backend_healthy Whether the backend is healthy', '# TYPE troika_backend_healthy gauge');
    for (const b of backends) lines.push(`troika_backend_healthy{backend="${escapeLabel(b.id)}"} ${b.status === 'HEALTHY' ? 1 : 0}`);
    lines.push('# HELP troika_circuit_breaker_open Whether the backend circuit is open', '# TYPE troika_circuit_breaker_open gauge');
    for (const b of backends) lines.push(`troika_circuit_breaker_open{backend="${escapeLabel(b.id)}"} ${circuits.get(b.id) === 'OPEN' ? 1 : 0}`);
    lines.push('# HELP troika_proxy_request_duration_seconds Request duration by backend', '# TYPE troika_proxy_request_duration_seconds histogram');
    for (const [id, h] of this.duration) {
      buckets.forEach((bound, index) => lines.push(`troika_proxy_request_duration_seconds_bucket{backend="${escapeLabel(id)}",le="${bound}"} ${h.buckets[index] ?? 0}`));
      lines.push(`troika_proxy_request_duration_seconds_bucket{backend="${escapeLabel(id)}",le="+Inf"} ${h.count}`, `troika_proxy_request_duration_seconds_sum{backend="${escapeLabel(id)}"} ${h.sum}`, `troika_proxy_request_duration_seconds_count{backend="${escapeLabel(id)}"} ${h.count}`);
    }
    lines.push('# HELP troika_process_uptime_seconds Process uptime', '# TYPE troika_process_uptime_seconds gauge', `troika_process_uptime_seconds ${((Date.now() - this.started) / 1000).toFixed(3)}`);
    return `${lines.join('\n')}\n`;
  }
}
function escapeLabel(value: string): string { return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n'); }
