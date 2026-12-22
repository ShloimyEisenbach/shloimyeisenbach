// Optional, authorized path: Amazon Selling Partner API (Solicitations API).
// Credentials are yours (self-authorized private app) and stay in local storage.
const HOSTS = { NA: 'https://sellingpartnerapi-na.amazon.com', EU: 'https://sellingpartnerapi-eu.amazon.com', FE: 'https://sellingpartnerapi-fe.amazon.com' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

export function makeClient({ sp, region, marketplaceId }, f = fetch, pause = sleep) {
  let token = null, exp = 0;
  const base = HOSTS[region];
  async function auth() {
    if (token && Date.now() < exp) return token;
    const r = await f('https://api.amazon.com/auth/o2/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: sp.refreshToken, client_id: sp.clientId, client_secret: sp.clientSecret }),
    });
    if (!r.ok) throw new ApiError('Login with Amazon refused the credentials (' + r.status + ')', r.status);
    const j = await r.json(); token = j.access_token; exp = Date.now() + (j.expires_in - 60) * 1000; return token;
  }
  async function call(method, path, qs) {
    await pause(1100); // stay under Amazon's rate limits; never retry past a 429
    const r = await f(base + path + (qs ? '?' + new URLSearchParams(qs) : ''), { method, headers: { 'x-amz-access-token': await auth(), 'content-type': 'application/json' } });
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).errors?.[0]?.message ?? ''; } catch { /* no body */ }
      throw new ApiError(`SP-API ${r.status}: ${m || r.statusText}`, r.status);
    }
    return r.status === 204 ? {} : r.json().catch(() => ({}));
  }
  return {
    async shippedOrders(sinceISO) {
      const out = []; let qs = { MarketplaceIds: marketplaceId, LastUpdatedAfter: sinceISO, OrderStatuses: 'Shipped' };
      for (let i = 0; i < 10; i++) {
        const j = (await call('GET', '/orders/v0/orders', qs)).payload ?? {};
        out.push(...(j.Orders ?? []));
        if (!j.NextToken) break; qs = { MarketplaceIds: marketplaceId, NextToken: j.NextToken };
      }
      return out;
    },
    async orderAsins(id) { return ((await call('GET', `/orders/v0/orders/${id}/orderItems`)).payload?.OrderItems ?? []).map((i) => i.ASIN); },
    async canRequest(id) {
      const j = await call('GET', `/solicitations/v1/orders/${id}`, { marketplaceIds: marketplaceId });
      return (j._embedded?.actions ?? []).some((a) => a.name === 'productReviewAndSellerFeedback');
    },
    async request(id) { await call('POST', `/solicitations/v1/orders/${id}/solicitations/productReviewAndSellerFeedback`, { marketplaceIds: marketplaceId }); },
  };
}

// Orders carry only estimated delivery dates; Amazon's own eligibility check (canRequest) is the final gate.
export const deliveryOf = (o) => o.LatestDeliveryDate || o.EarliestDeliveryDate || o.LastUpdateDate;
export const fulfillmentOf = (o) => (o.FulfillmentChannel === 'AFN' ? 'FBA' : o.FulfillmentChannel === 'MFN' ? 'FBM' : 'unknown');
