import { authHeaders, esc, json, sha256, supaUrl, withSecurity, type Env } from '../_lib'
import { TOOL_SLUGS, TOOL_TITLES } from '../../src/tools/slugs'

/**
 * Short share links for tool creations: POST /api/short makes shloimyeisenbach.com/s/abc1234,
 * and GET /s/abc1234 serves a tiny page with the creation's own preview picture (for WhatsApp,
 * iMessage, etc.) that sends people straight on to the full link.
 * Only links to this site's tools can be made, and each connection can make a limited number an hour.
 */
const CODE = /^[A-Za-z0-9]{6,12}$/
const ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no look-alikes (l, 1, O, 0, I)
const MAX_IMAGE = 400_000
const PER_HOUR = 30

const SIMCHA = /^\/simcha\/v\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const RSVP = /^\/rsvp\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** What a link is called when it has no title of its own. */
const kindOf = (t: string) => (SIMCHA.test(t) ? 'Simcha Studio' : RSVP.test(t) ? 'You’re invited' : TOOL_TITLES[t.split('/')[2].split('#')[0] as keyof typeof TOOL_TITLES])

/** Only /tools/<known tool> with an optional #d=… creation, or a shared Simcha Studio design, or an RSVP page, nothing else. */
export function validTarget(t: unknown): t is string {
  if (typeof t !== 'string' || t.length > 8000) return false
  if (SIMCHA.test(t) || RSVP.test(t)) return true
  const m = t.match(/^\/tools\/([a-z-]+)(#d=[A-Za-z0-9+\-_$]*)?$/)
  return !!m && (TOOL_SLUGS as readonly string[]).includes(m[1])
}
export const newCode = (n = 7) => { const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => ALPHABET[x % ALPHABET.length]).join('') }
const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return json({ error: 'Short links aren’t available right now.' }, 503)
  const b = (await request.json().catch(() => null)) as { target?: unknown; title?: unknown; description?: unknown; image?: unknown } | null
  if (!b || !validTarget(b.target)) return json({ error: 'That link can’t be shortened.' }, 400)
  const target = b.target
  const title = clean(b.title, 120) || kindOf(target)
  const description = clean(b.description, 200)
  const S = authHeaders(key)
  const origin = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '')

  // The same creation shared twice gets the same short link
  const same = await fetch(`${url}/rest/v1/short_links?select=code&target=eq.${encodeURIComponent(target)}&title=eq.${encodeURIComponent(title)}&limit=1`, { headers: S })
  if (same.status === 404 || same.status === 400) return json({ error: 'setup' }, 503) // table not created yet
  if (!same.ok) return json({ error: 'Couldn’t make a short link.' }, 502)
  const existing = ((await same.json()) as { code: string }[])[0]
  if (existing) return json({ url: `${origin}/s/${existing.code}`, code: existing.code })

  const ip = await sha256(`${request.headers.get('cf-connecting-ip') || 'unknown'}|${key.slice(-16)}`)
  const since = new Date(Date.now() - 3600_000).toISOString()
  const recent = await fetch(`${url}/rest/v1/short_links?select=code&ip_hash=eq.${ip}&created_at=gt.${since}&limit=${PER_HOUR}`, { headers: S })
  if (recent.ok && ((await recent.json()) as unknown[]).length >= PER_HOUR) return json({ error: 'Too many links in a short time. Try again in a little while.' }, 429)

  const code = newCode()
  let image: string | null = null
  if (typeof b.image === 'string' && b.image.startsWith('data:image/jpeg;base64,')) {
    const bin = atob(b.image.slice(23))
    if (bin.length <= MAX_IMAGE && bin.charCodeAt(0) === 0xff && bin.charCodeAt(1) === 0xd8 && bin.charCodeAt(2) === 0xff) {
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
      const path = `share/${code}.jpg`
      const up = await fetch(`${url}/storage/v1/object/media/${path}`, { method: 'POST', headers: { ...S, 'content-type': 'image/jpeg', 'cache-control': '31536000', 'x-upsert': 'false' }, body: bytes })
      if (up.ok) image = `${url}/storage/v1/object/public/media/${path}`
    }
  }
  const ins = await fetch(`${url}/rest/v1/short_links`, { method: 'POST', headers: { ...S, prefer: 'return=minimal' }, body: JSON.stringify({ code, target, title, description, image, ip_hash: ip }) })
  if (!ins.ok) return json({ error: ins.status === 404 ? 'setup' : 'Couldn’t make a short link.' }, ins.status === 404 ? 503 : 502)
  return json({ url: `${origin}/s/${code}`, code })
}

/** GET /s/<code>: preview tags for link previews, then straight on to the creation. */
export const openShortLink = async ({ request, env }: { request: Request; env: Env }) => {
  const u = new URL(request.url)
  const code = u.pathname.split('/')[2] || ''
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  const origin = (env.SITE_URL || u.origin).replace(/\/$/, '')
  type Row = { target: string; title: string; description: string; image: string | null }
  let row = null as Row | null
  if (CODE.test(code) && url && key) {
    const r = await fetch(`${url}/rest/v1/rpc/open_short_link`, { method: 'POST', headers: authHeaders(key), body: JSON.stringify({ p_code: code }) })
    if (r.ok) { const j = (await r.json().catch(() => null)) as Row | null; if (j && j.target && validTarget(j.target)) row = j }
  }
  if (!row) return withSecurity(new Response(page({ title: 'Link not found — Shloimy Eisenbach', description: 'This link doesn’t exist or has been removed.', image: `${origin}/og.png`, self: `${origin}/s/${code}`, go: '/tools' }), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } }))
  const html = page({
    title: row.title || kindOf(row.target) || 'Shloimy Eisenbach',
    description: row.description || (SIMCHA.test(row.target) ? 'Designed with Simcha Studio on shloimyeisenbach.com' : RSVP.test(row.target) ? 'Tap to see the invitation and reply.' : `${kindOf(row.target) ?? 'Made'} with a free tool by Shloimy Eisenbach.`),
    image: row.image || `${origin}/og.png`, wide: !!row.image,
    self: `${origin}/s/${code}`, go: row.target,
  })
  return withSecurity(new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } }))
}

function page(m: { title: string; description: string; image: string; self: string; go: string; wide?: boolean }) {
  const t = esc(m.title), d = esc(m.description), i = esc(m.image), go = esc(m.go)
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title><meta name="description" content="${d}"><meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="Shloimy Eisenbach"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}">
<meta property="og:image" content="${i}">${m.wide ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ''}<meta property="og:url" content="${esc(m.self)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${t}"><meta name="twitter:description" content="${d}"><meta name="twitter:image" content="${i}">
<meta http-equiv="refresh" content="0;url=${go}"><link rel="icon" href="/favicon.svg">
<style>body{font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#000;color:#f5f5f7}a{color:inherit}</style>
</head><body><p>Opening… <a href="${go}">Tap here if nothing happens</a></p></body></html>`
}
