import { authHeaders, json, sha256, supaUrl, type Env } from '../_lib'
import { bearer } from '../_etsy-role'

const MAX = 1_000_000_00 // a million dollars in a day: anything above is a misread page
const cents = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v * 100 <= MAX ? Math.round(v * 100) : null)

/** A real calendar day, not in the future (a day of slack for time zones) and not older than about 2 years. */
export function validDay(s: unknown, now = Date.now()): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const t = Date.parse(`${s}T00:00:00Z`)
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(s) && t <= now + 86400_000 && t > now - 750 * 86400_000
}

/** POST /api/target/ingest: the Chrome extension sends one day's ad spend and sales, in dollars. Its key can do nothing else. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const answer = (data: unknown, status = 200) => json(data, status, { 'cache-control': 'no-store' })
  const url = supaUrl(env), secret = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !secret) return answer({ error: 'The server isn’t configured.' }, 503)
  const key = bearer(request)
  if (!/^[\w-]{40,64}$/.test(key)) return answer({ error: 'The key is wrong. Make a new one on the Target page.' }, 401)
  const text = await request.text()
  let b: Record<string, unknown> | null = null
  try { b = text.length < 5000 ? JSON.parse(text) : null } catch { /* answered below */ }
  const spend = cents(b?.spend), sales = cents(b?.sales)
  if (!validDay(b?.day) || spend === null || sales === null) return answer({ error: 'A day, ad spend and sales are needed.' }, 422)
  const r = await fetch(`${url}/rest/v1/rpc/target_ingest`, { method: 'POST', headers: authHeaders(secret), body: JSON.stringify({ p_key_hash: await sha256(key), p_day: b!.day, p_spend: spend, p_sales: sales }), signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (r?.status === 404) return answer({ error: 'Run 0027_target_ads.sql in Supabase first.' }, 503)
  if (!r?.ok) return answer({ error: 'Couldn’t save. Try again later.' }, 503)
  return (await r.json().catch(() => null)) === true ? answer({ ok: true, day: b!.day }) : answer({ error: 'The key is wrong. Make a new one on the Target page.' }, 401)
}
