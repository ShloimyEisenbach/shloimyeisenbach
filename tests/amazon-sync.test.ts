import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adsRows, priceRows } from '../functions/_amazon'
import { AMAZON_CRON, amazonTimer, newYork, plusDays, stepAmazon, type Source } from '../functions/_amazon-sync'
import { onRequestPost } from '../functions/api/amazon'
import { onRequestGet } from '../functions/api/amazon-callback'
import wrangler from '../wrangler.toml?raw'

/** Stands in for Amazon and for the few database calls the sync makes. No real account or number is used. */
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'k' } as never
const OWN = 'B0SAMPLE01', RIVAL = 'B0RIVAL001'
let db: Record<string, any[]>, saves: any[], asked: { url: URL; init: any }[], owner: boolean
let amazon: { sales: number; ads: number; prices: number; missing: string[]; polls: number; token: number }
const pack = (x: unknown) => new Response(gzipSync(JSON.stringify(x)))

function database(url: URL, init: any): Response {
  const name = url.pathname.replace('/rest/v1/', ''), body = init.body && JSON.parse(init.body)
  if (name === 'rpc/amazon_save') { saves.push(body); for (const day of body.p_days) db.amazon_days.push({ kind: body.p_kind, day }); return new Response(null, { status: 204 }) }
  if (name === 'rpc/is_admin') return Response.json(owner)
  const rows = (db[name] ??= [])
  const test = (r: any, k: string, v: string) => { const i = v.indexOf('.'), op = v.slice(0, i), x = v.slice(i + 1).replace(/^"|"$/g, ''); return op === 'eq' ? String(r[k]) === x : op === 'gte' ? r[k] >= x : op === 'lt' ? r[k] != null && r[k] < x : op === 'is' ? r[k] == null : x.slice(1, -1).split(',').includes(r[k]) }
  const hit = rows.filter((r) => [...url.searchParams].every(([k, v]) => ['select', 'on_conflict'].includes(k) || (k === 'or' ? v.slice(1, -1).split(',').some((p) => test(r, p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1))) : test(r, k, v))))
  if (init.method === 'PATCH') hit.forEach((r) => Object.assign(r, body))
  if (init.method === 'DELETE') db[name] = rows.filter((r) => !hit.includes(r))
  if (init.method === 'POST') { const keys = (url.searchParams.get('on_conflict') || '').split(','); for (const n of [body].flat()) { const old = keys[0] && rows.find((r) => keys.every((k) => r[k] === n[k])); if (old) Object.assign(old, n); else rows.push(n) } }
  return Response.json(structuredClone(hit))
}
function shop(url: URL, init: any): Response {
  if (url.pathname === '/auth/o2/token') return amazon.token === 200 ? Response.json({ access_token: 'Atza|x', refresh_token: 'Atzr|new', expires_in: 3600 }) : Response.json({ error: 'invalid_grant' }, { status: 400 })
  const body = init.body && JSON.parse(init.body), end = url.pathname.split('/').pop()!
  if (url.pathname.includes('competitiveSummary')) return amazon.prices !== 200 ? new Response('secret', { status: amazon.prices }) : Response.json({ responses: body.requests.map((r: any) => ({ status: { statusCode: 200 }, body: { asin: r.asin, featuredBuyingOptions: [{ segmentedFeaturedOffers: [{ listingPrice: { amount: 37.99, currencyCode: 'USD' }, shippingOptions: [{ shippingOptionType: 'DEFAULT', price: { amount: 0, currencyCode: 'USD' } }] }] }] } })) })
  if (url.host.startsWith('sellingpartner')) {
    if (amazon.sales !== 200) return new Response('secret', { status: amazon.sales })
    if (init.method === 'POST') return Response.json({ reportId: body.dataStartTime.slice(0, 10) })
    if (url.pathname.includes('/documents/')) return Response.json({ url: `https://files.test/sales/${end}`, compressionAlgorithm: 'GZIP' })
    return Response.json(amazon.polls-- > 0 ? { processingStatus: 'IN_PROGRESS' } : amazon.missing.includes(end) ? { processingStatus: 'CANCELLED' } : { processingStatus: 'DONE', reportDocumentId: end })
  }
  if (url.pathname.startsWith('/sales/')) return pack({ reportSpecification: { dataStartTime: end, dataEndTime: end }, salesAndTrafficByAsin: [{ childAsin: OWN, salesByAsin: { unitsOrdered: 34, orderedProductSales: { amount: 1429.66 } }, trafficByAsin: { sessions: 340, unitSessionPercentage: 10 } }] })
  if (url.pathname.startsWith('/ads/')) return pack([{ date: end, advertisedAsin: OWN, cost: 10.1, sales7d: 20.2 }, { date: end, advertisedAsin: OWN, cost: 5.05, sales7d: 0 }])
  if (amazon.ads !== 200) return new Response('secret', { status: amazon.ads })
  if (end === 'profiles') return new Response('[{"profileId":12345678901234567890,"countryCode":"US","accountInfo":{"name":"Shop","type":"seller"}},{"profileId":2,"countryCode":"CA"}]')
  return Response.json(init.method === 'POST' ? { reportId: body.endDate } : { status: 'COMPLETED', url: `https://files.test/ads/${end}` })
}
const connected = (kind: string) => ({ kind, client_id: 'amzn1.application-oa2-client.abc', client_secret: 's'.repeat(30), refresh_token: 'Atzr|r', access_token: null, access_expires_at: null, account_id: '1', account_name: 'Shop', needs_reconnect: false })
const row = (s: Source) => db.amazon_sync.find((r) => r.source === s)
/** Runs the timer once a minute, as Cloudflare would, for the minutes its schedule covers. */
async function day(from: string, minutes: number) { for (let i = 0, t = Date.parse(from); i < minutes; i++, t += 60_000) { vi.setSystemTime(t); const h = new Date(t).getUTCHours(); if (h >= 11 && h <= 17) await amazonTimer(env, t) } }
const D = '2026-12-29', SEVEN = `${D}T12:00:00Z` // 7:00 a.m. in New York in winter

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(Date.parse(SEVEN))
  owner = true; saves = []; asked = []; amazon = { sales: 200, ads: 200, prices: 200, missing: [], polls: 0, token: 200 }
  db = {
    amazon_sync: (['sales', 'ads', 'prices'] as const).map((source) => ({ source, run_day: null, state: 'idle', job: {}, tries: 0, next_try_at: null, lease: null, lease_until: null, last_success_at: null, verified_at: null, last_error: null, note: null })),
    amazon_connection: [connected('seller'), connected('ads')], amazon_products: [{ asin: OWN }], amazon_competitors: [{ asin: RIVAL }], amazon_days: [], amazon_prices: [], amazon_sign_ins: [],
  }
  vi.stubGlobal('fetch', vi.fn(async (u: string, init: any = {}) => { const url = new URL(u); if (url.host === 'x.supabase.co') return database(url, init); asked.push({ url, init }); return shop(url, init) }))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('the 7:00 a.m. timer', () => {
  it('is one of the schedules in wrangler.toml', () => expect(wrangler).toContain(`"${AMAZON_CRON}"`))
  it.each([['winter', '2026-12-29T11:00:00Z', '2026-12-29T12:00:00.000Z'], ['summer', '2026-07-01T10:30:00Z', '2026-07-01T11:00:00.000Z'], ['the day clocks go forward', '2026-03-08T10:30:00Z', '2026-03-08T11:00:00.000Z'], ['the day clocks go back', '2026-11-01T10:30:00Z', '2026-11-01T12:00:00.000Z']])('starts at 7:00 a.m. New York time in %s', async (_, from, first) => {
    let seen = ''
    vi.stubGlobal('fetch', vi.fn(async () => { seen ||= new Date().toISOString(); return Response.json([]) }))
    await day(from, 150)
    expect(seen).toBe(first); expect(newYork(Date.parse(first)).hour).toBe(7)
  })
  it('gets all three sources in, once, with nothing uploaded', async () => {
    await day(SEVEN, 120)
    for (const s of ['sales', 'ads', 'prices'] as const) expect(row(s)).toMatchObject({ state: 'done', run_day: D, last_error: null, last_success_at: expect.any(String), verified_at: expect.any(String) })
    const sales = saves.filter((s) => s.p_kind === 'sales'), ads = saves.filter((s) => s.p_kind === 'ads')
    expect(sales.map((s) => s.p_days[0]).sort()).toEqual(Array.from({ length: 9 }, (_, i) => plusDays(D, i - 9)))
    expect(sales[0].p_rows).toEqual([{ day: '2026-12-28', asin: OWN, sales: 142966, units: 34, sessions: 340, usp: 10 }])
    expect(ads).toHaveLength(1); expect(ads[0]).toMatchObject({ p_window: 7, p_source: 'sync', p_rows: [{ day: '2026-12-28', asin: OWN, spend: 1515, sales: 2020 }] })
    expect(ads[0].p_days).toHaveLength(30)
    expect(db.amazon_prices.map((p) => [p.day, p.asin, p.price, p.shipping])).toEqual([[D, OWN, 3799, 0], [D, RIVAL, 3799, 0]])
    const n = asked.length; await day(`${D}T14:00:00Z`, 60); expect(asked.length).toBe(n)
  })
  it('asks for at most 3 sales reports in any 5 minutes', async () => {
    const at: number[] = [], f = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (u: string, i: any) => { if (i?.method === 'POST' && u.endsWith('/reports') && u.includes('sellingpartner')) at.push(Date.now()); return f(u, i) }))
    await day(SEVEN, 120)
    for (const t of at) expect(at.filter((x) => x >= t && x < t + 300_000).length).toBeLessThanOrEqual(3)
  })
  it('still runs at 7:00 a.m. after a sync by hand during the night', async () => {
    const night = Date.parse(`${D}T07:00:00Z`); vi.setSystemTime(night)
    await stepAmazon(env, 'prices', night, true); expect(row('prices').state).toBe('done')
    const n = asked.length; await stepAmazon(env, 'prices', night + 60_000); expect(asked.length).toBe(n)
    await day(SEVEN, 10); expect(row('prices').run_day).toBe(D); expect(asked.length).toBeGreaterThan(n)
  })
  it('the next morning keeps yesterday’s prices, reads all recent ads again, and only the last 3 days of sales', async () => {
    await day(SEVEN, 120); saves = []
    await day('2026-12-30T12:00:00Z', 120)
    expect(db.amazon_prices.map((p) => p.day)).toEqual([D, D, '2026-12-30', '2026-12-30'])
    expect(saves.find((s) => s.p_kind === 'ads').p_days).toHaveLength(30)
    expect(saves.filter((s) => s.p_kind === 'sales').map((s) => s.p_days[0]).sort()).toEqual(['2026-12-27', '2026-12-28', '2026-12-29'])
  })
})

