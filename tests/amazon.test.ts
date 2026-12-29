import { describe, expect, it } from 'vitest'
import { adsOf, adsPeriod, compare, lastMove, linkAsin, planDays, readAdsFile, readPriceFile, readSalesFile, tasks, type Book, type Price } from '@/admin/amazon/data'

const A = 'B0SAMPLE01', R = 'B0RIVAL001', T = '2026-12-29'
const head = '"(Child) ASIN","Title","Sessions - Total","Sessions - Total - B2B","Units Ordered","Unit Session Percentage","Ordered Product Sales"'
const sales = (sessions: string, units: string, usp: string, money: string) => `\uFEFF${head}\n"${A}","Sheets, queen","${sessions}","9","${units}","${usp}","${money}"`
const price = (day: string, p: number | null, more: Partial<Price> = {}): Price => ({ day, asin: R, price: p, shipping: null, coupon: null, coupon_type: null, source: 'typed', checked_at: '', ...more })
const day = (kind: 'sales' | 'ads', d: string) => ({ kind, day: d, source: 'upload' as const, window_days: kind === 'ads' ? 7 : null, hash: null, saved_at: '' })
const book = (x: Partial<Book> = {}): Book => ({ products: [{ asin: A, slot: 1, name: 'Queen white sheets', target_acos: 25 }], competitors: [{ id: 'c', product: A, slot: 1, asin: R, name: 'Queen white competitor' }], sales: [], ads: [], days: [], prices: [], sync: [], done: [], ...x })
const week = (now: object, before: object) => book({ days: [day('sales', '2026-12-28'), day('sales', '2026-12-21')], sales: [{ day: '2026-12-28', asin: A, sales: 142966, units: 34, sessions: 340, usp: 10, ...now }, { day: '2026-12-21', asin: A, sales: 209950, units: 50, sessions: 357, usp: 14, ...before }] })

describe('uploads', () => {
  it('reads the sales report, and keeps blanks blank', () => {
    expect(readSalesFile(sales('1,340', '34', '10.00%', '$1,429.66'), T).rows).toEqual([{ day: '', asin: A, sales: 142966, units: 34, sessions: 1340, usp: 10 }])
    expect(readSalesFile(sales('', '', '', ''), T).rows[0]).toMatchObject({ sales: null, units: null, sessions: null, usp: null })
  })
  it('explains the wrong file', () => {
    expect(() => readAdsFile(sales('1', '1', '1%', '$1'), T)).toThrow(/sales report/)
    expect(() => readSalesFile('Advertised ASIN,Spend\nx,1', T)).toThrow(/ads report/)
    expect(() => readAdsFile(`Start Date,End Date,Advertised ASIN,Spend,7 Day Total Sales \nDec 1 2026,Dec 7 2026,${A},1,1`, T)).toThrow(/Daily/)
  })
  it('adds campaigns up per day, in the old and the new column names', () => {
    const want = [{ day: '2026-12-28', asin: A, spend: 300, sales: 1000 }]
    expect(readAdsFile(`Date,Advertised ASIN,Spend,7 Day Total Sales \n2026-12-28,${A},$1.00,$10.00\n2026-12-28,${A},$2.00,$0.00`, T)).toMatchObject({ rows: want, window: 7 })
    expect(readAdsFile(`Date,Advertised product ID,Total cost,Sales,Budget currency\n2026-12-28,${A},3,10,USD`, T).rows).toEqual(want)
  })
  it('recognizes the same report again, also in another order or for another day', () => {
    const rows: { day: string; asin: string; sales: number }[] = [{ day: '2026-12-28', asin: A, sales: 1 }, { day: '2026-12-28', asin: R, sales: 2 }], h = planDays(rows, 'sales', []).hashes['2026-12-28'], saved = [{ ...day('sales', '2026-12-28'), hash: h }]
    expect(planDays([...rows].reverse(), 'sales', saved)).toMatchObject({ same: ['2026-12-28'], add: [], replace: [] })
    expect(planDays([{ ...rows[0], sales: 9 }] as typeof rows, 'sales', saved).replace).toEqual(['2026-12-28'])
    expect(planDays(rows.map((r) => ({ ...r, day: '2026-12-27' })), 'sales', saved).twin).toBe('2026-12-28')
  })
  it('reads competitor prices only for saved competitors', () => {
    const f = readPriceFile(`ASIN,Price,Shipping,Coupon\n${R},$37.99,free,10%\nB0UNKNOWN1,1,,\n${R},oops,,`, new Set([R]), T)
    expect(f).toEqual({ rows: [{ day: T, asin: R, price: 3799, shipping: 0, coupon: 10, coupon_type: 'percent' }], unknown: ['B0UNKNOWN1'], bad: 1 })
    expect(linkAsin('https://www.amazon.com/Queen-Sheets/dp/B0RIVAL001?th=1')).toBe(R)
  })
})

