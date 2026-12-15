import { anonKey, authHeaders, supaUrl, type Env } from '../_lib'

const KINDS = new Set(['page', 'tool', 'download', 'share', 'play', 'link', 'contact', 'search', 'save'])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BOT = /bot|crawl|spider|slurp|curl|wget|python|headless|lighthouse|monitor/i

// Signed-in visitors: the sign-in token is checked with Supabase, never trusted as sent.
const who = new Map<string, { id: string | null; until: number }>()
async function userFromToken(env: Env, token: string): Promise<string | null> {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.length > 4000) return null
  const hit = who.get(token)
  if (hit && hit.until > Date.now()) return hit.id
  const r = await fetch(`${supaUrl(env)}/auth/v1/user`, { headers: { apikey: anonKey(env), authorization: `Bearer ${token}` } }).catch(() => null)
  const id = r?.ok ? ((await r.json().catch(() => ({}))) as { id?: string }).id ?? null : null
  if (who.size > 500) who.clear()
  who.set(token, { id, until: Date.now() + 5 * 60_000 })
  return id
}

function device(ua: string) { return /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|iphone|android/i.test(ua) ? 'mobile' : 'desktop' }
function browser(ua: string) { return /edg\//i.test(ua) ? 'Edge' : /samsungbrowser/i.test(ua) ? 'Samsung Internet' : /opr\//i.test(ua) ? 'Opera' : /firefox|fxios/i.test(ua) ? 'Firefox' : /crios|chrome/i.test(ua) ? 'Chrome' : /safari/i.test(ua) ? 'Safari' : 'Other' }
function os(ua: string) { return /iphone|ipad|ios/i.test(ua) ? 'iOS' : /android/i.test(ua) ? 'Android' : /windows/i.test(ua) ? 'Windows' : /mac os/i.test(ua) ? 'macOS' : /linux/i.test(ua) ? 'Linux' : 'Other' }
function source(ref: string, utm: string, host: string) {
  if (utm) return utm.slice(0, 40)
  if (!ref) return 'Direct'
  let h = ''; try { h = new URL(ref).hostname.replace(/^www\./, '') } catch { return 'Direct' }
  if (!h || h === host.replace(/^www\./, '')) return 'Direct'
  const map: [RegExp, string][] = [[/google\./, 'Google'], [/bing\./, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/whatsapp|wa\.me/, 'WhatsApp'], [/tiktok/, 'TikTok'], [/instagram/, 'Instagram'], [/facebook|fb\.com/, 'Facebook'], [/t\.co$|twitter|x\.com/, 'X / Twitter'], [/linkedin|lnkd/, 'LinkedIn'], [/youtube|youtu\.be/, 'YouTube'], [/reddit/, 'Reddit'], [/mail\.|outlook|gmail/, 'Email']]
  return map.find(([re]) => re.test(h))?.[1] ?? h.slice(0, 40)
}

/**
 * Anonymous visit events from the site. Location comes from Cloudflare (country/region/city);
 * the IP address itself is never stored. Bots and "do not track" browsers are ignored.
 */
export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const done = new Response(null, { status: 204 })
  const ua = request.headers.get('user-agent') || ''
  if (BOT.test(ua) || request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') return done
  const body = await request.json().catch(() => null) as { v?: string; e?: { k: string; p?: string; l?: string }[]; r?: string; u?: string; t?: string } | null
  if (!body?.v || !UUID.test(body.v) || !Array.isArray(body.e)) return done
  const events = body.e.filter((x) => x && KINDS.has(x.k)).slice(0, 25).map((x) => ({ k: x.k, p: String(x.p ?? '').slice(0, 200), l: x.l ? String(x.l).slice(0, 160) : null }))
  if (!events.length) return done
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return done
  const cf = (request as unknown as { cf?: { country?: string; city?: string; region?: string } }).cf || {}
  const user_id = body.t ? await userFromToken(env, String(body.t)) : null
  const meta = {
    user_id,
    country: cf.country && cf.country !== 'XX' && cf.country !== 'T1' ? cf.country : null,
    region: cf.region ?? null, city: cf.city ?? null,
    source: source(String(body.r || ''), String(body.u || ''), new URL(request.url).hostname),
    referrer: (() => { try { return body.r ? new URL(body.r).hostname : null } catch { return null } })(),
    device: device(ua), browser: browser(ua), os: os(ua),
    landing: events.find((x) => x.k === 'page')?.p ?? null,
  }
  waitUntil(fetch(`${url}/rest/v1/rpc/record_visit`, { method: 'POST', headers: authHeaders(key), body: JSON.stringify({ p_id: body.v, p_meta: meta, p_events: events }) }).catch(() => {}))
  return done
}
