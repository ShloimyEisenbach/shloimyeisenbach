/**
 * What the shop pays for ads. Etsy's API has no ad views, clicks or sales, so this reads the shop's payment
 * account ("ledger") and keeps only the lines about ads. Everything else in the ledger is dropped here.
 * Etsy doesn't document the names of these lines. "prolist" (its old name for Etsy Ads) and "offsite_ads_fee",
 * each with a "_refund" twin, are what other developers see: https://github.com/etsy/open-api/discussions/738
 */
export const ADS_PAGE = 100
export const ADS_KEEP = 180 * 86400 // the database removes older charges too (0022)
const WINDOW = 15 * 86400 // developers report that Etsy refuses more than 31 days at once
const REREAD = 2 * 86400 // in case Etsy adds a line late

export interface LedgerEntry {
  entry_id: number; amount?: number; currency?: string; description?: string; ledger_type?: string; reference_id?: string | null
  created_timestamp?: number; create_date?: number
}

/** The row to keep, or null when the line isn't about ads. Etsy's amounts are what the shop receives, so a charge is below zero there. */
export function adRow(e: LedgerEntry) {
  const names = `${e.ledger_type ?? ''} ${e.description ?? ''}`.toLowerCase(), at = e.created_timestamp ?? e.create_date
  const kind = /offsite[_ ]?ads/.test(names) ? 'offsite_ads' : /prolist|etsy[_ ]ads/.test(names) ? 'etsy_ads' : null
  if (!kind || !e.amount || !at) return null
  // A refund's reference is not the order's number
  const reference_id = kind === 'offsite_ads' && e.amount < 0 && /^\d{1,15}$/.test(e.reference_id ?? '') ? Number(e.reference_id) : null
  return { entry_id: e.entry_id, kind, cost: -e.amount, currency: e.currency ?? '', reference_id, charged_at: new Date(at * 1000).toISOString() }
}

export const adsWindow = (since: number, now: number) => Math.min(since + WINDOW, now)

/** Where to continue after a page. Lines are never changed or removed, so counting them within one stretch of days is safe. */
export function nextAds(count: number, since: number, skip: number, now: number) {
  if (count >= ADS_PAGE) return { since, skip: skip + count, done: false }
  const end = adsWindow(since, now)
  return end < now ? { since: end, skip: 0, done: false } : { since: Math.max(since, now - REREAD), skip: 0, done: true }
}
