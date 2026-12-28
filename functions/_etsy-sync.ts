import { ETSY_API, etsyDb, EtsyError, getEtsyAccess } from './_etsy'
import { authHeaders, supaUrl, type Env } from './_lib'

/**
 * Copies Etsy orders and listings into Supabase for the admin dashboard. The timer in wrangler.toml
 * runs this every 10 minutes. Each run reads one page of orders and one page of listings and saves
 * its place, because the free Cloudflare plan allows very little work per run.
 * Buyer names, emails, addresses and messages are dropped here and never stored.
 */
export const PAGE = 50
const KEEP = 180 * 86400 // the database removes older orders too (0018)
const TIMEOUT = 20_000
const RECHECK = 600 // re-read the last 10 minutes of order changes, in case Etsy lists one late
export const LISTING_STATES = ['active', 'sold_out', 'inactive', 'draft', 'expired']

interface Money { amount?: number; divisor?: number; currency_code?: string }
interface Transaction { transaction_id: number; listing_id?: number | null; title?: string; sku?: string | null; quantity?: number; price?: Money; expected_ship_date?: number | null }
export interface Receipt {
  receipt_id: number; status?: string; is_paid?: boolean; is_shipped?: boolean; country_iso?: string | null
  created_timestamp?: number; create_timestamp?: number; updated_timestamp?: number; update_timestamp?: number
  grandtotal?: Money; subtotal?: Money; total_shipping_cost?: Money; total_tax_cost?: Money; total_vat_cost?: Money; discount_amt?: Money
  transactions?: Transaction[]
}
export interface Listing {
  listing_id: number; title?: string; state?: string; quantity?: number; price?: Money; url?: string; skus?: string[]; views?: number; num_favorers?: number
  created_timestamp?: number; updated_timestamp?: number; ending_timestamp?: number; images?: { url_170x135?: string }[]
}
interface Place { run: string; orders_since: number; orders_offset: number; listings_state: string; listings_offset: number }

