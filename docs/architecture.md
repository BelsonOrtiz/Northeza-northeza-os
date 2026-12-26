# Architecture / ADR-001: local sandbox foundation

## Dependency flow
API → FinancialOS → Spaces (authorization), Ledger (money), Automation (alerts), Core.
Protocols contains explicit read-port contracts and a disabled execution adapter.

## Invariants
* Integer bigint balances, decimal strings at API boundary; USD cents and BTC satoshis.
* Per-Space authorization enforced before financial API work; owners control membership and simulated funding, editors can create wallets and move internal funds, viewers only read.
* A journal entry sums to zero **per currency**, all postings belong to the same Space, wallet balances cannot be negative.
* A transaction is validated before synchronous mutation. Idempotency keys are scoped to a Space; replay with identical payload returns its existing entry, conflicting payload is rejected. Journal entries and postings are frozen; views are copied.
* Goals are progress projections, not locked balances. Rules are alerts only; they do not move money.
* All issued funds are synthetic, offset by a simulated clearing account. No blockchain transactions or bank calls occur.

## API
All routes except health require `Authorization: Bearer <demo token>`. JSON request fields are strings unless noted. `amountMinor`, `targetMinor` and `belowMinor` are positive integer strings.

| Method | Path | Body |
|---|---|---|
| GET | /health | None |
| GET | /spaces | None |
| POST | /spaces | name |
| GET | /spaces/:id/wallets | None |
| POST | /spaces/:id/wallets | name, currency (USD or BTC) |
| POST | /spaces/:id/demo-funding | walletId, amountMinor, key |
| POST | /spaces/:id/transfers | from, to, amountMinor, key |
| GET | /spaces/:id/journal | None |
| POST | /spaces/:id/goals | walletId, name, targetMinor |
| GET | /spaces/:id/goals | None |
| POST | /spaces/:id/rules | walletId, belowMinor |
| GET | /spaces/:id/alerts | None |

## Constraints and roadmap
The HTTP service maps a single static bearer token to one local demo actor; role grants and revocations exist in the domain and tests, not public endpoints. It is not production identity. No database, durable idempotency, multi-process locking, external provider, KYC/compliance implementation, key management, rate limiting, TLS, price feeds, custody or perps execution. No money leaves the sandbox. Do not deploy publicly.
Next: PostgreSQL journal and transaction constraints; transactional idempotency/outbox; multi-actor auth and permission/audit tests; read-only Bitcoin adapter; explicitly reviewed banking integration; independent threat model and compliance review before real assets.
Release artifact and container are built by CI, not deployed or published to a registry.
