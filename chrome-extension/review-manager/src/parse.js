// Text-level parsing for the Request a Review page. Loaded as a content script
// (global RMParse) and as a CommonJS module for tests. Reads only order id,
// ASIN, delivery date and fulfillment label; never customer names or addresses.
(function (root) {
  const ORDER = /\b\d{3}-\d{7}-\d{7}\b/g;
  const ASIN = /\b(B0[A-Z0-9]{8})\b/;
  const DATE = '([A-Za-z]{3,9}\\.? \\d{1,2},? \\d{4}|\\d{1,2} [A-Za-z]{3,9}\\.? \\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{4})';
  const DELIVERED = new RegExp('deliver\\w*[^\\d\\n]{0,25}' + DATE, 'i');

  function parseRowText(text, hrefs = []) {
    const t = String(text || '').replace(/\s+/g, ' ');
    const orders = [...new Set(t.match(ORDER) || [])];
    let asin = null;
    for (const h of hrefs) { const m = String(h).match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i); if (m) { asin = m[1].toUpperCase(); break; } }
    if (!asin) { const m = t.match(ASIN); if (m) asin = m[1]; }
    const dm = t.match(DELIVERED);
    let deliveredAt = null;
    if (dm) { const ms = Date.parse(dm[1].replace(/\./g, dm[1].match(/^\d{1,2}\.\d/) ? '/' : '.')); if (!Number.isNaN(ms)) deliveredAt = new Date(ms).toISOString(); }
    const fulfillment = /fulfilled by amazon|\bFBA\b|\bAFN\b/i.test(t) ? 'FBA' : /merchant|seller[- ]fulfilled|\bFBM\b|\bMFN\b/i.test(t) ? 'FBM' : 'unknown';
    return { orders, orderId: orders.length === 1 ? orders[0] : null, asin, deliveredAt, fulfillment };
  }

  function looksLikeVerificationPage(text) {
    return /enter the characters you see|type the characters|robot check|captcha|verify you are human|two-step verification/i.test(String(text || '').slice(0, 5000));
  }

  const api = { parseRowText, looksLikeVerificationPage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RMParse = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
