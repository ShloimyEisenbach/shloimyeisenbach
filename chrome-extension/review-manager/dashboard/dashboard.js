import { read, mutate, activeOf, addAsin, removeAsin, patchAccount, addAccount } from '../src/store.js';
import { normalizeAsin, stats, toCsv, MARKETPLACES, clampDays } from '../src/core.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
$('mp').innerHTML = MARKETPLACES.map((m) => `<option>${m.code}</option>`).join('');

async function render() {
  const s = await read(); const a = activeOf(s);
  if (!a) { await mutate(() => {}); return render(); }
  const h = s.history[a.id] ?? []; const sel = a.asins.map((x) => x.asin); const st = stats(h, sel);
  $('acct').innerHTML = Object.values(s.accounts).map((x) => `<option value="${x.id}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $('pause').textContent = a.paused ? '▶ Resume' : '⏸ Pause'; $('pause').className = 'pill' + (a.paused ? ' off' : '');
  $('stats').innerHTML = [['Eligible orders', st.eligible], ['Requests sent', st.sent], ['Pending', st.pending], ['Failed', st.failed], ['Skipped', st.skipped]].map(([l, n]) => `<div class="stat"><small>${l}</small><b>${n}</b></div>`).join('');
  $('asinList').innerHTML = a.asins.map((x) => `<li><span><code>${esc(x.asin)}</code> <small>${esc(x.label)}</small></span><button class="ghost danger" data-rm="${esc(x.asin)}">Remove</button></li>`).join('') || '<li class="muted">No ASINs yet.</li>';
  $('perf').innerHTML = sel.map((x) => { const b = st.byAsin[x]; const t = b.sent + b.pending + b.failed + b.skipped || 1;
    const seg = (k, c) => `<i style="width:${(b[k] / t) * 100}%;background:var(--${c})"></i>`;
    return `<div><b>${esc(x)}</b> <small class="muted">${b.sent} sent · ${b.pending} pending · ${b.failed} failed · ${b.skipped} skipped</small><div class="bar2">${seg('sent', 'green')}${seg('pending', 'amber')}${seg('failed', 'red')}${seg('skipped', 'gray')}</div></div>`; }).join('') || '<p class="muted">Add an ASIN to see results.</p>';
  document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === a.mode));
  $('days').value = a.minDays; $('daysV').textContent = a.minDays; $('interval').value = a.intervalHours; $('maxRun').value = a.maxPerRun; $('mp').value = a.marketplace;
  $('apiBox').open ||= a.mode !== 'assist';
  for (const [i, k] of [['cid', 'clientId'], ['csec', 'clientSecret'], ['rtok', 'refreshToken']]) if (document.activeElement !== $(i)) $(i).value = a.sp[k];
  const lr = a.lastRun; $('runInfo').textContent = lr ? `Last ${lr.dryRun ? 'dry run' : 'run'}: ${when(lr.ts)} · ${lr.sent} sent, ${lr.pending} pending, ${lr.skipped} skipped, ${lr.failed} failed${lr.wouldSend?.length ? ` · would send ${lr.wouldSend.length}` : ''}${lr.error ? ' · ' + lr.error : ''}` : '';
  const f = $('fStatus').value, q = $('fText').value.trim().toUpperCase();
  $('rows').innerHTML = [...h].sort((x, y) => y.ts - x.ts).filter((r) => (!f || r.status === f) && (!q || (r.orderId + ' ' + r.asins.join(' ')).toUpperCase().includes(q))).slice(0, 500).map((r) =>
    `<tr><td>${when(r.ts)}</td><td>${esc(r.orderId)}</td><td>${esc(r.asins.join(', '))}</td><td>${esc(r.fulfillment)}</td><td><span class="tag ${r.status}">${r.status}</span></td><td>${esc(r.reason)}</td><td>${r.status === 'pending' ? `<button data-set="sent" data-k="${esc(r.key)}">Mark sent</button> <button data-set="failed" data-k="${esc(r.key)}">Failed</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No activity yet.</td></tr>';
}

const upd = (fn) => mutate((s) => fn(s, s.activeAccountId));
$('acct').onchange = (e) => mutate((s) => { s.activeAccountId = e.target.value; });
$('addAcct').onclick = () => { const n = prompt('Name for this Seller Central account:'); if (n?.trim()) mutate((s) => addAccount(s, n.trim(), 'US')); };
$('pause').onclick = () => upd((s, id) => patchAccount(s, id, { paused: !s.accounts[id].paused }));
$('asinForm').onsubmit = (e) => { e.preventDefault(); const v = normalizeAsin($('asinIn').value);
  if (!v) { $('asinErr').textContent = 'An ASIN is 10 letters/numbers.'; return; } $('asinErr').textContent = '';
  upd((s, id) => addAsin(s, id, v, $('labelIn').value.trim())); $('asinIn').value = $('labelIn').value = ''; };
$('asinList').onclick = (e) => { const a = e.target.dataset.rm; if (a) upd((s, id) => removeAsin(s, id, a)); };
$('mode').onclick = (e) => { const m = e.target.closest('button')?.dataset.m; if (m) upd((s, id) => patchAccount(s, id, { mode: m })); };
$('days').oninput = (e) => { $('daysV').textContent = e.target.value; }; $('days').onchange = (e) => upd((s, id) => patchAccount(s, id, { minDays: clampDays(e.target.value) }));
$('interval').onchange = (e) => upd((s, id) => patchAccount(s, id, { intervalHours: +e.target.value }));
$('maxRun').onchange = (e) => upd((s, id) => patchAccount(s, id, { maxPerRun: Math.min(100, Math.max(1, +e.target.value || 25)) }));
$('mp').onchange = (e) => upd((s, id) => patchAccount(s, id, { marketplace: e.target.value }));
const saveCreds = () => upd((s, id) => patchAccount(s, id, { sp: { clientId: $('cid').value.trim(), clientSecret: $('csec').value.trim(), refreshToken: $('rtok').value.trim() } }));
['cid', 'csec', 'rtok'].forEach((i) => { $(i).onchange = saveCreds; });
$('grant').onclick = async () => { const ok = await chrome.permissions.request({ origins: ['https://api.amazon.com/*', 'https://sellingpartnerapi-na.amazon.com/*', 'https://sellingpartnerapi-eu.amazon.com/*', 'https://sellingpartnerapi-fe.amazon.com/*'] }); $('runInfo').textContent = ok ? 'Access granted to Amazon API hosts only.' : 'Access not granted.'; };
async function go(dry) {
  await saveCreds(); const s = await read();
  if (!dry && !confirm('Send official review requests for all eligible orders of your selected ASINs?')) return;
  $('runInfo').textContent = 'Working… (rate-limited, may take a minute)';
  const r = await chrome.runtime.sendMessage({ type: 'runApi', accountId: s.activeAccountId, dryRun: dry }); if (r?.error) $('runInfo').textContent = r.error;
}
$('dry').onclick = () => go(true); $('run').onclick = () => go(false);
$('fStatus').onchange = $('fText').oninput = render;
$('rows').onclick = (e) => { const { set, k } = e.target.dataset; if (set) upd((s, id) => { const r = s.history[id].find((x) => x.key === k); if (r) Object.assign(r, { status: set, reason: 'Marked by you', ts: Date.now() }); }); };
$('csv').onclick = async () => { const s = await read(); const a = activeOf(s);
  const url = URL.createObjectURL(new Blob(['\uFEFF' + toCsv(s.history[a.id], a.name)], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: `review-history-${a.name.replace(/\W+/g, '_')}-${new Date().toISOString().slice(0, 10)}.csv` }).click(); URL.revokeObjectURL(url); };
$('clear').onclick = () => { if (confirm('Delete this account\'s history? Duplicate protection for these orders will be lost.')) upd((s, id) => { s.history[id] = []; }); };
chrome.storage.onChanged.addListener(render); render();
