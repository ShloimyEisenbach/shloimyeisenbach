/**
 * Shapes and sums behind the Etsy section. Field names match the `etsy_orders` and
 * `etsy_listings` tables (0018_etsy_sync.sql): money is a whole number of hundredths (1234 = 12.34) plus a currency code, times are ISO strings.
 * Only the columns the screens use are listed. No buyer name, email or address is kept because no screen shows one.
 */
export interface EtsyOrderItem { listing_id: number | null; title: string; quantity: number }
export interface EtsyOrder {
  receipt_id: number
  ordered_at: string
  /** Etsy's own status in lowercase: paid, completed, canceled… */
  status: string
  is_paid: boolean
  is_shipped: boolean
  /** The date Etsy asks for the order to be posted by. */
  ship_by: string | null
  ship_country: string | null
  /** Items after discounts, without sales tax. */
  subtotal: number
  shipping_total: number
  currency: string
  items: EtsyOrderItem[]
}
export interface EtsyListing {
  listing_id: number
  title: string
  state: 'active' | 'inactive' | 'sold_out' | 'draft' | 'expired'
  quantity: number
  price: number
  currency: string
  views: number
  favorites: number
  /** Page on etsy.com. */
  url: string | null
  image_url: string | null
}

/** Guess: a listing is "low" at this many left or fewer. */
export const LOW_STOCK = 3
export type Period = '7' | '30' | '84' | '365'
export const YEAR = 365
/** 12 weeks plus the 12 before, which they are compared with. Older orders are only loaded for the 1-year view. */
export const ORDER_DAYS = 168

/** The one row of `etsy_sync_status`. */
export interface EtsySync { last_run_at: string | null; last_error: string | null; orders_checked_at: string | null; listings_checked_at: string | null
  /** Unix time. Orders placed before it are still being copied; null when the whole year is in, missing until 0021 has been run. */
  history_until?: number | null
}
const HOUR = 3_600_000
const olderThan = (iso: string, hours: number, now: Date) => now.getTime() - new Date(iso).getTime() > hours * HOUR

/** False when an empty list means "not copied yet" or "hidden for its age", so the page mustn't say there is nothing. */
export const ordersKnown = (s: EtsySync, rows: number, now: Date) => rows > 0 || (!!s.orders_checked_at && !olderThan(s.orders_checked_at, 24, now))
export const listingsKnown = (s: EtsySync, rows: number, now: Date) => rows > 0 || (!!s.listings_checked_at && !olderThan(s.listings_checked_at, 6, now))

/** What the person should know about the data on screen, worst first. The database hides rows past Etsy's age limits (0018). */
export function syncNotes(s: EtsySync, now: Date): string[] {
  const notes: string[] = []
  if (s.last_error) notes.push(`The last sync had a problem. ${s.last_error}`)
  if (!s.orders_checked_at) notes.push('The first copy of your orders is still running, so orders and revenue are incomplete.')
  else if (olderThan(s.orders_checked_at, 24, now)) notes.push('Orders haven’t synced for over 24 hours. Etsy doesn’t allow showing older data, so some or all orders are hidden until the next sync.')
  if (!s.listings_checked_at) notes.push('The first copy of your listings is still running, so some may be missing.')
  else if (olderThan(s.listings_checked_at, 6, now)) notes.push('Listings haven’t fully synced for over 6 hours. Etsy doesn’t allow showing older listing details, so some or all listings are hidden until the next sync.')
  // It normally runs every 2 hours
  const checked = [s.orders_checked_at, s.listings_checked_at]
  if (!notes.length && checked.some((t) => t && olderThan(t, 3, now))) notes.push('The sync is running late, so the newest sales and changes may be missing.')
  return notes
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** Calendar-day arithmetic, so days stay whole when the clocks change. */
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export type OrderState = 'open' | 'shipped' | 'canceled' | 'unpaid'
export const orderState = (o: EtsyOrder): OrderState => (o.status === 'canceled' || o.status === 'fully refunded' ? 'canceled' : o.is_shipped ? 'shipped' : o.is_paid ? 'open' : 'unpaid')
export const orderAmount = (o: EtsyOrder) => o.subtotal + o.shipping_total
export const isLow = (l: EtsyListing) => l.state === 'active' && l.quantity <= LOW_STOCK
export const isLate = (o: EtsyOrder, now: Date) => orderState(o) === 'open' && !!o.ship_by && new Date(o.ship_by) < startOfDay(now)
export const units = (o: EtsyOrder) => o.items.reduce((n, i) => n + i.quantity, 0)

export function money(amount: number, currency: string, whole = false) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, ...(whole ? { maximumFractionDigits: 0 } : {}) }).format(amount / 100)
}

function total(orders: EtsyOrder[], from: Date, to: Date) {
  const list = orders.filter((o) => { const t = new Date(o.ordered_at), s = orderState(o); return s !== 'canceled' && s !== 'unpaid' && t >= from && t < to })
  return { orders: list.length, revenue: list.reduce((n, o) => n + orderAmount(o), 0), list }
}

