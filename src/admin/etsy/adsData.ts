import { addDays, orderAmount, orderState, summarize, type EtsyOrder } from './data'

/** One line of `etsy_ad_charges` (0022_etsy_ads.sql). `cost` is in hundredths, and below zero when Etsy gave money back. */
export interface AdCharge { entry_id: number; kind: 'etsy_ads' | 'offsite_ads'; cost: number; currency: string; reference_id: number | null; charged_at: string }
export interface AdBucket { from: Date; to: Date; etsy: number; offsite: number }

const sum = (list: AdCharge[], kind?: AdCharge['kind']) => list.reduce((n, c) => n + (!kind || c.kind === kind ? c.cost : 0), 0)

/** Costs of the last N days including today, the N days before that, and bars per day (per week for 12 weeks), like `summarize`. */
export function summarizeAds(charges: AdCharge[], orders: EtsyOrder[], days: number, now: Date) {
  const end = addDays(now, 1), start = addDays(end, -days)
  const within = (from: Date, to: Date) => charges.filter((c) => { const t = new Date(c.charged_at); return t >= from && t < to })
  const list = within(start, end), before = sum(within(addDays(start, -days), start)), total = sum(list)
  const step = days > 31 ? 7 : 1
  const buckets: AdBucket[] = []
  for (let i = 0; i < days; i += step) {
    const from = addDays(start, i), to = addDays(start, i + step), part = within(from, to)
    buckets.push({ from, to, etsy: sum(part, 'etsy_ads'), offsite: sum(part, 'offsite_ads') })
  }
  // An Offsite Ads fee normally names its order. Fees that match no order we know are only counted in the total.
  const byId = new Map(orders.map((o) => [o.receipt_id, o])), fees = new Map<number, number>()
  for (const c of list) if (c.kind === 'offsite_ads' && c.reference_id !== null && byId.has(c.reference_id)) fees.set(c.reference_id, (fees.get(c.reference_id) ?? 0) + c.cost)
  const offsiteOrders = [...fees].map(([id, fee]) => ({ order: byId.get(id)!, fee })).sort((a, b) => b.order.ordered_at.localeCompare(a.order.ordered_at))
  const revenue = summarize(orders, days, now).revenue
  return {
    total, etsy: sum(list, 'etsy_ads'), offsite: sum(list, 'offsite_ads'), buckets, offsiteOrders,
    offsiteSales: offsiteOrders.reduce((n, o) => n + (orderState(o.order) === 'canceled' ? 0 : orderAmount(o.order)), 0),
    change: before > 0 ? Math.round(((total - before) / before) * 100) : null,
    /** Ad costs as a percentage of all revenue, or null without revenue. */
    share: revenue > 0 ? Math.round((total / revenue) * 1000) / 10 : null,
  }
}
