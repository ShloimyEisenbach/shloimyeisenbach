// Pure logic: no chrome.* APIs, so it is unit-testable in Node.
export const MIN_DAYS = 5;
export const MAX_DAYS = 30; // Amazon's own window: 5–30 days after delivery
export const STATUSES = ['sent', 'failed', 'pending', 'skipped'];

export const MARKETPLACES = [
  ['US', 'ATVPDKIKX0DER', 'NA'], ['CA', 'A2EUQ1WTGCTBG2', 'NA'], ['MX', 'A1AM78C64UM0Y8', 'NA'], ['BR', 'A2Q3Y263D00KWC', 'NA'],
  ['UK', 'A1F83G8C2ARO7P', 'EU'], ['DE', 'A1PA6795UKMFR9', 'EU'], ['FR', 'A13V1IB3VIYZZH', 'EU'], ['IT', 'APJ6JRA9NG5V4', 'EU'],
  ['ES', 'A1RKKUPIHCS9HS', 'EU'], ['NL', 'A1805IZSGTT6HS', 'EU'], ['SE', 'A2NODRKZP88ZB9', 'EU'], ['PL', 'A1C3SOZRARQ6R3', 'EU'],
  ['TR', 'A33AVAJ2PDY3EV', 'EU'], ['AE', 'A2VIGQ35RCS4UG', 'EU'], ['SA', 'A17E79C6D8DWNP', 'EU'], ['IN', 'A21TJRUUN4KGV', 'EU'],
  ['JP', 'A1VC38T7YXB528', 'FE'], ['AU', 'A39IBJ37TRP1C6', 'FE'], ['SG', 'A19VAU5U5O7RUS', 'FE'],
].map(([code, id, region]) => ({ code, id, region }));

export function normalizeAsin(v) {
  const s = String(v ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{10}$/.test(s) ? s : null;
}
export function isOrderId(v) { return /^\d{3}-\d{7}-\d{7}$/.test(String(v ?? '')); }

export function clampDays(n, fallback = 7) {
  const x = Math.round(Number(n));
  if (!Number.isFinite(x)) return fallback;
  return Math.min(MAX_DAYS, Math.max(MIN_DAYS, x));
}

export function daysSince(date, now = Date.now()) {
  const t = typeof date === 'number' ? date : Date.parse(date);
  if (Number.isNaN(t)) return null;
  return Math.floor((now - t) / 864e5);
}

/**
 * Decide what to do with one order. Never looks at ratings, sentiment or
 * customer identity: only ASIN, order id, delivery date and local history.
 * decision: ignore | duplicate | unknown_date | wait | expired | due
 */
export function evaluateOrder({ asins, deliveredAt, selected, existing, minDays, now = Date.now() }) {
  const matched = [].concat(asins ?? []).filter((a) => selected.includes(a));
  if (!matched.length) return { decision: 'ignore', matched };
  if (existing && (existing.status === 'sent' || existing.status === 'skipped' || existing.clickedAt)) {
    return { decision: 'duplicate', matched, reason: 'Already handled (' + existing.status + ')' };
  }
  const d = daysSince(deliveredAt, now);
  if (d === null) return { decision: 'unknown_date', matched, reason: 'Delivery date not readable; check manually' };
  const min = clampDays(minDays);
  if (d > MAX_DAYS) return { decision: 'expired', matched, days: d, reason: `Past Amazon's ${MAX_DAYS}-day window` };
  if (d < min) return { decision: 'wait', matched, days: d, dueInDays: min - d, reason: `Due in ${min - d} day(s)` };
  return { decision: 'due', matched, days: d, reason: 'Ready for an official review request' };
}

export function upsert(history, rec) {
  const i = history.findIndex((r) => r.key === rec.key);
  if (i >= 0) history[i] = { ...history[i], ...rec, firstSeen: history[i].firstSeen ?? rec.firstSeen };
  else history.push(rec);
  return history;
}

export function makeRecord({ orderId, asins, fulfillment = 'unknown', deliveredAt = null, status, reason = '', source, now = Date.now() }) {
  return {
    key: orderId, orderId, asins: [].concat(asins), fulfillment, deliveredAt, status, reason, source,
    firstSeen: now, ts: now,
  };
}

export function stats(history, selected) {
  const out = { eligible: 0, sent: 0, pending: 0, failed: 0, skipped: 0, byAsin: {} };
  for (const a of selected) out.byAsin[a] = { sent: 0, pending: 0, failed: 0, skipped: 0 };
  for (const r of history) {
    out[r.status] = (out[r.status] ?? 0) + 1;
    if (r.status !== 'skipped') out.eligible++;
    for (const a of r.asins ?? []) if (out.byAsin[a]) out.byAsin[a][r.status]++;
  }
  return out;
}

const guard = (v) => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
const cell = (v) => { const s = guard(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

export function toCsv(history, accountName = '') {
  const head = ['Time (UTC)', 'Account', 'Order ID', 'ASINs', 'Fulfillment', 'Delivered', 'Status', 'Reason', 'Source'];
  const rows = [...history].sort((a, b) => b.ts - a.ts).map((r) => [
    new Date(r.ts).toISOString(), accountName, r.orderId, (r.asins ?? []).join(' '), r.fulfillment,
    r.deliveredAt ?? '', r.status, r.reason ?? '', r.source ?? '',
  ]);
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
