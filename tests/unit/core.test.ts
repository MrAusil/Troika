import { describe, expect, it } from 'vitest';
import { BackendRegistry } from '../../apps/load-balancer/src/registry/BackendRegistry.js';
import { IpHashStrategy, LeastConnectionsStrategy, RandomStrategy, RoundRobinStrategy, WeightedRoundRobinStrategy } from '../../apps/load-balancer/src/algorithms/strategies.js';
import { CircuitBreaker } from '../../apps/load-balancer/src/circuit-breaker/CircuitBreaker.js';
import { validateConfig } from '../../apps/load-balancer/src/config/ConfigLoader.js';
import { MetricsCollector } from '../../apps/load-balancer/src/metrics/MetricsCollector.js';

function healthyRegistry(weights = [1, 1, 1]): BackendRegistry {
  const registry = new BackendRegistry(weights.map((weight, i) => ({ id: `b${i}`, name: `B${i}`, url: `http://localhost:${3000 + i}`, weight })));
  for (const backend of registry.list()) registry.setStatus(backend.id, 'HEALTHY');
  return registry;
}

describe('routing strategies', () => {
  it('round robins eligible instances and skips unhealthy ones', () => {
    const registry = healthyRegistry(); const strategy = new RoundRobinStrategy();
    expect(Array.from({ length: 6 }, () => strategy.selectBackend(registry.getHealthy())?.id)).toEqual(['b0', 'b1', 'b2', 'b0', 'b1', 'b2']);
    registry.setStatus('b1', 'UNHEALTHY');
    expect(strategy.selectBackend(registry.getHealthy())?.id).not.toBe('b1');
  });
  it('uses smooth weighted round robin', () => {
    const registry = healthyRegistry([5, 3, 2]); const strategy = new WeightedRoundRobinStrategy(); const counts = new Map<string, number>();
    for (let i = 0; i < 100; i++) { const id = strategy.selectBackend(registry.getHealthy())?.id ?? ''; counts.set(id, (counts.get(id) ?? 0) + 1); }
    expect([...counts.values()]).toEqual([50, 30, 20]);
  });
  it('picks the least active connections with stable ties', () => {
    const registry = healthyRegistry(); registry.beginRequest('b0'); registry.beginRequest('b1'); registry.beginRequest('b1');
    expect(new LeastConnectionsStrategy().selectBackend(registry.getHealthy())?.id).toBe('b2');
  });
  it('supports injectable random and stable IP hashing', () => {
    const list = healthyRegistry().getHealthy();
    expect(new RandomStrategy(() => 0.99).selectBackend(list)?.id).toBe('b2');
    const hash = new IpHashStrategy();
    expect(hash.selectBackend(list, { clientIp: '203.0.113.10' })?.id).toBe(hash.selectBackend(list, { clientIp: '203.0.113.10' })?.id);
    expect(hash.selectBackend(list, { clientIp: '2001:db8::1' })?.id).toBe(hash.selectBackend(list, { clientIp: '2001:db8::1' })?.id);
  });
});

describe('registry, circuit, config and metrics', () => {
  it('keeps connection accounting non-negative and records stats', () => {
    const registry = healthyRegistry(); registry.endRequest('b0', true, 12); registry.beginRequest('b0'); registry.endRequest('b0', false, 20);
    expect(registry.get('b0')).toMatchObject({ activeConnections: 0, totalRequests: 1, failedRequests: 1, responseTimesMs: [12, 20] });
  });
  it('drains a removed backend until in-flight requests finish', () => {
    const registry = healthyRegistry(); registry.beginRequest('b0');
    expect(registry.remove('b0')).toBe(true); expect(registry.get('b0')?.status).toBe('DRAINING');
    registry.endRequest('b0', false, 1); expect(registry.get('b0')).toBeUndefined();
  });
  it('opens after failures and permits a single half-open probe', () => {
    let now = 0; const breaker = new CircuitBreaker(2, 50, () => now);
    breaker.recordFailure('b'); breaker.recordFailure('b'); expect(breaker.state('b')).toBe('OPEN'); expect(breaker.isAvailable('b')).toBe(false);
    now = 51; expect(breaker.canRequest('b')).toBe(true); expect(breaker.canRequest('b')).toBe(false);
    expect(breaker.isAvailable('b')).toBe(false);
    breaker.recordSuccess('b'); expect(breaker.state('b')).toBe('CLOSED');
  });
  it('validates required backend config and exports measured metrics', () => {
    expect(() => validateConfig({ backends: [] })).toThrow(/At least one backend/);
    expect(() => validateConfig({ backends: [{ id: 'b', name: 'b', url: 'http://localhost:3000' }], health: { path: '//example.com/health' } })).toThrow(/origin-relative/);
    const metrics = new MetricsCollector(); metrics.recordRequest('a', 120, false);
    expect(metrics.exposition([{ id: 'a', status: 'HEALTHY', activeConnections: 0 }], new Map())).toContain('troika_requests_total 1');
    expect(metrics.exposition([], new Map())).toContain('troika_proxy_request_duration_seconds_count{backend="a"} 1');
  });
});
