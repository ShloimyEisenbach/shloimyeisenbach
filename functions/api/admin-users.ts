import { anonKey, authHeaders, json, supaUrl, type Env } from '../_lib'

/**
 * Visitor account controls for the site owner: list, invite, pause, ban, restore and delete.
 * Every request must carry the admin's own sign-in token, and the database confirms the caller
 * is an admin before the secret key is used. Admin accounts can't be paused, banned or deleted here.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/
const PAUSE: Record<string, string> = { '1d': '24h', '7d': '168h', '30d': '720h' }

interface AuthUser { id: string; email?: string; created_at: string; last_sign_in_at?: string | null; banned_until?: string | null; invited_at?: string | null; email_confirmed_at?: string | null; user_metadata?: Record<string, unknown>; app_metadata?: { provider?: string; providers?: string[] } }

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const url = supaUrl(env), anon = anonKey(env), secret = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !secret) return json({ error: 'The server isn’t configured.' }, 503)
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sign in again.' }, 401)
  const check = await fetch(`${url}/rest/v1/rpc/is_admin`, { method: 'POST', headers: { apikey: anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' })
  if (!check.ok || (await check.json().catch(() => false)) !== true) return json({ error: 'Not allowed.' }, 403)

  const body = (await request.json().catch(() => ({}))) as { action?: string; id?: string; email?: string; duration?: string }
  const S = authHeaders(secret)
  const admins = async () => new Set(((await (await fetch(`${url}/rest/v1/admin_profiles?select=user_id`, { headers: S })).json()) as { user_id: string }[]).map((a) => a.user_id))
  const site = (env.SITE_URL || new URL(request.url).origin).replace(/\/$/, '')

  if (body.action === 'list') {
    const all: AuthUser[] = []
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=500`, { headers: S })
      if (!r.ok) return json({ error: 'Couldn’t load users.' }, 502)
      const batch = ((await r.json()) as { users: AuthUser[] }).users || []
      all.push(...batch)
      if (batch.length < 500) break
    }
    const ad = await admins()
    const counts = new Map<string, number>()
    const sr = await fetch(`${url}/rest/v1/saved_items?select=user_id&limit=100000`, { headers: S })
    if (sr.ok) for (const r of (await sr.json()) as { user_id: string }[]) counts.set(r.user_id, (counts.get(r.user_id) || 0) + 1)
    // Only what the owner needs to manage accounts. Saved items are counted, never shown.
    return json({ users: all.map((u) => ({
      id: u.id, email: u.email ?? '', name: (u.user_metadata?.full_name || u.user_metadata?.name || '') as string, phone: (u.user_metadata?.phone || '') as string,
      avatar: (u.user_metadata?.avatar_url || '') as string, provider: u.app_metadata?.providers?.join(', ') || u.app_metadata?.provider || 'email',
      created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null, banned_until: u.banned_until ?? null,
      invited: !!u.invited_at && !u.last_sign_in_at, admin: ad.has(u.id), saved: counts.get(u.id) || 0,
    })) })
  }

  if (body.action === 'invite') {
    const email = String(body.email || '').trim().toLowerCase()
    if (!EMAIL.test(email)) return json({ error: 'Enter a valid email address.' }, 400)
    const redirect_to = `${site}/account`  // the page asks invited people to finish signing up
    // Supabase reads the return address for invites from the query string
    const sent = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(redirect_to)}`, { method: 'POST', headers: S, body: JSON.stringify({ email }) })
    if (sent.ok) return json({ ok: true, emailed: true })
    // Email limit reached or already a user: hand back a link the owner can send himself
    const link = await fetch(`${url}/auth/v1/admin/generate_link`, { method: 'POST', headers: S, body: JSON.stringify({ type: 'magiclink', email, redirect_to }) })
    const lj = (await link.json().catch(() => ({}))) as { action_link?: string; properties?: { action_link?: string }; msg?: string }
    const action_link = lj.action_link || lj.properties?.action_link
    if (link.ok && action_link) return json({ ok: true, emailed: false, link: action_link })
    return json({ error: lj.msg || 'Couldn’t create the invite.' }, 502)
  }

  const id = String(body.id || '')
  if (!UUID.test(id)) return json({ error: 'Unknown user.' }, 400)
  if ((await admins()).has(id)) return json({ error: 'Admin accounts can’t be changed here.' }, 400)

  const update = (ban_duration: string) => fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'PUT', headers: S, body: JSON.stringify({ ban_duration }) })
  let r: Response
  if (body.action === 'pause') { const d = PAUSE[body.duration || '']; if (!d) return json({ error: 'Pick how long to pause.' }, 400); r = await update(d) }
  else if (body.action === 'ban') r = await update('876000h') // about 100 years
  else if (body.action === 'restore') r = await update('none')
  else if (body.action === 'delete') r = await fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: S })
  else return json({ error: 'Unknown action.' }, 400)
  if (!r.ok) return json({ error: ((await r.json().catch(() => ({}))) as { msg?: string }).msg || 'That didn’t work.' }, 502)
  return json({ ok: true })
}
