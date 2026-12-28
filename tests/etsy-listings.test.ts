import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { plainTitle } from '../functions/_etsy-listings'
import { onRequestPost as adminEtsy } from '../functions/api/admin-etsy'

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', SITE_URL: 'https://site.test', ETSY_KEYSTRING: 'key', ETSY_SHARED_SECRET: 'shh' } as any
let admin: boolean, listing: any, inventory: any, writes: { method: string; path: string; body: string; type: string }[]
let copy: any, copyWorks: boolean
let refuse: (method: string) => number | undefined
let role: string | null, edits: any[], logStatus: number // the edit log

beforeEach(() => {
  admin = true; role = null; edits = []; logStatus = 200; writes = []; copy = null; copyWorks = true; refuse = () => undefined
  listing = { listing_id: 5, shop_id: 7, title: 'Bob&#39;s mug', state: 'active', quantity: 14, price: { amount: 2400, divisor: 100, currency_code: 'USD' }, views: 9, num_favorers: 3, url: 'https://www.etsy.com/listing/5', has_variations: false }
  inventory = { products: [{ product_id: 1, sku: 'MUG', is_deleted: false, property_values: [], offerings: [{ offering_id: 2, is_deleted: false, is_enabled: true, quantity: 14, readiness_state_id: 88, price: { amount: 2400, divisor: 100, currency_code: 'USD' } }] }], price_on_property: [], quantity_on_property: [], sku_on_property: [] }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init: any = {}) => {
    const url = new URL(String(input)), method = init.method || 'GET', reply = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status })
    if (url.pathname.endsWith('/rpc/is_admin')) return reply(admin)
    if (url.pathname.endsWith('/etsy_connection')) return reply([{ shop_id: 7, access_token: '42.a', refresh_token: '42.r', access_expires_at: new Date(Date.now() + 3600_000).toISOString(), needs_reconnect: false, version: 1 }])
    if (url.pathname.endsWith('/etsy_listings')) { copy = { at: url.search, ...JSON.parse(init.body) }; return new Response(null, { status: copyWorks ? 204 : 500 }) }
    if (url.pathname.endsWith('/rpc/etsy_role')) return reply(role)
    if (url.pathname.endsWith('/etsy_edits')) {
      if (logStatus !== 200) return reply({}, logStatus)
      if (method === 'POST') { edits.push({ id: edits.length + 1, ...JSON.parse(init.body) }); return reply([{ id: edits.length }]) }
      if (method === 'PATCH') { Object.assign(edits[Number(url.searchParams.get('id')!.slice(3)) - 1], JSON.parse(init.body)); return new Response(null, { status: 204 }) }
      return reply(edits.filter((e) => e.price_to !== undefined).reverse())
    }
    if (url.origin !== 'https://api.etsy.com') throw new Error(`unexpected ${url}`)
    const bad = refuse(method); if (bad) return reply({ error: 'secret detail' }, bad)
    if (method === 'GET') return reply(url.pathname.endsWith('/inventory') ? inventory : listing)
    writes.push({ method, path: url.pathname + url.search, body: init.body, type: init.headers['content-type'] })
    if (method === 'PATCH') { listing.title = new URLSearchParams(init.body).get('title'); return reply(listing) }
    const o = JSON.parse(init.body).products[0].offerings[0]
    Object.assign(inventory.products[0].offerings[0], { quantity: o.quantity, price: { amount: Math.round(o.price * inventory.products[0].offerings[0].price.divisor), divisor: inventory.products[0].offerings[0].price.divisor, currency_code: 'USD' } })
    return reply(inventory)
  })
})
afterEach(() => vi.restoreAllMocks())

const expected = { title: "Bob's mug", price: 2400, quantity: 14 }
const save = async (changes: unknown, more: object = {}) => {
  const r = (await adminEtsy({ request: new Request('https://site.test/api/admin/etsy', { method: 'POST', headers: { authorization: `Bearer h.${btoa(JSON.stringify({ sub: 'user-1', email: 'me@example.com' })).replace(/=/g, '')}.s` }, body: JSON.stringify({ action: 'update_listing', listing_id: 5, expected, changes, ...more }) }), env } as any)) as Response
  return { status: r.status, ...((await r.json()) as { listing?: any; error?: string }) }
}

