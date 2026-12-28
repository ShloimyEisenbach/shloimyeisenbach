import { db } from '../api'
import { ORDER_DAYS, addDays, type EtsyListing, type EtsyOrder, type EtsySync, type ListingChanges } from './data'

/** Supabase returns at most 1,000 rows per request. */
const PAGE = 1000
type Reply<T> = PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>

/** The tables from migration 0018 don't exist yet. */
export class NotSetUp extends Error {}

export async function all<T>(page: (from: number, to: number) => Reply<T>): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1)
    if (error) throw error.code === 'PGRST205' || error.code === '42P01' ? new NotSetUp() : new Error(error.message)
    rows.push(...(data ?? []))
    if ((data?.length ?? 0) < PAGE) return rows
  }
}

export interface Shop { orders: EtsyOrder[]; listings: EtsyListing[]; sync: EtsySync | null; now: Date }

const ORDER_COLUMNS = 'receipt_id,ordered_at,status,is_paid,is_shipped,ship_by,ship_country,subtotal,shipping_total,currency,items'
const firstDay = (now: Date) => addDays(now, -ORDER_DAYS).toISOString()

/** Reads the synced copy of the shop with the person's own sign-in; the database decides what they may see. */
export async function loadShop(): Promise<Shop> {
  const now = new Date()
  const [sync, orders, listings] = await Promise.all([
    all<EtsySync>((a, b) => db().from('etsy_sync_status').select('*').range(a, b)),
    all<EtsyOrder>((a, b) => db().from('etsy_orders').select(ORDER_COLUMNS).gte('ordered_at', firstDay(now)).order('ordered_at', { ascending: false }).order('receipt_id').range(a, b)),
    all<EtsyListing>((a, b) => db().from('etsy_listings').select('listing_id,title,state,quantity,price,currency,views,favorites,url,image_url').order('listing_id').range(a, b)),
  ])
  return { orders, listings, sync: sync[0] ?? null, now }
}

/** The rest of the year, from before what loadShop read at `now`. */
export const loadOlderOrders = (now: Date) =>
  all<EtsyOrder>((a, b) => db().from('etsy_orders').select(ORDER_COLUMNS).lt('ordered_at', firstDay(now)).order('ordered_at', { ascending: false }).order('receipt_id').range(a, b))

/** Asks the server with the person's own sign-in. Null when it couldn't be reached. */
async function post(body: unknown): Promise<Response | null> {
  const { data } = await db().auth.getSession()
  return fetch('/api/etsy/shop', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: JSON.stringify(body),
  }).catch(() => null)
}

export interface SyncStep { done?: boolean; busy?: boolean; recent?: boolean; wait?: number; orders?: number; listings?: number; error?: string }
/** Copies the next part of the shop from Etsy. */
export async function syncOnce(): Promise<SyncStep> {
  const r = await post({ action: 'sync' })
  const j = r && ((await r.json().catch(() => null)) as SyncStep | null)
  return j && (r!.ok || j.error) ? j : { error: 'Couldn’t reach the server. Try again in a minute.' }
}

export type Saved = Omit<EtsyListing, 'image_url'>
/** `error` is a sentence to show as it is. `listing` is what Etsy has now, also with some errors. */
export interface SaveResult { listing?: Saved; error?: string }

/** Sends an edit to the live shop. The server refuses it if the values the person saw are no longer true. */
export async function saveListing(l: EtsyListing, changes: ListingChanges, confirmBigPrice = false): Promise<SaveResult> {
  const unsure = { error: 'Couldn’t tell whether the change was saved. Check the listing on Etsy before trying again.' }
  const r = await post({ action: 'update_listing', listing_id: l.listing_id, expected: { title: l.title, price: l.price, quantity: l.quantity }, changes, ...(confirmBigPrice ? { confirm_big_price: true } : {}) })
  const j = r && ((await r.json().catch(() => null)) as SaveResult | null)
  if (!r || !j || (r.ok ? !j.listing : !j.error)) return unsure
  return r.ok ? { listing: j.listing } : { error: j.error, listing: j.listing }
}
