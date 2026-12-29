import { AmazonError, createAds, createSales, readAds, readPrices, readSales } from './_amazon'
import { etsyDb, EtsyError } from './_etsy'
import type { Env } from './_lib'

/**
 * The daily Amazon sync for the Nestl dashboard: starts at 7:00 a.m. New York time, summer and winter.
 * The timer runs every minute from 11:00 to 17:59 UTC, which holds 7:00 a.m. to 1:00 p.m. in New York all year; the
 * clock check below does the rest. The minutes take turns: sales, ads, prices, sales… So each source runs on its own,
 * within the free plan's small allowance per run, and one that fails or crashes can't stop the other two.
 * Amazon makes reports in the background, so a source asks for one, saves its place, and looks again on its next turn.
 */
/** Must be one of the `crons` in wrangler.toml. */
export const AMAZON_CRON = '* 11-17 * * *'
export type Source = 'sales' | 'ads' | 'prices'
export const SOURCES: Source[] = ['sales', 'ads', 'prices']
const START = 7, END = 13 // New York hours in which it works and retries
const SALES_BACK = 9 // days: enough to compare the newest days with the week before
const SALES_AGAIN = 3 // Amazon corrects the last few days, so these are read again
const ADS_BACK = 30 // every day, because sales keep being credited to earlier clicks. Amazon allows 31 per report.
const STALE = 4 * 3600_000 // Amazon can take 3 hours for a report; after this, ask for a new one
const LEASE = 120_000

export interface Row { source: Source; run_day: string | null; state: string; job: Job; tries: number; next_try_at: string | null; lease_until: string | null }
interface Job { todo?: string[]; waiting?: { day: string; id: string; at: number }[]; late?: string[]; id?: string; from?: string; to?: string; at?: number; left?: string[]; rounds?: number }

export function newYork(at: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }
}
export const plusDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400_000).toISOString().slice(0, 10)
const nice = (day: string) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export async function amazonTimer(env: Env, at: number): Promise<void> {
  const { hour } = newYork(at)
  if (hour < START || hour >= END) return
  await stepAmazon(env, SOURCES[new Date(at).getUTCMinutes() % 3], at)
}

const table = (s: Source) => `amazon_sync?source=eq.${s}`
/** Does the next piece of one source. `now` starts the day's run again even if it is finished or waiting to retry. */
export async function stepAmazon(env: Env, source: Source, at = Date.now(), now = false): Promise<void> {
  const { day: today, hour } = newYork(at), iso = (t: number) => new Date(t).toISOString()
  const run_day = hour < START ? plusDays(today, -1) : today // so a sync started by hand at night doesn't stand in for the morning's
  let row: Row | undefined
  try { row = (await etsyDb<Row>(env, `${table(source)}&select=source,run_day,state,job,tries,next_try_at,lease_until`))[0] } catch (e) { if (e instanceof EtsyError && e.code === 'setup') return; throw e }
  if (!row) return
  const fresh = now || row.run_day !== run_day
  if (!fresh && (row.state === 'done' || Date.parse(row.next_try_at || '') > at)) return
  const lease = crypto.randomUUID()
  const won = await etsyDb(env, `${table(source)}&or=(lease_until.is.null,lease_until.lt.%22${iso(at)}%22)&select=source`, { method: 'PATCH', body: {
    lease, lease_until: iso(at + LEASE), last_try_at: iso(at), ...(fresh ? { run_day, state: 'working', job: {}, tries: 0, next_try_at: null, last_error: null, note: null } : {}),
  } })
  if (!won.length) return // another try is still going
  const mine = `${table(source)}&lease=eq.${lease}`
  const save = (body: Record<string, unknown>) => etsyDb(env, mine, { method: 'PATCH', prefer: 'return=minimal', body })
  const job: Job = fresh ? {} : row.job || {}, tries = fresh ? 0 : row.tries
  const ok = iso(at)
  try {
    const r = await RUN[source]({ env, job, today, at, keep: () => save({ job, last_success_at: ok }) })
    await save({
      state: r.done ? 'done' : 'working', job, tries: 0, next_try_at: r.wait ? iso(at + r.wait * 60_000) : null, last_error: null, note: r.note ?? null, verified_at: ok,
      ...(r.saved ? { last_success_at: ok } : {}), lease: null, lease_until: null,
    })
  } catch (e) {
    const known = e instanceof AmazonError
    if (!known) console.error(`Amazon ${source} sync:`, e instanceof Error ? e.name + ': ' + e.message : 'unknown')
    // 3, 6, 12, 24, 48 and then every 60 minutes
    await save({ state: 'failed', job, tries: tries + 1, next_try_at: iso(at + Math.min(60, 3 * 2 ** tries) * 60_000), last_error: known ? e.message : 'Couldn’t save the results. The database may be busy.', ...(known && ['connect', 'keys', 'role'].includes(e.code) ? { verified_at: null } : {}), lease: null, lease_until: null })
  }
}

