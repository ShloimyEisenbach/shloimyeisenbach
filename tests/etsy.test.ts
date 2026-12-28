import { describe, expect, it } from 'vitest'
import { canEdit, checkDraft, isLate, isLow, money, niceMax, orderState, sampleShop, summarize, toDraft, type EtsyListing, type EtsyOrder } from '../src/admin/etsy/data'

const now = new Date(2026, 11, 28, 14, 0)
const order = (daysAgo: number, amount: number, extra: Partial<EtsyOrder> = {}): EtsyOrder => ({
  receipt_id: 1, ordered_at: new Date(2026, 11, 28 - daysAgo, 9, 0).toISOString(), status: 'completed', is_paid: true, is_shipped: true, ship_by: null, ship_country: 'US',
  subtotal: amount, shipping_total: 100, currency: 'USD', items: [{ listing_id: 1, title: 'A', quantity: 2 }], ...extra,
})

describe('Etsy summary', () => {
  it('counts today through the first day of the period, skips canceled and unpaid orders and compares with the period before', () => {
    const s = summarize([order(0, 900), order(6, 1900), order(7, 900), order(1, 5000, { status: 'canceled' }), order(1, 5000, { status: 'open', is_paid: false, is_shipped: false })], 7, now)
    expect(s).toMatchObject({ revenue: 3000, orders: 2, average: 1500, change: 200 })
    expect(s.buckets).toHaveLength(7)
    expect(s.buckets[0].revenue).toBe(2000)
    expect(s.buckets[6].revenue).toBe(1000)
    expect(s.sold).toEqual([{ listing_id: 1, title: 'A', n: 4 }])
  })
  it('handles a shop with no orders', () => {
    expect(summarize([], 30, now)).toMatchObject({ revenue: 0, orders: 0, average: 0, change: null, sold: [] })
  })
  it('uses weekly bars for 12 weeks and they add up to the total', () => {
    const s = summarize(sampleShop(now).orders, 84, now)
    expect(s.buckets).toHaveLength(12)
    expect(s.buckets.reduce((n, b) => n + b.revenue, 0)).toBe(s.revenue)
  })
})

describe('Etsy helpers', () => {
  it('marks an open order late only after its ship-by day has passed', () => {
    const due = (d: number) => order(5, 100, { status: 'paid', is_shipped: false, ship_by: new Date(2026, 11, d, 9).toISOString() })
    expect(isLate(due(27), now)).toBe(true)
    expect(isLate(due(28), now)).toBe(false)
    expect(isLate({ ...due(27), is_shipped: true }, now)).toBe(false)
  })
  it('flags low stock on active listings only', () => {
    const l: EtsyListing = { listing_id: 1, title: 'A', state: 'active', quantity: 3, price: 1, currency: 'USD', views: 0, favorites: 0, url: null }
    expect(isLow(l)).toBe(true)
    expect(isLow({ ...l, quantity: 4 })).toBe(false)
    expect(isLow({ ...l, state: 'draft' })).toBe(false)
  })
  it('formats hundredths', () => {
    expect(money(2450, 'USD')).toBe('$24.50')
    expect(money(120000, 'USD', true)).toBe('$1,200')
  })
  it('rounds the chart top up', () => { expect([niceMax(0), niceMax(3100), niceMax(100), niceMax(8200)]).toEqual([100, 4000, 100, 10000]) })
})

describe('Etsy listing edits', () => {
  const l: EtsyListing = { listing_id: 1, title: 'Mug', state: 'active', quantity: 5, price: 2400, currency: 'USD', views: 0, favorites: 0, url: null }
  const check = (d: Partial<ReturnType<typeof toDraft>>) => checkDraft(l, { ...toDraft(l), ...d })
  it('sends only the fields that changed', () => {
    expect(check({}).changed).toBe(false)
    expect(check({ price: '24', title: ' Mug ', quantity: '05' })).toMatchObject({ changes: {}, changed: false, errors: {} })
    expect(check({ price: '25.5' }).changes).toEqual({ price: 2550 })
    expect(check({ quantity: '7', title: 'Big mug' }).changes).toEqual({ title: 'Big mug', quantity: 7 })
  })
  it('refuses values that are empty, unclear or out of range', () => {
    for (const price of ['', '0', '-5', '1,50', '2.345', '1e3', 'abc']) expect(check({ price })).toMatchObject({ changed: false, errors: { price: expect.any(String) } })
    for (const quantity of ['', '0', '-1', '2.5', '1000']) expect(check({ quantity })).toMatchObject({ changed: false, errors: { quantity: expect.any(String) } })
    expect(check({ title: '  ' }).errors.title).toBeTruthy()
    expect(check({ title: 'x'.repeat(141) }).errors.title).toBeTruthy()
  })
  it('asks for an extra tick on big price changes, up or down', () => {
    expect([check({ price: '2.40' }).bigPrice, check({ price: '240' }).bigPrice, check({ price: '26' }).bigPrice, check({ quantity: '9' }).bigPrice]).toEqual([true, true, false, false])
  })
  it('leaves sold-out and expired listings to Etsy', () => {
    expect((['active', 'draft', 'inactive', 'sold_out', 'expired'] as const).map((state) => canEdit({ ...l, state }))).toEqual([true, true, true, false, false])
  })
})

describe('Etsy sample shop', () => {
  it('is the same every time, never dated in the future, and labelled as sample', () => {
    const a = sampleShop(now)
    expect(a).toEqual(sampleShop(now))
    expect(a.orders.every((o) => new Date(o.ordered_at) <= now)).toBe(true)
    expect(a.listings.every((l) => l.title.startsWith('Sample'))).toBe(true)
    expect(a.orders.some((o) => orderState(o) === 'open')).toBe(true)
  })
})
