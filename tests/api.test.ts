import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createApp } from '../apps/api/src/app.ts';
test('HTTP sandbox end-to-end: auth, routes, exact balances, retries, errors', async (t) => {
  const token = 'test-only-token-012345678901234567890';
  const app = createApp({ token });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => new Promise<void>((resolve, reject) => app.close(err => err ? reject(err) : resolve())));
  const base = 'http://127.0.0.1:' + (app.address() as AddressInfo).port;
  async function call(path: string, status: number, body?: unknown, auth = true) {
    const headers: Record<string, string> = {};
    if (auth) headers.authorization = 'Bearer ' + token;
    const options: RequestInit = { headers };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
      options.method = 'POST';
      options.body = JSON.stringify(body);
    }
    const res = await fetch(base + path, options);
    assert.equal(res.status, status, path);
    return await res.json();
  }
  assert.deepEqual(await call('/health', 200, undefined, false), { status: 'ok', mode: 'sandbox', liveExecution: false });
  await call('/spaces', 401, undefined, false);
  await call('/spaces', 400, { name: 5 });
  const s = await call('/spaces', 201, { name: 'Treasury' });
  const root = '/spaces/' + s.id;
  const a = await call(root + '/wallets', 201, { name: 'A', currency: 'BTC' });
  const b = await call(root + '/wallets', 201, { name: 'B', currency: 'BTC' });
  await call(root + '/demo-funding', 400, { walletId: a.id, amountMinor: 5, key: 'fund' });
  await call(root + '/demo-funding', 200, { walletId: a.id, amountMinor: '100000001', key: 'fund' });
  const cmd = { from: a.id, to: b.id, amountMinor: '100000000', key: 'move' };
  const first = await call(root + '/transfers', 200, cmd);
  assert.equal((await call(root + '/transfers', 200, cmd)).id, first.id);
  await call(root + '/transfers', 409, { ...cmd, amountMinor: '1' });
  await call(root + '/transfers', 409, { ...cmd, amountMinor: '2', key: 'bad' });
  const wallets = await call(root + '/wallets', 200);
  assert.deepEqual(wallets.map((w: { balanceMinor: string }) => w.balanceMinor), ['1', '100000000']);
  await call(root + '/rules', 201, { walletId: a.id, belowMinor: '10' });
  assert.equal((await call(root + '/alerts', 200)).length, 1);
  await call(root + '/goals', 201, { walletId: b.id, name: 'BTC goal', targetMinor: '100000000' });
  assert.equal((await call(root + '/goals', 200))[0].reached, true);
  assert.equal((await call(root + '/journal', 200)).length, 2);
  await call('/spaces/unknown/wallets', 403);
});
test('API refuses to start without adequate demo token', () => {
  assert.throws(() => createApp({ token: '' }), /at least 32/);
});
