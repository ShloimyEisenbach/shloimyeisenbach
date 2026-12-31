import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BACKGROUNDS, BACKGROUND_GROUPS, backgroundFor, contrast, findBackground, headingColor, textBox } from '../src/tools/countdown/backgrounds'
import { dateText, LABELS } from '../src/tools/countdown/labels'

describe('countdown photo backgrounds', () => {
  it('has four in each category, with their pictures', () => {
    expect(BACKGROUNDS).toHaveLength(12)
    for (const [k] of BACKGROUND_GROUPS) expect(BACKGROUNDS.filter((b) => b.category === k)).toHaveLength(4)
    for (const b of BACKGROUNDS) for (const f of [b.image, b.thumb]) expect(existsSync('public' + f), f).toBe(true)
    expect(new Set(BACKGROUNDS.map((b) => b.id)).size).toBe(12)
  })
  it('has readable text colors on every one', () => {
    for (const b of BACKGROUNDS) {
      expect(contrast(b.textColor, b.fallback), b.id).toBeGreaterThan(6)
      expect(contrast(headingColor(b, b.textColor, b.accentColor), b.fallback), b.id).toBeGreaterThan(4.5)
    }
    const b = findBackground('ivory-roses')!
    expect(headingColor(b, b.textColor, '#ff0000')).toBe('#ff0000') // a color someone chose is kept
  })
  it('keeps the words in the empty area after cropping', () => {
    const b = findBackground('wine-greenery')!
    const wide = textBox(b, 1672, 941)
    expect(wide.x).toBeCloseTo(0.17 * 1672, 0); expect(wide.width).toBeCloseTo(0.57 * 1672, 0); expect(wide.y).toBeCloseTo(0.19 * 941, 0)
    for (const [w, h] of [[288, 162], [374, 210], [613, 345], [1200, 630], [1280, 800]]) for (const roomy of [false, true]) {
      const t = textBox(b, w, h, roomy)
      expect(t.x).toBeGreaterThan(0); expect(t.x + t.width).toBeLessThanOrEqual(w)
      expect(t.y).toBeGreaterThan(0); expect(t.y + t.height).toBeLessThanOrEqual(h)
    }
  })
  it('matches a new countdown to its event', () => {
    expect(backgroundFor('birthday').category).toBe('birthday')
    expect(backgroundFor('wedding').category).toBe('wedding')
    expect(backgroundFor('bar-mitzvah').category).toBe('occasion')
    expect(findBackground('nope')).toBeUndefined()
  })
  it('writes dates and labels in all three languages', () => {
    const c = { date: '2027-03-31', time: '18:30', tz: 'America/New_York' }
    expect(dateText(c, 'en')).toBe('Wednesday, March 31, 2027 at 6:30 PM')
    expect(dateText(c, 'he')).toContain('מרץ')
    expect(dateText(c, 'yi')).toContain('מיטוואך, 31 מערץ 2027')
    for (const l of Object.values(LABELS)) expect(l).toHaveLength(4)
  })
})
