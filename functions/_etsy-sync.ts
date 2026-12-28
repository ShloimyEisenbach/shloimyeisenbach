import { ADS_KEEP, ADS_PAGE, adRow, adsWindow, nextAds, type LedgerEntry } from './_etsy-ads'
import { ETSY_API, etsyDb, EtsyError, getEtsyAccess } from './_etsy'
import { plainTitle } from './_etsy-listings'
import { personalization, type Variation } from './_etsy-personalization'
import { authHeaders, supaUrl, type Env } from './_lib'

/**
 * Copies Etsy orders, listings and ad charges into Supabase for the admin dashboard. The timer in wrangler.toml
 * starts a copy every 2 hours. A run saves its place after every page and stops after a set number, because
 * the free Cloudflare plan allows little work per run (50 requests). The timer therefore tries again every
 * 10 minutes within that hour, which finishes a long copy or repeats a failed one. Once the copy is complete,
 * the other tries don't contact Etsy.
 * Orders are followed by when they last changed. The part of the year before that is read once, newest first (0021).
 * Buyer names, emails, addresses and messages are dropped here and never stored. Of a personalization, only that there is one is kept.
 */
export const PAGE = 50
const KEEP = 370 * 86400 // a year and a few days to spare; the database removes older orders too (0021)
const RECENT = 180 * 86400 // a new copy starts with the changes of this long; the older orders follow
const TIMEOUT = 20_000
const DONE_FOR = 3600 // a copy finished within the last hour doesn't need another try
/** Most pages per run. Each page takes two requests: one to Etsy, one to save it. Ads only use what orders and listings leave over. */
export const MAX_PAGES = { orders: 6, listings: 10, ads: 6 }
/** "Sync now" uses smaller runs, one after the other, so the page can show progress. */
const MANUAL_PAGES = { orders: 3, listings: 5, ads: 3 }
const AGAIN_AFTER = 300 // "Sync now" leaves alone what was copied within this time, so repeated presses don't reach Etsy
const RETRY_AFTER = 30 // and waits this long after a failed copy
const RECHECK = 600 // re-read the last 10 minutes of order changes, in case Etsy lists one late
export const LISTING_STATES = ['active', 'sold_out', 'inactive', 'draft', 'expired']

interface Money { amount?: number; divisor?: number; currency_code?: string }
interface Transaction { transaction_id: number; listing_id?: number | null; title?: string; sku?: string | null; quantity?: number; price?: Money; expected_ship_date?: number | null; variations?: Variation[] | null }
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
interface Status { shop_id: number; last_run_at: string | null; last_error: string | null; run_until: string | null; orders_checked_at: string | null; listings_checked_at: string | null; history_until?: number | null }
interface AdsPlace { checked_at: string | null; since: number; skip: number }
/** The history fields are missing until 0021 has been run, and history_until is null when all older orders are in. */
interface Place { run: string; history_until?: number | null; history_offset?: number; orders_since: number; orders_offset: number; listings_state: string; listings_offset: number }

const cents = (m?: Money) => (m?.amount ? Math.round((m.amount * 100) / (m.divisor || 100)) : 0)
const iso = (s?: number | null) => (s ? new Date(s * 1000).toISOString() : null)
const https = (u?: string) => (u?.startsWith('https://') ? u : null)
const updatedAt = (r: Receipt) => r.updated_timestamp ?? r.update_timestamp ?? 0
const orderedAt = (r: Receipt) => r.created_timestamp ?? r.create_timestamp ?? 0

export function orderRow(r: Receipt) {
  const items = (r.transactions || []).map((t) => ({ transaction_id: t.transaction_id, listing_id: t.listing_id ?? null, title: plainTitle(t.title || ''), sku: t.sku || null, quantity: t.quantity ?? 1, price: cents(t.price), ...(personalization(t.variations).length ? { personalized: true } : {}) }))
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
    listing_id: l.listing_id, title: plainTitle(l.title || ''), state: l.state || state, quantity: l.quantity ?? 0, price: cents(l.price), currency: l.price?.currency_code || '',
    url: https(l.url), image_url: https(l.images?.[0]?.url_170x135), skus: l.skus || [], views: l.views ?? 0, favorites: l.num_favorers ?? 0,
    created_at: iso(l.created_timestamp), updated_at: iso(l.updated_timestamp), ends_at: iso(l.ending_timestamp),
  }
}

/**
 * Where to continue after a page of orders, sorted by oldest change first. Moving the start time forward
 * (rather than only counting rows) means an order that changes mid-way can't push another one out of view.
 * Counting is used only when a whole page changed in the same second, e.g. a bulk "mark as shipped".
 * Then each page repeats half of the one before, so orders that change again between two runs, and so
 * leave the front of the line, don't pull unread ones past the place we continue from.
 */
