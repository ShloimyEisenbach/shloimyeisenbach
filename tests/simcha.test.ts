import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ART_NAMES, ORNAMENT_NAMES, PALETTES, ornamentSrc, resolveArt } from '../src/simcha/art'
import { merge, type FontRow, type TemplateRow } from '../src/simcha/data'
import { BUILT_IN_FONTS } from '../src/simcha/fonts'
import { STARTER_CATEGORIES, STARTER_TEMPLATES } from '../src/simcha/starters'

const svgOf = (url: string) => decodeURIComponent(url.split(',')[1])

describe('Simcha Studio starters', () => {
  it('have unique slugs, known categories and fonts, and elements on the card', () => {
    const slugs = new Set<string>(), cats = new Set(STARTER_CATEGORIES.map((c) => c.id)), fonts = new Set(BUILT_IN_FONTS.map((f) => f.id))
    for (const t of STARTER_TEMPLATES) {
      expect(slugs.has(t.slug), t.slug).toBe(false); slugs.add(t.slug)
      expect(t.slug).toMatch(/^[a-z0-9][a-z0-9-]{0,79}$/)
      expect(cats.has(t.category), `${t.slug} category`).toBe(true)
      const ids = new Set<string>()
      for (const l of t.layers) {
        expect(ids.has(l.id), `${t.slug} layer id`).toBe(false); ids.add(l.id)
        expect(l.x).toBeGreaterThanOrEqual(0); expect(l.x).toBeLessThanOrEqual(100)
        expect(l.y).toBeGreaterThan(0); expect(l.y).toBeLessThan(100)
        if (l.type === 'text') expect(fonts.has(l.font), `${t.slug} font ${l.font}`).toBe(true)
      }
    }
  })
  it('cover every category', () => {
    for (const c of STARTER_CATEGORIES) expect(STARTER_TEMPLATES.some((t) => t.category === c.id), c.id).toBe(true)
  })
  it('match the categories the database migration seeds', () => {
    const sql = readFileSync('supabase/migrations/0014_simcha_studio.sql', 'utf8')
    for (const c of STARTER_CATEGORIES) expect(sql, c.id).toContain(`('${c.id}', `)
  })
})

describe('Simcha Studio artwork', () => {
  it('draws every background and ornament in every palette', () => {
    for (const p of Object.keys(PALETTES)) {
      for (const a of Object.keys(ART_NAMES)) {
        const svg = svgOf(resolveArt(`art:${a}:${p}`))
        expect(svg.startsWith('<svg'), `${a}/${p}`).toBe(true)
        expect(svg).not.toMatch(/NaN|undefined/)
      }
      for (const o of Object.keys(ORNAMENT_NAMES)) expect(svgOf(resolveArt(ornamentSrc(o, p)))).not.toMatch(/NaN|undefined/)
    }
  })
  it('passes ordinary image addresses through', () => {
    expect(resolveArt('https://x.supabase.co/a.png')).toBe('https://x.supabase.co/a.png')
  })
})

describe('Simcha Studio data', () => {
  const row = (o: Partial<TemplateRow>): TemplateRow => ({ id: 'r1', slug: 'mine', title: 'Mine', category: 'wedding', lang: 'he', width: 1500, height: 2100, background: '', layers: [], preview: null, published: true, sort: 1, ...o })
  it('lets a saved template replace or hide a built-in one', () => {
    const slug = STARTER_TEMPLATES[0].slug
    const edited = merge(null, [row({ slug, title: 'Edited' })], null)
    expect(edited.templates.filter((t) => t.slug === slug).map((t) => t.title)).toEqual(['Edited'])
    expect(merge(null, [row({ slug, published: false })], null).templates.some((t) => t.slug === slug)).toBe(false)
    expect(merge(null, [row({ slug, published: false })], null, true).templates.some((t) => t.slug === slug)).toBe(true)
  })
  it('only offers visitors fonts licensed for the web', () => {
    const f = (id: string, licensed: boolean): FontRow => ({ id, label: id, script: 'he', url: 'https://x/f.woff2', licensed, license_note: '', enabled: true, sort: 0 })
    const ids = merge(null, null, [f('a', true), f('b', false)]).fonts.map((x) => x.id)
    expect(ids).toContain('u-a'); expect(ids).not.toContain('u-b')
  })
})