const cents = (m?: Money) => (m?.amount ? Math.round((m.amount * 100) / (m.divisor || 100)) : 0)
const iso = (s?: number | null) => (s ? new Date(s * 1000).toISOString() : null)
const https = (u?: string) => (u?.startsWith('https://') ? u : null)
// Etsy can send titles with HTML codes in them (&#39; for an apostrophe)
const CODES: Record<string, string> = { '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' }
const text = (s?: string) => (s || '').replace(/&(?:quot|#39|lt|gt|amp);/g, (c) => CODES[c])
const updatedAt = (r: Receipt) => r.updated_timestamp ?? r.update_timestamp ?? 0
const orderedAt = (r: Receipt) => r.created_timestamp ?? r.create_timestamp ?? 0

export function orderRow(r: Receipt) {
  const items = (r.transactions || []).map((t) => ({ transaction_id: t.transaction_id, listing_id: t.listing_id ?? null, title: text(t.title), sku: t.sku || null, quantity: t.quantity ?? 1, price: cents(t.price) }))
  const shipBy = (r.transactions || []).map((t) => t.expected_ship_date || 0).filter(Boolean)
  return {
    receipt_id: r.receipt_id, status: (r.status || '').toLowerCase(), is_paid: !!r.is_paid, is_shipped: !!r.is_shipped,
    ship_country: r.country_iso || null, currency: r.grandtotal?.currency_code || '', grand_total: cents(r.grandtotal), subtotal: cents(r.subtotal),
    shipping_total: cents(r.total_shipping_cost), tax_total: cents(r.total_tax_cost) + cents(r.total_vat_cost), discount_total: cents(r.discount_amt),
    item_count: items.reduce((n, i) => n + i.quantity, 0), items,
    ordered_at: iso(orderedAt(r)), updated_at: iso(updatedAt(r)), ship_by: shipBy.length ? iso(Math.min(...shipBy)) : null,
  }
}

export function listingRow(l: Listing, state: string) {
  return {
    listing_id: l.listing_id, title: text(l.title), state: l.state || state, quantity: l.quantity ?? 0, price: cents(l.price), currency: l.price?.currency_code || '',
    url: https(l.url), image_url: https(l.images?.[0]?.url_170x135), skus: l.skus || [], views: l.views ?? 0, favorites: l.num_favorers ?? 0,
    created_at: iso(l.created_timestamp), updated_at: iso(l.updated_timestamp), ends_at: iso(l.ending_timestamp),
  }
}

/**
 * Where to continue after a page of orders, sorted by oldest change first. Moving the start time forward
 * (rather than only counting rows) means an order that changes mid-way can't push another one out of view.
 * Counting is used only when a whole page changed in the same second, e.g. a bulk "mark as shipped".
 */
export function nextOrders(page: Receipt[], since: number, offset: number, now: number) {
  const done = page.length < PAGE
  const last = page.length ? updatedAt(page[page.length - 1]) - 1 : since
  if (done) return { since: Math.max(since, Math.min(last, now - RECHECK)), offset: 0, done }
  return last > since ? { since: last, offset: 0, done } : { since, offset: offset + page.length, done }
}

/** Where to continue after a page of listings. Etsy lists one state at a time; after the last one the pass starts over. */
export function nextListings(count: number, state: string, offset: number) {
  if (count >= PAGE) return { state, offset: offset + count, done: false }
  const i = LISTING_STATES.indexOf(state) + 1
  return { state: LISTING_STATES[i % LISTING_STATES.length], offset: 0, done: i >= LISTING_STATES.length }
}

/** A message that is safe to store and show: never includes what Etsy or Supabase sent back. */
class SyncError extends Error {}
const why = (status: number) => status === 401 || status === 403 ? 'Etsy refused access. Reconnect Etsy.' : status === 429 ? 'Etsy’s request limit was reached. The next run will try again.' : `Etsy answered with error ${status}. The next run will try again.`

export async function runEtsySync(env: Env, now = Math.floor(Date.now() / 1000)): Promise<void> {
  const url = supaUrl(env), secret = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !secret) return
  let access: Awaited<ReturnType<typeof getEtsyAccess>>
  try { access = await getEtsyAccess(env) } // renews the Etsy sign-in when it is about to run out
  catch (e) {
    const code = e instanceof EtsyError ? e.code : 'unavailable'
    const last_error = code === 'reconnect' ? 'Etsy needs you to sign in again.' : code === 'keys' ? 'Etsy didn’t accept the app keys.' : 'Couldn’t renew the Etsy sign-in. The next run will try again.'
    console.error('Etsy sync: sign-in renewal failed:', code)
    await etsyDb(env, 'etsy_sync_status?id=eq.true', { method: 'PATCH', prefer: 'return=minimal', body: { last_run_at: new Date(now * 1000).toISOString(), last_error } }).catch(() => {})
    return
  }
  if (!access) return // not set up or not connected

  const rpc = async <T>(fn: string, args: unknown): Promise<T> => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: authHeaders(secret), body: JSON.stringify(args), signal: AbortSignal.timeout(TIMEOUT) })
    if (!r.ok) throw new SyncError(`Saving to the database failed (${r.status}).`)
    return (r.status === 204 ? null : await r.json()) as T
  }
  const etsy = async <T>(path: string, query: Record<string, string | number>): Promise<T[]> => {
    const q = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))
    const r = await fetch(`${ETSY_API}/shops/${access.shopId}/${path}?${q}`, { headers: { 'x-api-key': access.apiKey, authorization: `Bearer ${access.accessToken}` }, signal: AbortSignal.timeout(TIMEOUT) })
    if (!r.ok) throw new SyncError(why(r.status))
    const body = (await r.json()) as { results?: T[] }
    if (!Array.isArray(body.results)) throw new SyncError('Etsy sent an answer the sync doesn’t understand.')
    return body.results
  }

  const at = await rpc<Place | null>('etsy_sync_begin', { p_shop: access.shopId })
  if (!at) return // another run is still going

  const orders = async () => {
    const oldest = now - KEEP
    const since = Math.max(at.orders_since, oldest)
    const offset = since === at.orders_since ? at.orders_offset : 0
    const page = await etsy<Receipt>('receipts', { min_last_modified: since, sort_on: 'updated', sort_order: 'asc', limit: PAGE, offset })
    const next = nextOrders(page, since, offset, now)
    const rows = page.filter((r) => orderedAt(r) >= oldest).map(orderRow)
    await rpc('etsy_sync_save_orders', { p_run: at.run, p_rows: rows, p_since: next.since, p_offset: next.offset, p_done: next.done })
  }
  const listings = async () => {
    const page = await etsy<Listing>('listings', { state: at.listings_state, limit: PAGE, offset: at.listings_offset, includes: 'Images' })
    const next = nextListings(page.length, at.listings_state, at.listings_offset)
    await rpc('etsy_sync_save_listings', { p_run: at.run, p_rows: page.map((l) => listingRow(l, at.listings_state)), p_state: next.state, p_offset: next.offset, p_done: next.done })
  }

  // A problem with one shouldn't stop the other
  const errors: string[] = []
  for (const [name, job] of [['Orders', orders], ['Listings', listings]] as const) {
    try { await job() } catch (e) { errors.push(`${name}: ${e instanceof SyncError ? e.message : 'Couldn’t reach Etsy or the database.'}`) }
  }
  await rpc('etsy_sync_finish', { p_run: at.run, p_error: errors.length ? errors.join(' ') : null })
  if (errors.length) console.error('Etsy sync:', errors.join(' '))
}
