// Assist mode. Read-only on Amazon's page: it labels rows, and notes when YOU press Amazon's own button.
// It never clicks, types, scrolls programmatically, or hides itself. Stops on verification/CAPTCHA pages.
(() => {
  const BTN = /request a review|solicit/i;
  const send = (m) => chrome.runtime.sendMessage(m);
  let ctx = null, busy = false, timer = null, rowsByOrder = new Map();

  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;';
  const root = panel.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>.p{background:rgba(255,255,255,.92);backdrop-filter:blur(14px);border:1px solid rgba(0,0,0,.08);border-radius:14px;padding:10px 14px;box-shadow:0 8px 30px rgba(0,0,0,.15);color:#1d1d1f;max-width:260px}b{font-weight:600}small{color:#6e6e73;display:block}</style><div class="p"><b>Review Manager</b><small id="s">Starting…</small></div>';
  const say = (t) => (root.getElementById('s').textContent = t);
  document.documentElement.appendChild(panel);

  function findRows() {
    const out = [];
    const buttons = [...document.querySelectorAll('button, a, kat-button')].filter((b) => BTN.test((b.innerText || b.getAttribute('label') || b.textContent || '').trim()));
    for (const b of buttons) {
      let el = b, best = null;
      while (el.parentElement && el.parentElement !== document.body) {
        el = el.parentElement;
        const p = RMParse.parseRowText(el.innerText);
        if (p.orders.length > 1) break;
        if (p.orders.length === 1) best = { el, p };
      }
      if (best) {
        const hrefs = [...best.el.querySelectorAll('a[href]')].map((a) => a.href);
        const p = RMParse.parseRowText(best.el.innerText, hrefs);
        if (p.orderId && p.asin) out.push({ el: best.el, btn: b, ...p });
      }
    }
    return out;
  }

  const COLORS = { due: ['#34c759', 'Ready'], wait: ['#ff9f0a', 'Waiting'], duplicate: ['#8e8e93', 'Handled'], expired: ['#8e8e93', 'Window closed'], unknown_date: ['#ff9f0a', 'Check date'] };
  function mark(row, res) {
    const c = COLORS[res.decision]; if (!c) return;
    row.el.style.outline = `2px solid ${c[0]}`; row.el.style.outlineOffset = '-2px'; row.el.style.borderRadius = '8px';
    row.el.title = `Review Manager: ${c[1]}${res.reason ? ' – ' + res.reason : ''}`;
  }

  async function scan() {
    if (busy) return; busy = true;
    try {
      ctx = await send({ type: 'getContext' });
      if (RMParse.looksLikeVerificationPage(document.body.innerText)) return say('Amazon is showing a verification page. Review Manager does nothing here.');
      if (!ctx) return say('Open the dashboard and add an account.');
      if (ctx.paused) return say(`Paused (${ctx.name}).`);
      if (!ctx.asins.length) return say('Add ASINs in the dashboard to begin.');
      const rows = findRows(); rowsByOrder = new Map(rows.map((r) => [r.orderId, r]));
      const res = await send({ type: 'scan', rows: rows.map(({ orderId, asin, deliveredAt, fulfillment }) => ({ orderId, asin, deliveredAt, fulfillment })) });
      if (!Array.isArray(res)) return say('Could not read the page.');
      res.forEach((r) => { const row = rowsByOrder.get(r.orderId); if (row) mark(row, r); });
      const n = (d) => res.filter((r) => r.decision === d).length;
      say(`${ctx.name}: ${n('due')} ready · ${n('wait')} waiting · ${rows.length} orders read. Click Amazon's own button on a green row.`);
    } catch { say('Idle.'); } finally { busy = false; }
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('button, a, kat-button'); if (!b || !BTN.test((b.innerText || b.getAttribute('label') || '').trim())) return;
    const row = [...rowsByOrder.values()].find((r) => r.el.contains(b)); if (!row || !ctx || ctx.paused) return;
    await send({ type: 'clicked', row: { orderId: row.orderId, asin: row.asin, deliveredAt: row.deliveredAt, fulfillment: row.fulfillment } });
    setTimeout(async () => {
      const still = findRows().some((r) => r.orderId === row.orderId);
      const err = /couldn.t|unable to|error occurred|try again/i.test(document.body.innerText.slice(0, 20000));
      if (!still) send({ type: 'outcome', orderId: row.orderId, status: 'sent', reason: 'Row cleared after your click' });
      else if (err) send({ type: 'outcome', orderId: row.orderId, status: 'failed', reason: 'Amazon showed an error after your click' });
    }, 4000);
  }, true);

  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(scan, 1200); }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
