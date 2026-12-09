import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendRegistry } from '../../apps/load-balancer/src/registry/BackendRegistry.js';
import { HealthMonitor } from '../../apps/load-balancer/src/health/HealthMonitor.js';
import { Logger } from '../../apps/load-balancer/src/logging/Logger.js';

const servers: Server[] = [];
afterEach(async () => { await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve())))); });

describe('health-driven backend failover and recovery', () => {
  it('excludes a failed service and returns it after consecutive recovery probes', async () => {
    let healthy = true;
    const backendServer = createServer((_req, res) => { res.writeHead(healthy ? 200 : 503).end(); });
    servers.push(backendServer);
    const port = await new Promise<number>((resolve) => backendServer.listen(0, '127.0.0.1', () => resolve((backendServer.address() as { port: number }).port)));
    const registry = new BackendRegistry([{ id: 'sim', name: 'simulator', url: `http://127.0.0.1:${port}`, weight: 1 }]);
    const monitor = new HealthMonitor(registry, { path: '/health', intervalMs: 3000, timeoutMs: 250, failureThreshold: 2, successThreshold: 2, recoveryIntervalMs: 1500, expectedStatusCodes: [200] }, new Logger('error'));

    await monitor.checkAll(); expect(registry.get('sim')?.status).toBe('RECOVERING');
    await monitor.checkAll(); expect(registry.get('sim')?.status).toBe('HEALTHY');
    healthy = false;
    await monitor.checkAll(); expect(registry.get('sim')?.status).toBe('HEALTHY');
    await monitor.checkAll(); expect(registry.get('sim')?.status).toBe('UNHEALTHY'); expect(registry.getHealthy()).toHaveLength(0);
    healthy = true;
    await monitor.checkAll(); expect(registry.get('sim')?.status).toBe('RECOVERING'); expect(registry.getHealthy()).toHaveLength(0);
    await monitor.checkAll(); expect(registry.get('sim')?.status).toBe('HEALTHY'); expect(registry.getHealthy()).toHaveLength(1);
    monitor.stop();
  });
});
