import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { DomainError, currency, json, label, requireThat } from '../../../packages/core/src/index.ts';
import { FinancialOS } from '../../../packages/financial/src/index.ts';
const digest = (s: string) => createHash('sha256').update(s).digest();
const codes = { INVALID: 400, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, INSUFFICIENT: 409 };
function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(json(body));
}
async function input(req: IncomingMessage): Promise<Record<string, unknown>> {
  requireThat(req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() === 'application/json', 'INVALID', 'Expected application/json');
  let bytes = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    const b = Buffer.from(chunk);
    bytes += b.length;
    requireThat(bytes <= 16384, 'INVALID', 'Request too large');
    chunks.push(b);
  }
  let value: unknown;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new DomainError('INVALID', 'Invalid JSON'); }
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value), 'INVALID', 'Expected JSON object');
  return value as Record<string, unknown>;
}
const field = (body: Record<string, unknown>, key: string) => label(body[key]);
export function createApp(config: { token: string; actor?: string; os?: FinancialOS }) {
  requireThat(typeof config.token === 'string' && config.token.length >= 32, 'INVALID', 'Demo token must be at least 32 characters');
  const actor = label(config.actor ?? 'local-demo-owner');
  const expected = digest('Bearer ' + config.token);
  const os = config.os ?? new FinancialOS();
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname.split('/').filter(Boolean);
      const method = req.method;
      if (method === 'GET' && url.pathname === '/health') return reply(res, 200, { status: 'ok', mode: 'sandbox', liveExecution: false });
      const header = req.headers.authorization;
      if (!header || !timingSafeEqual(digest(header), expected)) return reply(res, 401, { error: 'UNAUTHORIZED' });
      if (path[0] !== 'spaces') return reply(res, 404, { error: 'NOT_FOUND' });
      if (path.length === 1) {
        if (method === 'GET') return reply(res, 200, os.listSpaces(actor));
        if (method === 'POST') return reply(res, 201, os.createSpace(actor, field(await input(req), 'name')));
      }
      const spaceId = path[1];
      if (!spaceId || path.length !== 3) return reply(res, 404, { error: 'NOT_FOUND' });
      const resource = path[2];
      if (method === 'GET') {
        if (resource === 'wallets') return reply(res, 200, os.listWallets(actor, spaceId));
        if (resource === 'journal') return reply(res, 200, os.journal(actor, spaceId));
        if (resource === 'goals') return reply(res, 200, os.listGoals(actor, spaceId));
        if (resource === 'alerts') return reply(res, 200, os.alerts(actor, spaceId));
      }
      if (method === 'POST') {
        const b = await input(req);
        if (resource === 'wallets') return reply(res, 201, os.createWallet(actor, spaceId, field(b, 'name'), currency(b.currency)));
        if (resource === 'demo-funding') return reply(res, 200, os.fundDemo(actor, spaceId, field(b, 'walletId'), field(b, 'amountMinor'), field(b, 'key')));
        if (resource === 'transfers') return reply(res, 200, os.transfer(actor, spaceId, field(b, 'from'), field(b, 'to'), field(b, 'amountMinor'), field(b, 'key')));
        if (resource === 'goals') return reply(res, 201, os.addGoal(actor, spaceId, field(b, 'walletId'), field(b, 'name'), field(b, 'targetMinor')));
        if (resource === 'rules') return reply(res, 201, os.addRule(actor, spaceId, field(b, 'walletId'), field(b, 'belowMinor')));
      }
      return reply(res, 404, { error: 'NOT_FOUND' });
    } catch (error) {
      if (error instanceof DomainError) return reply(res, codes[error.code], { error: error.code, message: error.message });
      return reply(res, 500, { error: 'INTERNAL_ERROR' });
    }
  });
}
