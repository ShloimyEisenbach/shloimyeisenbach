import { authHeaders, supaUrl, type Env } from './_lib'

/**
 * The owner's Etsy connection: sign-in addresses, token storage and token renewal. Server only.
 * Etsy's access tokens last an hour and its renewal (refresh) tokens about 90 days. Every renewal
 * returns a new pair, so only one request may renew at a time (see the lease in getEtsyAccess).
 * Tokens live in the etsy_connection table (migration 0017), which only the secret key can open.
 * Docs: https://developer.etsy.com/documentation/essentials/authentication
 */
export const ETSY_API = 'https://api.etsy.com/v3/application'
const AUTHORIZE = 'https://www.etsy.com/oauth/connect'
const TOKEN = 'https://api.etsy.com/v3/public/oauth/token'
/** Read orders, listings and shop details, and edit listings (the owner's choice). No permission to delete listings. */
export const ETSY_SCOPES = ['transactions_r', 'listings_r', 'listings_w', 'shops_r']

const RENEW_BEFORE = 5 * 60_000
const REFRESH_LIFE = 90 * 86400_000
const TIMEOUT = 8000
const LEASE = 60_000 // longer than one renewal and its saves can take

/** `code` is safe to show in the browser: it never contains anything from Etsy's answer. */
export class EtsyError extends Error {
  constructor(public code: 'setup' | 'database' | 'reconnect' | 'keys' | 'unavailable' | 'refused' | 'no_shop', message: string) { super(message); this.name = 'EtsyError' }
}

export interface EtsyRow {
  user_id: number; shop_id: number; shop_name: string; scopes: string
  access_token: string; access_expires_at: string; refresh_token: string; refresh_expires_at: string
  needs_reconnect: boolean; version: number; connected_at: string
}
export interface EtsyTokens { access_token: string; refresh_token: string; expires_in: number; scope?: string }

export const etsyKeys = (env: Env) => {
  const keystring = (env.ETSY_KEYSTRING || '').trim(), secret = (env.ETSY_SHARED_SECRET || '').trim()
  return keystring && secret ? { keystring, apiKey: `${keystring}:${secret}` } : null
}
export const siteOrigin = (request: Request, env: Env) => new URL(env.SITE_URL || request.url).origin
export const callbackUrl = (request: Request, env: Env) => `${siteOrigin(request, env)}/api/etsy/callback`

const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)))
export const pkceChallenge = async (verifier: string) => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))

export function authorizeUrl(o: { keystring: string; redirect: string; state: string; challenge: string }) {
  const u = new URL(AUTHORIZE)
  u.search = new URLSearchParams({ response_type: 'code', client_id: o.keystring, redirect_uri: o.redirect, scope: ETSY_SCOPES.join(' '), state: o.state, code_challenge: o.challenge, code_challenge_method: 'S256' }).toString().replace(/\+/g, '%20')
  return u.toString()
}

/** One call to the database with the secret key. Returns the rows it read or changed. */
export async function etsyDb<T>(env: Env, path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T[]> {
  const url = supaUrl(env), key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new EtsyError('setup', 'Supabase isn’t configured')
  const r = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method || 'GET', signal: AbortSignal.timeout(TIMEOUT),
    headers: { ...authHeaders(key), prefer: init.prefer || 'return=representation' },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  }).catch(() => { throw new EtsyError('database', 'Couldn’t reach the database') })
  if (r.status === 404) throw new EtsyError('setup', 'Migration 0017 hasn’t been run')
  if (!r.ok) throw new EtsyError('database', `The database answered ${r.status}`)
  const text = await r.text()
  return text ? (JSON.parse(text) as T[]) : []
}

export const readConnection = async (env: Env): Promise<EtsyRow | null> => (await etsyDb<EtsyRow>(env, 'etsy_connection?id=eq.1&select=*'))[0] ?? null

