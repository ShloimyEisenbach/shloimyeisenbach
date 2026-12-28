import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker from '../worker/index'
import { ETSY_HOST } from '../src/lib/etsyHost'

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', SITE_URL: 'https://site.test', ETSY_KEYSTRING: 'key', ETSY_SHARED_SECRET: 'shh', ASSETS: { fetch: async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }) } } as any
const ID = '00000000-0000-0000-0000-000000000004'
const reply = (data: unknown, status = 200) => new Response(data === null ? 'null' : JSON.stringify(data), { status })

let role: string | null, found: unknown, inviteStatus: number, codes: string[] | null
let calls: { path: string; method: string; body: any }[]
beforeEach(() => {
  role = 'viewer'; found = null; inviteStatus = 200; codes = []; calls = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init: any = {}) => {
    const u = new URL(String(input)), path = u.pathname + u.search
    if (path.endsWith('/rpc/is_admin')) return reply(role === 'owner')
    if (path.endsWith('/rpc/etsy_role')) return reply(role)
    calls.push({ path, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null })
    if (path.endsWith('/rpc/etsy_invite_lookup')) return reply(found)
    if (path.endsWith('/rpc/etsy_manager_codes')) return codes ? reply(codes) : reply({}, 404)
    if (path.includes('/auth/v1/invite')) return reply({ id: ID }, inviteStatus)
    if (path.endsWith('/generate_link')) return reply({ id: ID, action_link: 'https://x.supabase.co/verify?token=1' })
    if (path.includes('/etsy_connection') && (init.method || 'GET') === 'GET') return reply([{ shop_id: 7, shop_name: 'TestShop', access_token: '42.secret', refresh_token: '42.r', scopes: 'shops_r', needs_reconnect: false, refresh_expires_at: '2099-01-01T00:00:00Z', access_expires_at: '2099-01-01T00:00:00Z' }])
    return reply([{ user_id: ID }])
  })
})
afterEach(() => vi.restoreAllMocks())

const ask = (url: string, body?: object) => worker.fetch(new Request(url, body ? { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) } : {}) as any, env, { waitUntil: () => {} } as any)
const shop = (body: object) => ask(`https://${ETSY_HOST}/api/etsy/shop`, body)
const managers = (body: object) => ask('https://site.test/api/admin/etsy-managers', body)

describe('what a manager may do', () => {
  it('may see that the shop is connected, without keys or setup details', async () => {
    const text = await (await shop({ action: 'status' })).text()
    expect(JSON.parse(text)).toEqual({ role: 'viewer', connected: true, shop_name: 'TestShop', needs_reconnect: false })
  })
  it('can’t edit when view only, and nothing is sent', async () => {
    expect((await shop({ action: 'update_listing', listing_id: 9, title: 'New' })).status).toBe(403)
    expect(calls).toEqual([])
  })
  it('reaches the edit with edit rights', async () => {
    role = 'editor'
    expect((await shop({ action: 'update_listing' })).status).not.toBe(403)
  })
  it('can never connect or disconnect Etsy, or manage managers', async () => {
    for (role of ['viewer', 'editor']) {
      for (const action of ['connect', 'disconnect', 'sync', 'anything']) expect((await shop({ action })).status).toBe(403)
      for (const action of ['list', 'invite', 'set_edit', 'remove']) expect((await managers({ action, id: ID, email: 'a@b.co', can_edit: true })).status).toBe(403)
    }
    expect(calls).toEqual([])
  })
  it('refuses everyone without a role', async () => {
    role = null
    for (const action of ['status', 'update_listing', 'connect']) expect((await shop({ action })).status).toBe(403)
  })
})

describe('the dashboard’s own address', () => {
  it('has none of the rest of the site’s API, not even for the owner', async () => {
    role = 'owner'
    for (const p of ['admin/users', 'admin/etsy', 'admin/etsy-managers', 'admin/trust', 'contact', 'collect']) expect((await ask(`https://${ETSY_HOST}/api/${p}`, { action: 'list' })).status).toBe(404)
    expect(calls).toEqual([])
  })
  it('serves the app with the security headers', async () => {
    const r = await ask(`https://${ETSY_HOST}/projects/x`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-security-policy')).toContain("default-src 'self'")
  })
})

describe('inviting managers', () => {
  beforeEach(() => { role = 'owner' })
  const saved = () => calls.find((c) => c.path.includes('/etsy_managers') && c.method === 'POST')?.body
  it('emails a new person and starts them as view only', async () => {
    expect(await (await managers({ action: 'invite', email: ' New@Example.com ' })).json()).toEqual({ ok: true, emailed: true })
    expect(calls.find((c) => c.path.includes('/invite?'))!.path).toContain(encodeURIComponent(`https://${ETSY_HOST}/`))
    expect(saved()).toEqual({ user_id: ID, email: 'new@example.com', can_edit: false })
  })
  it('gives a link for someone who already has an account, and leaves their password alone', async () => {
    found = { id: ID, confirmed: true, admin: false }
    expect(await (await managers({ action: 'invite', email: 'a@b.co', can_edit: true })).json()).toMatchObject({ emailed: false, link: expect.stringContaining('token=1') })
    expect(calls.some((c) => c.method === 'PUT' || c.path.includes('/auth/v1/invite'))).toBe(false)
    expect(saved().can_edit).toBe(true)
  })
  it('replaces the password of an unconfirmed account before inviting it', async () => {
    found = { id: ID, confirmed: false, admin: false }
    await managers({ action: 'invite', email: 'a@b.co' })
    const put = calls.findIndex((c) => c.method === 'PUT'), sent = calls.findIndex((c) => c.path.includes('/auth/v1/invite'))
    expect(put).toBeGreaterThan(-1); expect(put).toBeLessThan(sent)
    expect(calls[put].body.password.length).toBeGreaterThan(40)
    expect(calls[put].body.user_metadata).toEqual({ has_password: false })
  })
  it('gives a link when the email limit is reached', async () => {
    inviteStatus = 429
    expect(await (await managers({ action: 'invite', email: 'a@b.co' })).json()).toMatchObject({ emailed: false })
    expect(saved().user_id).toBe(ID)
  })
  it('refuses the owner’s own account and bad input', async () => {
    found = { id: ID, confirmed: true, admin: true }
    expect((await managers({ action: 'invite', email: 'a@b.co' })).status).toBe(400)
    expect((await managers({ action: 'invite', email: 'nope' })).status).toBe(400)
    expect((await managers({ action: 'remove', id: '1&x=eq.2' })).status).toBe(400)
    expect(saved()).toBeUndefined()
  })
  it('shows who has a login code', async () => {
    const list = async () => ((await (await managers({ action: 'list' })).json()) as any).managers
    codes = [ID]; expect(await list()).toEqual([{ user_id: ID, login_code: true }])
    codes = []; expect((await list())[0].login_code).toBe(false)
    codes = null; expect((await list())[0].login_code).toBe(null) // migration 0020 not run
  })
  it('changes and removes one manager', async () => {
    expect((await managers({ action: 'set_edit', id: ID, can_edit: true })).status).toBe(200)
    expect((await managers({ action: 'remove', id: ID })).status).toBe(200)
    expect(calls.map((c) => [c.method, c.path])).toEqual([['PATCH', `/rest/v1/etsy_managers?user_id=eq.${ID}`], ['DELETE', `/rest/v1/etsy_managers?user_id=eq.${ID}`]])
  })
})
