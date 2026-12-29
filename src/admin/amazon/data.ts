import { parseCsv, parseDay, parseMoney } from '../target/data'

/**
 * Rows of the tables in 0028_amazon.sql, the rules for "Today's tasks", and reading uploaded reports.
 * Money is in hundredths of a dollar. null always means "Amazon didn't give this", and is shown as unavailable, never as 0.
 */
export interface Product { asin: string; slot: number; name: string; target_acos: number | null }
export interface Competitor { id: string; product: string; slot: number; asin: string; name: string }
export interface SalesRow { day: string; asin: string; sales: number | null; units: number | null; sessions: number | null; usp: number | null }
export interface AdsRow { day: string; asin: string; spend: number | null; sales: number | null }
export interface DayInfo { kind: 'sales' | 'ads'; day: string; source: 'sync' | 'upload'; window_days: number | null; hash: string | null; saved_at: string }
export interface Price { day: string; asin: string; price: number | null; shipping: number | null; coupon_type: 'percent' | 'amount' | null; coupon: number | null; source: 'sync' | 'upload' | 'typed'; checked_at: string }
export type Source = 'sales' | 'ads' | 'prices'
export interface Sync { source: Source; state: 'idle' | 'working' | 'failed' | 'done'; next_try_at: string | null; last_try_at: string | null; last_success_at: string | null; verified_at: string | null; last_error: string | null; note: string | null }
export interface Book { products: Product[]; competitors: Competitor[]; sales: SalesRow[]; ads: AdsRow[]; days: DayInfo[]; prices: Price[]; sync: Sync[]; done: string[] }

export const RULES = { flat: 10, drop: 20, minSessions: 30, minUnits: 3, priceDays: 7, adDays: 7 }
export const MAX_PRODUCTS = 5, MAX_COMPETITORS = 3
export const ASIN = /^[A-Z0-9]{10}$/

