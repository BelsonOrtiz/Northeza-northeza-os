import { randomUUID } from 'node:crypto';

export type Currency = 'USD' | 'BTC';
export const SCALE: Readonly<Record<Currency, number>> = Object.freeze({ USD: 2, BTC: 8 });
export type ErrorCode = 'INVALID' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INSUFFICIENT';
export class DomainError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
  }
}
export function requireThat(condition: unknown, code: ErrorCode, message: string): asserts condition {
  if (!condition) throw new DomainError(code, message);
}
export function currency(value: unknown): Currency {
  requireThat(value === 'USD' || value === 'BTC', 'INVALID', 'Unsupported currency');
  return value;
}
export function label(value: unknown, max = 120): string {
  requireThat(typeof value === 'string' && value.trim().length > 0 && value.length <= max, 'INVALID', 'Invalid text');
  return value.trim();
}
export function minor(value: unknown): bigint {
  requireThat(typeof value === 'string' && /^[0-9]{1,30}$/.test(value), 'INVALID', 'Amount must be an integer minor-unit string');
  const n = BigInt(value);
  requireThat(n > 0n, 'INVALID', 'Amount must be positive');
  return n;
}
export const id = () => randomUUID();
export const json = (value: unknown) => JSON.stringify(value, (_, v: unknown) => typeof v === 'bigint' ? v.toString() : v);
