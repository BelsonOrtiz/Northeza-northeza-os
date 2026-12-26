import { currency, id, label, minor, requireThat } from '../../core/src/index.ts';
import type { Currency } from '../../core/src/index.ts';
import { Spaces } from '../../spaces/src/index.ts';
import { Ledger } from '../../ledger/src/index.ts';
import { balanceRule, evaluate } from '../../automation/src/index.ts';
import type { BalanceRule } from '../../automation/src/index.ts';
export type Wallet = Readonly<{ id: string; spaceId: string; name: string; currency: Currency }>;
export type Goal = Readonly<{ id: string; name: string; walletId: string; target: bigint }>;
export class FinancialOS {
  #spaces = new Spaces();
  #ledger = new Ledger();
  #wallets = new Map<string, Wallet>();
  #clearing = new Map<string, string>();
  #goals = new Map<string, Goal>();
  #rules = new Map<string, BalanceRule>();
  createSpace(actor: string, name: string) { return this.#spaces.create(actor, name); }
  listSpaces(actor: string) { return this.#spaces.list(actor); }
  grant(actor: string, spaceId: string, member: string, role: 'editor' | 'viewer') {
    this.#spaces.grant(actor, spaceId, member, role);
  }
  revoke(actor: string, spaceId: string, member: string) { this.#spaces.revoke(actor, spaceId, member); }
  createWallet(actor: string, spaceId: string, name: string, asset: Currency) {
    this.#spaces.require(actor, spaceId, 'write');
    const walletName = label(name);
    const a = this.#ledger.open(spaceId, currency(asset), 'wallet');
    const wallet = Object.freeze({ id: a.id, spaceId, name: walletName, currency: a.currency });
    this.#wallets.set(wallet.id, wallet);
    return wallet;
  }
  #wallet(spaceId: string, walletId: string): Wallet {
    const w = this.#wallets.get(walletId);
    requireThat(w && w.spaceId === spaceId, 'NOT_FOUND', 'Wallet not found in Space');
    return w;
  }
  listWallets(actor: string, spaceId: string) {
    this.#spaces.require(actor, spaceId, 'read');
    return [...this.#wallets.values()].filter(w => w.spaceId === spaceId)
      .map(w => ({ ...w, balanceMinor: this.#ledger.balance(w.id) }));
  }
  // Explicit demo issuance. Only the owner may create simulated funds.
  fundDemo(actor: string, spaceId: string, walletId: string, amount: string, key: string) {
    this.#spaces.require(actor, spaceId, 'admin');
    const w = this.#wallet(spaceId, walletId);
    const n = minor(amount);
    label(key);
    const scope = JSON.stringify([spaceId, w.currency]);
    let clearing = this.#clearing.get(scope);
    if (!clearing) {
      clearing = this.#ledger.open(spaceId, w.currency, 'demo-clearing').id;
      this.#clearing.set(scope, clearing);
    }
    return this.#ledger.post({ spaceId, actor, key, memo: 'DEMO_FUNDING', postings: [
      { accountId: clearing, delta: -n }, { accountId: w.id, delta: n }
    ] });
  }
  transfer(actor: string, spaceId: string, from: string, to: string, amount: string, key: string) {
    this.#spaces.require(actor, spaceId, 'write');
    const a = this.#wallet(spaceId, from), b = this.#wallet(spaceId, to);
    requireThat(a.id !== b.id && a.currency === b.currency, 'INVALID', 'Transfer requires distinct same-currency wallets');
    const n = minor(amount);
    return this.#ledger.post({ spaceId, actor, key, memo: 'INTERNAL_TRANSFER', postings: [
      { accountId: a.id, delta: -n }, { accountId: b.id, delta: n }
    ] });
  }
  journal(actor: string, spaceId: string) {
    this.#spaces.require(actor, spaceId, 'read');
    return this.#ledger.journal(spaceId);
  }
  addGoal(actor: string, spaceId: string, walletId: string, name: string, target: string): Goal {
    this.#spaces.require(actor, spaceId, 'write');
    this.#wallet(spaceId, walletId);
    const goal = Object.freeze({ id: id(), name: label(name), walletId, target: minor(target) });
    this.#goals.set(goal.id, goal);
    return goal;
  }
  listGoals(actor: string, spaceId: string) {
    this.#spaces.require(actor, spaceId, 'read');
    return [...this.#goals.values()].filter(g => this.#wallets.get(g.walletId)?.spaceId === spaceId)
      .map(g => ({ ...g, currentMinor: this.#ledger.balance(g.walletId), reached: this.#ledger.balance(g.walletId) >= g.target }));
  }
  addRule(actor: string, spaceId: string, walletId: string, below: string) {
    this.#spaces.require(actor, spaceId, 'write');
    this.#wallet(spaceId, walletId);
    const rule = balanceRule(walletId, minor(below));
    this.#rules.set(rule.id, rule);
    return rule;
  }
  alerts(actor: string, spaceId: string) {
    this.#spaces.require(actor, spaceId, 'read');
    return [...this.#rules.values()].filter(r => this.#wallets.get(r.walletId)?.spaceId === spaceId)
      .flatMap(r => { const alert = evaluate(r, this.#ledger.balance(r.walletId)); return alert ? [alert] : []; });
  }
}