describe('when something goes wrong', () => {
  it.each(['sales', 'ads', 'prices'] as const)('%s failing leaves the other two running, and it recovers by itself', async (bad) => {
    amazon[bad] = 500
    await day(SEVEN, 100)
    for (const s of ['sales', 'ads', 'prices'] as const) expect(row(s).state).toBe(s === bad ? 'failed' : 'done')
    expect(row(bad)).toMatchObject({ last_success_at: null, last_error: 'Amazon answered with error 500.' }); expect(row(bad).tries).toBeGreaterThan(3)
    amazon[bad] = 200
    await day(`${D}T13:40:00Z`, 200)
    expect(row(bad)).toMatchObject({ state: 'done', last_error: null, tries: 0 })
  })
  it('waits longer after each failure', async () => {
    amazon.prices = 503
    const waits: number[] = []
    let t = Date.parse(SEVEN)
    for (let i = 0; i < 7; i++) { vi.setSystemTime(t); await stepAmazon(env, 'prices', t); const next = Date.parse(row('prices').next_try_at); waits.push((next - t) / 60_000); t = next }
    expect(waits).toEqual([3, 6, 12, 24, 48, 60, 60])
  })
  it('keeps asking for a day Amazon hasn’t published, and says so', async () => {
    amazon.missing = ['2026-12-28']
    await day(SEVEN, 90)
    expect(row('sales')).toMatchObject({ state: 'working', note: expect.stringContaining('hasn’t published Dec 28 yet') })
    expect(saves.some((s) => s.p_days.includes('2026-12-28') && s.p_kind === 'sales')).toBe(false)
    amazon.missing = []
    await day(`${D}T13:30:00Z`, 60)
    expect(row('sales').state).toBe('done'); expect(saves.some((s) => s.p_kind === 'sales' && s.p_days.includes('2026-12-28'))).toBe(true)
  })
  it('picks a report up later when Amazon is slow', async () => { amazon.polls = 6; await day(SEVEN, 150); expect(row('sales').state).toBe('done') })
  it('says to authorize again when Amazon ends the approval, and no longer counts as verified', async () => {
    row('ads').verified_at = 'before'; amazon.token = 400
    await stepAmazon(env, 'ads')
    expect(row('ads')).toMatchObject({ verified_at: null, last_error: expect.stringContaining('Authorize it again') }); expect(db.amazon_connection[1].needs_reconnect).toBe(true)
  })
  it('steps aside while another try is going', async () => {
    row('prices').lease_until = new Date(Date.now() + 60_000).toISOString()
    await stepAmazon(env, 'prices'); expect(asked).toEqual([])
  })
})

