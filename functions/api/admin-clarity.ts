import { anonKey, json, supaUrl, type Env } from '../_lib'

/**
 * Microsoft Clarity summary for the admin Visitors page, from Clarity's free Data Export API.
 * Clarity allows only 10 requests a day per project, and each refresh here uses 2 (site totals and
 * a per-page breakdown). A copy is kept for 6 hours, and the last good copy is served if Clarity
 * refuses or is down. Admins only: the caller's own sign-in token is checked by the database.
 * The Clarity token is the Worker secret CLARITY_API_TOKEN and never leaves the server.
 */
const API = 'https://www.clarity.ms/export-data/api/v1/project-live-insights'
const FRESH = 6 * 3600
const KEY = 'https://cache.internal/clarity-v1'
const STALE_KEY = 'https://cache.internal/clarity-v1-stale'

type Row = Record<string, unknown>
type Block = { metricName?: string; information?: Row[] }

export const SIGNALS = ['RageClickCount', 'DeadClickCount', 'QuickbackClick', 'ExcessiveScroll', 'ScriptErrorCount', 'ErrorClickCount'] as const
export type Signal = (typeof SIGNALS)[number]

export interface ClaritySummary {
  days: number
  sessions: number
  bots: number
  users: number
  pages_per_session: number
  scroll_depth: number
  active_time: number
  total_time: number
  signals: { metric: Signal; count: number; sessions_pct: number }[]
  pages: { url: string; sessions: number; rage: number; dead: number; quickback: number; scroll: number }[]
}

const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : 0 }
const blocks = (raw: unknown) => {
  const m = new Map<string, Row[]>()
  if (Array.isArray(raw)) for (const b of raw as Block[]) if (b && typeof b.metricName === 'string' && Array.isArray(b.information)) m.set(b.metricName, b.information)
  return m
}
const pathOf = (u: string) => { try { const x = new URL(u); return x.pathname || '/' } catch { return u || '/' } }

/** Turns Clarity's two responses (no dimension, and by URL) into the numbers the admin card shows. */
export function summarize(totalsRaw: unknown, pagesRaw: unknown, days = 3): ClaritySummary {
  const t = blocks(totalsRaw)
  const first = (name: string) => t.get(name)?.[0] ?? {}
  const traffic = first('Traffic'), eng = first('EngagementTime'), scroll = first('ScrollDepth')
  const signals = SIGNALS.map((metric) => {
    const r = first(metric)
    return { metric, count: num(r.subTotal), sessions_pct: num(r.sessionsWithMetricPercentage) }
  })

  const p = blocks(pagesRaw)
  const pages = new Map<string, ClaritySummary['pages'][number]>()
  const page = (r: Row) => {
    const u = String(r.Url ?? r.URL ?? r.url ?? '')
    if (!u) return null
    const path = pathOf(u)
    let x = pages.get(path)
    if (!x) pages.set(path, (x = { url: path, sessions: 0, rage: 0, dead: 0, quickback: 0, scroll: 0 }))
    return x
  }
  for (const r of p.get('Traffic') ?? []) { const x = page(r); if (x) x.sessions += num(r.totalSessionCount) }
  const add: [Signal, 'rage' | 'dead' | 'quickback' | 'scroll'][] = [['RageClickCount', 'rage'], ['DeadClickCount', 'dead'], ['QuickbackClick', 'quickback'], ['ExcessiveScroll', 'scroll']]
  for (const [metric, k] of add) for (const r of p.get(metric) ?? []) { const x = page(r); if (x) x[k] += num(r.subTotal) }

  return {
    days,
    sessions: num(traffic.totalSessionCount),
    bots: num(traffic.totalBotSessionCount),
    users: num(traffic.distinctUserCount ?? traffic.distantUserCount),
    pages_per_session: num(traffic.pagesPerSessionPercentage),
    scroll_depth: num(scroll.averageScrollDepth),
    active_time: num(eng.activeTime),
    total_time: num(eng.totalTime),
    signals,
    pages: [...pages.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 12),
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const url = supaUrl(env), anon = anonKey(env)
  if (!url || !anon) return json({ error: 'The server isn’t configured.' }, 503)
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sign in again.' }, 401)
  const check = await fetch(`${url}/rest/v1/rpc/is_admin`, { method: 'POST', headers: { apikey: anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' })
  if (!check.ok || (await check.json().catch(() => false)) !== true) return json({ error: 'Not allowed.' }, 403)

  const secret = (env.CLARITY_API_TOKEN || '').trim()
  if (!secret) return json({ configured: false })

  const cache = (caches as any).default as Cache
  const hit = await cache.match(KEY)
  if (hit) return json({ configured: true, ...((await hit.json()) as object) }, 200, { 'cache-control': 'no-store' })
  const stale = async (reason: string) => {
    const old = await cache.match(STALE_KEY)
    return old ? json({ configured: true, ...((await old.json()) as object), stale: true, reason }, 200, { 'cache-control': 'no-store' }) : json({ configured: true, error: reason }, 200, { 'cache-control': 'no-store' })
  }

  const get = (dim?: string) => fetch(`${API}?numOfDays=3${dim ? `&dimension1=${encodeURIComponent(dim)}` : ''}`, { headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' } })
  let totals: Response
  try { totals = await get() } catch { return stale('Couldn’t reach Clarity. Try again later.') }
  if (totals.status === 401 || totals.status === 403) return stale('Clarity didn’t accept the API token. Make a new one in Clarity (Settings → Data Export) and replace it in Cloudflare.')
  if (totals.status === 429) return stale('Clarity’s daily limit was reached. New numbers tomorrow.')
  if (!totals.ok) return stale(`Clarity answered with an error (${totals.status}).`)
  const totalsRaw = await totals.json().catch(() => null)
  let pagesRaw: unknown = null
  try { const r = await get('URL'); if (r.ok) pagesRaw = await r.json() } catch { /* totals alone are still useful */ }

  const body = JSON.stringify({ ...summarize(totalsRaw, pagesRaw), fetched_at: new Date().toISOString() })
  waitUntil(Promise.all([
    cache.put(KEY, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${FRESH}` } })),
    cache.put(STALE_KEY, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=2592000' } })),
  ]))
  return json({ configured: true, ...JSON.parse(body) }, 200, { 'cache-control': 'no-store' })
}
