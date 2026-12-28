/**
 * Shapes and sums behind the Etsy section. Field names match the planned `etsy_orders` and
 * `etsy_listings` tables: money is a whole number of hundredths (1234 = 12.34) plus a currency code, times are ISO strings.
 * Only the columns the screens use are listed. No buyer name, email or address is kept because no screen shows one.
 */
export interface EtsyOrderItem { listing_id: number; title: string; quantity: number }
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
  /** Page on etsy.com. Empty for sample listings. */
  url: string | null
}

/** Guess: a listing is "low" at this many left or fewer. */
export const LOW_STOCK = 3
export type Period = '7' | '30' | '84'

const DAY = 86_400_000
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** Calendar-day arithmetic, so days stay whole when the clocks change. */
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export type OrderState = 'open' | 'shipped' | 'canceled' | 'unpaid'
export const orderState = (o: EtsyOrder): OrderState => (o.status === 'canceled' ? 'canceled' : o.is_shipped ? 'shipped' : o.is_paid ? 'open' : 'unpaid')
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

/** Totals for the last N days including today, the N days before that, and bars per day (per week for 12 weeks). */
export function summarize(orders: EtsyOrder[], days: number, now: Date) {
  const end = addDays(now, 1), start = addDays(end, -days)
  const current = total(orders, start, end), previous = total(orders, addDays(start, -days), start)
  const step = days > 31 ? 7 : 1
  const buckets: Bucket[] = []
  for (let i = 0; i < days; i += step) {
    const from = addDays(start, i), to = addDays(start, i + step), t = total(current.list, from, to)
    buckets.push({ from, to, revenue: t.revenue, orders: t.orders })
  }
  const sold = new Map<number, { listing_id: number; title: string; n: number }>()
  for (const o of current.list) for (const i of o.items) {
    const s = sold.get(i.listing_id) ?? { listing_id: i.listing_id, title: i.title, n: 0 }
    s.n += i.quantity; sold.set(i.listing_id, s)
  }
  return {
    revenue: current.revenue, orders: current.orders,
    average: current.orders ? Math.round(current.revenue / current.orders) : 0,
    /** Percent change against the period before, or null when there is nothing to compare with. */
    change: previous.revenue ? Math.round(((current.revenue - previous.revenue) / previous.revenue) * 100) : null,
    buckets, sold: [...sold.values()].sort((a, b) => b.n - a.n),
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

/** Sold-out and expired listings are left out: putting them back on sale may cost a listing fee, so that stays on Etsy. */
export const canEdit = (l: EtsyListing) => l.state === 'active' || l.state === 'draft' || l.state === 'inactive'
export const toDraft = (l: EtsyListing): ListingDraft => ({ title: l.title, price: (l.price / 100).toFixed(2), quantity: String(l.quantity) })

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
  const bigPrice = changes.price !== undefined && Math.abs(changes.price - l.price) >= l.price * 0.3
  return { errors, changes, changed: Object.keys(changes).length > 0, bigPrice }
}

const PRODUCTS: [title: string, price: number, stock: number, state: EtsyListing['state'], weight: number][] = [
  ['Sample ceramic mug', 2400, 14, 'active', 6], ['Sample canvas tote', 1900, 2, 'active', 5],
  ['Sample wall print, A3', 3200, 25, 'active', 5], ['Sample greeting cards, set of 6', 1500, 3, 'active', 4],
  ['Sample wooden sign', 5800, 6, 'active', 2], ['Sample linen table runner', 6400, 1, 'active', 2],
  ['Sample enamel pin', 900, 40, 'active', 3], ['Sample leather bookmark', 1200, 0, 'sold_out', 2],
  ['Sample scented candle', 2100, 9, 'active', 3], ['Sample hardcover notebook', 1800, 0, 'draft', 0],
]

/** Invented shop used until the Etsy connection exists. The same numbers every time, dated back from `now`. */
export function sampleShop(now: Date): { orders: EtsyOrder[]; listings: EtsyListing[] } {
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const listings = PRODUCTS.map(([title, price, quantity, state, w], i): EtsyListing => ({
    listing_id: 1001 + i, title, state, quantity, price, currency: 'USD',
    views: w * 90 + i * 13, favorites: w * 8 + i, url: null,
  }))
  const pool = PRODUCTS.flatMap((p, i) => Array<number>(p[4]).fill(i))
  const countries = ['US', 'US', 'US', 'US', 'CA', 'GB', 'IL', 'AU']
  const orders: EtsyOrder[] = []
  // 24 weeks: the longest period on screen plus the one before it
  for (let d = 0; d < 168; d++) {
    const n = Math.floor(rnd() * (d < 84 ? 3.6 : 3.1))
    for (let k = 0; k < n; k++) {
      const at = new Date(now.getTime() - (d + rnd()) * DAY)
      const first = pool[Math.floor(rnd() * pool.length)], second = pool[Math.floor(rnd() * pool.length)]
      const picks = rnd() < 0.25 && second !== first ? [first, second] : [first]
      const items = picks.map((i) => ({ listing_id: 1001 + i, title: PRODUCTS[i][0], quantity: rnd() < 0.15 ? 2 : 1 }))
      const canceled = rnd() < 0.04
      const is_shipped = !canceled && !(d < 3 || (d < 5 && rnd() < 0.5))
      orders.push({
        receipt_id: 0, ordered_at: at.toISOString(), status: canceled ? 'canceled' : is_shipped ? 'completed' : 'paid', is_paid: true, is_shipped, ship_by: addDays(at, 3).toISOString(),
        ship_country: countries[Math.floor(rnd() * countries.length)],
        subtotal: items.reduce((s, x) => s + x.quantity * PRODUCTS[x.listing_id - 1001][1], 0),
        shipping_total: 495, currency: 'USD', items,
      })
    }
  }
  orders.sort((a, b) => b.ordered_at.localeCompare(a.ordered_at))
  orders.forEach((o, i) => { o.receipt_id = 5000 + orders.length - i })
  return { orders, listings }
}
