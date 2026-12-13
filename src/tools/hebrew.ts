import { HDate } from '@hebcal/core'

/** Hebrew date for a Gregorian YYYY-MM-DD. `afterSunset` moves to the next Hebrew day. */
export function hebrewDate(iso: string, afterSunset = false) {
  if (!iso) return { he: '', en: '' }
  const [y, m, d] = iso.split('-').map(Number)
  let h = new HDate(new Date(y, m - 1, d))
  if (afterSunset) h = h.next()
  return { he: h.renderGematriya(true), en: h.render('en') }
}
