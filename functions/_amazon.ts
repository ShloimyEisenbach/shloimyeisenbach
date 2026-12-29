import { etsyDb } from './_etsy'
import type { Env } from './_lib'
import { ETSY_HOST } from '../src/lib/etsyHost'

/**
 * Talking to Amazon for the Nestl dashboard: sign-ins, token renewal, and the few requests it needs. Server only.
 * Two separate approvals: 'seller' (Selling Partner API: sales, traffic and prices) and 'ads' (Amazon Ads API).
 * Keys live in amazon_connection (migration 0028), which only the server's secret key can open.
 * Seller Central gives the owner a refresh token directly. Amazon Ads sends one to /api/amazon/callback.
 */
export type Kind = 'seller' | 'ads'
export const MARKETPLACE = 'ATVPDKIKX0DER' // amazon.com
export const CALLBACK = `https://${ETSY_HOST}/api/amazon/callback`
const SP = 'https://sellingpartnerapi-na.amazon.com'
const ADS = 'https://advertising-api.amazon.com'
const TOKEN = 'https://api.amazon.com/auth/o2/token'
const TIMEOUT = 20_000
const YEAR = 365 * 86400_000

/** `message` is safe to store and show: it never contains anything Amazon sent back. */
export class AmazonError extends Error {
  constructor(public code: 'setup' | 'connect' | 'keys' | 'role' | 'limit' | 'unavailable' | 'refused', message: string) { super(message); this.name = 'AmazonError' }
}
export interface Connection {
  kind: Kind; client_id: string; client_secret: string; refresh_token: string | null; refresh_expires_at: string | null
  access_token: string | null; access_expires_at: string | null; account_id: string | null; account_name: string | null; needs_reconnect: boolean
}
const NAME: Record<Kind, string> = { seller: 'Seller Central', ads: 'Amazon Ads' }

export const connection = async (env: Env, kind: Kind) => (await etsyDb<Connection>(env, `amazon_connection?kind=eq.${kind}&select=*`))[0] ?? null
export const saveConnection = (env: Env, row: Partial<Connection> & { kind: Kind }) =>
  etsyDb(env, 'amazon_connection?on_conflict=kind', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { ...row, updated_at: new Date().toISOString() } })
const patch = (env: Env, kind: Kind, body: Partial<Connection>) => etsyDb(env, `amazon_connection?kind=eq.${kind}`, { method: 'PATCH', prefer: 'return=minimal', body: { ...body, updated_at: new Date().toISOString() } })

async function ask(url: string, init: RequestInit): Promise<Response> {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) }) } catch { throw new AmazonError('unavailable', 'Couldn’t reach Amazon.') }
}

/** Swaps a refresh token, or the code from the Amazon Ads sign-in, for an access token. */
export async function requestToken(kind: Kind, params: Record<string, string>) {
  const r = await ask(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() })
  const j = (await r.json().catch(() => null)) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string } | null
  if (r.ok && j?.access_token) return { access_token: j.access_token, refresh_token: j.refresh_token, expires_in: Number(j.expires_in) || 3600 }
  if (r.ok || r.status === 429 || r.status >= 500) throw new AmazonError('unavailable', `Amazon’s sign-in service answered ${r.status}.`)
  if (j?.error === 'invalid_grant') throw new AmazonError('connect', `${NAME[kind]} no longer accepts this authorization. Authorize it again in Setup.`)
  throw new AmazonError('keys', `Amazon didn’t accept the ${NAME[kind]} client ID and secret. Enter them again in Setup.`)
}

export async function getAccess(env: Env, kind: Kind): Promise<Connection & { access_token: string }> {
  const c = await connection(env, kind)
  if (!c?.refresh_token) throw new AmazonError('connect', `${NAME[kind]} isn’t connected yet.`)
  if (c.access_token && Date.parse(c.access_expires_at || '') - Date.now() > 5 * 60_000) return c as Connection & { access_token: string }
  try {
    const t = await requestToken(kind, { grant_type: 'refresh_token', refresh_token: c.refresh_token, client_id: c.client_id, client_secret: c.client_secret })
    const next = { access_token: t.access_token, access_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(), needs_reconnect: false }
    await patch(env, kind, next)
    return { ...c, ...next }
  } catch (e) {
    if (e instanceof AmazonError && (e.code === 'connect' || e.code === 'keys')) await patch(env, kind, { needs_reconnect: true }).catch(() => {})
    throw e
  }
}

