import { addDays, niceMax } from '../etsy/data'

/** One row of `target_ads` (0027_target_ads.sql). Money is in hundredths. An empty campaign is the whole account's total for that day. */
export interface TargetRow { day: string; campaign: string; spend: number; sales: number; captured_at: string }
export interface Sums { spend: number; sales: number }
export interface Bucket extends Sums { from: string; to: string }
export type Days = '7' | '30' | '84'

const pad = (n: number) => String(n).padStart(2, '0')
/** Days are plain dates such as 2026-12-28, compared as text, so no time zone can move them. */
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toDate = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d) }
const plus = (day: string, n: number) => iso(addDays(toDate(day), n))
export const roas = (s: Sums) => (s.spend > 0 ? s.sales / s.spend : null)
export const roasText = (s: Sums) => { const r = roas(s); return r === null ? '–' : `${r.toFixed(2)}×` }
const add = (list: Sums[]): Sums => list.reduce<Sums>((n, r) => ({ spend: n.spend + r.spend, sales: n.sales + r.sales }), { spend: 0, sales: 0 })

/** Per day, the campaigns of the newest import only: a campaign that was renamed or left out since must not be counted beside the new ones. */
export function newestCampaigns(rows: TargetRow[]): Map<string, { at: number; list: TargetRow[] }> {
  const days = new Map<string, { at: number; list: TargetRow[] }>()
  for (const r of rows) {
    if (!r.campaign) continue
    const at = Date.parse(r.captured_at), d = days.get(r.day) // one import gives all its rows the same time
    if (!d || at > d.at) days.set(r.day, { at, list: [r] })
    else if (at === d.at) d.list.push(r)
  }
  return days
}

/** Each day once. A day can have both a total and campaigns: whichever was read last counts, because Target keeps adding sales to past days. */
export function dayTotals(rows: TargetRow[]): Map<string, Sums> {
  const campaigns = newestCampaigns(rows)
  const totals = new Map([...campaigns].map(([day, c]) => [day, add(c.list)]))
  for (const r of rows) if (!r.campaign && !((campaigns.get(r.day)?.at ?? -1) >= Date.parse(r.captured_at))) totals.set(r.day, add([r]))
  return totals
}

/** The last N full days (today isn't over yet), the N days before, and bars per day (per week for 12 weeks). */
export function summarizeTarget(rows: TargetRow[], n: number, now: Date) {
  const today = iso(now), start = plus(today, -n), before = plus(start, -n)
  const totals = dayTotals(rows)
  const within = (from: string, to: string) => [...totals].filter(([d]) => d >= from && d < to).map(([, s]) => s)
  const list = within(start, today), previous = within(before, start)
  const step = n > 31 ? 7 : 1, buckets: Bucket[] = []
  for (let i = 0; i < n; i += step) { const from = plus(start, i), to = plus(start, i + step); buckets.push({ from, to, ...add(within(from, to)) }) }
  const names = new Map<string, Sums>()
  for (const [day, c] of newestCampaigns(rows)) if (day >= start && day < today) for (const r of c.list) names.set(r.campaign, add([names.get(r.campaign) ?? { spend: 0, sales: 0 }, r]))
  // A comparison with days that were never copied would be wrong, so both periods must be complete
  const complete = list.length === n && previous.length === n
  return {
    total: add(list), previous: complete ? add(previous) : null, buckets, step,
    have: list.length, missing: n - list.length,
    campaigns: [...names].map(([campaign, s]) => ({ campaign, ...s })).sort((a, b) => b.spend - a.spend || b.sales - a.sales),
  }
}
export const change = (now: number, before: number | null | undefined) => (before ? Math.round(((now - before) / before) * 100) : null)
export const chartMax = (b: Bucket[]) => niceMax(Math.max(...b.map((x) => Math.max(x.spend, x.sales))))

/* ---------- Reading a report downloaded from Target ---------- */