/** Swaps a sign-in code, or a refresh token, for a new pair of tokens. */
export async function requestTokens(params: Record<string, string>): Promise<EtsyTokens> {
  let r: Response
  try { r = await fetch(TOKEN, { method: 'POST', signal: AbortSignal.timeout(TIMEOUT), headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() }) }
  catch { throw new EtsyError('unavailable', 'Couldn’t reach Etsy') }
  const j = (await r.json().catch(() => null)) as (Partial<EtsyTokens> & { error?: string }) | null
  if (r.ok && j?.access_token && j.refresh_token && Number(j.expires_in) > 0) return { access_token: j.access_token, refresh_token: j.refresh_token, expires_in: Number(j.expires_in), scope: j.scope }
  if (r.ok || r.status === 429 || r.status >= 500) throw new EtsyError('unavailable', `Etsy’s sign-in service answered ${r.status}`)
  if (j?.error === 'invalid_grant') throw new EtsyError('reconnect', 'Etsy no longer accepts this sign-in')
  if (j?.error === 'invalid_client' || r.status === 401 || r.status === 403) throw new EtsyError('keys', 'Etsy didn’t accept the app keys')
  throw new EtsyError('refused', `Etsy refused the request (${r.status})`)
}

/** The columns that change whenever Etsy hands out tokens. */
export const tokenColumns = (t: EtsyTokens, now = Date.now()) => ({
  access_token: t.access_token, access_expires_at: new Date(now + t.expires_in * 1000).toISOString(),
  refresh_token: t.refresh_token, refresh_expires_at: new Date(now + REFRESH_LIFE).toISOString(),
  needs_reconnect: false, lease: null, lease_until: null, updated_at: new Date(now).toISOString(),
})

export interface EtsyAccess { accessToken: string; shopId: number; /** The whole x-api-key value */ apiKey: string }

/**
 * What a call to Etsy needs, with the access token renewed when it has under 5 minutes left.
 * Returns null when Etsy isn't set up or connected, and throws EtsyError when renewal fails
 * (code "reconnect" means the owner has to sign in to Etsy again).
 */
export async function getEtsyAccess(env: Env): Promise<EtsyAccess | null> {
  const keys = etsyKeys(env)
  if (!keys || !supaUrl(env) || !env.SUPABASE_SERVICE_ROLE_KEY) return null
  const give = (row: Pick<EtsyRow, 'access_token' | 'shop_id'>): EtsyAccess => ({ accessToken: row.access_token, shopId: Number(row.shop_id), apiKey: keys.apiKey })

  for (let tries = 0; tries < 20; tries++) {
    const row = await readConnection(env)
    if (!row) return null
    if (row.needs_reconnect) throw new EtsyError('reconnect', 'Sign in to Etsy again')
    const left = new Date(row.access_expires_at).getTime() - Date.now()
    if (left > RENEW_BEFORE) return give(row)

    // Take the lease. The version check means nobody renews from tokens that were already replaced.
    const lease = crypto.randomUUID(), now = new Date().toISOString()
    const won = await etsyDb(env, `etsy_connection?id=eq.1&version=eq.${row.version}&or=(lease_until.is.null,lease_until.lt.%22${now}%22)&select=id`, { method: 'PATCH', body: { lease, lease_until: new Date(Date.now() + LEASE).toISOString() } })
    if (!won.length) {
      if (left > 30_000) return give(row) // someone else is renewing; this token still works
      await new Promise((r) => setTimeout(r, 750))
      continue
    }

    // From here on, write only while we still hold the lease: a disconnect or new sign-in clears it.
    const mine = `etsy_connection?id=eq.1&lease=eq.${lease}&select=id`
    let t: EtsyTokens
    try { t = await requestTokens({ grant_type: 'refresh_token', client_id: keys.keystring, refresh_token: row.refresh_token }) }
    catch (e) {
      const dead = e instanceof EtsyError && e.code === 'reconnect'
      const held = await etsyDb(env, mine, { method: 'PATCH', body: { lease: null, lease_until: null, ...(dead ? { needs_reconnect: true } : {}) } }).catch(() => null)
      if (held && !held.length) continue // replaced meanwhile: use the new connection
      if (!dead && left > 30_000) return give(row)
      throw e
    }
    // The old refresh token may already be dead, so try hard to keep the new one
    const body = { ...tokenColumns(t), version: row.version + 1 }
    const saved = await etsyDb(env, mine, { method: 'PATCH', body }).catch(() => etsyDb(env, mine, { method: 'PATCH', body }))
    if (saved.length) return give({ access_token: t.access_token, shop_id: row.shop_id })
    // Nothing changed: either we were replaced, or the first try did save and only its answer was lost. Look again.
  }
  throw new EtsyError('unavailable', 'Another request is still renewing the Etsy sign-in')
}