describe('saving an Etsy listing', () => {
  it('is for admins only', async () => { admin = false; expect((await save({ price: 2600 })).status).toBe(403); expect(writes).toEqual([]) })
  it('changes the price and keeps the stock, SKU and processing profile', async () => {
    const r = await save({ price: 2650 })
    expect(r).toEqual({ status: 200, listing: { listing_id: 5, title: "Bob's mug", state: 'active', quantity: 14, price: 2650, currency: 'USD', views: 9, favorites: 3, url: 'https://www.etsy.com/listing/5' } })
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({ method: 'PUT', path: '/v3/application/listings/5/inventory?legacy=false', type: 'application/json' })
    expect(JSON.parse(writes[0].body)).toEqual({ products: [{ sku: 'MUG', property_values: [], offerings: [{ price: 26.5, quantity: 14, is_enabled: true, readiness_state_id: 88 }] }], price_on_property: [], quantity_on_property: [], sku_on_property: [], readiness_state_on_property: [] })
  })
  it('updates the synced copy after a save, and a problem there doesn’t undo the save', async () => {
    await save({ price: 2650 })
    expect(copy).toEqual({ at: '?listing_id=eq.5', title: "Bob's mug", state: 'active', quantity: 14, price: 2650 })
    copyWorks = false
    expect((await save({ price: 2700 }, { expected: { ...expected, price: 2650 } })).status).toBe(200)
  })
  it('brings back what Etsy has now when the screen was out of date, and saves nothing to Etsy', async () => {
    listing.quantity = inventory.products[0].offerings[0].quantity = 9
    const r = await save({ quantity: 20 })
    expect(r).toMatchObject({ status: 409, error: expect.stringContaining('stock changed'), listing: { quantity: 9, price: 2400 } })
    expect(copy).toMatchObject({ quantity: 9 })
    expect(writes).toEqual([])
  })
  it('changes only the title when only the title changed', async () => {
    expect((await save({ title: ' New & better mug ' })).listing.title).toBe('New & better mug')
    expect(writes).toEqual([{ method: 'PATCH', path: '/v3/application/shops/7/listings/5', body: 'title=New+%26+better+mug', type: 'application/x-www-form-urlencoded' }])
  })
  it('refuses when Etsy no longer matches the screen', async () => {
    inventory.products[0].offerings[0].quantity = 13 // one just sold
    const r = await save({ quantity: 20 })
    expect(r.status).toBe(409); expect(r.error).toContain('stock changed on Etsy')
    expect(writes).toEqual([])
    // A price change isn't blocked by the sale, and keeps the new stock
    expect((await save({ price: 2600 })).listing.quantity).toBe(13)
  })
  it('refuses variations, sold-out, expired and other shops’ listings', async () => {
    inventory.products.push(inventory.products[0])
    expect((await save({ price: 2600 })).error).toContain('variations')
    expect((await save({ title: 'Still fine' })).status).toBe(200)
    writes = []
    for (const s of ['sold_out', 'expired', 'removed']) { listing.state = s; expect((await save({ title: 'x' })).status).toBe(409) }
    listing.state = 'active'; listing.shop_id = 8
    expect((await save({ title: 'x' })).status).toBe(404)
    expect(writes).toEqual([])
  })
  it('refuses bad input before asking Etsy', async () => {
    for (const c of [{}, null, { state: 'inactive' }, { price: 0 }, { price: 1.5 }, { price: '26' }, { quantity: 0 }, { quantity: 1000 }, { title: ' ' }, { title: 'x'.repeat(141) }]) expect((await save(c)).status).toBe(400)
    expect((await save({ price: 2600 }, { expected: {} })).status).toBe(400)
    expect((await save({ price: 2600 }, { listing_id: '5/../6' })).status).toBe(400)
    expect(writes).toEqual([])
  })
  it('refuses cents in a currency without them', async () => {
    inventory.products[0].offerings[0].price = { amount: 24, divisor: 1, currency_code: 'JPY' }
    expect((await save({ price: 2650 })).status).toBe(400)
    expect((await save({ price: 2600 })).listing.price).toBe(2600)
  })
  it('says what was saved when only half went through, and never repeats Etsy’s own error', async () => {
    refuse = (m) => (m === 'PATCH' ? 400 : undefined)
    const r = await save({ price: 2600, title: 'New' })
    expect(r.status).toBe(409); expect(r.error).toMatch(/^The price and stock were saved, but the title wasn’t/)
    expect(r.error).not.toContain('secret')
    refuse = () => 403 // must not count as a break-in attempt
    expect((await save({ title: 'New' })).status).toBe(409)
  })
  it('records who changed what, and how it ended', async () => {
    await save({ price: 2600, quantity: 20 })
    expect(edits[0]).toEqual({ id: 1, user_id: 'user-1', email: 'me@example.com', by_owner: true, listing_id: 5, listing_title: "Bob's mug", currency: 'USD', price_from: 2400, price_to: 2600, quantity_from: 14, quantity_to: 20, outcome: 'saved' })
    refuse = (m) => (m === 'PATCH' ? 400 : undefined)
    await save({ price: 2700, title: 'New' }, { expected: { ...expected, price: 2600 } })
    expect(edits[1]).toMatchObject({ title_from: "Bob's mug", title_to: 'New', outcome: 'partly' })
    refuse = (m) => (m === 'PUT' ? 500 : undefined)
    await save({ price: 2800 }, { expected: { ...expected, price: 2700 } })
    refuse = (m) => (m === 'PUT' ? 400 : undefined)
    await save({ price: 2800 }, { expected: { ...expected, price: 2700 } })
    expect(edits.slice(2).map((e) => e.outcome)).toEqual(['unclear', 'failed'])
  })
  it('needs the owner’s confirmation for a big price change', async () => {
    for (const price of [240, 1680, 3120, 24000]) expect((await save({ price })).status).toBe(409)
    expect(writes).toEqual([]); expect(edits).toEqual([])
    expect((await save({ price: 1680 }, { confirm_big_price: true })).status).toBe(200)
  })
  it('refuses a manager’s big price change, also in small steps', async () => {
    admin = false; role = 'editor'
    expect((await save({ price: 3200 }, { confirm_big_price: true })).error).toContain('Ask the owner')
    expect((await save({ price: 2900 })).status).toBe(200)
    const at = (price: number) => ({ expected: { ...expected, price } })
    expect((await save({ price: 3200 }, at(2900))).error).toContain('Ask the owner')
    expect((await save({ price: 2000 }, at(2900))).error).toContain('Ask the owner')
    expect((await save({ price: 2300 }, at(2900))).status).toBe(200) // near the price it had this morning
    expect((await save({ price: 1650 }, at(2300))).error).toContain('Ask the owner') // under 30% from 2300, over it from 2400
    expect(edits.map((e) => [e.price_from, e.price_to, e.by_owner])).toEqual([[2400, 2900, false], [2900, 2300, false]])
    // A price set by the owner is the new starting point
    admin = true; await save({ price: 4000 }, { ...at(2300), confirm_big_price: true })
    admin = false; expect((await save({ price: 4500 }, at(4000))).status).toBe(200)
  })
  it('stops a manager after very many price edits in a day, which would hide the first price', async () => {
    admin = false; role = 'editor'
    edits = Array.from({ length: 200 }, () => ({ by_owner: false, price_from: 2400, price_to: 2400 }))
    expect((await save({ price: 2500 })).error).toContain('too many times')
    expect(writes).toEqual([])
    admin = true
    expect((await save({ price: 2500 })).status).toBe(200)
  })
  it('saves nothing for a manager when it can’t be recorded, but the owner can still edit', async () => {
    for (logStatus of [404, 500]) {
      admin = false; role = 'editor'
      expect((await save({ quantity: 20 })).status).toBe(503)
      expect(writes).toEqual([])
    }
    admin = true
    expect((await save({ quantity: 20 })).status).toBe(200)
  })
  it('reads titles that Etsy sends with character codes', () => {
    expect(plainTitle('&quot;A&quot; &amp; B&#39;s &#x2665; &nope; &amp;#39;')).toBe('"A" & B\'s ♥ &nope; &#39;')
  })
})
