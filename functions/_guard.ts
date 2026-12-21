import { authHeaders, sha256, supaUrl, withSecurity, type Env } from './_lib'

/**
 * Automatic blocking of addresses that try to hack the site (see migration 0012_auto_block.sql).
 * Runs on every request the Worker handles. Blocks right away for unmistakable attack traffic
 * (scanning for WordPress/.env/.git, attack code in the address), and after repeated strikes for
 * guessing at admin functions or flooding the API. The owner's own browsers carry a signed
 * "trusted" cookie (set when signing in to the admin) and are never blocked.
 */

/** Paths that don't exist on this site and are only ever requested by hacking tools. */
export const PROBE = /^\/(?:wp-|wordpress|\.env|\.git|\.svn|\.hg|\.aws|\.ssh|\.ds_store|\.htaccess|\.htpasswd|phpmyadmin|pma\/|myadmin|xmlrpc|cgi-bin|vendor\/phpunit|server-status|actuator|boaform|owa\/|ecp\/|autodiscover|config\.(?:php|json|yml|yaml)|backup|db\.sql|dump\.sql|shell|admin\.php|setup\.php|install\.php)|\.(?:php\d?|asp|aspx|jsp|cgi|env|sql|bak|ini|log)$/i

/** Attack code in an address: database injection, script injection, reading server files, Log4Shell. */
export const ATTACK = /(?:union[\s+/*]+(?:all[\s+/*]+)?select|select.+from.+information_schema|\bor\b\s*['"]?\d+['"]?\s*=\s*['"]?\d+|sleep\s*\(\s*\d|benchmark\s*\(|<\s*script|javascript:|onerror\s*=|\.\.\/|\.\.\\|\/etc\/passwd|\/proc\/self|\$\{jndi:|%00)/i

export function suspicious(pathname: string, search: string): string | null {
  if (PROBE.test(pathname)) return 'Scanning for hacking entry points'
  let s = pathname + search
  for (let i = 0; i < 2; i++) { try { const d = decodeURIComponent(s); if (d === s) break; s = d } catch { break } }
  if (ATTACK.test(pathname + search) || ATTACK.test(s) || s.includes('\u0000')) return 'Attack code in the address'
  return null
}

export const maskIp = (ip: string) => ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.split('.').slice(0, 3).join('.') + '.x'

const TRUST = 'se_trust'
const FLOOD_PER_MIN = 240
const ADMIN_FAILS = 5 // rejected admin calls…
const ADMIN_WINDOW = 10 // …within this many minutes

async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)))].map((x) => x.toString(16).padStart(2, '0')).join('')
}
export async function trustCookie(env: Env) {
  const exp = Math.floor(Date.now() / 1000) + 365 * 86400
  return `${TRUST}=${exp}.${await hmac(env.SUPABASE_SERVICE_ROLE_KEY || '', `trust:${exp}`)}; Path=/; Max-Age=${365 * 86400}; HttpOnly; Secure; SameSite=Lax`
}
async function trusted(request: Request, env: Env) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)se_trust=(\d+)\.([0-9a-f]{64})/)
  if (!m || Number(m[1]) < Date.now() / 1000) return false
  return (await hmac(env.SUPABASE_SERVICE_ROLE_KEY || '', `trust:${m[1]}`)) === m[2]
}

export interface Who { hash: string; mask: string; country: string }
async function who(request: Request, env: Env): Promise<Who | null> {
  const ip = request.headers.get('cf-connecting-ip')
  if (!ip || !env.SUPABASE_SERVICE_ROLE_KEY) return null
  return { hash: await sha256(`${ip}|${env.SUPABASE_SERVICE_ROLE_KEY.slice(-16)}`), mask: maskIp(ip), country: String((request as any).cf?.country || '').slice(0, 2) }
}

const rpc = (env: Env, fn: string, body: unknown) => fetch(`${supaUrl(env)}/rest/v1/rpc/${fn}`, { method: 'POST', headers: authHeaders(env.SUPABASE_SERVICE_ROLE_KEY!), body: JSON.stringify(body) })
const cache = () => (caches as any).default as Cache
const blockKey = (h: string) => `https://cache.internal/blocked/${h}`
const LIST_KEY = 'https://cache.internal/blocklist-v1'
async function blockList(env: Env, waitUntil: (p: Promise<unknown>) => void): Promise<Set<string>> {
  const c = cache()
  const hit = await c.match(LIST_KEY).catch(() => undefined)
  if (hit) return new Set((await hit.json().catch(() => [])) as string[])
  const r = await fetch(`${supaUrl(env)}/rest/v1/blocked_ips?select=ip_hash&blocked_until=gt.${new Date().toISOString()}&limit=5000`, { headers: authHeaders(env.SUPABASE_SERVICE_ROLE_KEY!) }).catch(() => null)
  const list = r?.ok ? ((await r.json().catch(() => [])) as { ip_hash: string }[]).map((x) => x.ip_hash) : []
  waitUntil(c.put(LIST_KEY, new Response(JSON.stringify(list), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=60' } })).catch(() => {}))
  return new Set(list)
}

export async function block(env: Env, w: Who, reason: string, path: string) {
  await rpc(env, 'security_block', { p_hash: w.hash, p_mask: w.mask, p_country: w.country, p_reason: reason, p_path: path }).catch(() => {})
  await cache().put(blockKey(w.hash), new Response('1', { headers: { 'cache-control': 'max-age=60' } })).catch(() => {})
}

const blockedPage = (api: boolean) => withSecurity(api
  ? new Response(JSON.stringify({ error: 'Access from your connection has been paused because of unusual activity.' }), { status: 403, headers: { 'content-type': 'application/json' } })
  : new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Access paused</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#000;color:#f5f5f7;text-align:center;padding:24px"><div><h1 style="font-weight:600">Access paused</h1><p style="opacity:.7">Access from your connection has been paused because of unusual activity. Try again later.</p></div>', { status: 403, headers: { 'content-type': 'text/html; charset=utf-8' } }))

/** Call first for every request. Returns a response to send instead (blocked), or null to carry on. */
export async function guard(request: Request, env: Env, waitUntil: (p: Promise<unknown>) => void): Promise<Response | null> {
  const url = new URL(request.url)
  if (url.pathname === '/api/admin/trust') return null // the owner can always reach this to unblock himself
  const w = await who(request, env)
  if (!w || !supaUrl(env)) return null
  if (await trusted(request, env)) return null
  const api = url.pathname.startsWith('/api/')

  // Already blocked? One small list of blocked addresses, fetched at most once a minute per data center,
  // so visitors never wait on the database. A per-address note overrides it right after a block or unblock.
  const c = cache()
  const note = await c.match(blockKey(w.hash)).catch(() => undefined)
  const isBlocked = note ? (await note.text()) === '1' : (await blockList(env, waitUntil)).has(w.hash)
  if (isBlocked) return blockedPage(api)

  // Unmistakable attack traffic: block now
  const why = suspicious(url.pathname, url.search)
  if (why) { await block(env, w, why, (url.pathname + url.search).slice(0, 200)); return blockedPage(api) }

  // Flooding the API
  if (api) {
    const key = `https://cache.internal/rate/${w.hash}/${Math.floor(Date.now() / 60000)}`
    const n = Number((await (await c.match(key).catch(() => undefined))?.text()) || 0) + 1
    waitUntil(c.put(key, new Response(String(n), { headers: { 'cache-control': 'max-age=120' } })).catch(() => {}))
    if (n > FLOOD_PER_MIN) { await block(env, w, `Flooding the site (${n} requests in a minute)`, url.pathname); return blockedPage(api) }
  }
  return null
}

/** After an admin-only endpoint answers: count rejections, and block after too many. */
export async function afterAdmin(request: Request, env: Env, res: Response) {
  if (res.status !== 401 && res.status !== 403) return
  const w = await who(request, env)
  if (!w || (await trusted(request, env))) return
  const r = await rpc(env, 'security_strike', { p_hash: w.hash, p_kind: 'admin', p_limit: ADMIN_FAILS, p_minutes: ADMIN_WINDOW, p_mask: w.mask, p_country: w.country, p_reason: 'Repeatedly trying admin functions without permission', p_path: new URL(request.url).pathname }).catch(() => null)
  if (r?.ok && (await r.json().catch(() => false)) === true) await cache().put(blockKey(w.hash), new Response('1', { headers: { 'cache-control': 'max-age=60' } })).catch(() => {})
}

/** POST /api/admin/trust: the signed-in admin's browser gets the "never block me" cookie, and his address is unblocked. */
export async function trustHandler({ request, env }: { request: Request; env: Env }) {
  const url = supaUrl(env), anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || ''
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!url || !anon || !env.SUPABASE_SERVICE_ROLE_KEY) return new Response(null, { status: 503 })
  const check = token ? await fetch(`${url}/rest/v1/rpc/is_admin`, { method: 'POST', headers: { apikey: anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }) : null
  if (!check?.ok || (await check.json().catch(() => false)) !== true) return new Response(JSON.stringify({ error: 'Not allowed.' }), { status: 403, headers: { 'content-type': 'application/json' } })
  const w = await who(request, env)
  if (w) {
    await fetch(`${url}/rest/v1/blocked_ips?ip_hash=eq.${w.hash}`, { method: 'PATCH', headers: authHeaders(env.SUPABASE_SERVICE_ROLE_KEY), body: JSON.stringify({ blocked_until: new Date().toISOString() }) }).catch(() => {})
    await cache().put(blockKey(w.hash), new Response('0', { headers: { 'cache-control': 'max-age=60' } })).catch(() => {})
  }
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': await trustCookie(env), 'cache-control': 'no-store' } })
}
