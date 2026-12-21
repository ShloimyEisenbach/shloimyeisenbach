import { describe, expect, it } from 'vitest'
import { encodeShare, decodeShare } from '@/lib/share'
import { sanitizeHtml, toEmbedUrl } from '@/lib/sanitize'
import { slugify, readingTime } from '@/lib/utils'
import { zonedToUtc, diffParts } from '@/tools/time'
import { matchGivers } from '@/tools/gift-exchange/match'
import { hebrewDate } from '@/tools/hebrew'
import { searchCatalog, buildCatalog } from '@/lib/catalog'
import { seedBundle } from '@/lib/seed'
import { TOOLS } from '@/tools/registry'
import { TOOL_SLUGS } from '@/tools/slugs'

describe('share links', () => {
  it('round-trips data through the URL fragment', () => {
    const data = { names: 'Sarah & David', hebrew: 'בשעה טובה', n: 3 }
    expect(decodeShare(encodeShare(data))).toEqual(data)
  })
  it('rejects garbage safely', () => { expect(decodeShare('%%%not-valid')).toBeNull() })
})

describe('sanitizer (XSS)', () => {
  it('strips scripts, handlers and javascript: links', () => {
    const out = sanitizeHtml('<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a></p>')
    expect(out).not.toMatch(/script|onerror|onclick|javascript:/i)
  })
  it('allows only trusted iframes', () => {
    expect(sanitizeHtml('<iframe src="https://evil.example/x"></iframe>')).not.toContain('iframe')
    expect(sanitizeHtml('<iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>')).toContain('youtube-nocookie')
  })
  it('converts share URLs to safe embeds', () => {
    expect(toEmbedUrl('https://youtu.be/abc123')).toBe('https://www.youtube-nocookie.com/embed/abc123')
    expect(toEmbedUrl('https://evil.example/video')).toBeNull()
  })
})

describe('utilities', () => {
  it('slugifies titles', () => { expect(slugify('  Hello, World! 2026 ')).toBe('hello-world-2026') })
  it('estimates reading time', () => { expect(readingTime('<p>' + 'word '.repeat(440) + '</p>')).toBe(2) })
})

describe('countdown time zones', () => {
  it('converts wall time in a zone to UTC', () => {
    expect(new Date(zonedToUtc('2026-07-01', '12:00', 'America/New_York')).toISOString()).toBe('2026-07-01T16:00:00.000Z')
    expect(new Date(zonedToUtc('2026-01-15', '18:30', 'Asia/Jerusalem')).toISOString()).toBe('2026-01-15T16:30:00.000Z')
  })
  it('splits a duration', () => { expect(diffParts(90061000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1, done: false }) })
})

describe('gift exchange', () => {
  it('never assigns someone to themselves or an excluded partner', () => {
    const people = ['A', 'B', 'C', 'D', 'E']
    for (let i = 0; i < 200; i++) {
      const m = matchGivers(people, [['A', 'B']])!
      expect(new Set(Object.values(m)).size).toBe(people.length)
      for (const p of people) expect(m[p]).not.toBe(p)
      expect(m.A).not.toBe('B'); expect(m.B).not.toBe('A')
    }
  })
  it('reports impossible constraints', () => { expect(matchGivers(['A', 'B', 'C'], [['A', 'B'], ['A', 'C']])).toBeNull() })
})

describe('Hebrew dates', () => {
  it('converts a known date', () => { expect(hebrewDate('2026-12-13').en).toBe('3rd of Tevet, 5787') })
  it('moves to the next day after sunset', () => { expect(hebrewDate('2026-12-13', true).en).toBe('4th of Tevet, 5787') })
})

describe('site catalog', () => {
  it('lists every tool once and matches the server allow-list', () => {
    expect(TOOLS.map((t) => t.slug).sort()).toEqual([...TOOL_SLUGS].sort())
  })
  it('search finds tools by keyword', () => {
    const r = searchCatalog(buildCatalog(seedBundle), 'wedding')
    expect(r.some((x) => x.path === '/tools/countdown')).toBe(true)
  })
})

