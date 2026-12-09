import { afterEach, describe, expect, it } from 'vitest';
import { createLoadBalancer } from '../../apps/load-balancer/src/server.js';

describe('authenticated control plane', () => {
  const originalToken = process.env.ADMIN_TOKEN;
  afterEach(() => { if (originalToken === undefined) delete process.env.ADMIN_TOKEN; else process.env.ADMIN_TOKEN = originalToken; });

  it('protects mutations and switches only to supported routing algorithms', async () => {
    process.env.ADMIN_TOKEN = 'test-token-with-at-least-24-characters';
    const app = await createLoadBalancer();
    await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const address = app.server.address(); if (!address || typeof address === 'string') throw new Error('Expected TCP listener');
    const origin = `http://127.0.0.1:${address.port}`;
    try {
      expect((await fetch(`${origin}/readyz`)).status).toBe(503);
      for (const backend of app.registry.list()) { app.registry.setStatus(backend.id, 'HEALTHY'); for (let i = 0; i < 5; i++) app.circuit.recordFailure(backend.id); }
      const circuitBlocked = await (await fetch(`${origin}/readyz`)).json() as { status: string; healthyBackends: number; availableBackends: number };
      expect(circuitBlocked).toMatchObject({ status: 'not_ready', healthyBackends: 3, availableBackends: 0 });
      app.circuit.recordSuccess('backend-1');
      expect((await fetch(`${origin}/readyz`)).status).toBe(200);
      expect((await fetch(`${origin}/admin/algorithm`, { method: 'POST', body: JSON.stringify({ algorithm: 'random' }) })).status).toBe(401);
      delete process.env.ADMIN_TOKEN;
      expect((await fetch(`${origin}/admin/backends`)).status).toBe(503);
      process.env.ADMIN_TOKEN = 'test-token-with-at-least-24-characters';
      const changed = await fetch(`${origin}/admin/algorithm`, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ algorithm: 'least-connections' }) });
      expect(changed.status).toBe(200);
      expect(await changed.json()).toEqual({ algorithm: 'least-connections' });
      const bad = await fetch(`${origin}/admin/algorithm`, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ algorithm: 'shell-command' }) });
      expect(bad.status).toBe(400);
      const snapshot = await (await fetch(`${origin}/api/snapshot`)).json() as { algorithm: string };
      expect(snapshot.algorithm).toBe('least-connections');
      const publicSnapshot = await (await fetch(`${origin}/api/snapshot`)).json() as { backends: Array<Record<string, unknown>> };
      expect(publicSnapshot.backends[0]).not.toHaveProperty('url');
      expect(publicSnapshot.backends[0]).not.toHaveProperty('host');
      const admin = await (await fetch(`${origin}/admin/backends`, { headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}` } })).json() as { backends: Array<Record<string, unknown>> };
      expect(admin.backends[0]).toHaveProperty('url');
    } finally { await app.close(); }
  });
});
