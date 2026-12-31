import { describe, expect, it } from 'vitest'
import { INVITE, calendarFile, csvOf, pastDeadline, readInvite, totalsOf, whenOf, type Reply } from '../src/rsvp/invite'
import text from '../src/tools/bencher/text.json'

const ID = '0b6c7c1e-2f1a-4c55-9d7e-1a2b3c4d5e6f'
describe('the invitation', () => {
  it('ignores anything odd in saved details', () => {
    const i = readInvite({ theme: 'javascript:', lang: 'xx', date: 'soon', design: '../x', link: 'javascript:alert(1)', he: 5 })
    expect(i).toMatchObject({ theme: 'wedding-roses', lang: 'en', date: '', design: '', he: '' }); expect(i.link).toBeUndefined(); expect(readInvite(null).split).toBe(true)
  })
  it('shows both dates, after sunset too', () => {
    const i = { ...INVITE, date: '2027-02-28', time: '19:00', afterSunset: true }
    expect(whenOf(i)).toEqual({ he: 'יום ראשון, כ״ב אדר א׳ תשפ״ז', en: 'Sunday, February 28, 2027', time: '7:00 PM' })
  })
  it('makes a calendar file at the hall’s own time', () => {
    const f = calendarFile({ ...INVITE, date: '2027-02-28', time: '19:00', place: 'Hall; A, B' }, 'David & Sarah', `https://s.test/rsvp/${ID}`)
    expect(f).toContain('DTSTART:20270228T190000\r\n'); expect(f).toContain('DTEND:20270301T000000'); expect(f).toContain('LOCATION:Hall\\; A\\, B'); expect(f.split('\r\n').every((l) => l.length <= 75)).toBe(true)
  })
  it('takes replies until the end of the last day', () => { expect(pastDeadline('2027-02-10', new Date('2027-02-10T22:00:00'))).toBe(false); expect(pastDeadline('2027-02-10', new Date('2027-02-11T00:01:00'))).toBe(true); expect(pastDeadline('')).toBe(false) })
})
describe('the host’s list', () => {
  const r = (p: Partial<Reply>): Reply => ({ id: '1', name: 'A', status: 'yes', men: 1, women: 1, children: 1, phone: '', note: '', by_host: false, created_at: '2026-12-30T10:00:00Z', ...p })
  it('counts only people who are coming', () => { expect(totalsOf([r({}), r({ status: 'maybe' }), r({ status: 'no', men: 0, women: 0, children: 0 })])).toEqual({ people: 3, men: 1, women: 1, children: 1, yes: 1, maybe: 1, no: 1 }) })
  it('makes a spreadsheet that can’t run a guest’s text', () => { const c = csvOf([r({ name: '=HYPERLINK("x")', note: 'a, b' })], true); expect(c).toContain(`"'=HYPERLINK(""x"")",Coming,1,1,1,3,,"a, b",2026-12-30`) })
})
describe('the bencher text', () => {
  const t = JSON.stringify(text)
  it('is clean Hebrew in both nusachs', () => {
    expect(t).not.toMatch(/[\u0591-\u05AF]|<|&nbsp;|\ufffd/)
    for (const x of text.text) expect((x as { a?: string; s?: string }).a || (x as { s?: string }).s).toBeTruthy()
    expect(text.sheva).toHaveLength(7)
  })
})