function refuse(kind: Kind, status: number, role: string): never {
  if (status === 401 || status === 403) throw new AmazonError('role', `${NAME[kind]} refused access (${status}). ${role}`)
  if (status === 429) throw new AmazonError('limit', 'Amazon’s request limit was reached.')
  if (status >= 500) throw new AmazonError('unavailable', `Amazon answered with error ${status}.`)
  throw new AmazonError('refused', `Amazon refused the request (${status}).`)
}
/** Reports are files on Amazon's storage, usually compressed. */
async function download<T>(url: string, gzip: boolean): Promise<T> {
  if (!url.startsWith('https://')) throw new AmazonError('refused', 'Amazon sent an unexpected report address.')
  const r = await ask(url, {})
  if (!r.ok || !r.body) throw new AmazonError('unavailable', `The report couldn’t be downloaded (${r.status}).`)
  try { return await new Response(gzip ? r.body.pipeThrough(new DecompressionStream('gzip')) : r.body).json() as T } catch { throw new AmazonError('unavailable', 'The report couldn’t be read.') }
}

// ───────── Seller Central ─────────
async function sp<T>(env: Env, path: string, role: string, body?: unknown): Promise<T> {
  const c = await getAccess(env, 'seller')
  const r = await ask(SP + path, { method: body ? 'POST' : 'GET', headers: { 'x-amz-access-token': c.access_token, 'user-agent': 'SalesDashboard/1.0 (Language=TypeScript)', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  if (!r.ok) refuse('seller', r.status, `Check that the app has the ${role} role, then authorize it again.`)
  return await r.json() as T
}
const REPORTS = '/reports/2021-06-30', SALES = 'GET_SALES_AND_TRAFFIC_REPORT', ANALYTICS = 'Brand Analytics'
export const checkSales = (env: Env) => sp(env, `${REPORTS}/reports?reportTypes=${SALES}&pageSize=1`, ANALYTICS)
/** One report per day: Amazon adds up a longer period per ASIN. */
export const createSales = async (env: Env, day: string) => (await sp<{ reportId: string }>(env, `${REPORTS}/reports`, ANALYTICS, {
  reportType: SALES, marketplaceIds: [MARKETPLACE], dataStartTime: `${day}T00:00:00Z`, dataEndTime: `${day}T23:59:59Z`, reportOptions: { dateGranularity: 'DAY', asinGranularity: 'CHILD' },
})).reportId
export interface SalesRow { day: string; asin: string; sales: number | null; units: number | null; sessions: number | null; usp: number | null }
interface SalesReport { reportSpecification?: { dataStartTime?: string; dataEndTime?: string }; salesAndTrafficByAsin?: { childAsin?: string; salesByAsin?: { unitsOrdered?: number; orderedProductSales?: { amount?: number } }; trafficByAsin?: { sessions?: number; unitSessionPercentage?: number } }[] }
const cents = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 100) : null)
const plain = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null)
const ASIN = /^[A-Z0-9]{10}$/
export function salesRows(j: SalesReport, day: string): SalesRow[] {
  const s = j.reportSpecification
  if (s?.dataStartTime?.slice(0, 10) !== day || s.dataEndTime?.slice(0, 10) !== day) throw new AmazonError('refused', 'Amazon sent a report for other dates.')
  return (j.salesAndTrafficByAsin || []).filter((r) => ASIN.test(r.childAsin || '')).map((r) => ({
    day, asin: r.childAsin!, sales: cents(r.salesByAsin?.orderedProductSales?.amount), units: plain(r.salesByAsin?.unitsOrdered),
    sessions: plain(r.trafficByAsin?.sessions), usp: plain(r.trafficByAsin?.unitSessionPercentage),
  }))
}
/** 'waiting' while Amazon makes it, 'none' when Amazon has nothing for that day (yet). */
export async function readSales(env: Env, id: string, day: string): Promise<SalesRow[] | 'waiting' | 'none'> {
  const r = await sp<{ processingStatus: string; reportDocumentId?: string }>(env, `${REPORTS}/reports/${encodeURIComponent(id)}`, ANALYTICS)
  if (r.processingStatus === 'CANCELLED') return 'none'
  if (r.processingStatus === 'FATAL') throw new AmazonError('unavailable', 'Amazon couldn’t make the sales report.')
  if (r.processingStatus !== 'DONE' || !r.reportDocumentId) return 'waiting'
  const d = await sp<{ url: string; compressionAlgorithm?: string }>(env, `${REPORTS}/documents/${encodeURIComponent(r.reportDocumentId)}`, ANALYTICS)
  const rows = salesRows(await download<SalesReport>(d.url, d.compressionAlgorithm === 'GZIP'), day)
  return rows.length ? rows : 'none'
}

