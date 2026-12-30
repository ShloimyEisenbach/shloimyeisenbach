import { afterEach, describe, expect, it } from 'vitest'
import { artUrl, themeFor, themesFor } from '@/tools/print/art'
import { OWN, type OwnTheme } from '@/tools/print/own'

const mine = { id: 'mine', name: 'Mine', ink: '#000', gold: '#000', paper: '#fff', text: '#000', tint: '#000', base: '#fff', he: 'serif', en: 'serif', files: { invitation: '/designs/a.webp' } } as OwnTheme
afterEach(() => { OWN.length = 0 })
describe('designs made as pictures', () => {
  it('show only where they have a picture, before the drawn ones', () => {
    OWN.push(mine)
    expect(themesFor('invitation')[0].id).toBe('mine')
    expect(themesFor('table-sign')[0].id).toBe('mine') // same size as an invitation
    expect(themesFor('bencher').some((t) => t.id === 'mine')).toBe(false)
    expect(artUrl('mine', 480, 672, 1, 'table-sign')).toBe('/designs/a.webp')
  })
  it('fall back to a drawn design when the picture is missing or the design was removed', () => {
    OWN.push(mine)
    expect(themeFor('mine', 'bencher').id).toBe('midnight')
    OWN.length = 0
    expect(themeFor('mine', 'invitation').id).toBe('midnight')
    expect(artUrl('mine', 48, 67)).toMatch(/^data:image\/svg/)
  })
})
