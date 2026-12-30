import { HDate, HebrewCalendar, Location, Molad, Zmanim, flags } from '@hebcal/core'

/** Everything about one Shabbos in one place, and the times a shul builds its schedule from. */
export type Lang = 'en' | 'he'
export type Two = Record<Lang, string>
export interface Place { city: string; lat: number; lon: number; tz: string; il: boolean; candle: number; ends: 'deg8.5' | 'm42' | 'm50' | 'm60' | 'm72' }

/** What a time can be worked out from. "down" times are the latest moment, so they round earlier; "up" times round later. */
export const BASES = {
  candles: ['Candle lighting', 'down'], sunset: ['Sunset', 'down'], plag: ['Plag hamincha', 'up'], sunrise: ['Sunrise', 'up'],
  shmaMGA: ['Latest Shema (Magen Avraham)', 'down'], shmaGRA: ['Latest Shema (Gra)', 'down'], tefilla: ['Latest Shacharis (Gra)', 'down'],
  chatzos: ['Chatzos', 'down'], gedola: ['Mincha gedola', 'up'], ends: ['Shabbos ends', 'up'], rt: ['Rabbeinu Tam (72 minutes)', 'up'],
} as const
export type Base = keyof typeof BASES
export type Section = 'friday' | 'day' | 'motzei' | 'week'
export interface Row { id: string; section: Section; en: string; he: string; at: Base | 'fixed'; time: string; add: number; r5: boolean }