export const newYorkDay = (at = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
export const plusDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10)
export const between = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400_000)
export const dayName = (day: string, weekday = false) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(weekday ? { weekday: 'short' } : {}), ...(day.slice(0, 4) !== newYorkDay().slice(0, 4) ? { year: 'numeric' } : {}) })
export const rangeName = (a: string, b: string) => (a === b ? dayName(a) : `${dayName(a)} to ${dayName(b)}`)
export const usd = (n: number) => (n / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export const pct = (n: number) => `${+n.toFixed(1)}%`
export const change = (now: number | null | undefined, was: number | null | undefined) => (now == null || !was ? null : ((now - was) / was) * 100)
export const link = (asin: string) => `https://www.amazon.com/dp/${asin}`
export const linkAsin = (s: string) => /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i.exec(s)?.[1].toUpperCase() ?? null

const newest = (b: Book, kind: DayInfo['kind']) => b.days.reduce((m, d) => (d.kind === kind && d.day > m ? d.day : m), '')
export const daysOf = (b: Book, kind: DayInfo['kind']) => b.days.filter((d) => d.kind === kind).map((d) => d.day).sort().reverse()
export const salesOn = (b: Book, asin: string, day: string) => b.sales.find((r) => r.asin === asin && r.day === day) ?? null

/** Ads for the last n days up to the newest day that is in. Days that are missing are counted, not guessed. */
export function adsPeriod(b: Book, n: number) {
  const to = newest(b, 'ads'); if (!to) return null
  const from = plusDays(to, 1 - n), days = b.days.filter((d) => d.kind === 'ads' && d.day >= from && d.day <= to)
  const windows = [...new Set(days.map((d) => d.window_days))]
  return { from, to, have: days.length, days: n, window: windows.length === 1 ? windows[0] : null }
}
export function adsOf(b: Book, p: Product, period: { from: string; to: string }) {
  const rows = b.ads.filter((r) => r.asin === p.asin && r.day >= period.from && r.day <= period.to)
  if (!rows.length) return null
  const sum = (k: 'spend' | 'sales') => rows.reduce<number | null>((n, r) => (n === null || r[k] === null ? null : n + r[k]!), 0)
  const spend = sum('spend'), sales = sum('sales'), acos = spend !== null && sales ? (spend / sales) * 100 : null
  return { spend, sales, acos, roas: spend && sales !== null ? sales / spend : null, noSales: !!spend && sales === 0, over: acos !== null && p.target_acos !== null && acos > p.target_acos }
}

export const pricesOf = (b: Book, asin: string) => b.prices.filter((p) => p.asin === asin).sort((x, y) => x.day.localeCompare(y.day))
export const afterCoupon = (p: Price) => (p.price === null ? null : Math.max(0, Math.round(p.coupon_type === 'percent' ? p.price * (1 - p.coupon! / 100) : p.coupon_type === 'amount' ? p.price - p.coupon! * 100 : p.price)))
/**
 * Two days compared like for like. Shipping counts only when both days have it, and a coupon only when both days
 * were entered by hand, because Amazon's automatic prices never include coupons.
 */
export function compare(a: Price, b: Price) {
  if (a.price === null || b.price === null) return null
  const shipping = a.shipping !== null && b.shipping !== null, coupon = a.source !== 'sync' && b.source !== 'sync'
  const total = (p: Price) => (coupon ? afterCoupon(p)! : p.price!) + (shipping ? p.shipping! : 0)
  const extras = [shipping && (a.shipping || b.shipping) ? 'with shipping' : '', coupon && (a.coupon || b.coupon) ? 'after coupon' : ''].filter(Boolean).join(', ')
  return { from: total(a), to: total(b), extras }
}
/** The last time a price moved, among the days that have one. */
export function lastMove(prices: Price[]) {
  const known = prices.filter((p) => p.price !== null)
  for (let i = known.length - 1; i > 0; i--) { const c = compare(known[i - 1], known[i]); if (c && c.from !== c.to) return { ...c, since: known[i - 1].day, day: known[i].day } }
  return null
}
export const competitorName = (c: Competitor, p: Product) => c.name || `${p.name} competitor ${c.asin}`
type Move = NonNullable<ReturnType<typeof lastMove>>
const moveText = (name: string, m: Move) => `${name} ${m.to < m.from ? 'dropped' : 'went up'} from ${usd(m.from)} to ${usd(m.to)}${m.extras ? ` (${m.extras})` : ''}`

export interface Task { id: string; asin: string; name: string; kind: 'Sales' | 'Ads' | 'Competitor'; text: string; facts?: string; action: string; when: string; score: number; done: boolean }
/** Turns the newest results into things to do, the biggest dollar difference per day first. */
export function tasks(b: Book, today = newYorkDay()): Task[] {
  const out: Task[] = [], done = new Set(b.done)
  const day = newest(b, 'sales'), before = day && plusDays(day, -7), haveBefore = b.days.some((d) => d.kind === 'sales' && d.day === before)
  const period = adsPeriod(b, RULES.adDays)
  for (const p of b.products) {
    const add = (t: Omit<Task, 'asin' | 'name' | 'done'>) => out.push({ ...t, asin: p.asin, name: p.name, done: done.has(t.id) })
    const moves = b.competitors.filter((c) => c.product === p.asin).flatMap((c) => { const m = lastMove(pricesOf(b, c.asin)); return m && between(m.day, today) <= RULES.priceDays ? [{ c, m }] : [] })
    const drop = moves.filter((x) => x.m.to < x.m.from).sort((x, y) => x.m.to - y.m.to)[0]
    const n = day ? salesOn(b, p.asin, day) : null, w = before ? salesOn(b, p.asin, before) : null

    if (haveBefore && w && !n) {
      add({ id: `gone|${p.asin}|${day}`, kind: 'Sales', score: w.sales ?? 0, when: dayName(day, true), text: `not in Amazon’s report for ${dayName(day)}. The same day last week had ${w.sessions === null ? 'an unknown number of' : w.sessions.toLocaleString('en-US')} sessions${w.sales === null ? '' : ` and ${usd(w.sales)} in sales`}.`, action: 'Check that the listing is active and in stock.' })
    } else if (n && w) {
      const count = (x: number | null) => (x === null ? 'unavailable' : x.toLocaleString('en-US'))
      const ds = change(n.sessions, w.sessions), du = change(n.usp, w.usp), dr = change(n.sales, w.sales)
      const busy = (w.sessions ?? 0) >= RULES.minSessions
      const uspFell = busy && (n.sessions ?? 0) >= RULES.minSessions && du !== null && du <= -RULES.drop && ds !== null
      const sessionsFell = busy && ds !== null && ds <= -RULES.drop
      const lost = n.sales !== null && w.sales !== null ? w.sales - n.sales : 0
      const base = { kind: 'Sales' as const, score: Math.max(0, lost), id: `sales|${p.asin}|${day}|${[n.sales, n.sessions, n.usp, w.sales, w.sessions, w.usp].join()}`, when: `${dayName(day, true)} compared with ${dayName(before, true)}`, facts: lost > 0 ? `Sales were ${usd(lost)} lower than the same day last week (${usd(w.sales!)} to ${usd(n.sales!)}).` : undefined }
      const moved = `from ${count(w.sessions)} to ${count(n.sessions)}`
      if (uspFell) {
        const traffic = sessionsFell ? `sessions fell ${moved}, and` : ds! <= -RULES.flat ? `sessions slipped ${moved}, and` : ds! >= RULES.flat ? `sessions rose ${moved}, but` : `sessions stayed flat (${count(w.sessions)} to ${count(n.sessions)}), but`
        const first = ds! >= RULES.flat ? 'Check which ads or keywords brought the extra traffic, then the listing and competing offers.' : sessionsFell ? 'Check stock and the Featured Offer first, then the listing and competing offers.' : 'Check the listing and competing offers.'
        add({ ...base, text: `${traffic} unit session percentage fell from ${pct(w.usp!)} to ${pct(n.usp!)}.`, action: first + (drop ? ` ${moveText(competitorName(drop.c, p), drop.m)} on ${dayName(drop.m.day)}, so start there.` : '') })
      } else if (sessionsFell) {
        add({ ...base, text: `sessions fell ${moved}${n.usp !== null && w.usp !== null ? `, while unit session percentage went from ${pct(w.usp)} to ${pct(n.usp)}` : ''}.`, action: 'Check that ads are running and within budget, that it is in stock, and where it ranks for its main keywords.' })
      } else if (dr !== null && dr <= -RULES.drop && (w.units ?? 0) >= RULES.minUnits) {
        add({ ...base, facts: undefined, text: `sales fell from ${usd(w.sales!)} to ${usd(n.sales!)}, and units went from ${count(w.units)} to ${count(n.units)}.`, action: 'Check price, coupons and stock for changes since last week.' })
      }
    }

    const a = period && adsOf(b, p, period)
    if (a) {
      const id = `|${p.asin}|${period.to}|${a.spend}|${a.sales}`, window = period.window
      const base = { kind: 'Ads' as const, when: `${rangeName(period.from, period.to)}${window ? `, ${window}-day attribution` : ''}` }
      const late = window && between(period.to, today) < window ? ` Late sales can still be credited until ${dayName(plusDays(period.to, window))}.` : ''
      if (a.noSales) add({ ...base, id: 'nosales' + id, score: a.spend! / period.days, text: `spend with no attributed sales: ${usd(a.spend!)}.`, action: 'Check the search terms, and lower bids or pause the targets that spend without selling.' + late })
      else if (a.over) {
        const over = a.spend! - (a.sales! * p.target_acos!) / 100
        add({ ...base, id: 'acos' + id, score: over / period.days, text: `ACoS is ${pct(a.acos!)}, above the ${pct(p.target_acos!)} target.`, facts: `${usd(a.spend!)} spent for ${usd(a.sales!)} in attributed sales, ${usd(over)} more than the target allows.`, action: 'Lower bids on the targets with the highest ACoS first.' + late })
      }
    }

    // The newest price of our own offer, or else what customers paid on average
    const own = pricesOf(b, p.asin).filter((x) => x.price !== null).at(-1), mine = own && between(own.day, today) <= RULES.priceDays ? { cents: own.price!, text: `Your listing’s Featured Offer was ${usd(own.price!)} on ${dayName(own.day)}.` } : n?.units && n.sales !== null ? { cents: n.sales / n.units, text: `Your average sale price on ${dayName(day)} was ${usd(n.sales / n.units)}.` } : null
    for (const { c, m } of moves) {
      const cheaper = m.to < m.from, above = mine !== null && m.to >= mine.cents
      add({ id: `price|${p.asin}|${c.id}|${m.day}|${m.to}`, kind: 'Competitor', score: cheaper && !above ? ((m.from - m.to) / m.from) * (n?.sales ?? 0) : 0, text: moveText(competitorName(c, p), m) + '.', facts: mine?.text, when: `${dayName(m.since)} to ${dayName(m.day)}`, action: !cheaper ? 'Check whether you still need your current coupon or price.' : above ? 'It is not below your own price. Keep watching it.' : 'Compare the two offers and decide whether to answer with a coupon or price change.' })
    }
  }
  return out.sort((x, y) => y.score - x.score)
}

/* ---------- Uploads ---------- */

const heading = (h: string) => h.toLowerCase().replace(/\s+/g, ' ').replace(/\s*\((\$|#|usd)\)$/, '').trim()
/** Amazon writes some numbers as ="B0…", so that Excel leaves them alone. */
const bare = (s = '') => s.replace(/^="?(.*?)"?$/, '$1').trim()
function table(text: string, first: string[]) {
  const rows = parseCsv(text), at = rows.slice(0, 15).findIndex((r) => r.some((c) => first.includes(heading(c))))
  if (at < 0) return null
  const heads = rows[at].map(heading)
  return { heads, rows: rows.slice(at + 1).map((r) => r.map(bare)), col: (...names: string[]) => names.map((n) => heads.indexOf(n)).find((i) => i >= 0) ?? -1 }
}
const CHILD = ['(child) asin', 'child asin'], ADVERTISED = ['advertised asin', 'advertised product id']
const stop = (m: string): never => { throw new Error(m) }
/** Reads cells and counts the ones that hold something unreadable. An empty cell stays empty. */
function reader() {
  const r = { bad: 0, get: (s: string | undefined, f: (s: string) => number | null) => { if (!s || /^(-+|–|—|n\/?a)$/i.test(s)) return null; const v = f(s); if (v === null) r.bad++; return v } }
  return r
}
const whole = (s: string) => (/^(\d{1,3}(,\d{3})+|\d+)(\.0+)?$/.test(s) ? Number(s.replace(/,/g, '')) : null)
const decimal = (s: string) => (/^\d+(\.\d+)?\s*%?$/.test(s) ? parseFloat(s) : null)
const goodDay = (d: string | null, today: string) => !!d && d <= today && d >= '2020-01-01'
/** Recognizes the same upload, however its lines are ordered. */
export function fingerprint(rows: object[]): string {
  const s = rows.map((r) => JSON.stringify(r)).sort().join('\n')
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  return ((a ^ (a >>> 15)) >>> 0).toString(36) + ((b ^ (b >>> 13)) >>> 0).toString(36) + s.length.toString(36)
}

/** “Detail Page Sales and Traffic by Child Item”. The file has no date of its own, unless Amazon added a Date column. */
export function readSalesFile(text: string, today: string) {
  const t = table(text, CHILD) ?? stop(table(text, ADVERTISED) ? 'This is an ads report. Choose “Ads” above, then this file again.' : 'This file has no “(Child) ASIN” column. Download “Detail Page Sales and Traffic by Child Item” from Business Reports.')
  const c = { asin: t.col(...CHILD), day: t.col('date'), title: t.col('title'), sales: t.col('ordered product sales'), units: t.col('units ordered'), sessions: t.col('sessions - total', 'sessions'), usp: t.col('unit session percentage') }
  const lost = ([['sales', 'Ordered Product Sales'], ['units', 'Units Ordered'], ['sessions', 'Sessions - Total'], ['usp', 'Unit Session Percentage']] as const).filter(([k]) => c[k] < 0).map((x) => x[1])
  if (lost.length) stop(`This file is missing ${lost.join(', ')}. Turn those columns on in Seller Central and download it again.`)
  const seen = new Set<string>(), n = reader(), rows: SalesRow[] = [], titles: Record<string, string> = {}
  for (const r of t.rows) {
    const asin = (r[c.asin] ?? '').toUpperCase(); if (!ASIN.test(asin)) continue
    const d = c.day < 0 ? '' : parseDay(r[c.day] ?? '')
    if (d === null || (d && !goodDay(d, today))) stop(`This file has a date that can’t be right: “${r[c.day]}”.`)
    if (seen.has(d + asin)) stop(`${asin} is in this file more than once for one day. It may be the “by SKU” report; download “by Child Item”.`)
    seen.add(d + asin)
    const sessions = n.get(r[c.sessions], whole), units = n.get(r[c.units], whole)
    let usp = n.get(r[c.usp], decimal)
    // Excel can save 14% as 0.14
    if (usp !== null && !r[c.usp].includes('%') && sessions && units !== null) { const real = (units / sessions) * 100; if (Math.abs(usp * 100 - real) < Math.abs(usp - real)) usp *= 100 }
    rows.push({ day: d!, asin, sales: n.get(r[c.sales], parseMoney), units, sessions, usp: usp === null ? null : Math.round(usp * 100) / 100 })
    if (c.title >= 0 && r[c.title]) titles[asin] = r[c.title]
  }
  if (!rows.length) stop('This file has no products in it.')
  return { rows, titles, dated: c.day >= 0, bad: n.bad }
}

/** The Sponsored Products “Advertised product” report, in the older or the newer column names. It needs a line per day. */
export function readAdsFile(text: string, today: string) {
  const t = table(text, ADVERTISED) ?? stop(table(text, CHILD) ? 'This is a sales report. Choose “Sales” above, then this file again.' : 'This file has no “Advertised ASIN” column. Create an “Advertised product” report for Sponsored Products in Amazon Ads.')
  const old = t.heads.findIndex((h) => /^\d+ day total sales$/.test(h))
  const c = { asin: t.col(...ADVERTISED), spend: t.col('spend', 'total cost'), sales: old >= 0 ? old : t.col('sales'), day: t.col('date'), start: t.col('start date'), end: t.col('end date'), type: t.col('ad product'), cur: t.col('currency', 'budget currency') }
  if (c.spend < 0 || c.sales < 0) stop(`This file is missing ${[c.spend < 0 && 'Spend (or Total cost)', c.sales < 0 && '7 Day Total Sales (or Sales)'].filter(Boolean).join(' and ')}.`)
  const DAILY = 'This report adds up several days. Create it again in Amazon Ads with the time unit set to Daily.'
  if (c.day < 0 && c.start < 0) stop(DAILY)
  const out = new Map<string, AdsRow>(), n = reader(); let skipped = 0
  const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)
  for (const r of t.rows) {
    const asin = (r[c.asin] ?? '').toUpperCase(); if (!ASIN.test(asin)) continue
    if (c.type >= 0 && r[c.type] && !/sponsored.?products/i.test(r[c.type])) { skipped++; continue }
    if (c.cur >= 0 && r[c.cur] && !/usd/i.test(r[c.cur])) stop('This report isn’t in US dollars.')
    const day = parseDay(r[c.day >= 0 ? c.day : c.start] ?? '')
    if (c.day < 0 && c.end >= 0 && parseDay(r[c.end] ?? '') !== day) stop(DAILY)
    if (!goodDay(day, today)) stop('This file has a date that can’t be right.')
    const k = day! + asin, spend = n.get(r[c.spend], parseMoney), sales = n.get(r[c.sales], parseMoney), x = out.get(k)
    out.set(k, x ? { ...x, spend: add(x.spend, spend), sales: add(x.sales, sales) } : { day: day!, asin, spend, sales })
  }
  if (!out.size) stop('This file has no Sponsored Products lines with an advertised ASIN.')
  return { rows: [...out.values()], window: old >= 0 ? parseInt(t.heads[old]) : 7, bad: n.bad, skipped }
}

/** A simple list of competitor prices: ASIN and Price, and if you like Shipping, Coupon (10% or $5) and Date. */
export function readPriceFile(text: string, known: Set<string>, today: string) {
  const t = table(text, ['asin']) ?? stop('This file needs a column called ASIN and one called Price.')
  const c = { asin: t.col('asin'), price: t.col('price'), shipping: t.col('shipping'), coupon: t.col('coupon'), day: t.col('date') }
  if (c.price < 0) stop('This file needs a column called Price.')
  const rows = new Map<string, Omit<Price, 'source' | 'checked_at'>>(), unknown = new Set<string>(); let bad = 0
  for (const r of t.rows) {
    const asin = linkAsin(r[c.asin] ?? '') ?? (r[c.asin] ?? '').toUpperCase()
    if (!asin) continue
    if (!known.has(asin)) { unknown.add(asin); continue }
    const day = c.day >= 0 && r[c.day] ? parseDay(r[c.day]) : today, price = parseMoney(r[c.price] ?? ''), coupon = parseCoupon(r[c.coupon] ?? '', price), shipping = c.shipping >= 0 && r[c.shipping] ? (/^free$/i.test(r[c.shipping]) ? 0 : parseMoney(r[c.shipping])) : null
    if (!goodDay(day, today) || !price || coupon === undefined || (shipping === null && c.shipping >= 0 && r[c.shipping])) { bad++; continue }
    rows.set(day! + asin, { day: day!, asin, price, shipping, ...coupon })
  }
  return { rows: [...rows.values()], unknown: [...unknown], bad }
}
/** undefined when it can't be read, or takes off the whole price. */
export function parseCoupon(s: string, price: number | null): Pick<Price, 'coupon' | 'coupon_type'> | undefined {
  const t = s.trim(); if (!t || /^(0|no|none|-)$/i.test(t)) return { coupon: null, coupon_type: null }
  const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(t)
  if (m) return +m[1] > 0 && +m[1] < 100 ? { coupon: +m[1], coupon_type: 'percent' } : undefined
  const c = parseMoney(t); return c && price && c < price ? { coupon: c / 100, coupon_type: 'amount' } : undefined
}

/** What an upload would do to each day: new, the same again (left alone), or different (replaced). */
export function planDays(rows: { day: string }[], kind: DayInfo['kind'], saved: DayInfo[]) {
  const by = new Map<string, object[]>()
  for (const r of rows) by.set(r.day, [...(by.get(r.day) ?? []), { ...r, day: '' }])
  const plan = { add: [] as string[], same: [] as string[], replace: [] as string[], hashes: {} as Record<string, string>, twin: null as string | null }
  for (const [day, list] of [...by].sort()) {
    const h = fingerprint(list), old = saved.find((d) => d.kind === kind && d.day === day)
    plan.hashes[day] = h
    plan[!old ? 'add' : old.hash === h ? 'same' : 'replace'].push(day)
    if (!plan.twin) plan.twin = saved.find((d) => d.kind === kind && d.day !== day && d.hash === h)?.day ?? null
  }
  return plan
}