export interface PriceRow { asin: string; price: number | null; shipping: number | null }
interface Money { amount?: number; currencyCode?: string }
interface Offer { listingPrice?: Money; shippingOptions?: { shippingOptionType?: string; price?: Money }[]; featuredOfferSegments?: { customerMembership?: string; segmentDetails?: { glanceViewWeightPercentage?: number } }[] }
interface Summary { responses?: { status?: { statusCode?: number }; body?: { asin?: string; featuredBuyingOptions?: { buyingOptionType?: string; segmentedFeaturedOffers?: Offer[] }[] } }[] }
const weight = (o: Offer) => (o.featuredOfferSegments || []).reduce((n, s) => n + (s.segmentDetails?.glanceViewWeightPercentage || 0), 0)
/** Amazon can feature different offers to different shoppers: the one most of them see counts. ASINs with an error are left out. */
export function priceRows(j: Summary): PriceRow[] {
  return (j.responses || []).flatMap((r) => {
    const asin = r.body?.asin
    if (r.status?.statusCode !== 200 || !asin || !Array.isArray(r.body?.featuredBuyingOptions)) return []
    const offers = r.body.featuredBuyingOptions.flatMap((o) => o.segmentedFeaturedOffers || []).sort((a, b) => weight(b) - weight(a))
    if (!offers.length) return [{ asin, price: null, shipping: null }]
    const p = offers[0].listingPrice, s = offers[0].shippingOptions?.find((x) => x.shippingOptionType === 'DEFAULT')?.price
    if (p?.currencyCode !== 'USD' || !cents(p.amount)) return []
    return [{ asin, price: cents(p.amount), shipping: s?.currencyCode === 'USD' ? cents(s.amount) : null }]
  })
}
/** Up to 20 ASINs in one request, any seller's. Amazon allows one such request every 30 seconds. */
export const readPrices = async (env: Env, asins: string[]) => {
  const uri = '/products/pricing/2022-05-01/items/competitiveSummary'
  return priceRows(await sp<Summary>(env, '/batches' + uri, 'Pricing', { requests: asins.map((asin) => ({ asin, marketplaceId: MARKETPLACE, includedData: ['featuredBuyingOptions'], method: 'GET', uri })) }))
}