describe('reading what Amazon sends', () => {
  it('keeps missing numbers missing', () => {
    expect(adsRows([{ date: D, advertisedAsin: OWN, cost: 1 }, { date: D, advertisedAsin: OWN, cost: 2, sales7d: 3 }], D, D)).toEqual([{ day: D, asin: OWN, spend: 300, sales: null }])
    const offer = (x: object) => ({ responses: [{ status: { statusCode: 200 }, body: { asin: RIVAL, featuredBuyingOptions: [{ segmentedFeaturedOffers: [x] }] } }] })
    expect(priceRows(offer({ listingPrice: { amount: 5, currencyCode: 'USD' } }))).toEqual([{ asin: RIVAL, price: 500, shipping: null }])
    expect(priceRows({ responses: [{ status: { statusCode: 200 }, body: { asin: RIVAL, featuredBuyingOptions: [] } }] })).toEqual([{ asin: RIVAL, price: null, shipping: null }])
    expect(priceRows({ responses: [{ status: { statusCode: 404 }, body: { asin: RIVAL } }] })).toEqual([])
  })
})

describe('the setup screen’s server', () => {
  const post = (body: object, host = 'shop.shloimyeisenbach.com') => onRequestPost({ env, request: new Request(`https://${host}/api/amazon`, { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }) } as never) as Promise<Response>
  const keys = { client_id: 'amzn1.application-oa2-client.new', client_secret: 'top-secret-'.repeat(4), refresh_token: 'Atzr|private' }
  it('refuses everyone but the owner', async () => { owner = false; expect((await post({ action: 'status' })).status).toBe(403); expect(asked).toEqual([]) })
  it('counts Seller Central as verified only after a real request works, and never sends keys back', async () => {
    amazon.sales = 403
    expect(await (await post({ action: 'seller', ...keys })).json()).toMatchObject({ ok: false, error: expect.stringContaining('Brand Analytics') }); expect(row('sales').verified_at).toBeNull()
    amazon.sales = 200
    expect(await (await post({ action: 'seller', ...keys })).json()).toMatchObject({ ok: true }); expect(row('sales').verified_at).toBeTruthy()
    const text = await (await post({ action: 'status' })).text()
    for (const s of ['top-secret', 'Atzr', 'Atza']) expect(text).not.toContain(s)
  })
  it('connects Amazon Ads once per sign-in, and only in the browser that started it', async () => {
    const r = await post({ action: 'ads', client_id: keys.client_id, client_secret: keys.client_secret }), url = new URL(((await r.json()) as any).url), state = url.searchParams.get('state')!
    expect(url.origin + url.pathname).toBe('https://www.amazon.com/ap/oa'); expect(url.searchParams.get('redirect_uri')).toBe('https://shop.shloimyeisenbach.com/api/amazon/callback')
    const back = async (cookie: string) => ((await onRequestGet({ env, request: new Request(`https://shop.shloimyeisenbach.com/api/amazon/callback?code=c&state=${state}`, { headers: { cookie } }) } as never)) as Response).headers.get('location')!
    expect(await back('')).toContain('setup=expired')
    expect(await back(`se_amazon=${state}`)).toContain('setup=connected')
    expect(db.amazon_connection.find((c) => c.kind === 'ads')).toMatchObject({ refresh_token: 'Atzr|new', account_id: '12345678901234567890' })
    expect(await back(`se_amazon=${state}`)).toContain('setup=expired')
  })
})
