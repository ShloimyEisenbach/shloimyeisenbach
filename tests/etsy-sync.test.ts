import { afterEach, describe, expect, it, vi } from 'vitest'

const access = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../functions/_etsy', async (original) => ({ ...(await original<object>()), getEtsyAccess: access.get }))
import { EtsyError } from '../functions/_etsy'
import { adRow, nextAds } from '../functions/_etsy-ads'
import { afterEtsySync } from '../functions/_etsy-after-sync'
import { LISTING_STATES, listingRow, MAX_PAGES, nextHistory, nextListings, nextOrders, orderRow, PAGE, runEtsySync, type Receipt } from '../functions/_etsy-sync'

const NOW = 1_800_000_000
/** Most requests per run: two per page, and four to look (twice), begin and finish. Ads use what is left over. */
const MOST = 2 * (MAX_PAGES.orders + MAX_PAGES.listings) + 4
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', ASSETS: { fetch } } as never
const usd = (amount: number, divisor = 100) => ({ amount, divisor, currency_code: 'USD' })
const receipt = {
  receipt_id: 1, status: 'Paid', is_paid: true, is_shipped: false, country_iso: 'US', created_timestamp: NOW - 5000, updated_timestamp: NOW - 4000,
  grandtotal: usd(1234), subtotal: usd(1000), total_shipping_cost: usd(234),
  name: 'Jane Buyer', buyer_email: 'jane@example.com', first_line: '1 Main St', formatted_address: 'Jane Buyer 1 Main St', message_from_buyer: 'please hurry', buyer_user_id: 555,
  transactions: [{ transaction_id: 7, listing_id: 9, title: 'Mom&#39;s mug', quantity: 2, price: usd(500), expected_ship_date: NOW + 100, variations: [{ formatted_value: 'Engrave: Jane' }] }],
}
const at = { run: 'r1', orders_since: NOW - 10000, orders_offset: 0, listings_state: 'expired', listings_offset: 0 }

/** Stands in for Etsy and Supabase; returns what the sync saved, by function name. */
function world({ place = at as typeof at | null, receipts = [receipt] as unknown[], receiptStatus = 200, status = [] as unknown[] | null, ads = null as unknown[] | null, ledger = [] as unknown[], ledgerStatus = 200 } = {}) {
  const saved: Record<string, any> = {}, asked: { url: URL; headers: any }[] = []
  vi.stubGlobal('fetch', vi.fn(async (u: string, init: RequestInit) => {
    const url = new URL(u)
    if (url.host === 'x.supabase.co') {
      const fn = url.pathname.split('/').pop()!
      if (fn === 'etsy_ads_sync') return ads ? Response.json(ads) : new Response('{}', { status: 404 }) // 404: migration 0022 hasn't been run
      if (!init.body) return status ? Response.json(status) : new Response('{}', { status: 403 })
      saved[fn] = JSON.parse(init.body as string)
      return fn === 'etsy_sync_finish' ? new Response(null, { status: 204 }) : Response.json(fn === 'etsy_sync_begin' ? place : true)
    }
    asked.push({ url, headers: init.headers })
    if (url.pathname.endsWith('/receipts')) return receiptStatus === 200 ? Response.json({ results: receipts }) : new Response('secret detail', { status: receiptStatus })
    if (url.pathname.endsWith('/ledger-entries')) return ledgerStatus === 200 ? Response.json({ results: ledger }) : new Response('secret detail', { status: ledgerStatus })
    return Response.json({ results: [{ listing_id: 9, title: 'Mug', price: usd(500), url: 'https://www.etsy.com/listing/9' }] })
  }))
  return { saved, asked }
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); access.get.mockReset() })