// ───────── Amazon Ads ─────────
export function adsSignIn(clientId: string, state: string) {
  const u = new URL('https://www.amazon.com/ap/oa')
  u.search = new URLSearchParams({ client_id: clientId, scope: 'advertising::campaign_management', response_type: 'code', redirect_uri: CALLBACK, state }).toString()
  return u.toString()
}
export const adsExpiry = () => new Date(Date.now() + YEAR).toISOString()
const adsHeaders = (c: Connection & { access_token: string }) => ({ authorization: `Bearer ${c.access_token}`, 'amazon-advertising-api-clientid': c.client_id })
export interface Profile { id: string; name: string }
export async function adsProfiles(env: Env): Promise<Profile[]> {
  const c = await getAccess(env, 'ads')
  const r = await ask(`${ADS}/v2/profiles`, { headers: adsHeaders(c) })
  if (!r.ok) refuse('ads', r.status, 'Check that Amazon approved this app for the Ads API.')
  // The number can be too long for JavaScript, so it is read as text
  const list = JSON.parse((await r.text()).replace(/("profileId"\s*:\s*)(\d+)/g, '$1"$2"')) as { profileId: string; countryCode?: string; accountInfo?: { name?: string; type?: string } }[]
  return list.filter((p) => p.countryCode === 'US').map((p) => ({ id: p.profileId, name: `${p.accountInfo?.name || 'Account'} (${p.accountInfo?.type || 'US'})`.slice(0, 200) }))
}
async function adsCall(env: Env, path: string, body?: unknown) {
  const c = await getAccess(env, 'ads')
  if (!c.account_id) throw new AmazonError('connect', 'Choose the advertising account in Setup.')
  return ask(ADS + path, { method: body ? 'POST' : 'GET', headers: { ...adsHeaders(c), 'amazon-advertising-api-scope': c.account_id, ...(body ? { 'content-type': 'application/vnd.createasyncreportrequest.v3+json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
}
/** Reporting v3. Amazon has announced its end for June 30, 2027; Reporting API v1 replaces it. */
export async function createAds(env: Env, startDate: string, endDate: string): Promise<string> {
  const r = await adsCall(env, '/reporting/reports', { name: 'Daily dashboard', startDate, endDate, configuration: {
    adProduct: 'SPONSORED_PRODUCTS', groupBy: ['advertiser'], columns: ['date', 'advertisedAsin', 'cost', 'sales7d'], reportTypeId: 'spAdvertisedProduct', timeUnit: 'DAILY', format: 'GZIP_JSON',
  } })
  if (r.status === 425) { // the same report is already being made
    const id = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(await r.text())?.[0]
    if (id) return id
    throw new AmazonError('limit', 'Amazon is still making the previous report.')
  }
  if (!r.ok) refuse('ads', r.status, 'Check that your login can still open this advertising account.')
  return (await r.json() as { reportId: string }).reportId
}
export interface AdsRow { day: string; asin: string; spend: number | null; sales: number | null }
/** Adds the campaigns up per day and ASIN. A total with a missing part is unknown, not smaller. */
export function adsRows(list: { date?: string; advertisedAsin?: string; cost?: number; sales7d?: number }[], from: string, to: string): AdsRow[] {
  const out = new Map<string, AdsRow>(), add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)
  for (const l of list) {
    const day = l.date || '', asin = l.advertisedAsin || ''
    if (day < from || day > to || !ASIN.test(asin)) continue
    const k = day + asin, r = out.get(k), spend = plain(l.cost), sales = plain(l.sales7d)
    out.set(k, r ? { ...r, spend: add(r.spend, spend), sales: add(r.sales, sales) } : { day, asin, spend, sales })
  }
  return [...out.values()].map((r) => ({ ...r, spend: cents(r.spend), sales: cents(r.sales) }))
}
export async function readAds(env: Env, id: string, from: string, to: string): Promise<AdsRow[] | 'waiting'> {
  const r = await adsCall(env, `/reporting/reports/${encodeURIComponent(id)}`)
  if (!r.ok) refuse('ads', r.status, 'Check that your login can still open this advertising account.')
  const j = await r.json() as { status: string; url?: string | null }
  if (j.status === 'FAILED') throw new AmazonError('unavailable', 'Amazon couldn’t make the ads report.')
  if (j.status !== 'COMPLETED' || !j.url) return 'waiting'
  const list = await download<unknown>(j.url, true)
  if (!Array.isArray(list)) throw new AmazonError('unavailable', 'The ads report couldn’t be read.')
  return adsRows(list, from, to)
}