interface Ctx { env: Env; job: Job; today: string; at: number; /** Saves the place right after results are in, in case the rest of the run fails */ keep: () => Promise<unknown> }
interface Result { done?: boolean; saved?: boolean; wait?: number; note?: string }
const store = (env: Env, kind: 'sales' | 'ads', days: string[], rows: unknown[], window: number | null) =>
  etsyDb(env, 'rpc/amazon_save', { method: 'POST', prefer: 'return=minimal', body: { p_kind: kind, p_days: days, p_rows: rows, p_source: 'sync', p_window: window } })

const RUN: Record<Source, (c: Ctx) => Promise<Result>> = {
  async sales({ env, job, today, at, keep }) {
    if (!job.todo) {
      const from = plusDays(today, -SALES_BACK)
      const have = new Set((await etsyDb<{ day: string }>(env, `amazon_days?kind=eq.sales&day=gte.${from}&select=day`)).map((d) => d.day))
      const days = Array.from({ length: SALES_BACK }, (_, i) => plusDays(today, -1 - i))
      job.todo = days.filter((d, i) => i < SALES_AGAIN || !have.has(d)); job.waiting = []; job.late = []
    }
    const waiting = (job.waiting ??= []), late = (job.late ??= [])
    let saved = false
    // One finished report per turn, so a big one has the whole allowance to itself
    for (const w of [...waiting]) {
      if (at - w.at > STALE) { waiting.splice(waiting.indexOf(w), 1); job.todo.push(w.day); continue }
      let r: Awaited<ReturnType<typeof readSales>>
      try { r = await readSales(env, w.id, w.day) } catch (e) {
        if (e instanceof AmazonError && (e.code === 'unavailable' || e.code === 'refused')) { waiting.splice(waiting.indexOf(w), 1); job.todo.push(w.day) } // ask for a new one next time
        throw e
      }
      if (r === 'waiting') continue
      if (r === 'none') late.push(w.day)
      else { await store(env, 'sales', [w.day], r, null); saved = true }
      waiting.splice(waiting.indexOf(w), 1); await keep()
      break
    }
    // Amazon allows 3 of these reports every 5 minutes; a turn comes every 3 minutes
    const next = job.todo[0]
    if (next && waiting.length < 3) { const id = await createSales(env, next); job.todo.shift(); waiting.push({ day: next, id, at }) }
    if (waiting.length || job.todo.length) return { saved }
    const newest = plusDays(today, -1)
    if (!late.includes(newest)) return { done: true, saved, note: late.length ? `Amazon has no sales report for ${late.sort().map(nice).join(', ')}.` : undefined }
    // The newest day isn't published yet: keep asking for it
    job.late = late.filter((d) => d !== newest); job.todo = [newest]
    return { saved, wait: 30, note: `Amazon hasn’t published ${nice(newest)} yet. Checking every 30 minutes until 1:00 p.m. New York time.` }
  },

  async ads({ env, job, today, at }) {
    if (job.id && at - (job.at || 0) > STALE) delete job.id
    if (!job.id) {
      job.from = plusDays(today, -ADS_BACK); job.to = plusDays(today, -1)
      job.id = await createAds(env, job.from, job.to); job.at = at
      return {}
    }
    let r: Awaited<ReturnType<typeof readAds>>
    try { r = await readAds(env, job.id, job.from!, job.to!) } catch (e) { if (e instanceof AmazonError && (e.code === 'unavailable' || e.code === 'refused')) delete job.id; throw e }
    if (r === 'waiting') return {}
    const days = Array.from({ length: ADS_BACK }, (_, i) => plusDays(job.from!, i))
    await store(env, 'ads', days, r, 7)
    return { done: true, saved: true }
  },

  async prices({ env, job, today }) {
    if (!job.left) {
      const [own, others] = await Promise.all([etsyDb<{ asin: string }>(env, 'amazon_products?select=asin'), etsyDb<{ asin: string }>(env, 'amazon_competitors?select=asin')])
      job.left = [...new Set([...own, ...others].map((x) => x.asin))]; job.rounds = 0
    }
    if (!job.left.length) throw new AmazonError('setup', 'Add your products and competitors first.')
    const rows = (await readPrices(env, job.left.slice(0, 20))).filter((r) => job.left!.includes(r.asin))
    if (!rows.length) throw new AmazonError('unavailable', 'Amazon returned no prices.')
    const checked_at = new Date().toISOString()
    await etsyDb(env, 'amazon_prices?on_conflict=day,asin', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: rows.map((r) => ({ day: today, ...r, coupon_type: null, coupon: null, source: 'sync', checked_at })) })
    const got = new Set(rows.map((r) => r.asin))
    job.left = job.left.filter((a) => !got.has(a)); job.rounds = (job.rounds || 0) + 1
    if (!job.left.length) return { done: true, saved: true }
    const note = `Amazon gave no price for ${job.left.join(', ')}.`
    return job.rounds >= 4 ? { done: true, saved: true, note } : { saved: true, wait: 15, note: note + ' Trying again.' }
  },
}
