import { createHash } from 'node:crypto';
import type { Backend, LoadBalancingStrategy, SelectionContext, AlgorithmName } from '../types.js';

abstract class EligibleStrategy implements LoadBalancingStrategy {
  abstract readonly name: AlgorithmName;
  abstract selectBackend(backends: readonly Backend[], context?: SelectionContext): Backend | null;
  protected eligible(backends: readonly Backend[]): Backend[] { return backends.filter((b) => b.enabled && b.status === 'HEALTHY'); }
}

export class RoundRobinStrategy extends EligibleStrategy {
  readonly name = 'round-robin' as const; private cursor = 0;
  selectBackend(backends: readonly Backend[]): Backend | null {
    const pool = this.eligible(backends); if (!pool.length) return null;
    const result = pool[this.cursor % pool.length] ?? null; this.cursor = (this.cursor + 1) % pool.length; return result;
  }
}

export class WeightedRoundRobinStrategy extends EligibleStrategy {
  readonly name = 'weighted-round-robin' as const;
  private current = new Map<string, number>(); private lastMembership = '';
  selectBackend(backends: readonly Backend[]): Backend | null {
    const pool = this.eligible(backends); if (!pool.length) return null;
    const membership = pool.map((b) => `${b.id}:${b.weight}`).sort().join('|');
    if (membership !== this.lastMembership) { this.current.clear(); this.lastMembership = membership; }
    let selected: Backend | null = null; let total = 0;
    for (const backend of pool) {
      const next = (this.current.get(backend.id) ?? 0) + backend.weight;
      this.current.set(backend.id, next); total += backend.weight;
      if (!selected || next > (this.current.get(selected.id) ?? 0)) selected = backend;
    }
    if (!selected) return null;
    this.current.set(selected.id, (this.current.get(selected.id) ?? 0) - total);
    return selected;
  }
}

export class LeastConnectionsStrategy extends EligibleStrategy {
  readonly name = 'least-connections' as const;
  selectBackend(backends: readonly Backend[]): Backend | null {
    return this.eligible(backends).sort((a, b) => a.activeConnections - b.activeConnections || a.id.localeCompare(b.id))[0] ?? null;
  }
}

export class RandomStrategy extends EligibleStrategy {
  readonly name = 'random' as const;
  constructor(private readonly random: () => number = Math.random) { super(); }
  selectBackend(backends: readonly Backend[]): Backend | null {
    const pool = this.eligible(backends); if (!pool.length) return null;
    const index = Math.min(pool.length - 1, Math.max(0, Math.floor(this.random() * pool.length)));
    return pool[index] ?? null;
  }
}

export class IpHashStrategy extends EligibleStrategy {
  readonly name = 'ip-hash' as const;
  selectBackend(backends: readonly Backend[], context: SelectionContext = {}): Backend | null {
    const pool = this.eligible(backends).sort((a, b) => a.id.localeCompare(b.id));
    if (!pool.length) return null;
    const digest = createHash('sha256').update(context.clientIp ?? 'unknown').digest();
    return pool[digest.readUInt32BE(0) % pool.length] ?? null;
  }
}

export function createStrategies(): Record<AlgorithmName, LoadBalancingStrategy> {
  return {
    'round-robin': new RoundRobinStrategy(), 'weighted-round-robin': new WeightedRoundRobinStrategy(),
    'least-connections': new LeastConnectionsStrategy(), random: new RandomStrategy(), 'ip-hash': new IpHashStrategy()
  };
}
