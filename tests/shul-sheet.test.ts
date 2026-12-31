import { describe, expect, it } from 'vitest'
import { addDays, clock, rowMinutes, shabbosOf, upcomingShabbos, weekOf, type Base, type Place, type Section } from '../src/tools/shul-sheet/week'

const NY: Place = { city: 'Brooklyn', lat: 40.6782, lon: -73.9442, tz: 'America/New_York', il: false, candle: 18, ends: 'deg8.5' }
const at = (b: Base, iso: string, section: Section = 'day', add = 0, r5 = false, p = NY) => clock(rowMinutes({ at: b, time: '', add, r5, section }, iso, p))

describe('the Shabbos a sheet is for', () => {
  it('moves on by itself each week, on the shul’s clock', () => {
    expect(upcomingShabbos(new Date('2026-12-30T15:00:00Z'), 'America/New_York')).toBe('2027-01-02')
    expect(upcomingShabbos(new Date('2027-01-02T20:00:00Z'), 'America/New_York')).toBe('2027-01-02')
    expect(upcomingShabbos(new Date('2027-01-03T04:00:00Z'), 'America/New_York')).toBe('2027-01-09')
    expect(upcomingShabbos(new Date('2027-01-03T12:00:00Z'), 'America/New_York')).toBe('2027-01-09')
    expect(shabbosOf('2027-01-04')).toBe('2027-01-09')
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })
})
describe('times', () => {
  it('rounds the latest times earlier and the end of Shabbos later', () => {
    expect(at('candles', '2027-01-02', 'friday')).toBe('4:21') // sunset is 4:39 and some seconds
    expect(at('sunset', '2027-01-02')).toBe('4:39')
    expect(at('shmaMGA', '2027-01-02')).toBe('9:03')
    expect(at('shmaGRA', '2027-01-02')).toBe('9:39')
    expect(at('ends', '2027-01-02', 'motzei')).toBe('5:26')
    expect(at('rt', '2027-01-02', 'motzei')).toBe('5:52')
    expect(at('sunset', '2027-01-02', 'day', -15, true)).toBe('4:20')
    expect(at('ends', '2027-01-02', 'motzei', 5, true)).toBe('5:35')
  })
  it('keeps one weekday time that works all week', () => { expect(at('sunset', '2027-01-02', 'week')).toBe('4:40') })
  it('uses the shul’s own time zone', () => { expect(at('candles', '2027-01-02', 'friday', 0, false, { city: 'Jerusalem', lat: 31.7683, lon: 35.2137, tz: 'Asia/Jerusalem', il: true, candle: 40, ends: 'deg8.5' })).toMatch(/^4:0\d$/) })
  it('says nothing when the sun never gets that low', () => { expect(at('ends', '2027-06-19', 'motzei', 0, false, { ...NY, lat: 66, lon: 25, tz: 'Europe/Helsinki' })).toBe('') })
  it('shows typed times on a 12 or 24 hour clock', () => {
    const r = rowMinutes({ at: 'fixed', time: '13:45', add: 0, r5: false, section: 'day' }, '2027-01-02', NY)
    expect([clock(r), clock(r, true), clock(null)]).toEqual(['1:45', '13:45', ''])
  })
})
describe('the week', () => {
  it('knows the parsha, Shabbos Mevorchim and the molad', () => {
    const w = weekOf('2027-01-02', NY)
    expect(w.title).toEqual({ en: 'Parshas Shemos', he: 'פרשת שמות' })
    expect(w.date).toEqual({ en: '23 Teves 5787', he: 'כ״ג טבת תשפ״ז' })
    expect(w.notes[0]).toEqual({ en: 'Shabbos Mevorchim: Rosh Chodesh Shvat is Shabbos', he: 'שבת מברכים: ראש חודש שבט ביום שבת' })
    expect(w.notes[1].en).toBe('Molad: Thursday 11:55 PM and 5 chalakim')
  })
  it('names two days of Rosh Chodesh, and months of two words', () => {
    const n = weekOf('2027-02-06', NY).notes[0]
    expect(n.en).toBe('Shabbos Mevorchim: Rosh Chodesh Adar I is Sunday and Monday'); expect(n.he).toBe('שבת מברכים: ראש חודש אדר א׳ ביום ראשון וביום שני')
  })
  it('names Shabbos on Yom Tov and Chol Hamoed', () => {
    expect(weekOf('2027-04-24', NY).title).toEqual({ en: 'Shabbos Chol Hamoed Pesach', he: 'שבת חול המועד פסח' })
    expect(weekOf('2027-06-12', NY).title.en).toBe('Shavuos')
    expect(weekOf('2027-06-12', { il: true }).title.en).toBe('Parshas Nasso')
    expect(weekOf('2027-10-02', NY).title).toEqual({ en: 'Rosh Hashana', he: 'ראש השנה' })
  })
  it('counts the omer and warns about Yom Tov', () => {
    expect(weekOf('2027-05-01', NY).omer).toBe(9)
    expect(weekOf('2027-01-02', NY)).toMatchObject({ omer: 0, yomTov: false })
    expect(weekOf('2027-04-17', NY).yomTov).toBe(true)
  })
})
