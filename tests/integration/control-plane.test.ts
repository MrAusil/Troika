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
      expect((await fetch(`${origin}/admin/algorithm`, { method: 'POST', body: JSON.stringify({ algorithm: 'random' }) })).status).toBe(401);
      const changed = await fetch(`${origin}/admin/algorithm`, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ algorithm: 'least-connections' }) });
      expect(changed.status).toBe(200);
      expect(await changed.json()).toEqual({ algorithm: 'least-connections' });
      const bad = await fetch(`${origin}/admin/algorithm`, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ algorithm: 'shell-command' }) });
      expect(bad.status).toBe(400);
      const snapshot = await (await fetch(`${origin}/api/snapshot`)).json() as { algorithm: string };
      expect(snapshot.algorithm).toBe('least-connections');
    } finally { await app.close(); }
  });
});