const pad = (x: number) => String(x).padStart(2, '0')
export const isoOf = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}` }
export const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number); return isoOf(y, m, d + n) }
const civil = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d) }
const weekday = (iso: string) => civil(iso).getDay()

/** The Shabbos of this week in the shul's own time zone. From Motzei Shabbos it is already next week's. */
export function upcomingShabbos(now: Date, tz: string): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric' }).formatToParts(now)
  const g = (k: string) => Number(p.find((x) => x.type === k)!.value), today = isoOf(g('year'), g('month'), g('day'))
  const late = weekday(today) === 6 && g('hour') >= 22
  return addDays(today, late ? 7 : 6 - weekday(today))
}
/** Whatever day is picked, the Shabbos of that week. */
export const shabbosOf = (iso: string) => addDays(iso, 6 - weekday(iso))

const locOf = (p: Place) => new Location(p.lat, p.lon, p.il, p.tz, p.city, p.il ? 'IL' : 'US')
const offset = (z: Zmanim, mins: number) => new Date(z.sunset().getTime() + mins * 60_000)
/** The exact moment, before rounding. Not a number where the sun never gets that low. */
function moment(base: Base, iso: string, p: Place): number {
  const z = new Zmanim(locOf(p), civil(iso), false)
  const t = base === 'candles' ? offset(z, -p.candle) : base === 'sunset' ? z.sunset() : base === 'plag' ? z.plagHaMincha() : base === 'sunrise' ? z.sunrise()
    : base === 'shmaMGA' ? z.sofZmanShmaMGA() : base === 'shmaGRA' ? z.sofZmanShma() : base === 'tefilla' ? z.sofZmanTfilla() : base === 'chatzos' ? z.chatzot() : base === 'gedola' ? z.minchaGedola()
      : base === 'rt' ? offset(z, 72) : p.ends === 'deg8.5' ? z.tzeit(8.5) : offset(z, Number(p.ends.slice(1)))
  return t.getTime()
}

/** A row's time in minutes after midnight on the shul's clock, or null when there isn't one. */
export function rowMinutes(row: Pick<Row, 'at' | 'time' | 'add' | 'r5' | 'section'>, shabbos: string, p: Place): number | null {
  if (row.at === 'fixed') { const m = /^(\d{1,2}):(\d{2})$/.exec(row.time); return m ? Number(m[1]) * 60 + Number(m[2]) : null }
  const at = row.at, days = row.section === 'friday' ? [-1] : row.section === 'week' ? [1, 2, 3, 4, 5] : [0], up = BASES[at][1] === 'up', step = row.r5 ? 5 : 1
  const all = days.map((d) => {
    const t = moment(at, addDays(shabbos, d), p)
    if (!Number.isFinite(t)) return null
    const [h, m, s] = new Intl.DateTimeFormat('en-GB', { timeZone: p.tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(t)).split(':').map(Number)
    const x = h * 60 + m + s / 60 + (Number(row.add) || 0)
    return (up ? Math.ceil(x / step - 1e-9) : Math.floor(x / step + 1e-9)) * step
  })
  // One time for the whole week has to work on every day of it.
  return all.some((x) => x === null) ? null : up ? Math.max(...(all as number[])) : Math.min(...(all as number[]))
}
export function clock(min: number | null, h24 = false): string {
  if (min === null) return ''
  const m = ((min % 1440) + 1440) % 1440, h = Math.floor(m / 60)
  return h24 ? `${h}:${pad(m % 60)}` : `${h % 12 || 12}:${pad(m % 60)}`
}

const DAYS: Two[] = [['Sunday', 'ראשון'], ['Monday', 'שני'], ['Tuesday', 'שלישי'], ['Wednesday', 'רביעי'], ['Thursday', 'חמישי'], ['Friday', 'שישי'], ['Shabbos', 'שבת']].map(([en, he]) => ({ en, he }))
const clean = (s: string) => s.replace(/[’']/g, '’')
const month = (h: HDate): Two => ({ en: clean(HDate.getMonthName(h.getMonth(), h.getFullYear())).replace('Tevet', 'Teves').replace('Sh’vat', 'Shvat').replace('Tishrei', 'Tishrei').replace('Iyyar', 'Iyar'), he: h.renderGematriya(true).split(' ').slice(1, -1).join(' ') })
const hebrewDay = (h: HDate): Two => ({ en: `${h.getDate()} ${month(h).en} ${h.getFullYear()}`, he: h.renderGematriya(true) })

export interface Week { iso: string; title: Two; date: Two; civil: Two; notes: Two[]; omer: number; yomTov: boolean }
export function weekOf(iso: string, p: Pick<Place, 'il'>): Week {
  const day = civil(iso), h = new HDate(day)
  const evs = (a: string, b = a) => HebrewCalendar.calendar({ start: civil(a), end: civil(b), il: p.il, sedrot: true, omer: true, shabbatMevarchim: true, noModern: true })
  const today = evs(iso), two = (e: { render(l?: string): string }): Two => ({ en: clean(e.render('ashkenazi')), he: e.render('he-x-NoNikud') })
  const parsha = today.find((e) => e.getFlags() & flags.PARSHA_HASHAVUA)
  let title: Two
  if (parsha) title = two(parsha)
  else {
    const e = today.find((x) => x.getFlags() & (flags.CHAG | flags.CHOL_HAMOED)), t = e ? two(e) : { en: 'Shabbos Kodesh', he: 'שבת קודש' }
    title = e && e.getFlags() & flags.CHOL_HAMOED ? { en: `Shabbos Chol Hamoed ${t.en.split(' ')[0]}`, he: `שבת חול המועד ${t.he.split(' ')[0]}` }
      : { en: t.en.replace(/ (I+|IV|VI*|\d+)$/, ''), he: t.he.replace(/ (\d+|[א-ת]׳)$/, '') }
  }
  const notes: Two[] = today.filter((e) => e.getFlags() & (flags.SPECIAL_SHABBAT | flags.ROSH_CHODESH) || /^Chanukah|^Tu BiShvat|^Lag/.test(e.getDesc()))
    .map((e) => /^Chanukah/.test(e.getDesc()) ? { en: 'Shabbos Chanukah', he: 'שבת חנוכה' } : two(e))
  if (today.some((e) => e.getFlags() & flags.SHABBAT_MEVARCHIM)) {
    let first = h.add(1, 'd'); while (first.getDate() !== 1) first = first.next()
    const days = [...(first.prev().getDate() === 30 ? [first.prev()] : []), first].map((d) => DAYS[d.getDay()]), name = month(first)
    const mol = new Molad(first.getFullYear(), first.getMonth()), ch = mol.getChalakim(), hr = mol.getHour(), mm = pad(mol.getMinutes())
    notes.push({ en: `Shabbos Mevorchim: Rosh Chodesh ${name.en} is ${days.map((d) => d.en).join(' and ')}`, he: `שבת מברכים: ראש חודש ${name.he} ביום ${days.map((d) => d.he).join(' וביום ')}` })
    notes.push({ en: `Molad: ${DAYS[mol.getDow()].en} ${hr % 12 || 12}:${mm} ${hr < 12 ? 'AM' : 'PM'}${ch ? ` and ${ch} ${ch === 1 ? 'chelek' : 'chalakim'}` : ''}`, he: `המולד: יום ${DAYS[mol.getDow()].he} ${hr}:${mm}${ch ? ch === 1 ? ' וחלק אחד' : ` ו־${ch} חלקים` : ''}` })
  }
  const start = HDate.hebrew2abs(h.getFullYear(), 1, 16), omer = h.abs() - start + 1
  const tonight = evs(addDays(iso, 1)).some((e) => e.getFlags() & flags.CHAG)
  if (tonight) notes.push({ en: 'Yom Tov begins on Motzei Shabbos', he: 'ליל יום טוב במוצאי שבת' })
  return {
    iso, title, notes, omer: omer >= 1 && omer <= 49 ? omer : 0,
    date: hebrewDay(h),
    civil: { en: day.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), he: day.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' }) },
    yomTov: evs(addDays(iso, -1), addDays(iso, 6)).some((e) => e.getFlags() & (flags.CHAG | flags.MAJOR_FAST)),
  }
}
