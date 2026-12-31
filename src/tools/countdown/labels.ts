import { zonedToUtc } from '../time'

export type CountLang = 'en' | 'he' | 'yi'
export const LABELS: Record<CountLang, string[]> = {
  en: ['Days', 'Hours', 'Minutes', 'Seconds'],
  he: ['ימים', 'שעות', 'דקות', 'שניות'],
  yi: ['טעג', 'שעות', 'מינוט', 'סעקונדעס'],
}
export const isRtl = (l: CountLang) => l !== 'en'
export const doneText = (l: CountLang) => (isRtl(l) ? 'מזל טוב!' : 'The day is here!')

// Many browsers have no Yiddish dates of their own
const YI_DAYS = ['זונטאג', 'מאנטאג', 'דינסטאג', 'מיטוואך', 'דאנערשטאג', 'פרייטאג', 'שבת']
const YI_MONTHS = ['יאנואר', 'פעברואר', 'מערץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אויגוסט', 'סעפטעמבער', 'אקטאבער', 'נאוועמבער', 'דעצעמבער']

/** The event's day and time in its own time zone. */
export function dateText(c: { date: string; time: string; tz: string }, lang: CountLang): string {
  try {
    const t = new Date(zonedToUtc(c.date, c.time, c.tz))
    if (lang === 'yi') {
      const [y, m, d] = c.date.split('-').map(Number)
      const time = t.toLocaleTimeString('en-US', { timeZone: c.tz, hour: 'numeric', minute: '2-digit' })
      return `${YI_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${YI_MONTHS[m - 1]} ${y}, \u2066${time}\u2069`
    }
    return t.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { timeZone: c.tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  } catch { return c.date }
}
