import type { Currency } from '../../core/src/index.ts';
// Ports only: no credentials, signing, broadcasting or money movement.
export type Address = Readonly<{ chain: 'bitcoin'; address: string }>;
export interface BitcoinReadPort {
  balance(address: Address): Promise<{ confirmedSatoshis: bigint; unconfirmedSatoshis: bigint }>;
}
export interface BankingReadPort {
  balance(externalAccountId: string): Promise<{ currency: 'USD'; availableCents: bigint }>;
}
export interface ExecutionIntent {
  spaceId: string;
  asset: Currency;
  amountMinor: bigint;
  reference: string;
}
// Deliberately fail closed until an independently reviewed adapter exists.
export class DisabledExecution {
  async submit(_intent: ExecutionIntent): Promise<never> {
    throw new Error('LIVE_EXECUTION_DISABLED');
  }
}
