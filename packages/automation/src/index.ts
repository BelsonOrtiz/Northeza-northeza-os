import { id, requireThat, label } from '../../core/src/index.ts';
export type BalanceRule = Readonly<{ id: string; walletId: string; below: bigint }>;
export type Alert = Readonly<{ ruleId: string; walletId: string; type: 'balance_below'; balance: bigint; threshold: bigint }>;
export function balanceRule(walletId: string, below: bigint): BalanceRule {
  requireThat(below > 0n, 'INVALID', 'Threshold must be positive');
  return Object.freeze({ id: id(), walletId: label(walletId), below });
}
export function evaluate(rule: BalanceRule, balance: bigint): Alert | null {
  return balance < rule.below ? Object.freeze({ ruleId: rule.id, walletId: rule.walletId, type: 'balance_below', balance, threshold: rule.below }) : null;
}