import { driveId, imageUrl, drivePreview } from '@/lib/drive'
describe('Google Drive links', () => {
  const share = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing'
  it('reads the file id from the common link formats', () => {
    expect(driveId(share)).toBe('1AbCdEfGhIjKlMnOpQrStUv')
    expect(driveId('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUv')).toBe('1AbCdEfGhIjKlMnOpQrStUv')
    expect(driveId('https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOpQrStUv')).toBe('1AbCdEfGhIjKlMnOpQrStUv')
    expect(driveId('https://evil.example/file/d/1AbCdEfGhIjKlMnOpQrStUv')).toBeNull()
  })
  it('turns Drive links into image and player URLs, leaving other links alone', () => {
    expect(imageUrl(share, 800)).toBe('https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUv=w800')
    expect(imageUrl('https://x.supabase.co/a.webp')).toBe('https://x.supabase.co/a.webp')
    expect(drivePreview(share)).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview')
  })
  it('rewrites Drive images in articles and allows Drive players', () => {
    expect(sanitizeHtml(`<img src="${share}">`)).toContain('lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUv')
    expect(sanitizeHtml('<iframe src="https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview"></iframe>')).toContain('drive.google.com')
    expect(toEmbedUrl(share)).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview')
  })
})

// ── V2: appearance settings and homepage sections ──
import { DEFAULT_APPEARANCE, mergeAppearance } from '../src/lib/appearance'
import { withNewSections } from '../src/lib/site'

describe('appearance settings', () => {
  it('fills in defaults and keeps every planet once, in order', () => {
    const a = mergeAppearance({ intensity: 140, universe: [{ planet: 'earth', label: 'Tools', path: '/tools', enabled: false }] })
    expect(a.intensity).toBe(100)
    expect(a.universe.map((p) => p.planet)).toEqual(['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'neptune'])
    expect(a.universe[2]).toMatchObject({ label: 'Tools', enabled: false })
    expect(a.footer_headline).toBe(DEFAULT_APPEARANCE.footer_headline)
  })
  it('handles missing settings', () => {
    expect(mergeAppearance(undefined)).toEqual(DEFAULT_APPEARANCE)
  })
})

describe('homepage sections', () => {
  const row = (key: string, sort_order: number) => ({ id: key, key, title: key, subtitle: '', enabled: true, sort_order }) as never
  it('inserts sections added in V2 after their neighbours, without changing saved ones', () => {
    const out = withNewSections([row('hero', 0), row('intro', 1), row('projects', 2), row('tools', 3), row('creative', 4), row('timeline', 5), row('contact', 6)])
    const keys = out.map((s) => s.key)
    expect(keys.indexOf('laptop')).toBe(keys.indexOf('projects') + 1)
    expect(keys.indexOf('universe')).toBe(keys.indexOf('creative') + 1)
    expect(out.find((s) => s.key === 'hero')!.title).toBe('hero')
    expect(out.map((s) => s.sort_order)).toEqual(out.map((_, i) => i))
  })
  it('respects sections the admin has hidden', () => {
    const out = withNewSections([{ ...(row('laptop', 0) as object), enabled: false } as never, row('hero', 1)])
    expect(out.filter((s) => s.key === 'laptop')).toHaveLength(1)
    expect(out.find((s) => s.key === 'laptop')!.enabled).toBe(false)
  })
})

describe('outside analytics (Clarity, Google Analytics)', async () => {
  const { validClarityId, validGaId, privatePath } = await import('@/lib/thirdParty')
  it('accepts real-looking IDs and rejects anything else', () => {
    expect(validClarityId('abc123xyz9')).toBe(true)
    expect(validClarityId('<script>')).toBe(false)
    expect(validClarityId('')).toBe(false)
    expect(validGaId('G-AB12CD34EF')).toBe(true)
    expect(validGaId('UA-12345-1')).toBe(false)
    expect(validGaId('G-"onload')).toBe(false)
  })
  it('never records or counts admin and account pages', () => {
    expect(privatePath('/admin/settings')).toBe(true)
    expect(privatePath('/account')).toBe(true)
    expect(privatePath('/tools/countdown')).toBe(false)
  })
  it('the security policy is identical for pages and server responses, and allows both services', async () => {
    const fs = await import('node:fs')
    const { SECURITY_HEADERS } = await import('../functions/_lib')
    const page = fs.readFileSync('public/_headers', 'utf8').split('Content-Security-Policy: ')[1].split('\n')[0]
    expect(page).toBe(SECURITY_HEADERS['Content-Security-Policy'])
    for (const host of ['https://www.clarity.ms', 'https://www.googletagmanager.com', 'https://*.google-analytics.com']) expect(page).toContain(host)
  })
})
