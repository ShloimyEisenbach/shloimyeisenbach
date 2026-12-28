export interface Env {
  SUPABASE_URL?: string
  SUPABASE_ANON_KEY?: string
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
  TURNSTILE_SECRET_KEY?: string
  TURNSTILE_SITE_KEY?: string
  SITE_URL?: string
  GOOGLE_CLIENT_ID?: string
  CLARITY_API_TOKEN?: string
  ETSY_KEYSTRING?: string
  ETSY_SHARED_SECRET?: string
  /** Cloudflare Email Service ([[send_email]] in wrangler.toml) */
  EMAIL?: import('@cloudflare/workers-types').SendEmail
  ASSETS: { fetch: typeof fetch }
}

export const supaUrl = (env: Env) => (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
export const anonKey = (env: Env) => env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || ''

/** Works with both legacy JWT keys (anon / service_role) and the newer sb_publishable_ / sb_secret_ keys. */
export const authHeaders = (key: string): Record<string, string> => ({ apikey: key, 'content-type': 'application/json', ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) })

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers } })

const BUNDLE_TTL = 120 // seconds: published content is at most two minutes stale

/** One Supabase query per edge location every two minutes, no matter how much traffic. */
export async function getBundle(env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<any | null> {
  const url = supaUrl(env), key = anonKey(env)
  if (!url || !key) return null
  const cache = (caches as any).default as Cache
  const fresh = new Request('https://cache.internal/bundle-v1')
  const stale = new Request('https://cache.internal/bundle-v1-stale')
  const hit = await cache.match(fresh)
  if (hit) return hit.json()
  try {
    const r = await fetch(`${url}/rest/v1/rpc/public_bundle`, { method: 'POST', headers: authHeaders(key), body: '{}' })
    if (!r.ok) throw new Error(String(r.status))
    const data = await r.json()
    const body = JSON.stringify(data)
    ctx.waitUntil(Promise.all([
      cache.put(fresh, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${BUNDLE_TTL}` } })),
      // Last good copy, served if Supabase is paused, over quota or down
      cache.put(stale, new Response(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=2592000' } })),
    ]))
    return data
  } catch {
    const old = await cache.match(stale)
    return old ? old.json() : null
  }
}

export async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

/** Mirrors public/_headers, because _headers does not apply to responses produced by Functions. */
export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com https://www.clarity.ms https://*.clarity.ms https://www.googletagmanager.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://drive.google.com https://i.ytimg.com https://i.etsystatic.com https://*.clarity.ms https://c.bing.com https://*.google-analytics.com https://www.googletagmanager.com; media-src 'self' blob: https://*.supabase.co https://drive.usercontent.google.com https://drive.google.com; font-src 'self' data: https://*.supabase.co; connect-src 'self' data: blob: https://*.supabase.co wss://*.supabase.co https://www.googleapis.com https://accounts.google.com https://*.clarity.ms https://c.bing.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://cloudflareinsights.com; frame-src https://www.instagram.com https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com https://open.spotify.com https://w.soundcloud.com https://drive.google.com https://accounts.google.com https://challenges.cloudflare.com https://*.supabase.co blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'SAMEORIGIN',
}
export function withSecurity(res: Response) {
  const r = new Response(res.body, res)
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) r.headers.set(k, v)
  return r
}

/** Cloudflare Turnstile check. Passes when the bot check isn't set up (no secret key). */
export async function verifyHuman(env: Env, token: unknown, ip: string | null): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true
  if (typeof token !== 'string' || !token || token.length > 4096) return false
  const fd = new FormData()
  fd.append('secret', env.TURNSTILE_SECRET_KEY)
  fd.append('response', token)
  if (ip) fd.append('remoteip', ip)
  const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: fd })
    .then((r) => r.json() as Promise<{ success: boolean }>).catch(() => ({ success: false }))
  return v.success === true
}
