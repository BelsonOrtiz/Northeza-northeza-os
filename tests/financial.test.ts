import test from 'node:test';
import assert from 'node:assert/strict';
import { minor, DomainError } from '../packages/core/src/index.ts';
import { Spaces } from '../packages/spaces/src/index.ts';
import { Ledger } from '../packages/ledger/src/index.ts';
import { FinancialOS } from '../packages/financial/src/index.ts';
import { DisabledExecution } from '../packages/protocols/src/index.ts';
const denied = (code: string) => (e: unknown) => e instanceof DomainError && e.code === code;
function fixture() {
  const os = new FinancialOS();
  const s = os.createSpace('alice', 'Research');
  const a = os.createWallet('alice', s.id, 'Operating', 'USD');
  const b = os.createWallet('alice', s.id, 'Reserve', 'USD');
  return { os, s, a, b };
}
test('minor-unit arithmetic preserves exact values beyond Number safe integer', () => {
  assert.equal(minor('999999999999999999999999999999'), 999999999999999999999999999999n);
  for (const value of [0, 1.1, '0', '-1', '1.1', '1e3', '', 'x', '1'.repeat(31)]) assert.throws(() => minor(value), denied('INVALID'));
});
test('Space lists are isolated and the owner role cannot be revoked or replaced', () => {
  const spaces = new Spaces();
  const s = spaces.create('owner', 'Space');
  assert.deepEqual(spaces.list('other'), []);
  assert.throws(() => spaces.require('other', s.id, 'read'), denied('FORBIDDEN'));
  assert.throws(() => spaces.grant('owner', s.id, 'owner', 'viewer'), denied('INVALID'));
  assert.throws(() => spaces.revoke('owner', s.id, 'owner'), denied('INVALID'));
});
test('viewer is read-only, editor writes but cannot issue demo funds, revocation applies immediately', () => {
  const { os, s, a } = fixture();
  os.grant('alice', s.id, 'bob', 'viewer');
  assert.equal(os.listWallets('bob', s.id).length, 2);
  assert.throws(() => os.createWallet('bob', s.id, 'x', 'USD'), denied('FORBIDDEN'));
  os.grant('alice', s.id, 'bob', 'editor');
  os.createWallet('bob', s.id, 'x', 'BTC');
  assert.throws(() => os.fundDemo('bob', s.id, a.id, '1', 'x'), denied('FORBIDDEN'));
  assert.throws(() => os.grant('bob', s.id, 'dave', 'viewer'), denied('FORBIDDEN'));
  os.revoke('alice', s.id, 'bob');
  assert.throws(() => os.journal('bob', s.id), denied('FORBIDDEN'));
});
test('demo funding and transfer maintain balanced, exact ledger and journal', () => {
  const { os, s, a, b } = fixture();
  os.fundDemo('alice', s.id, a.id, '10001', 'fund');
  os.transfer('alice', s.id, a.id, b.id, '4001', 'move');
  assert.deepEqual(os.listWallets('alice', s.id).map(w => w.balanceMinor), [6000n, 4001n]);
  const entries = os.journal('alice', s.id);
  assert.equal(entries.length, 2);
  for (const entry of entries) assert.equal(entry.postings.reduce((n, p) => n + p.delta, 0n), 0n);
  assert.ok(Object.isFrozen(entries[0]));
  assert.ok(Object.isFrozen(entries[0]?.postings));
  assert.ok(Object.isFrozen(entries[0]?.postings[0]));
});
test('retries remain idempotent after balances change; changed payload conflicts', () => {
  const { os, s, a, b } = fixture();
  os.fundDemo('alice', s.id, a.id, '5', 'fund');
  const first = os.transfer('alice', s.id, a.id, b.id, '5', 'move');
  assert.equal(os.transfer('alice', s.id, a.id, b.id, '5', 'move').id, first.id);
  assert.throws(() => os.transfer('alice', s.id, a.id, b.id, '4', 'move'), denied('CONFLICT'));
  assert.equal(os.journal('alice', s.id).length, 2);
});
test('insufficient funds and cross-space or cross-currency transfers cause no mutation', () => {
  const { os, s, a, b } = fixture();
  os.fundDemo('alice', s.id, a.id, '10', 'f');
  const other = os.createSpace('alice', 'Other');
  const c = os.createWallet('alice', other.id, 'Other', 'USD');
  const btc = os.createWallet('alice', s.id, 'Bitcoin', 'BTC');
  assert.throws(() => os.transfer('alice', s.id, a.id, b.id, '11', 'over'), denied('INSUFFICIENT'));
  assert.throws(() => os.transfer('alice', s.id, a.id, c.id, '1', 'cross'), denied('NOT_FOUND'));
  assert.throws(() => os.transfer('alice', s.id, a.id, btc.id, '1', 'fx'), denied('INVALID'));
  assert.throws(() => os.transfer('alice', s.id, a.id, a.id, '1', 'same'), denied('INVALID'));
  assert.equal(os.journal('alice', s.id).length, 1);
  assert.deepEqual(os.listWallets('alice', s.id).map(w => w.balanceMinor), [10n, 0n, 0n]);
});
test('ledger rejects unbalanced per-currency entry and aggregates repeated account deltas', () => {
  const ledger = new Ledger();
  const a = ledger.open('s', 'USD', 'wallet');
  const b = ledger.open('s', 'BTC', 'demo-clearing');
  const clearing = ledger.open('s', 'USD', 'demo-clearing');
  const command = { spaceId: 's', actor: 'alice', key: 'x', memo: 'test' };
  assert.throws(() => ledger.post({ ...command, postings: [{ accountId: a.id, delta: 1n }, { accountId: b.id, delta: -1n }] }), denied('INVALID'));
  assert.throws(() => ledger.post({ ...command, postings: [{ accountId: a.id, delta: 1n }, { accountId: clearing.id, delta: -2n }] }), denied('INVALID'));
  ledger.post({ ...command, postings: [{ accountId: a.id, delta: 2n }, { accountId: a.id, delta: 3n }, { accountId: clearing.id, delta: -5n }] });
  assert.equal(ledger.balance(a.id), 5n);
  assert.equal(ledger.journal('s').length, 1);
});
test('keys are scoped to Space and BTC satoshis remain exact', () => {
  const { os, s, a } = fixture();
  const second = os.createSpace('alice', 'Bitcoin lab');
  const b = os.createWallet('alice', second.id, 'BTC', 'BTC');
  os.fundDemo('alice', s.id, a.id, '1', 'same');
  os.fundDemo('alice', second.id, b.id, '100000001', 'same');
  assert.equal(os.listWallets('alice', second.id)[0]?.balanceMinor, 100000001n);
  assert.equal(os.journal('alice', second.id).length, 1);
});
test('goals and threshold rules are read-only projections scoped to the Space', () => {
  const { os, s, a } = fixture();
  const second = os.createSpace('alice', 'Other');
  os.addGoal('alice', s.id, a.id, 'Emergency', '50');
  os.addRule('alice', s.id, a.id, '50');
  assert.equal(os.alerts('alice', s.id).length, 1);
  assert.equal(os.listGoals('alice', s.id)[0]?.reached, false);
  assert.deepEqual(os.alerts('alice', second.id), []);
  os.fundDemo('alice', s.id, a.id, '50', 'topup');
  assert.equal(os.alerts('alice', s.id).length, 0);
  assert.equal(os.listGoals('alice', s.id)[0]?.reached, true);
  assert.equal(os.journal('alice', s.id).length, 1);
});
test('external execution fails closed', async () => {
  await assert.rejects(new DisabledExecution().submit({ spaceId: 's', asset: 'BTC', amountMinor: 1n, reference: 'test' }), /LIVE_EXECUTION_DISABLED/);
});
