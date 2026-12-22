import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { readFileSync } from 'node:fs';
import { evaluateOrder, clampDays, normalizeAsin, toCsv, stats, upsert, makeRecord } from '../src/core.js';
import { runAccount } from '../src/runner.js'; import { makeClient } from '../src/spapi.js';
const sandbox = {}; vm.runInNewContext(readFileSync(new URL('../src/parse.js', import.meta.url), 'utf8'), { globalThis: sandbox });
const { parseRowText, looksLikeVerificationPage } = sandbox.RMParse;
const NOW = Date.parse('2026-12-22T12:00:00Z'); const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const base = { asins: ['B0AAAAAAAA'], selected: ['B0AAAAAAAA'], minDays: 7, now: NOW };

test('clamp and asin', () => { assert.equal(clampDays(1), 5); assert.equal(clampDays(99), 30); assert.equal(clampDays('x'), 7); assert.equal(normalizeAsin(' b0abcdefgh '), 'B0ABCDEFGH'); assert.equal(normalizeAsin('short'), null); });
test('timing decisions', () => {
  assert.equal(evaluateOrder({ ...base, deliveredAt: ago(3) }).decision, 'wait');
  assert.equal(evaluateOrder({ ...base, deliveredAt: ago(3) }).dueInDays, 4);
  assert.equal(evaluateOrder({ ...base, deliveredAt: ago(7) }).decision, 'due');
  assert.equal(evaluateOrder({ ...base, deliveredAt: ago(30) }).decision, 'due');
  assert.equal(evaluateOrder({ ...base, deliveredAt: ago(31) }).decision, 'expired');
  assert.equal(evaluateOrder({ ...base, deliveredAt: null }).decision, 'unknown_date');
  assert.equal(evaluateOrder({ ...base, asins: ['B0ZZZZZZZZ'], deliveredAt: ago(9) }).decision, 'ignore');
});
test('duplicates blocked', () => {
  for (const ex of [{ status: 'sent' }, { status: 'skipped' }, { status: 'pending', clickedAt: 1 }]) assert.equal(evaluateOrder({ ...base, deliveredAt: ago(9), existing: ex }).decision, 'duplicate');
  assert.equal(evaluateOrder({ ...base, deliveredAt: ago(9), existing: { status: 'failed' } }).decision, 'due'); // failed may be retried
});
test('csv escapes and neutralises formulas', () => {
  const r = makeRecord({ orderId: '111-1111111-1111111', asins: ['B0AAAAAAAA'], status: 'failed', reason: '=cmd,"x"', source: 'page', now: NOW });
  const out = toCsv([r], 'Acct'); assert.match(out, /"'=cmd,""x"""/); assert.equal(out.split('\r\n').length, 3);
});
test('stats per ASIN', () => {
  const h = []; upsert(h, makeRecord({ orderId: 'a', asins: ['B0AAAAAAAA'], status: 'sent', source: 's' })); upsert(h, makeRecord({ orderId: 'b', asins: ['B0AAAAAAAA'], status: 'skipped', source: 's' }));
  const s = stats(h, ['B0AAAAAAAA']); assert.equal(s.eligible, 1); assert.equal(s.byAsin.B0AAAAAAAA.skipped, 1);
});
test('row parsing', () => {
  const p = parseRowText('Order 111-2222222-3333333 Fulfilled by Amazon Delivered: Dec 3, 2026 B0ABCDEFGH', []);
  assert.equal(p.orderId, '111-2222222-3333333'); assert.equal(p.asin, 'B0ABCDEFGH'); assert.equal(p.fulfillment, 'FBA'); assert.ok(p.deliveredAt.startsWith('2026-12-03'));
  assert.equal(parseRowText('111-2222222-3333333 222-2222222-3333333').orderId, null);
  assert.equal(parseRowText('x', ['https://www.amazon.com/dp/b0zzzzzzzz']).asin, 'B0ZZZZZZZZ');
  assert.ok(looksLikeVerificationPage('Enter the characters you see below'));
});
function mockFetch(log, { eligible = true, status = 201 } = {}) {
  return async (url, o = {}) => {
    log.push((o.method || 'GET') + ' ' + new URL(url).pathname);
    const j = (b, s = 200) => ({ ok: s < 300, status: s, statusText: '', json: async () => b });
    if (url.includes('/auth/o2/token')) return j({ access_token: 't', expires_in: 3600 });
    if (url.includes('/orderItems')) return j({ payload: { OrderItems: [{ ASIN: 'B0AAAAAAAA' }] } });
    if (url.includes('/orders/v0/orders?')) return j({ payload: { Orders: [{ AmazonOrderId: '111-1111111-1111111', FulfillmentChannel: 'AFN', LatestDeliveryDate: ago(9) }, { AmazonOrderId: '222-1111111-1111111', FulfillmentChannel: 'MFN', LatestDeliveryDate: ago(2) }] } });
    if (o.method === 'POST') return j({}, status);
    return j({ _embedded: { actions: eligible ? [{ name: 'productReviewAndSellerFeedback' }] : [] } });
  };
}
const acct = { asins: [{ asin: 'B0AAAAAAAA' }], minDays: 7, maxPerRun: 5 };
const mk = (f) => makeClient({ sp: { clientId: 'a', clientSecret: 'b', refreshToken: 'c' }, region: 'NA', marketplaceId: 'ATVPDKIKX0DER' }, f, async () => {});
test('api run sends due, waits others, never duplicates', async () => {
  const log = [], h = []; const s1 = await runAccount({ account: acct, history: h, client: mk(mockFetch(log)), now: NOW });
  assert.deepEqual([s1.sent, s1.pending], [1, 1]); assert.ok(log.some((l) => l.startsWith('POST /solicitations')));
  const log2 = []; const s2 = await runAccount({ account: acct, history: h, client: mk(mockFetch(log2)), now: NOW });
  assert.equal(s2.sent, 0); assert.ok(!log2.some((l) => l.startsWith('POST /solicitations')));
});
test('dry run, ineligible, and 429 stop', async () => {
  const log = []; const d = await runAccount({ account: acct, history: [], client: mk(mockFetch(log)), dryRun: true, now: NOW });
  assert.equal(d.wouldSend.length, 1); assert.ok(!log.some((l) => l.startsWith('POST /solicitations')));
  const n = await runAccount({ account: acct, history: [], client: mk(mockFetch([], { eligible: false })), now: NOW }); assert.equal(n.skipped, 1);
  const h = []; const t = await runAccount({ account: acct, history: h, client: mk(mockFetch([], { status: 429 })), now: NOW }); assert.match(t.error, /429/); assert.equal(h.filter((r) => r.status === 'failed').length, 0);
});
