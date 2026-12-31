import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { THEMES, artUrl, themeFor, type Piece } from '@/tools/print/art'
import { OCCASIONS, OCCASION_DESIGN } from '@/rsvp/invite'

describe('designs', () => {
  it('have every picture they need, and an area for words inside it', () => {
    for (const t of THEMES) for (const [piece, [x, y, w, h]] of Object.entries(t.areas)) {
      for (const small of [false, true]) expect(existsSync(`public${artUrl(t.id, piece as Piece, small)}`), `${t.id} ${piece}`).toBe(true)
      expect(x + w).toBeLessThanOrEqual(1); expect(y + h).toBeLessThanOrEqual(1)
    }
  })
  it('fall back to one that suits the piece', () => {
    expect(themeFor('chanukah', 'card').areas.card).toBeTruthy()
    expect(themeFor('gone', 'sheet').id).toBe('shabbos')
  })
  it('match every occasion', () => { for (const o of Object.keys(OCCASIONS)) expect(themeFor(OCCASION_DESIGN[o], 'invitation').id).toBe(OCCASION_DESIGN[o]) })
})