/** Splits CSV text: quotes, commas or line breaks inside quotes, and tab or semicolon files. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '')
  const head = t.slice(0, 5000), sep = ['\t', ';', ','].map((s) => [head.split(s).length, s] as const).sort((a, b) => b[0] - a[0])[0][1]
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
    else if (c === '"' && !cell) quoted = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
}

/** Dollars as hundredths: "$1,234.50" and "1.2K" both work. Null when it isn't an amount. */
export function parseMoney(s: string): number | null {
  const m = /^(?:US)?\$?\s*(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*([KMB])?(?:\s*USD)?$/i.exec(s.trim())
  if (!m || (!m[1] && !m[2])) return null
  return Math.round(Number(`${(m[1] ?? '0').replace(/,/g, '')}${m[2] ?? ''}`) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[3]?.toLowerCase() ?? ''] ?? 1) * 100)
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** 2026-12-28 (a time after it is fine), 12/28/2026, 12/28/26, Dec 28, 2026 or 28 Dec 2026. US order, because Target's is. */
export function parseDay(s: string): string | null {
  const t = s.trim()
  let y = 0, m = 0, d = 0, x: RegExpExecArray | null
  if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(t))) [y, m, d] = [+x[1], +x[2], +x[3]]
  else if ((x = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?: .*)?$/.exec(t))) [y, m, d] = [+x[3] < 100 ? 2000 + +x[3] : +x[3], +x[1], +x[2]]
  else if ((x = /^(?:[a-z]{3,9},? )?([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i.exec(t))) [y, m, d] = [+x[3], MONTHS.indexOf(x[1].toLowerCase()) + 1, +x[2]]
  else if ((x = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})$/i.exec(t))) [y, m, d] = [+x[3], MONTHS.indexOf(x[2].toLowerCase()) + 1, +x[1]]
  const date = new Date(y, m - 1, d)
  return m && date.getMonth() === m - 1 && date.getDate() === d ? iso(date) : null
}

export interface Columns { day: number; spend: number; sales: number; campaign: number }
export interface Report { header: string[]; body: string[][]; guess: Columns }
const NAMES: Record<keyof Columns, RegExp[]> = {
  day: [/^(date|day)$/i, /\b(date|day)\b(?!.*(start|end))/i],
  spend: [/^(ad |total |media )?(spend|cost)$/i, /\bspend\b/i],
  sales: [/^(total )?attributed sales$/i, /^(total |ad )?(sales|revenue)$/i, /\b(attributed|total) (sales|revenue)\b/i, /\b(sales|revenue)\b/i],
  campaign: [/^campaign( name)?$/i, /campaign.*name/i],
}
/** Finds the heading row (reports often start with a few lines about themselves) and guesses the columns. -1 means not found. */
export function readReport(text: string): Report | null {
  const rows = parseCsv(text)
  const find = (r: string[], k: keyof Columns) => { for (const re of NAMES[k]) { const i = r.findIndex((c) => re.test(c.replace(/[_]+/g, ' ').replace(/\s*\(.*\)$/, '')) && !/roas|return|units|orders|share|\b(start|end)\b/i.test(c)); if (i >= 0) return i } return -1 }
  const score = (r: string[]) => (['day', 'spend', 'sales', 'campaign'] as const).filter((k) => find(r, k) >= 0).length
  let at = -1, best = 0
  rows.slice(0, 30).forEach((r, i) => { const s = r.length > 2 ? score(r) : 0; if (s > best) { best = s; at = i } })
  if (best < 2) return null
  const header = rows[at]
  return { header, body: rows.slice(at + 1), guess: { day: find(header, 'day'), spend: find(header, 'spend'), sales: find(header, 'sales'), campaign: find(header, 'campaign') } }
}

export type NewRow = Omit<TargetRow, 'captured_at'>
/** Adds the lines up per day and campaign. Lines without a date, such as "Total", are left out; other lines that can't be read are counted. */
export function reportRows(r: Report, c: Columns, today: string): { rows: NewRow[]; bad: number } {
  const out = new Map<string, NewRow>()
  let bad = 0
  for (const line of r.body) {
    const cell = (i: number) => line[i] ?? ''
    if (!cell(c.day) || /total/i.test(cell(c.day))) continue
    const day = parseDay(cell(c.day)), empty = (s: string) => (s === '' || s === '-' || s === '–' || s === '—' ? 0 : parseMoney(s))
    const spend = empty(cell(c.spend)), sales = empty(cell(c.sales))
    if (!day || day > today || day < '2015-01-01' || spend === null || sales === null) { bad++; continue }
    const campaign = c.campaign < 0 ? '' : (cell(c.campaign) || 'Unnamed campaign').slice(0, 200), key = `${day}|${campaign}`
    const row = out.get(key) ?? { day, campaign, spend: 0, sales: 0 }
    row.spend += spend; row.sales += sales; out.set(key, row)
  }
  return { rows: [...out.values()], bad }
}