export interface Bucket { from: Date; to: Date; revenue: number; orders: number }

/** Totals for the last N days including today, the N days before that, and bars per day (per week for 12 weeks, per month for a year). */
export function summarize(orders: EtsyOrder[], days: number, now: Date) {
  const unit = days === YEAR ? 'month' as const : days > 31 ? 'week' as const : 'day' as const
  const end = addDays(now, 1), start = unit === 'month' ? new Date(end.getFullYear() - 1, end.getMonth(), end.getDate()) : addDays(end, -days)
  // Only one year is kept, so a year has nothing to be compared with
  const current = total(orders, start, end), previous = unit === 'month' ? { revenue: 0 } : total(orders, addDays(start, -days), start)
  const buckets: Bucket[] = []
  for (let from = start, to: Date; from < end; from = to) {
    // Calendar months, so the first and the last are usually partial
    to = unit === 'month' ? new Date(Math.min(new Date(from.getFullYear(), from.getMonth() + 1, 1).getTime(), end.getTime())) : addDays(from, unit === 'week' ? 7 : 1)
    const t = total(current.list, from, to)
    buckets.push({ from, to, revenue: t.revenue, orders: t.orders })
  }
  const sold = new Map<number | string, { listing_id: number | null; title: string; n: number }>()
  for (const o of current.list) for (const i of o.items) {
    // A deleted listing has no number any more, so its title stands in
    const key = i.listing_id ?? i.title, s = sold.get(key) ?? { listing_id: i.listing_id, title: i.title, n: 0 }
    s.n += i.quantity; sold.set(key, s)
  }
  return {
    revenue: current.revenue, orders: current.orders,
    average: current.orders ? Math.round(current.revenue / current.orders) : 0,
    /** Percent change against the period before, or null when there is nothing to compare with. */
    change: previous.revenue ? Math.round(((current.revenue - previous.revenue) / previous.revenue) * 100) : null,
    unit, buckets, sold: [...sold.values()].sort((a, b) => b.n - a.n),
  }
}

/** Round number at or above the tallest bar, for the top of the chart. */
export function niceMax(v: number) {
  if (v <= 0) return 100
  const p = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 4, 5, 10].map((m) => m * p).find((x) => x >= v)!
}

/** What the edit form holds while typing. */
export interface ListingDraft { title: string; price: string; quantity: string }
export type ListingChanges = Partial<Pick<EtsyListing, 'title' | 'price' | 'quantity'>>
export const MAX_TITLE = 140
export const MAX_STOCK = 999
/** Same number as BIG_PRICE in functions/_etsy-listings.ts, which enforces it. */
const BIG_PRICE = 0.3

/** Sold-out and expired listings are left out: putting them back on sale may cost a listing fee, so that stays on Etsy. */
export const canEdit = (l: EtsyListing) => l.state === 'active' || l.state === 'draft' || l.state === 'inactive'
export const toDraft = (l: EtsyListing): ListingDraft => ({ title: l.title, price: (l.price / 100).toFixed(2), quantity: String(l.quantity) })

/** Moves a draft onto newer values from Etsy: only what the person really changed is kept, so nothing else gets overwritten. */
export function rebaseDraft(old: EtsyListing, d: ListingDraft, fresh: EtsyListing): ListingDraft {
  const { changes } = checkDraft(old, d), now = toDraft(fresh)
  return { title: changes.title === undefined ? now.title : d.title, price: changes.price === undefined ? now.price : d.price, quantity: changes.quantity === undefined ? now.quantity : d.quantity }
}

/** Checks a draft and works out only what really changed. Nothing may be saved while `errors` has entries. */
export function checkDraft(l: EtsyListing, d: ListingDraft) {
  const errors: Partial<Record<keyof ListingDraft, string>> = {}
  const changes: ListingChanges = {}
  const was = toDraft(l), title = d.title.trim(), price = d.price.trim(), quantity = d.quantity.trim()
  if (title !== was.title) {
    if (!title) errors.title = 'Enter a title.'
    else if (title.length > MAX_TITLE) errors.title = `Use ${MAX_TITLE} characters or fewer.`
    else changes.title = title
  }
  if (price !== was.price) {
    // Dots only: "1,50" could mean 1.50 or 150, so a comma is refused instead of guessed at
    const m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(price)
    const n = m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : 0
    if (!n) errors.price = 'Enter a price above zero, such as 24.00.'
    else if (n !== l.price) changes.price = n
  }
  if (quantity !== was.quantity) {
    const n = /^\d{1,4}$/.test(quantity) ? Number(quantity) : 0
    if (n < 1 || n > MAX_STOCK) errors.quantity = `Enter a whole number from 1 to ${MAX_STOCK}.`
    else if (n !== l.quantity) changes.quantity = n
  }
  /** A new price at least 30% away from the old one is often a slipped digit, so it needs an extra tick. */
  const bigPrice = changes.price !== undefined && Math.abs(changes.price - l.price) >= l.price * BIG_PRICE
  return { errors, changes, changed: Object.keys(changes).length > 0, bigPrice }
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