describe('etsy sync', () => {
  it('does nothing until Etsy is connected', async () => {
    access.get.mockResolvedValue(null)
    const { saved, asked } = world()
    await runEtsySync(env, NOW)
    expect(saved).toEqual({}); expect(asked).toEqual([])
  })
  it('records on the dashboard that Etsy needs a new sign-in', async () => {
    access.get.mockRejectedValue(new EtsyError('reconnect', 'x'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { saved, asked } = world()
    await runEtsySync(env, NOW)
    expect(saved.etsy_sync_status.last_error).toMatch(/sign in again/); expect(asked).toEqual([])
  })
  it('steps aside while another run is going', async () => {
    access.get.mockResolvedValue({ accessToken: 't', shopId: 77, apiKey: 'a:b' })
    const { saved, asked } = world({ place: null })
    await runEtsySync(env, NOW)
    expect(Object.keys(saved)).toEqual(['etsy_sync_begin']); expect(asked).toEqual([])
  })
  it('saves orders and listings with the place to continue from, and no buyer details', async () => {
    access.get.mockResolvedValue({ accessToken: 't', shopId: 77, apiKey: 'a:b' })
    const { saved, asked } = world()
    await runEtsySync(env, NOW)
    expect(asked[0].url.pathname).toBe('/v3/application/shops/77/receipts')
    expect(asked[0].url.searchParams.get('min_last_modified')).toBe(String(NOW - 10000))
    expect(asked[0].headers).toMatchObject({ 'x-api-key': 'a:b', authorization: 'Bearer t' })
    expect(saved.etsy_sync_save_orders).toMatchObject({ p_run: 'r1', p_done: true, p_offset: 0, p_since: NOW - 4001 })
    expect(saved.etsy_sync_save_listings).toMatchObject({ p_state: 'active', p_offset: 0, p_done: true })
    expect(saved.etsy_sync_finish.p_error).toBeNull()
    expect(JSON.stringify(saved)).not.toMatch(/Jane|jane@|Main St|hurry|555/)
  })
  it('still saves listings when orders fail, and keeps Etsy’s answer out of the message', async () => {
    access.get.mockResolvedValue({ accessToken: 't', shopId: 77, apiKey: 'a:b' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { saved } = world({ receiptStatus: 429 })
    await runEtsySync(env, NOW)
    expect(saved.etsy_sync_save_orders).toBeUndefined()
    expect(saved.etsy_sync_save_listings).toBeDefined()
    expect(saved.etsy_sync_finish.p_error).toMatch(/^Orders: .*request limit/)
    expect(saved.etsy_sync_finish.p_error).not.toContain('secret')
  })
  it('reads amounts, dates and titles', () => {
    expect(orderRow(receipt as Receipt)).toMatchObject({ status: 'paid', grand_total: 1234, item_count: 2, ship_country: 'US', ship_by: new Date((NOW + 100) * 1000).toISOString(), items: [{ title: "Mom's mug", price: 500 }] })
    expect(listingRow({ listing_id: 1, price: { amount: 1500, divisor: 1, currency_code: 'JPY' }, url: 'javascript:alert(1)' }, 'draft')).toMatchObject({ price: 150000, currency: 'JPY', state: 'draft', url: null })
  })
})

describe('etsy sync every 2 hours', () => {
  const ok = { accessToken: 't', shopId: 77, apiKey: 'a:b' }
  const ago = (min: number) => new Date((NOW - min * 60) * 1000).toISOString()
  it('leaves Etsy alone once this hour’s copy is complete', async () => {
    access.get.mockResolvedValue(ok)
    const { saved, asked } = world({ status: [{ shop_id: 77, orders_checked_at: ago(10), listings_checked_at: ago(10) }] })
    await runEtsySync(env, NOW)
    expect(saved).toEqual({}); expect(asked).toEqual([])
  })
  it('starts again two hours later, and for another shop', async () => {
    access.get.mockResolvedValue(ok)
    for (const status of [[{ shop_id: 77, orders_checked_at: ago(70), listings_checked_at: ago(70) }], [{ shop_id: 5, orders_checked_at: ago(1), listings_checked_at: ago(1) }]]) {
      const { saved } = world({ status })
      await runEtsySync(env, NOW)
      expect(saved.etsy_sync_save_orders).toBeDefined(); expect(saved.etsy_sync_save_listings).toBeDefined()
    }
  })
  it('repeats only the half that failed', async () => {
    access.get.mockResolvedValue(ok)
    const { saved } = world({ status: [{ shop_id: 77, orders_checked_at: null, listings_checked_at: ago(10) }] })
    await runEtsySync(env, NOW)
    expect(saved.etsy_sync_save_orders).toBeDefined(); expect(saved.etsy_sync_save_listings).toBeUndefined()
  })
  it('runs once an hour at most when the status can’t be read', async () => {
    access.get.mockResolvedValue(ok)
    const hour = NOW - (NOW % 3600)
    let w = world({ status: null }); await runEtsySync(env, hour); expect(w.asked.length).toBeGreaterThan(0)
    w = world({ status: null }); await runEtsySync(env, hour + 600); expect(w.asked).toEqual([])
  })
  it('imports a whole shop over a few tries, within Cloudflare’s 50 requests per run', async () => {
    access.get.mockResolvedValue(ok)
    const shopOrders = Array.from({ length: 730 }, (_, i) => ({ receipt_id: i, created_timestamp: NOW - 100000 + i * 60, updated_timestamp: NOW - 100000 + i * 60 }))
    const shopListings: Record<string, number> = { active: 620, sold_out: 10, inactive: 0, draft: 3, expired: 50 }
    const orders = new Set<number>(), listings = new Set<string>()
    const place = { orders_since: 0, orders_offset: 0, listings_state: 'active', listings_offset: 0 }
    const status = { shop_id: 77, orders_checked_at: null as string | null, listings_checked_at: null as string | null }
    const ads = { checked_at: null as string | null, since: 0, skip: 0 }, spent = new Set<number>()
    const lines = Array.from({ length: 1300 }, (_, i) => ({ entry_id: i, created_timestamp: NOW - 170 * 86400 + i * 11000, amount: -100, ledger_type: i % 5 ? 'transaction' : 'prolist' }))
    let clock = NOW, requests = 0
    vi.stubGlobal('fetch', vi.fn(async (u: string, init: RequestInit) => {
      requests++
      const url = new URL(u), q = url.searchParams, fn = url.pathname.split('/').pop()!
      if (url.host !== 'x.supabase.co') {
        const from = Number(q.get('offset')), n = Number(q.get('limit'))
        if (fn === 'ledger-entries') return Response.json({ results: lines.filter((l) => l.created_timestamp >= Number(q.get('min_created')) && l.created_timestamp <= Number(q.get('max_created'))).slice(from, from + n) })
        if (fn === 'receipts') return Response.json({ results: shopOrders.filter((o) => o.updated_timestamp >= Number(q.get('min_last_modified'))).slice(from, from + n) })
        return Response.json({ results: Array.from({ length: shopListings[q.get('state')!] }, (_, i) => ({ listing_id: i, state: q.get('state') })).slice(from, from + n) })
      }
      if (fn === 'etsy_ads_sync') return Response.json([ads])
      if (!init.body) return Response.json([status])
      const b = JSON.parse(init.body as string), at = new Date(clock * 1000).toISOString()
      if (fn === 'etsy_sync_begin') return Response.json({ run: 'r', ...place })
      if (fn === 'etsy_sync_save_orders') { b.p_rows.forEach((o: any) => orders.add(o.receipt_id)); Object.assign(place, { orders_since: b.p_since, orders_offset: b.p_offset }); if (b.p_done) status.orders_checked_at = at }
      if (fn === 'etsy_sync_save_listings') { b.p_rows.forEach((l: any) => listings.add(l.state + l.listing_id)); Object.assign(place, { listings_state: b.p_state, listings_offset: b.p_offset }); if (b.p_done) status.listings_checked_at = at }
      if (fn === 'etsy_sync_save_ads') { b.p_rows.forEach((r: any) => spent.add(r.entry_id)); Object.assign(ads, { since: b.p_since, skip: b.p_skip }); if (b.p_done) ads.checked_at = at }
      return fn === 'etsy_sync_finish' ? new Response(null, { status: 204 }) : Response.json(true)
    }))
    for (let tries = 0; tries < 7; tries++, clock += 600) { // the six tries in one hour, and one more look
      requests = 0
      await runEtsySync(env, clock)
      expect(requests).toBeLessThanOrEqual(MOST)
    }
    expect(orders.size).toBe(730); expect(listings.size).toBe(683)
    expect(spent.size).toBe(lines.filter((l) => l.ledger_type === 'prolist' && l.created_timestamp <= NOW).length)
    expect(requests).toBe(2) // finished: the last try only looked at the two places
    expect(MOST).toBeLessThan(40) // leaves room for renewing the sign-in
  })
})

describe('etsy sync paging', () => {
  const page = (n: number, t: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ receipt_id: i, updated_timestamp: t(i) }))
  it('moves forward by change time', () => {
    expect(nextOrders(page(PAGE, (i) => 1000 + i), 500, 0, NOW)).toEqual({ since: 1000 + PAGE - 2, offset: 0, done: false })
  })
  it('counts rows when a whole page changed in the same second', () => {
    const a = nextOrders(page(PAGE, () => 1000), 500, 0, NOW)
    expect(a).toEqual({ since: 999, offset: 0, done: false })
    expect(nextOrders(page(PAGE, () => 1000), 999, 0, NOW)).toEqual({ since: 999, offset: PAGE / 2, done: false })
  })
  it('reads every order of a bulk update, even when some change again between runs', () => {
    const shop = page(130, () => 1000), seen = new Set<number>()
    let at = { since: 500, offset: 0, done: false }
    for (let run = 0; !at.done; run++) {
      expect(run).toBeLessThan(20)
      const found = shop.filter((r) => r.updated_timestamp >= at.since).sort((a, b) => a.updated_timestamp - b.updated_timestamp || a.receipt_id - b.receipt_id).slice(at.offset, at.offset + PAGE)
      found.forEach((r) => seen.add(r.receipt_id))
      at = nextOrders(found, at.since, at.offset, NOW)
      for (const i of [0, 1, 2]) shop[run * 3 + i].updated_timestamp = 1100 + run
    }
    expect(seen.size).toBe(130)
  })
  it('re-reads the last minutes, also after full pages of recent changes', () => {
    const busy = nextOrders(page(PAGE, (i) => NOW - 100 + i), 500, 0, NOW)
    expect(nextOrders(page(3, () => NOW - 51), busy.since, busy.offset, NOW)).toEqual({ since: NOW - 600, offset: 0, done: true })
    expect(nextOrders(page(1, () => NOW), 500, 0, NOW)).toEqual({ since: NOW - 600, offset: 0, done: true })
    expect(nextOrders([], 500, PAGE, NOW)).toEqual({ since: 500, offset: 0, done: true })
  })
  it('goes back through older orders, newest first', () => {
    const old = (n: number, t: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ receipt_id: i, created_timestamp: t(i) }))
    expect(nextHistory(old(PAGE, (i) => 5000 - i), 9000, 0)).toEqual({ until: 5000 - PAGE + 2, offset: 0 })
    expect(nextHistory(old(PAGE, () => 8999), 9000, 0)).toEqual({ until: 9000, offset: PAGE })
    expect(nextHistory(old(3, () => 5000), 9000, 0)).toEqual({ until: null, offset: 0 })
  })
  it('goes through every listing state, then starts over', () => {
    let s = { state: LISTING_STATES[0], offset: 0, done: false }
    s = nextListings(PAGE, s.state, 0); expect(s).toEqual({ state: 'active', offset: PAGE, done: false })
    const seen: string[] = []
    do { seen.push(s.state); s = nextListings(0, s.state, 0) } while (!s.done)
    expect(seen).toEqual(LISTING_STATES); expect(s.state).toBe('active')
  })
})