export function nextOrders(page: Receipt[], since: number, offset: number, now: number) {
  const done = page.length < PAGE
  const last = page.length ? updatedAt(page[page.length - 1]) - 1 : since
  if (done) return { since: Math.min(Math.max(since, last), now - RECHECK), offset: 0, done }
  return last > since ? { since: last, offset: 0, done } : { since, offset: offset + PAGE / 2, done }
}

/** Where to continue after a page of older orders, newest first. Counting is only for a whole page placed in the same second. */
export function nextHistory(page: Receipt[], until: number, offset: number) {
  if (page.length < PAGE) return { until: null, offset: 0 }
  const last = orderedAt(page[page.length - 1]) + 1
  return last < until ? { until: last, offset: 0 } : { until, offset: offset + PAGE }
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

/** What a run did. `complete` is false when another run is needed to finish the copy. */
export type SyncResult =
  | { state: 'ran'; complete: boolean; orders: number; listings: number; errors: string[] }
  | { state: 'busy' } | { state: 'not_connected' }
  | { state: 'recent'; wait: number } // the copy is complete; seconds until "Sync now" may ask Etsy again
  | { state: 'failed'; error: string }

/** `manual` is for "Sync now": smaller runs, which the page repeats until the copy is complete. */
export async function runEtsySync(env: Env, now = Math.floor(Date.now() / 1000), manual = false): Promise<SyncResult> {
  const url = supaUrl(env), secret = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !secret) return { state: 'not_connected' }
  const age = (t?: string | null) => (t ? now - Date.parse(t) / 1000 : Infinity)
  const readStatus = () => etsyDb<Status>(env, 'etsy_sync_status?id=eq.true&select=*').catch(() => null)
  const before = manual ? await readStatus() : null
  if (before?.[0]) {
    // Checked before the sign-in is renewed, because a failed renewal must not be repeated right away either
    const { last_error, last_run_at, run_until } = before[0]
    if (age(run_until) < 0) return { state: 'busy' } // last_error is from the run before this one
    const wait = Math.ceil(RETRY_AFTER - age(last_run_at))
    if (last_error && wait > 0) return { state: 'failed', error: `The last sync failed. ${last_error} You can try again in ${wait} seconds.` }
  }
  let access: Awaited<ReturnType<typeof getEtsyAccess>>
  try { access = await getEtsyAccess(env) } // renews the Etsy sign-in when it is about to run out
  catch (e) {
    const code = e instanceof EtsyError ? e.code : 'unavailable'
    const last_error = code === 'reconnect' ? 'Etsy needs you to sign in again.' : code === 'keys' ? 'Etsy didn’t accept the app keys.' : 'Couldn’t renew the Etsy sign-in. The next run will try again.'
    console.error('Etsy sync: sign-in renewal failed:', code)
    await etsyDb(env, 'etsy_sync_status?id=eq.true', { method: 'PATCH', prefer: 'return=minimal', body: { last_run_at: new Date(now * 1000).toISOString(), last_error } }).catch(() => {})
    return { state: 'failed', error: last_error }
  }
  if (!access) return { state: 'not_connected' } // not set up or not connected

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

  // What this copy still has to do. If the status can't be read, only the first try of the hour runs.
  const status = manual ? before : await readStatus()
  const row = status?.find((s) => Number(s.shop_id) === access.shopId)
  const older = row?.history_until != null // orders from before the normal copy are still missing
  // Null while migration 0022 hasn't been run, or when it can't be read: then this run leaves ads alone
  const adsRows = await etsyDb<AdsPlace>(env, 'etsy_ads_sync?id=eq.true&select=checked_at,since,skip').catch(() => null)
  const adsAt = row && adsRows?.[0] || { checked_at: null, since: 0, skip: 0 } // without a row, this is a new shop
  if (manual && row && !older) {
    const wait = AGAIN_AFTER - Math.max(age(row.orders_checked_at), age(row.listings_checked_at), adsRows ? age(adsAt.checked_at) : 0)
    if (wait > 0) return { state: 'recent', wait: Math.ceil(wait) }
  }
  const due = (checked?: string | null) => manual ? age(checked) >= AGAIN_AFTER : status ? !checked || now - Date.parse(checked) / 1000 > DONE_FOR : new Date(now * 1000).getUTCMinutes() === 0
  const todo = { orders: due(row?.orders_checked_at), listings: due(row?.listings_checked_at), ads: !!adsRows && due(adsAt.checked_at) }
  const did = { orders: 0, listings: 0 }
  if (!todo.orders && !todo.listings && !todo.ads && !older) return { state: 'ran', complete: true, ...did, errors: [] }

  let at: Place
  try {
    const place = await rpc<Place | null>('etsy_sync_begin', { p_shop: access.shopId })
    if (!place) return { state: 'busy' } // another run is still going
    at = place
  } catch (e) {
    console.error('Etsy sync: couldn’t start:', e instanceof Error ? e.message : 'unknown')
    return { state: 'failed', error: 'Couldn’t reach the database. Try again in a minute.' }
  }

  /** Each reads and saves one page, moves the place forward, and returns whether the copy is complete. */
  const orders = async () => {
    const oldest = now - KEEP
    const since = Math.max(at.orders_since, now - RECENT)
    const offset = since === at.orders_since ? at.orders_offset : 0
    const page = await etsy<Receipt>('receipts', { min_last_modified: since, sort_on: 'updated', sort_order: 'asc', limit: PAGE, offset })
    const next = nextOrders(page, since, offset, now)
    const rows = page.filter((r) => orderedAt(r) >= oldest).map(orderRow)
    if (!(await rpc<boolean>('etsy_sync_save_orders', { p_run: at.run, p_rows: rows, p_since: next.since, p_offset: next.offset, p_done: next.done }))) return true // disconnected meanwhile
    did.orders += rows.length
    at.orders_since = next.since; at.orders_offset = next.offset
    return next.done
  }
  const history = async () => {
    const until = at.history_until, offset = at.history_offset ?? 0, oldest = now - KEEP
    if (until == null) return true
    const page = until > oldest ? await etsy<Receipt>('receipts', { min_created: oldest, max_created: until, sort_on: 'created', sort_order: 'desc', limit: PAGE, offset }) : []
    const next = nextHistory(page, until, offset)
    if (!(await rpc<boolean>('etsy_sync_save_history', { p_run: at.run, p_rows: page.map(orderRow), p_until: next.until, p_offset: next.offset }))) return true
    did.orders += page.length
    at.history_until = next.until; at.history_offset = next.offset
    return next.until === null
  }
  const listings = async () => {
    const page = await etsy<Listing>('listings', { state: at.listings_state, limit: PAGE, offset: at.listings_offset, includes: 'Images' })
    const next = nextListings(page.length, at.listings_state, at.listings_offset)
    if (!(await rpc<boolean>('etsy_sync_save_listings', { p_run: at.run, p_rows: page.map((l) => listingRow(l, at.listings_state)), p_state: next.state, p_offset: next.offset, p_done: next.done }))) return true
    did.listings += page.length
    at.listings_state = next.state; at.listings_offset = next.offset
    return next.done
  }

  /** Runs once per run: reads its pages, then saves once, because most lines aren't about ads. */
  let used = 0 // pages of orders and listings
  const ads = async () => {
    const room = Math.min(pages.ads, 2 * (MAX_PAGES.orders + MAX_PAGES.listings - used) - 1)
    if (room < 1) return false // the next run has room
    // A copy that has begun keeps its place, even once that is just over 180 days back: moving the start would reset the count
    let next = { since: adsAt.since || now - ADS_KEEP, skip: adsAt.skip, done: false }
    const rows = new Map<number, NonNullable<ReturnType<typeof adRow>>>() // by number: a line on the edge of two stretches comes twice
    for (let n = 0; n < room && !next.done; n++) {
      const page = await etsy<LedgerEntry>('payment-account/ledger-entries', { min_created: next.since, max_created: adsWindow(next.since, now), limit: ADS_PAGE, offset: next.skip })
      for (const e of page) { const r = adRow(e); if (r) rows.set(r.entry_id, r) }
      next = nextAds(page.length, next.since, next.skip, now)
    }
    return !(await rpc<boolean>('etsy_sync_save_ads', { p_run: at.run, p_rows: [...rows.values()], p_since: next.since, p_skip: next.skip, p_done: next.done })) || next.done
  }

  // A problem with one shouldn't stop the other
  const errors: string[] = [], pages = manual ? MANUAL_PAGES : MAX_PAGES
  let complete = true, spare = pages.orders // older orders use the order pages the normal copy leaves over
  for (const [name, key, job] of [['Orders', 'orders', orders], ['Listings', 'listings', listings], ['Older orders', 'history', history], ['Ads', 'ads', ads]] as const) {
    if (key === 'history' ? at.history_until == null : !todo[key]) continue
    let finished = false
    if (key === 'history' && errors.length) { complete = false; continue } // Etsy or the database has a problem: leave it for the next run
    try {
      for (let n = key === 'ads' ? 1 : key === 'listings' ? pages.listings : spare; n > 0 && !finished; n--) {
        if (key !== 'ads') used++
        if (key === 'orders') spare--
        finished = await job()
      }
    } catch (e) { errors.push(`${name}: ${e instanceof SyncError ? e.message : 'Couldn’t reach Etsy or the database.'}`) }
    complete &&= finished
  }
  await rpc('etsy_sync_finish', { p_run: at.run, p_error: errors.length ? errors.join(' ') : null }).catch(() => console.error('Etsy sync: couldn’t record the end of the run'))
  if (errors.length) console.error('Etsy sync:', errors.join(' '))
  return { state: 'ran', complete, ...did, errors }
}
