import { currency, id, label, requireThat } from '../../core/src/index.ts';
import type { Currency } from '../../core/src/index.ts';
export type Account = Readonly<{ id: string; spaceId: string; currency: Currency; kind: 'wallet' | 'demo-clearing' }>;
export type Posting = Readonly<{ accountId: string; delta: bigint }>;
export type Entry = Readonly<{ id: string; spaceId: string; actor: string; key: string; memo: string; postings: readonly Posting[]; timestamp: string }>;
type Command = { spaceId: string; actor: string; key: string; memo: string; postings: readonly Posting[] };
export class Ledger {
  #accounts = new Map<string, Account>();
  #balances = new Map<string, bigint>();
  #journal: Entry[] = [];
  #keys = new Map<string, { fingerprint: string; entry: Entry }>();
  open(spaceId: string, asset: Currency, kind: Account['kind']): Account {
    const account = Object.freeze({ id: id(), spaceId: label(spaceId), currency: currency(asset), kind });
    requireThat(kind === 'wallet' || kind === 'demo-clearing', 'INVALID', 'Invalid account kind');
    this.#accounts.set(account.id, account);
    this.#balances.set(account.id, 0n);
    return account;
  }
  account(accountId: string): Account {
    const a = this.#accounts.get(accountId);
    requireThat(a, 'NOT_FOUND', 'Account not found');
    return a;
  }
  balance(accountId: string): bigint {
    this.account(accountId);
    return this.#balances.get(accountId)!;
  }
  post(command: Command): Entry {
    const { spaceId, actor, key, memo, postings } = command;
    label(spaceId); label(actor); label(key); label(memo, 200);
    requireThat(Array.isArray(postings) && postings.length >= 2 && postings.length <= 100, 'INVALID', 'Invalid posting count');
    const totals = new Map<Currency, bigint>();
    const next = new Map<string, bigint>();
    for (const p of postings) {
      requireThat(typeof p.delta === 'bigint' && p.delta !== 0n, 'INVALID', 'Invalid posting amount');
      const a = this.account(p.accountId);
      requireThat(a.spaceId === spaceId, 'FORBIDDEN', 'Cross-space posting denied');
      totals.set(a.currency, (totals.get(a.currency) ?? 0n) + p.delta);
      next.set(a.id, (next.get(a.id) ?? this.balance(a.id)) + p.delta);
    }
    requireThat([...totals.values()].every(n => n === 0n), 'INVALID', 'Unbalanced entry by currency');
    const fingerprint = JSON.stringify([actor, memo, postings.map(p => [p.accountId, p.delta.toString()])]);
    const scoped = JSON.stringify([spaceId, key]);
    const existing = this.#keys.get(scoped);
    if (existing) {
      requireThat(existing.fingerprint === fingerprint, 'CONFLICT', 'Idempotency key already used');
      return existing.entry;
    }
    for (const [a, amount] of next) {
      requireThat(this.account(a).kind !== 'wallet' || amount >= 0n, 'INSUFFICIENT', 'Insufficient wallet balance');
    }
    const entry = Object.freeze({
      id: id(), spaceId, actor, key, memo, timestamp: new Date().toISOString(),
      postings: Object.freeze(postings.map(p => Object.freeze({ accountId: p.accountId, delta: p.delta })))
    });
    // All validation precedes mutation; synchronous in-memory atomic commit.
    for (const [a, amount] of next) this.#balances.set(a, amount);
    this.#journal.push(entry);
    this.#keys.set(scoped, { entry, fingerprint });
    return entry;
  }
  journal(spaceId: string): Entry[] {
    return this.#journal.filter(e => e.spaceId === spaceId);
  }
}
