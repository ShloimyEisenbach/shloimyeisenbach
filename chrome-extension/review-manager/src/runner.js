import { evaluateOrder, upsert, makeRecord } from './core.js';
import { deliveryOf, fulfillmentOf } from './spapi.js';

/** Process one account through an SP-API client. dryRun never sends anything. */
export async function runAccount({ account, history, client, dryRun = false, now = Date.now() }) {
  const selected = account.asins.map((a) => a.asin);
  const sum = { checked: 0, sent: 0, pending: 0, skipped: 0, failed: 0, wouldSend: [], error: null };
  if (!selected.length) { sum.error = 'No ASINs selected'; return sum; }
  let budget = account.maxPerRun;
  try {
    const orders = await client.shippedOrders(new Date(now - 45 * 864e5).toISOString());
    for (const o of orders) {
      const id = o.AmazonOrderId;
      const existing = history.find((r) => r.key === id);
      if (existing && (existing.status === 'sent' || existing.status === 'skipped' || existing.clickedAt)) continue;
      const asins = (await client.orderAsins(id)).filter(Boolean);
      const ev = evaluateOrder({ asins, deliveredAt: deliveryOf(o), selected, existing, minDays: account.minDays, now });
      if (ev.decision === 'ignore' || ev.decision === 'duplicate') continue;
      sum.checked++;
      const base = { orderId: id, asins: ev.matched, fulfillment: fulfillmentOf(o), deliveredAt: deliveryOf(o), source: 'sp-api', now };
      if (ev.decision === 'wait' || ev.decision === 'unknown_date') { upsert(history, makeRecord({ ...base, status: 'pending', reason: ev.reason })); sum.pending++; continue; }
      if (ev.decision === 'expired') { upsert(history, makeRecord({ ...base, status: 'skipped', reason: ev.reason })); sum.skipped++; continue; }
      if (!(await client.canRequest(id))) { upsert(history, makeRecord({ ...base, status: 'skipped', reason: 'Amazon reports this order is not eligible' })); sum.skipped++; continue; }
      if (dryRun) { sum.wouldSend.push(id); upsert(history, makeRecord({ ...base, status: 'pending', reason: 'Eligible (dry run, not sent)' })); continue; }
      if (budget-- <= 0) { upsert(history, makeRecord({ ...base, status: 'pending', reason: 'Queued: per-run limit reached' })); sum.pending++; continue; }
      try { await client.request(id); upsert(history, makeRecord({ ...base, status: 'sent', reason: 'Official Solicitations API' })); sum.sent++; }
      catch (e) {
        if (e.status === 429 || e.status === 403 || e.status === 401) throw e; // stop; never work around restrictions
        upsert(history, makeRecord({ ...base, status: 'failed', reason: e.message })); sum.failed++;
      }
    }
  } catch (e) { sum.error = e.message; }
  return sum;
}