describe('sync now', () => {
  const ok = { accessToken: 't', shopId: 77, apiKey: 'a:b' }
  const ago = (sec: number) => new Date((NOW - sec) * 1000).toISOString()
  const row = (o: object) => [{ shop_id: 77, last_run_at: ago(1000), last_error: null, orders_checked_at: ago(1000), listings_checked_at: ago(1000), ...o }]
  const press = () => runEtsySync(env, NOW, true)
  it('copies right away, although the timer wouldn’t yet', async () => {
    access.get.mockResolvedValue(ok)
    world({ status: row({}) }); expect(await runEtsySync(env, NOW)).toMatchObject({ complete: true, orders: 0 })
    const { asked } = world({ status: row({}) })
    expect(await press()).toEqual({ state: 'ran', complete: true, orders: 1, listings: 1, errors: [] })
    expect(asked).toHaveLength(2)
  })
  it('doesn’t ask Etsy again within 5 minutes of a complete copy, or 30 seconds of a failed one', async () => {
    access.get.mockResolvedValue(ok)
    let w = world({ status: row({ orders_checked_at: ago(100), listings_checked_at: ago(90) }) })
    expect(await press()).toEqual({ state: 'recent', wait: 200 }); expect(w.asked).toEqual([])
    w = world({ status: row({ last_run_at: ago(10), last_error: 'x' }) })
    expect(await press()).toEqual({ state: 'failed', error: expect.stringMatching(/^The last sync failed\. x .*20 seconds/) }); expect(w.asked).toEqual([])
    w = world({ status: row({ last_run_at: ago(40), last_error: 'x' }) })
    expect(await press()).toMatchObject({ state: 'ran' })
  })
  it('doesn’t repeat a failed sign-in renewal right away', async () => {
    access.get.mockRejectedValue(new EtsyError('unavailable', 'x'))
    world({ status: row({ last_run_at: ago(10), last_error: 'x' }) })
    expect(await press()).toMatchObject({ state: 'failed' }); expect(access.get).not.toHaveBeenCalled()
  })
  it('says another run is going, rather than repeating the error from before it', async () => {
    access.get.mockResolvedValue(ok)
    const { asked } = world({ status: row({ last_run_at: ago(10), last_error: 'x', run_until: ago(-290) }) })
    expect(await press()).toEqual({ state: 'busy' }); expect(asked).toEqual([])
  })
  it('continues a copy without repeating the part that is finished', async () => {
    access.get.mockResolvedValue(ok)
    world({ status: row({ orders_checked_at: ago(5) }) })
    expect(await press()).toMatchObject({ complete: true, orders: 0, listings: 1 })
  })
  it('says when more runs are needed, when another run is going, and what went wrong', async () => {
    access.get.mockResolvedValue(ok)
    world({ status: row({}), place: { ...at, listings_state: 'active' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const full = Array.from({ length: PAGE }, (_, i) => ({ receipt_id: i, created_timestamp: NOW - 50, updated_timestamp: NOW - 500 + i }))
    world({ status: row({}), receipts: full }); expect(await press()).toMatchObject({ state: 'ran', complete: false, orders: 3 * PAGE })
    world({ status: row({}), place: null }); expect(await press()).toEqual({ state: 'busy' })
    world({ status: row({}), receiptStatus: 429 }); expect(await press()).toMatchObject({ complete: false, errors: [expect.stringContaining('request limit')] })
    access.get.mockRejectedValue(new EtsyError('reconnect', 'x')); expect(await press()).toMatchObject({ state: 'failed', error: expect.stringContaining('sign in again') })
    access.get.mockResolvedValue(null); expect(await press()).toEqual({ state: 'not_connected' })
  })
})

describe('older orders', () => {
  const ok = { accessToken: 't', shopId: 77, apiKey: 'a:b' }
  const DAY = 86400
  /** A shop with 2 orders a day for 500 days, whose last 180 days have been copied. */
  function shop({ orders = true, failing = false } = {}) {
    const all = Array.from({ length: 1000 }, (_, i) => ({ receipt_id: i, created_timestamp: NOW - i * DAY / 2, updated_timestamp: NOW - i * DAY / 2 }))
    const got = new Set<number>(), checked = new Date((NOW - 100) * 1000).toISOString()
    const status: any = { shop_id: 77, last_error: null, orders_checked_at: orders ? checked : null, listings_checked_at: checked, history_until: NOW - 179 * DAY }
    const place: any = { orders_since: NOW - 600, orders_offset: 0, listings_state: 'active', listings_offset: 0, history_until: status.history_until, history_offset: 0 }
    const asked: URLSearchParams[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string, init: RequestInit) => {
      const url = new URL(u), q = url.searchParams, fn = url.pathname.split('/').pop()!
      if (url.host !== 'x.supabase.co') {
        asked.push(q)
        if (failing) return new Response('', { status: 429 })
        const min = Number(q.get('min_created') ?? 0), max = Number(q.get('max_created') ?? NOW), changed = Number(q.get('min_last_modified') ?? 0), from = Number(q.get('offset'))
        return Response.json({ results: all.filter((o) => o.created_timestamp >= min && o.created_timestamp <= max && o.updated_timestamp >= changed).slice(from, from + PAGE) })
      }
      if (fn === 'etsy_ads_sync') return new Response('{}', { status: 404 }) // 0022 hasn't been run
      if (!init.body) return Response.json([status])
      const b = JSON.parse(init.body as string)
      if (fn === 'etsy_sync_begin') return Response.json({ run: 'r', ...place })
      if (fn === 'etsy_sync_save_history') { b.p_rows.forEach((o: any) => got.add(o.receipt_id)); place.history_until = status.history_until = b.p_until; place.history_offset = b.p_offset }
      return fn === 'etsy_sync_finish' ? new Response(null, { status: 204 }) : Response.json(true)
    }))
    return { got, asked, status, place }
  }
  it('copies the rest of the year over several runs, then stops asking', async () => {
    access.get.mockResolvedValue(ok)
    const w = shop()
    expect(await runEtsySync(env, NOW)).toMatchObject({ complete: false, orders: MAX_PAGES.orders * PAGE })
    expect(w.asked).toHaveLength(MAX_PAGES.orders)
    expect(await runEtsySync(env, NOW + 600)).toMatchObject({ complete: true, errors: [] })
    expect([...w.got].sort((a, b) => a - b)).toEqual(Array.from({ length: 382 }, (_, i) => 358 + i)) // 179 to 370 days ago
    const before = w.asked.length
    expect(await runEtsySync(env, NOW + 1200)).toMatchObject({ complete: true, orders: 0 }); expect(w.asked).toHaveLength(before)
  })
  it('is continued by "Sync now", even if the rest was just copied', async () => {
    access.get.mockResolvedValue(ok)
    const w = shop()
    let rounds = 0
    for (let r = await runEtsySync(env, NOW, true); r.state === 'ran' && !r.complete; r = await runEtsySync(env, NOW, true)) expect(++rounds).toBeLessThan(10)
    expect(w.got.size).toBe(383) // the order placed exactly 370 days ago still counts here
    expect(await runEtsySync(env, NOW, true)).toMatchObject({ state: 'recent' })
  })
  it('stays within the order pages of a run, and waits when Etsy has a problem', async () => {
    access.get.mockResolvedValue(ok)
    let w = shop({ orders: false })
    await runEtsySync(env, NOW)
    expect(w.asked).toHaveLength(MAX_PAGES.orders); expect(w.asked[0].has('min_last_modified')).toBe(true); expect(w.asked[1].has('max_created')).toBe(true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    w = shop({ orders: false, failing: true })
    expect(await runEtsySync(env, NOW)).toMatchObject({ complete: false }); expect(w.asked).toHaveLength(1)
  })
  it('does nothing extra until 0021 has been run', async () => {
    access.get.mockResolvedValue(ok)
    const w = shop(); delete w.status.history_until; delete w.place.history_until
    expect(await runEtsySync(env, NOW)).toMatchObject({ complete: true, orders: 0 }); expect(w.asked).toHaveLength(0)
  })
})

describe('etsy ads', () => {
  const ok = { accessToken: 't', shopId: 77, apiKey: 'a:b' }
  const ago = (sec: number) => new Date((NOW - sec) * 1000).toISOString()
  const line = (o: object) => ({ entry_id: 1, amount: -250, currency: 'USD', created_timestamp: NOW - 60, reference_id: '42', ...o })
  it('keeps only what ads cost, with refunds below zero', () => {
    expect(adRow(line({ ledger_type: 'prolist' }))).toEqual({ entry_id: 1, kind: 'etsy_ads', cost: 250, currency: 'USD', reference_id: null, charged_at: ago(60) })
    expect(adRow(line({ description: 'offsite_ads_fee' }))).toMatchObject({ kind: 'offsite_ads', cost: 250, reference_id: 42 })
    expect(adRow(line({ ledger_type: 'offsite_ads_fee_refund', amount: 250 }))).toMatchObject({ kind: 'offsite_ads', cost: -250, reference_id: null })
    for (const ledger_type of ['transaction', 'PAYMENT_GROSS', 'DISBURSE2', 'shipping_labels']) expect(adRow(line({ ledger_type }))).toBeNull()
  })
  it('goes through the days in stretches Etsy accepts, then re-reads only the last two', () => {
    const day = 86400
    expect(nextAds(100, NOW - 40 * day, 0, NOW)).toEqual({ since: NOW - 40 * day, skip: 100, done: false })
    expect(nextAds(3, NOW - 40 * day, 100, NOW)).toEqual({ since: NOW - 25 * day, skip: 0, done: false })
    expect(nextAds(0, NOW - 10 * day, 0, NOW)).toEqual({ since: NOW - 2 * day, skip: 0, done: true })
    expect(nextAds(0, NOW - day, 0, NOW)).toEqual({ since: NOW - day, skip: 0, done: true })
  })
  it('saves the charges and drops the rest of the payment account', async () => {
    access.get.mockResolvedValue(ok)
    const { saved, asked } = world({ status: [{ shop_id: 77, orders_checked_at: ago(10), listings_checked_at: ago(10) }], ads: [{ checked_at: ago(7200), since: NOW - 86400, skip: 0 }], ledger: [line({ ledger_type: 'prolist' }), line({ entry_id: 2, ledger_type: 'PAYMENT_GROSS', amount: 9999 })] })
    await runEtsySync(env, NOW)
    expect(asked.map((a) => a.url.pathname)).toEqual(['/v3/application/shops/77/payment-account/ledger-entries'])
    expect(saved.etsy_sync_save_ads).toMatchObject({ p_run: 'r1', p_done: true, p_rows: [{ entry_id: 1, cost: 250 }] })
    expect(JSON.stringify(saved)).not.toContain('9999')
  })
  it('saves a line once when two stretches of days both return it', async () => {
    access.get.mockResolvedValue(ok)
    const { saved, asked } = world({ status: [{ shop_id: 77 }], ads: [{ checked_at: null, since: NOW - 20 * 86400, skip: 0 }], ledger: [line({ ledger_type: 'prolist' })] })
    await runEtsySync(env, NOW)
    expect(asked.filter((a) => a.url.pathname.endsWith('/ledger-entries'))).toHaveLength(2)
    expect(saved.etsy_sync_save_ads.p_rows).toHaveLength(1)
  })
  it('keeps its place between runs when the oldest days are too busy for one run', async () => {
    access.get.mockResolvedValue(ok)
    const lines = Array.from({ length: 1000 }, (_, i) => ({ ...line({ ledger_type: 'prolist' }), entry_id: i, created_timestamp: NOW - 175 * 86400 + i }))
    let ads = { checked_at: null as string | null, since: 0, skip: 0 }, clock = NOW
    const seen = new Set<number>()
    vi.stubGlobal('fetch', vi.fn(async (u: string, init: RequestInit) => {
      const url = new URL(u), q = url.searchParams, fn = url.pathname.split('/').pop()!, time = new Date(clock * 1000).toISOString()
      if (fn === 'etsy_ads_sync') return Response.json([ads])
      if (fn === 'etsy_sync_status') return Response.json([{ shop_id: 77, orders_checked_at: time, listings_checked_at: time }])
      if (fn === 'ledger-entries') return Response.json({ results: lines.filter((l) => l.created_timestamp >= Number(q.get('min_created')) && l.created_timestamp <= Number(q.get('max_created'))).slice(Number(q.get('offset')), Number(q.get('offset')) + 100) })
      if (fn === 'etsy_sync_begin') return Response.json(at)
      const b = JSON.parse(init.body as string)
      if (fn === 'etsy_sync_save_ads') { b.p_rows.forEach((r: any) => seen.add(r.entry_id)); ads = { since: b.p_since, skip: b.p_skip, checked_at: b.p_done ? time : null } }
      return Response.json(true)
    }))
    for (let tries = 0; tries < 6; tries++, clock += 600) await runEtsySync(env, clock)
    expect(seen.size).toBe(1000); expect(ads.checked_at).not.toBeNull()
  })
  it('still copies orders and listings when the payment account can’t be read', async () => {
    access.get.mockResolvedValue(ok)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { saved } = world({ ads: [], ledgerStatus: 400 })
    expect(await runEtsySync(env, NOW)).toMatchObject({ complete: false, orders: 1, listings: 1, errors: [expect.stringMatching(/^Ads: /)] })
    expect(saved.etsy_sync_save_ads).toBeUndefined(); expect(saved.etsy_sync_finish.p_error).not.toContain('secret')
  })
  it('lets “Sync now” go on until ads are finished too', async () => {
    access.get.mockResolvedValue(ok)
    const status = [{ shop_id: 77, last_run_at: ago(20), last_error: null, orders_checked_at: ago(20), listings_checked_at: ago(20) }]
    world({ status, ads: [{ checked_at: null, since: NOW - 40 * 86400, skip: 0 }] })
    expect(await runEtsySync(env, NOW, true)).toMatchObject({ state: 'ran', complete: true, orders: 0 })
    world({ status, ads: [{ checked_at: ago(20), since: NOW, skip: 0 }] })
    expect(await runEtsySync(env, NOW, true)).toEqual({ state: 'recent', wait: 280 })
    world({ status }) // before migration 0022
    expect(await runEtsySync(env, NOW, true)).toEqual({ state: 'recent', wait: 280 })
  })
})

describe('the 50 requests Cloudflare allows per run', () => {
  const RENEW = 4 // what getEtsyAccess, replaced here, needs to renew the sign-in: read, reserve, ask Etsy, save
  it('are enough for orders, older orders, listings, ads and the steps after a sync together', async () => {
    access.get.mockResolvedValue({ accessToken: 't', shopId: 77, apiKey: 'a:b' })
    const full = (n: number) => Array.from({ length: n }, (_, i) => ({ receipt_id: i, listing_id: i, entry_id: i, created_timestamp: NOW - i, updated_timestamp: NOW - 5000 + i }))
    const seen = new Set<string>()
    for (const orderPages of [0, 1, 3, 99]) for (const listingPages of [0, 1, 5, 99]) for (const manual of [false, true]) {
      let requests = 0, receipts = 0, listings = 0
      vi.stubGlobal('fetch', vi.fn(async (u: string, init: RequestInit) => {
        requests++
        const url = new URL(u), fn = url.pathname.split('/').pop()!
        if (url.host !== 'x.supabase.co') {
          if (fn === 'ledger-entries') { seen.add('ads'); return Response.json({ results: full(100) }) }
          if (url.searchParams.has('max_created')) { seen.add('older'); return Response.json({ results: full(PAGE) }) }
          if (fn === 'receipts') return Response.json({ results: receipts++ < orderPages ? full(PAGE) : [] })
          return Response.json({ results: listings++ < listingPages ? full(PAGE) : [] })
        }
        if (fn === 'etsy_ads_sync') return Response.json([{ checked_at: null, since: 0, skip: 0 }])
        if (!init.body) return Response.json([{ shop_id: 77, last_run_at: null, last_error: null, run_until: null, orders_checked_at: null, listings_checked_at: null, history_until: NOW - 179 * 86400 }])
        if (fn === 'etsy_sync_begin') return Response.json({ ...at, listings_state: 'active', history_until: NOW - 179 * 86400, history_offset: 0 })
        return fn === 'etsy_sync_finish' ? new Response(null, { status: 204 }) : Response.json(true)
      }))
      await afterEtsySync(env, await runEtsySync(env, NOW, manual))
      expect(requests + RENEW, `${orderPages} order and ${listingPages} listing pages`).toBeLessThanOrEqual(42)
    }
    expect([...seen].sort()).toEqual(['ads', 'older'])
  })
})
