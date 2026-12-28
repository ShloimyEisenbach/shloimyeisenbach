import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EtsyError, getEtsyAccess } from '../functions/_etsy'
import { onRequestPost as adminEtsy } from '../functions/api/admin-etsy'
import { onRequestGet as callback } from '../functions/api/etsy-callback'

const SITE = 'https://site.test'
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', SITE_URL: SITE, ETSY_KEYSTRING: 'key', ETSY_SHARED_SECRET: 'shh' } as any
const reply = (data: unknown, status = 200) => new Response(data === null ? null : JSON.stringify(data), { status })

/** A tiny stand-in for the two tables and for Etsy. */
let row: any, signIns: any[], refreshes: number, admin: boolean
let token: (form: URLSearchParams) => Response | Promise<Response>
let shop: () => Response
let calls: { url: string; init: any }[]

beforeEach(() => {
  row = null; signIns = []; refreshes = 0; admin = true; calls = []
  token = () => { refreshes++; return reply({ access_token: `42.new${refreshes}`, refresh_token: `42.r${refreshes}`, expires_in: 3600, scope: 'transactions_r listings_r shops_r' }) }
  shop = () => reply({ shop_id: 7, shop_name: 'TestShop' })
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init: any = {}) => {
    const url = new URL(String(input)), method = init.method || 'GET'
    calls.push({ url: String(input), init })
    await new Promise((r) => setTimeout(r, 1))
    if (url.pathname.endsWith('/rpc/is_admin')) return reply(admin)
    if (url.pathname.endsWith('/rpc/etsy_clear_synced')) return reply(null, 204)
    if (url.hostname === 'api.etsy.com') return url.pathname.endsWith('/oauth/token') ? token(new URLSearchParams(init.body)) : shop()
    const body = init.body ? JSON.parse(init.body) : null
    if (url.pathname.endsWith('/etsy_sign_ins')) {
      if (method === 'POST') { signIns.push(body); return reply(null, 201) }
      const h = url.searchParams.get('state_hash')?.slice(3)
      const hit = signIns.filter((x) => (h ? x.state_hash === h : x.expires_at < url.searchParams.get('expires_at')!.slice(3)))
      signIns = signIns.filter((x) => !hit.includes(x))
      return reply(hit)
    }
    if (method === 'GET') return reply(row ? [{ ...row }] : [])
    if (method === 'DELETE') { row = null; return reply(null, 204) }
    if (method === 'POST') { row = { ...row, ...body }; return reply(null, 201) }
    const v = url.searchParams.get('version'), l = url.searchParams.get('lease'), or = url.searchParams.get('or')
    if (!row || (v && v !== `eq.${row.version}`) || (l && l !== `eq.${row.lease}`) || (or && row.lease_until && row.lease_until >= or.match(/lt\."(.+)"/)![1])) return reply([])
    Object.assign(row, body)
    return reply([{ id: 1 }])
  })
})
afterEach(() => vi.restoreAllMocks())

const connected = (minutes: number, extra = {}) => { row = { shop_id: 7, access_token: '42.old', refresh_token: '42.r0', access_expires_at: new Date(Date.now() + minutes * 60_000).toISOString(), refresh_expires_at: new Date(Date.now() + 86400_000).toISOString(), needs_reconnect: false, version: 1, lease: null, lease_until: null, scopes: 'shops_r', shop_name: 'TestShop', connected_at: 'x', ...extra } }

describe('Etsy token renewal', () => {
  it('returns null when not set up or not connected', async () => {
    expect(await getEtsyAccess({ ...env, ETSY_SHARED_SECRET: '' })).toBeNull()
    expect(await getEtsyAccess(env)).toBeNull()
  })
  it('uses a token that still has time left', async () => {
    connected(30)
    expect(await getEtsyAccess(env)).toEqual({ accessToken: '42.old', shopId: 7, apiKey: 'key:shh' })
    expect(refreshes).toBe(0)
  })
  it('renews an expired token and saves the new pair together', async () => {
    connected(-1)
    expect((await getEtsyAccess(env))?.accessToken).toBe('42.new1')
    expect(row).toMatchObject({ access_token: '42.new1', refresh_token: '42.r1', version: 2, lease: null })
  })
  it('renews once when several requests arrive together', async () => {
    connected(-1)
    const all = await Promise.all([1, 2, 3, 4].map(() => getEtsyAccess(env)))
    expect(all.map((a) => a?.accessToken)).toEqual(Array(4).fill('42.new1'))
    expect(refreshes).toBe(1)
  })
  it('takes over from a request that died while renewing', async () => {
    connected(-1, { lease: 'dead', lease_until: new Date(Date.now() - 1000).toISOString() })
    expect((await getEtsyAccess(env))?.accessToken).toBe('42.new1')
  })
  it('asks for a new sign-in when Etsy revoked the old one, and doesn’t keep asking Etsy', async () => {
    connected(-1); token = () => { refreshes++; return reply({ error: 'invalid_grant' }, 400) }
    await expect(getEtsyAccess(env)).rejects.toMatchObject({ code: 'reconnect' })
    expect(row.needs_reconnect).toBe(true)
    await expect(getEtsyAccess(env)).rejects.toBeInstanceOf(EtsyError)
    expect(refreshes).toBe(1)
  })
  it('keeps the connection through an Etsy outage', async () => {
    connected(-1); token = () => reply({}, 503)
    await expect(getEtsyAccess(env)).rejects.toMatchObject({ code: 'unavailable' })
    expect(row).toMatchObject({ needs_reconnect: false, refresh_token: '42.r0', lease: null })
    connected(3)
    expect((await getEtsyAccess(env))?.accessToken).toBe('42.old')
  })
  it('doesn’t bring back a connection that was removed during renewal', async () => {
    connected(-1); token = () => { row = null; return reply({ access_token: '42.x', refresh_token: '42.y', expires_in: 3600 }) }
    expect(await getEtsyAccess(env)).toBeNull()
    expect(row).toBeNull()
  })
})

