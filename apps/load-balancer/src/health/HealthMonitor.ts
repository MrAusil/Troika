import type { BackendRegistry } from '../registry/BackendRegistry.js';
import type { Logger } from '../logging/Logger.js';

export interface HealthOptions { path: string; intervalMs: number; timeoutMs: number; failureThreshold: number; successThreshold: number; recoveryIntervalMs: number; expectedStatusCodes: number[] }
export class HealthMonitor {
  private timer: NodeJS.Timeout | undefined; private stopped = true;
  private readonly failures = new Map<string, number>(); private readonly successes = new Map<string, number>();
  private readonly nextProbeAt = new Map<string, number>();
  constructor(private readonly registry: BackendRegistry, private readonly options: HealthOptions, private readonly logger: Logger) {}
  start(): void {
    if (!this.stopped) return; this.stopped = false;
    const tick = async (): Promise<void> => {
      if (this.stopped) return;
      await this.checkAll(false);
      if (this.stopped) return;
      this.timer = setTimeout(() => { void tick(); }, Math.min(this.options.intervalMs, this.options.recoveryIntervalMs));
      this.timer.unref();
    };
    void tick();
  }
  stop(): void { this.stopped = true; if (this.timer) clearInterval(this.timer); this.timer = undefined; }
  async checkAll(force = true): Promise<void> {
    const now = Date.now();
    await Promise.all(this.registry.list().filter((b) => b.enabled && (force || now >= (this.nextProbeAt.get(b.id) ?? 0))).map((backend) => this.check(backend.id, backend.url)));
  }
  private async check(id: string, origin: string): Promise<void> {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await fetch(new URL(this.options.path, origin), { signal: controller.signal, headers: { connection: 'close' } });
      if (!this.options.expectedStatusCodes.includes(response.status)) throw new Error(`unexpected status ${response.status}`);
      await response.body?.cancel();
      this.registry.healthCheckSucceeded(id); this.failures.set(id, 0);
      const count = (this.successes.get(id) ?? 0) + 1; this.successes.set(id, count);
      const backend = this.registry.get(id);
      if (backend && backend.status !== 'HEALTHY' && count >= (backend.status === 'UNHEALTHY' ? this.options.successThreshold : this.options.successThreshold)) {
        this.registry.setStatus(id, 'HEALTHY'); this.logger.info('backend health recovered', { backendId: id });
      } else if (backend && backend.status === 'UNHEALTHY' && count === 1) this.registry.setStatus(id, 'RECOVERING');
    } catch (error) {
      this.successes.set(id, 0); this.registry.healthCheckFailed(id);
      const count = (this.failures.get(id) ?? 0) + 1; this.failures.set(id, count);
      if (count >= this.options.failureThreshold) {
        const previous = this.registry.get(id)?.status;
        this.registry.setStatus(id, 'UNHEALTHY');
        if (previous !== 'UNHEALTHY') this.logger.warn('backend marked unhealthy', { backendId: id, failureCount: count, error: error instanceof Error ? error.message : 'health check failed' });
      }
    } finally {
      clearTimeout(timeout);
      const status = this.registry.get(id)?.status;
      const interval = status === 'UNHEALTHY' || status === 'RECOVERING' ? this.options.recoveryIntervalMs : this.options.intervalMs;
      this.nextProbeAt.set(id, Date.now() + interval);
    }
  }
}
