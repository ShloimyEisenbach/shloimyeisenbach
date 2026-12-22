import { mutate, read, logLine } from './store.js';
import { evaluateOrder, upsert, makeRecord, MARKETPLACES } from './core.js';
import { makeClient } from './spapi.js';
import { runAccount } from './runner.js';

chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') }));
chrome.runtime.onInstalled.addListener(async () => { await mutate(() => {}); chrome.alarms.create('rm-auto', { periodInMinutes: 60 }); });
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('rm-auto', { periodInMinutes: 60 }));
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'rm-auto') autoRun(); });

async function runFor(id, dryRun) {
  return mutate(async (s) => {
    const account = s.accounts[id];
    const mp = MARKETPLACES.find((m) => m.code === account.marketplace);
    const client = makeClient({ sp: account.sp, region: mp.region, marketplaceId: mp.id });
    const sum = await runAccount({ account, history: s.history[id], client, dryRun });
    account.lastRun = { ts: Date.now(), dryRun, ...sum };
    logLine(s, `${account.name}: ${dryRun ? 'dry run' : 'run'} → sent ${sum.sent}, pending ${sum.pending}, skipped ${sum.skipped}, failed ${sum.failed}${sum.error ? ' – ' + sum.error : ''}`);
    return sum;
  });
}

async function autoRun() {
  const s = await read();
  for (const a of Object.values(s.accounts)) {
    const ready = a.mode === 'api_auto' && !a.paused && a.sp.refreshToken && a.sp.clientId && a.sp.clientSecret;
    const due = !a.lastRun || Date.now() - a.lastRun.ts >= a.intervalHours * 36e5;
    if (ready && due) await runFor(a.id, false);
  }
}

const handlers = {
  async getContext() {
    const s = await read(); const a = s.accounts[s.activeAccountId];
    return a ? { accountId: a.id, name: a.name, paused: a.paused, minDays: a.minDays, asins: a.asins.map((x) => x.asin) } : null;
  },
  // Content script reports what it sees on the page; we decide and record. Read-only: nothing is clicked.
  async scan({ rows }) {
    return mutate((s) => {
      const a = s.accounts[s.activeAccountId]; const h = s.history[a.id]; const selected = a.asins.map((x) => x.asin);
      return rows.map((r) => {
        const existing = h.find((x) => x.key === r.orderId);
        const ev = evaluateOrder({ asins: r.asin, deliveredAt: r.deliveredAt, selected, existing, minDays: a.minDays });
        if (ev.decision === 'due' || ev.decision === 'wait' || ev.decision === 'unknown_date') {
          if (!existing) upsert(h, makeRecord({ orderId: r.orderId, asins: ev.matched, fulfillment: r.fulfillment, deliveredAt: r.deliveredAt, status: 'pending', reason: ev.reason, source: 'page' }));
        } else if (ev.decision === 'expired' && !existing) {
          upsert(h, makeRecord({ orderId: r.orderId, asins: ev.matched, fulfillment: r.fulfillment, deliveredAt: r.deliveredAt, status: 'skipped', reason: ev.reason, source: 'page' }));
        }
        return { orderId: r.orderId, decision: ev.decision, reason: ev.reason, dueInDays: ev.dueInDays };
      });
    });
  },
  // The user pressed Amazon's own button themselves; we only note it.
  async clicked({ row }) {
    return mutate((s) => {
      const a = s.accounts[s.activeAccountId]; const h = s.history[a.id];
      if (!a.asins.some((x) => x.asin === row.asin)) return;
      upsert(h, { ...makeRecord({ orderId: row.orderId, asins: row.asin, fulfillment: row.fulfillment, deliveredAt: row.deliveredAt, status: 'pending', reason: 'Clicked by you; awaiting confirmation', source: 'page' }), clickedAt: Date.now() });
    });
  },
  async outcome({ orderId, status, reason }) {
    return mutate((s) => { const h = s.history[s.activeAccountId]; const r = h.find((x) => x.key === orderId); if (r && r.status === 'pending') Object.assign(r, { status, reason, ts: Date.now() }); });
  },
  async runApi({ accountId, dryRun }) { return runFor(accountId, !!dryRun); },
};

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (sender.id !== chrome.runtime.id || !handlers[msg?.type]) return false;
  handlers[msg.type](msg).then(send, (e) => send({ error: String(e.message || e) }));
  return true;
});