const post = (action: string, origin = SITE) => adminEtsy({ request: new Request(`${origin}/api/admin/etsy`, { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ action }) }), env } as any) as Promise<Response>
const back = async (query: string, cookie = '') => new URL((await (callback({ request: new Request(`${SITE}/api/etsy/callback?${query}`, { headers: { cookie } }), env } as any) as Promise<Response>)).headers.get('location')!).searchParams.get('etsy')
const start = async () => {
  const r = await post('connect')
  const url = new URL(((await r.json()) as { url: string }).url)
  return { url, state: url.searchParams.get('state')!, cookie: r.headers.get('set-cookie')!.split(';')[0], attrs: r.headers.get('set-cookie')! }
}

describe('Etsy sign-in', () => {
  it('is for admins only', async () => {
    admin = false
    for (const a of ['status', 'connect', 'disconnect']) expect((await post(a)).status).toBe(403)
    expect(calls.every((c) => /\/rpc\/(is_admin|etsy_role)$/.test(c.url))).toBe(true)
  })
  it('starts with PKCE, only the needed permissions and a private cookie', async () => {
    const { url, state, attrs } = await start()
    expect(url.origin + url.pathname).toBe('https://www.etsy.com/oauth/connect')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: 'key', response_type: 'code', code_challenge_method: 'S256', redirect_uri: `${SITE}/api/etsy/callback`, scope: 'transactions_r listings_r listings_w shops_r' })
    expect(url.searchParams.get('code_challenge')).toBe(createHash('sha256').update(signIns[0].verifier).digest('base64url'))
    expect(signIns[0].state_hash).not.toBe(state)
    expect(attrs).toMatch(/HttpOnly; Secure; SameSite=Lax/)
  })
  it('refuses to start on another address, where the cookie would be lost', async () => {
    expect((await post('connect', 'https://other.test')).status).toBe(409)
  })
  it('connects, and never shows tokens to the browser', async () => {
    const { state, cookie } = await start()
    expect(await back(`code=abc&state=${state}`, cookie)).toBe('connected')
    expect(row).toMatchObject({ user_id: 42, shop_id: 7, shop_name: 'TestShop', access_token: '42.new1', refresh_token: '42.r1' })
    const shopCall = calls.find((c) => c.url === 'https://api.etsy.com/v3/application/users/42/shops')!
    expect(shopCall.init.headers).toEqual({ 'x-api-key': 'key:shh', authorization: 'Bearer 42.new1' })
    const status = await (await post('status')).text()
    expect(JSON.parse(status)).toMatchObject({ connected: true, shop_name: 'TestShop', needs_reconnect: false })
    expect(status).not.toMatch(/42\.[a-z]|shh/)
  })
  it('works once, and only in the browser that started it', async () => {
    const { state, cookie } = await start()
    expect(await back(`code=abc&state=${state}`)).toBe('expired')
    expect(await back(`code=abc&state=${'a'.repeat(43)}`, cookie)).toBe('expired')
    expect(await back(`code=abc&state=${state}`, cookie)).toBe('connected')
    row = null
    expect(await back(`code=abc&state=${state}`, cookie)).toBe('expired')
    expect(row).toBeNull()
  })
  it('explains a declined sign-in, bad keys and an account without a shop', async () => {
    let s = await start()
    expect(await back(`error=access_denied&state=${s.state}`, s.cookie)).toBe('declined')
    s = await start(); shop = () => reply({}, 404)
    expect(await back(`code=abc&state=${s.state}`, s.cookie)).toBe('no_shop')
    s = await start(); token = () => reply({ error: 'invalid_client' }, 401)
    expect(await back(`code=abc&state=${s.state}`, s.cookie)).toBe('keys')
    expect(row).toBeNull()
  })
  it('renews an old sign-in when the status is checked, and says when Etsy ended it', async () => {
    connected(-1)
    expect(await (await post('status')).json()).toMatchObject({ connected: true, needs_reconnect: false })
    expect(row).toMatchObject({ refresh_token: '42.r1', version: 2 })
    connected(-1); token = () => reply({ error: 'invalid_grant' }, 400)
    expect(await (await post('status')).json()).toMatchObject({ connected: true, needs_reconnect: true })
  })
  it('disconnects', async () => {
    connected(30)
    expect((await post('disconnect')).status).toBe(200)
    expect(row).toBeNull()
    expect(calls.at(-1)!.url).toContain('/rpc/etsy_clear_synced') // copied orders and listings go too
  })
})
