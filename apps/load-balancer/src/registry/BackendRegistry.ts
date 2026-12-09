import type { Backend, BackendConfig, BackendStatus } from '../types.js';

export class BackendRegistry {
  private readonly backends = new Map<string, Backend>();

  constructor(initial: readonly BackendConfig[] = []) { for (const config of initial) this.register(config); }

  register(config: BackendConfig): Backend {
    if (this.backends.has(config.id)) throw new Error(`Backend id already registered: ${config.id}`);
    const url = new URL(config.url);
    if (url.protocol !== 'http:' || url.username || url.password) throw new Error(`Backend ${config.id} must use an HTTP URL without credentials`);
    if (!Number.isFinite(config.weight) || config.weight <= 0) throw new Error(`Backend ${config.id} weight must be positive`);
    const backend: Backend = {
      id: config.id, name: config.name, url: url.origin, host: url.hostname,
      port: Number(url.port || 80), weight: config.weight, enabled: config.enabled ?? true,
      status: config.enabled === false ? 'DISABLED' : 'UNHEALTHY', activeConnections: 0,
      totalRequests: 0, failedRequests: 0, responseTimesMs: [],
      lastSuccessfulHealthCheck: null, lastFailedHealthCheck: null
    };
    this.backends.set(backend.id, backend);
    return this.copy(backend);
  }

  remove(id: string): boolean {
    const backend = this.backends.get(id);
    if (!backend) return false;
    if (backend.activeConnections > 0) { backend.enabled = false; backend.status = 'DRAINING'; return true; }
    return this.backends.delete(id);
  }
  update(id: string, patch: Partial<Pick<BackendConfig, 'name' | 'url' | 'weight' | 'enabled'>>): Backend {
    const current = this.getMutable(id);
    if (patch.url !== undefined) {
      const url = new URL(patch.url);
      if (url.protocol !== 'http:' || url.username || url.password) throw new Error('Backend URL must be HTTP without credentials');
      current.url = url.origin; current.host = url.hostname; current.port = Number(url.port || 80);
    }
    if (patch.name !== undefined) current.name = patch.name;
    if (patch.weight !== undefined) {
      if (!Number.isFinite(patch.weight) || patch.weight <= 0) throw new Error('Backend weight must be positive');
      current.weight = patch.weight;
    }
    if (patch.enabled !== undefined) {
      current.enabled = patch.enabled;
      current.status = patch.enabled ? 'UNHEALTHY' : 'DISABLED';
    }
    return this.copy(current);
  }
  get(id: string): Backend | undefined { const value = this.backends.get(id); return value ? this.copy(value) : undefined; }
  list(): Backend[] { return [...this.backends.values()].map((backend) => this.copy(backend)); }
  getHealthy(): Backend[] { return this.list().filter((backend) => backend.enabled && backend.status === 'HEALTHY'); }
  setStatus(id: string, status: BackendStatus): void {
    const backend = this.getMutable(id);
    backend.status = backend.enabled ? status : 'DISABLED';
  }
  beginRequest(id: string): void { const b = this.getMutable(id); b.activeConnections++; b.totalRequests++; }
  endRequest(id: string, failed: boolean, durationMs: number): void {
    const b = this.getMutable(id);
    b.activeConnections = Math.max(0, b.activeConnections - 1);
    if (failed) b.failedRequests++;
    b.responseTimesMs.push(Math.max(0, durationMs));
    if (b.responseTimesMs.length > 1000) b.responseTimesMs.shift();
    if (b.status === 'DRAINING' && b.activeConnections === 0) this.backends.delete(id);
  }
  healthCheckSucceeded(id: string): void { this.getMutable(id).lastSuccessfulHealthCheck = new Date().toISOString(); }
  healthCheckFailed(id: string): void { this.getMutable(id).lastFailedHealthCheck = new Date().toISOString(); }

  private getMutable(id: string): Backend {
    const backend = this.backends.get(id);
    if (!backend) throw new Error(`Unknown backend: ${id}`);
    return backend;
  }
  private copy(value: Backend): Backend { return { ...value, responseTimesMs: [...value.responseTimesMs] }; }
}