describe('today’s tasks', () => {
  it('says what changed, why it matters and what to check', () => {
    const [t] = tasks({ ...week({}, {}), prices: [price('2026-12-25', 4499), price(T, 3799)] }, T)
    expect(t).toMatchObject({ asin: A, text: 'sessions stayed flat (357 to 340), but unit session percentage fell from 14% to 10%.' })
    expect(t.action).toBe('Check the listing and competing offers. Queen white competitor dropped from $44.99 to $37.99 on Dec 29, so start there.')
  })
  it('makes nothing of small changes or missing numbers', () => {
    expect(tasks(week({ sales: 205000, sessions: 350, usp: 13.6, units: 48 }, {}), T)).toEqual([])
    expect(tasks(week({ sales: null, sessions: null, usp: null, units: null }, {}), T)).toEqual([])
    expect(tasks(book({ days: [day('sales', '2026-12-28')], sales: week({}, {}).sales.slice(0, 1) }), T)).toEqual([])
  })
  it('notices a product that vanished from the report', () => { const b = week({}, {}); expect(tasks({ ...b, sales: b.sales.slice(1) }, T)[0].text).toContain('not in Amazon’s report for Dec 28') })
  it('flags ads above target, and spend with no attributed sales', () => {
    const ads = (spend: number | null, s: number | null) => book({ days: [day('ads', '2026-12-28')], ads: [{ day: '2026-12-28', asin: A, spend, sales: s }] })
    expect(tasks(ads(3000, 10000), T)[0].text).toBe('ACoS is 30%, above the 25% target.')
    expect(tasks(ads(6475, 0), T)[0].text).toBe('spend with no attributed sales: $64.75.')
    expect(tasks(ads(2000, 10000), T)).toEqual([]); expect(tasks(ads(2000, null), T)).toEqual([])
    const b = ads(3000, 10000); expect(adsOf(b, b.products[0], adsPeriod(b, 7)!)!.acos).toBeCloseTo(30)
  })
  it('keeps a task done until its numbers change', () => {
    const b = week({}, {}), [t] = tasks(b, T)
    expect(tasks({ ...b, done: [t.id] }, T)[0].done).toBe(true)
    expect(tasks({ ...week({ sessions: 330 }, {}), done: [t.id] }, T)[0].done).toBe(false)
  })
})

describe('price changes', () => {
  it('skips days without a price', () => expect(lastMove([price('2026-12-26', 4499), price('2026-12-27', null), price('2026-12-28', 3799)])).toMatchObject({ from: 4499, to: 3799 }))
  it('never mistakes a missing coupon or shipping for a price change', () => {
    expect(compare(price('2026-12-27', 4000, { coupon: 10, coupon_type: 'percent' }), price('2026-12-28', 4000, { source: 'sync', shipping: 599 }))).toMatchObject({ from: 4000, to: 4000 })
    expect(compare(price('2026-12-27', 4000), price('2026-12-28', 4000, { coupon: 5, coupon_type: 'amount' }))).toMatchObject({ from: 4000, to: 3500, extras: 'after coupon' })
  })
})
