# Northeza OS

Northeza is a modular financial operating system built around independent **Spaces**, rather than a single balance screen. This bootstrap is a runnable, intentionally **sandbox-only** foundation; it does not connect to banks, custody keys, execute trades or send funds.

## Run locally (Node.js 24)

```sh
npm ci
npm run check
export NORTHEZA_DEMO_TOKEN="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
npm start
```

In another shell (use the same token):

```sh
curl http://127.0.0.1:8080/health
curl -X POST http://127.0.0.1:8080/spaces \
  -H "Authorization: Bearer $NORTHEZA_DEMO_TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"Personal"}'
```

**Amounts**: JSON decimal strings in integer minor units, e.g. "100" = USD $1.00 or 100 BTC satoshis (depending on wallet). No floating-point money. Each entry balances independently by currency. Funding is synthetic; only same-space, same-currency internal transfers are implemented.

| Workspace | Responsibility |
|---|---|
| core | Money validation, currency, error contracts |
| spaces | Space isolation, role membership |
| ledger | Append-only double-entry journal, atomic posting, idempotency |
| financial | Wallets, transfers, demo funding, goals, orchestrated access |
| automation | Non-executing threshold evaluation |
| protocols | Ports for banking and Bitcoin reads; live execution disabled |
| apps/api | Local sandbox HTTP service |

See [API and architecture](docs/architecture.md) for routes, invariants, boundaries, and next milestone. CI checks TypeScript, tests, builds the container, smoke-tests it, and packages a downloadable artifact. There is no production deployment.

Never expose this demo to the public internet or use it for real assets. All data disappears on restart.
