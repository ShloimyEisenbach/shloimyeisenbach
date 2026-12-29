import { describe, expect, it } from 'vitest'
import { dayTotals, parseCsv, parseDay, parseMoney, readReport, reportRows, summarizeTarget, type TargetRow } from '../src/admin/target/data'

const row = (day: string, campaign: string, spend: number, sales: number, captured_at = '2026-12-28T10:00:00Z'): TargetRow => ({ day, campaign, spend, sales, captured_at })

describe('Target numbers', () => {
  it('reads amounts, short ones too, and refuses anything else', () => {
    expect(['$1,234.50', '1.2K', '$3.4M', '0', '.5', '12 USD'].map(parseMoney)).toEqual([123450, 120000, 340000000, 0, 50, 1200])
    for (const bad of ['', '$', '3.4x', '12%', '-5', '1,2', 'n/a', '€5']) expect(parseMoney(bad), bad).toBeNull()
  })
  it('reads dates, and refuses impossible ones and ranges', () => {
    expect(['2026-12-28', '2026-12-28T00:00:00Z', '12/8/2026', '12/28/26', 'Dec 28, 2026', 'Monday, December 28, 2026', '28-Dec-2026'].map(parseDay)).toEqual(['2026-12-28', '2026-12-28', '2026-12-08', '2026-12-28', '2026-12-28', '2026-12-28', '2026-12-28'])
    for (const bad of ['2026-02-30', '13/40/2026', 'Dec 1 - Dec 28, 2026', 'Total', '']) expect(parseDay(bad), bad).toBeNull()
  })
  it('splits quoted CSV', () => { expect(parseCsv('\uFEFFa,"b, ""c""\nd",e\r\n\r\n1,2,3')).toEqual([['a', 'b, "c"\nd', 'e'], ['1', '2', '3']]) })
  it('finds the columns under a report’s opening lines and adds lines up per day and campaign', () => {
    const r = readReport('Report,Campaigns\nAccount,Example\n\nDate,Campaign Name,Impressions,Ad Spend,Attributed Sales,ROAS\n12/27/2026,Sheets,10,"$1,000.10","$3,000.00",3\n12/27/2026,Sheets,10,$1.00,$2.00,2\n12/27/2026,Towels,1,-,$5.00,\n12/28/2026,Sheets,1,oops,$5.00,\nTotal,,21,$1001.10,$3007.00,3')!
    expect(r.guess).toEqual({ day: 0, campaign: 1, spend: 3, sales: 4 })
    expect(reportRows(r, r.guess, '2026-12-29')).toEqual({ bad: 1, rows: [{ day: '2026-12-27', campaign: 'Sheets', spend: 100110, sales: 300200 }, { day: '2026-12-27', campaign: 'Towels', spend: 0, sales: 500 }] })
    expect(readReport('hello\nworld')).toBeNull()
  })
  it('doesn’t take ROAS or a date range’s end for the columns', () => {
    const r = readReport('Start Date,End Date,Return on ad spend,Spend,Total Attributed Sales\n1,2,3,4,5')!
    expect(r.guess).toMatchObject({ day: -1, spend: 3, sales: 4 })
  })
  it('counts a day once, by whichever was read last', () => {
    const t = dayTotals([row('2026-12-01', '', 100, 200), row('2026-12-01', 'A', 60, 90, '2026-12-28T12:00:00+00:00'), row('2026-12-01', 'B', 50, 150, '2026-12-28T12:00:00Z'), row('2026-12-02', '', 7, 8, '2026-12-28T12:00:00Z'), row('2026-12-02', 'A', 1, 1)])
    expect([...t.values()]).toEqual([{ spend: 110, sales: 240 }, { spend: 7, sales: 8 }])
  })
  it('lets a newer import replace a day, so a renamed campaign isn’t counted twice', () => {
    const rows = [row('2026-12-28', 'Old name', 100, 400), row('2026-12-28', 'New name', 100, 450, '2026-12-29T08:00:00Z'), row('2026-12-27', 'Old name', 10, 20)]
    const s = summarizeTarget(rows, 7, new Date(2026, 11, 29, 9))
    expect(s.total).toEqual({ spend: 110, sales: 470 })
    expect(s.campaigns).toEqual([{ campaign: 'New name', spend: 100, sales: 450 }, { campaign: 'Old name', spend: 10, sales: 20 }])
  })
  it('sums full days, and compares only complete periods', () => {
    const now = new Date(2026, 11, 29, 9), days = Array.from({ length: 14 }, (_, i) => row(`2026-12-${15 + i}`, 'A', i < 7 ? 100 : 200, 400))
    const s = summarizeTarget([...days, row('2026-12-29', 'A', 9999, 9999)], 7, now)
    expect(s.total).toEqual({ spend: 1400, sales: 2800 }); expect(s.previous).toEqual({ spend: 700, sales: 2800 }); expect(s.missing).toBe(0)
    expect(s.buckets).toHaveLength(7); expect(s.buckets[6].from).toBe('2026-12-28')
    const gap = summarizeTarget(days.slice(1), 7, now)
    expect(gap.previous).toBeNull()
    expect(summarizeTarget(days, 84, now).buckets).toHaveLength(12)
  })
})
