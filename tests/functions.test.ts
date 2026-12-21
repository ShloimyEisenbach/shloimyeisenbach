import { describe, expect, it, vi } from 'vitest'
import { onRequestPost as contact } from '../functions/api/contact'
import { onRequestPost as track } from '../functions/api/track'

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key-0123456789abcdef', ASSETS: { fetch } } as never
const call = (fn: any, body: unknown, headers: Record<string, string> = {}) =>
  fn({ request: new Request('https://site.test/api/x', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env, waitUntil: () => {} })

describe('contact endpoint', () => {
  it('silently drops honeypot and too-fast submissions', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
    expect((await call(contact, { name: 'a', email: 'a@b.co', message: 'hello there', website: 'spam', elapsed: 9000 })).status).toBe(200)
    expect((await call(contact, { name: 'a', email: 'a@b.co', message: 'hello there', elapsed: 100 })).status).toBe(200)
    expect(f).not.toHaveBeenCalled(); f.mockRestore()
  })
  it('validates input', async () => {
    expect((await call(contact, { name: 'a', email: 'nope', message: 'hello there', elapsed: 9000 })).status).toBe(400)
    expect((await call(contact, { name: 'a', email: 'a@b.co', message: 'short', elapsed: 9000 })).status).toBe(400)
  })
  it('refuses cross-site posts', async () => {
    expect((await call(contact, { name: 'a', email: 'a@b.co', message: 'hello there', elapsed: 9000 }, { origin: 'https://evil.example' })).status).toBe(403)
  })
  it('passes valid messages to the rate-limited database function with a hashed IP', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true })))
    const r = await call(contact, { name: 'Ann', email: 'a@b.co', message: 'hello there friend', elapsed: 9000 }, { 'cf-connecting-ip': '1.2.3.4' })
    expect(r.status).toBe(200)
    const body = JSON.parse((f.mock.calls[0][1] as RequestInit).body as string)
    expect(body.p_ip_hash).toMatch(/^[0-9a-f]{64}$/); expect(JSON.stringify(body)).not.toContain('1.2.3.4')
    f.mockRestore()
  })
})

describe('usage endpoint', () => {
  it('ignores unknown keys', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
    expect((await call(track, { kind: 'tool', key: 'not-a-tool' })).status).toBe(204)
    expect(f).not.toHaveBeenCalled(); f.mockRestore()
  })
})

import { youtubeId } from '../functions/api/youtube'
describe('YouTube links', () => {
  it('reads the video id from every common format', () => {
    for (const u of ['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtube.com/shorts/dQw4w9WgXcQ?si=x', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ'])
      expect(youtubeId(u)).toBe('dQw4w9WgXcQ')
    expect(youtubeId('https://vimeo.com/123')).toBeNull()
    expect(youtubeId('not a url')).toBeNull()
  })
})

import { summarize } from '../functions/api/admin-clarity'
describe('clarity summary', () => {
  it('reads totals, signals and per-page frustration from Clarity export data', () => {
    const totals = [
      { metricName: 'Traffic', information: [{ totalSessionCount: '120', totalBotSessionCount: '4', distantUserCount: '90', pagesPerSessionPercentage: 2.5 }] },
      { metricName: 'ScrollDepth', information: [{ averageScrollDepth: 61.2 }] },
      { metricName: 'EngagementTime', information: [{ totalTime: '200', activeTime: '75' }] },
      { metricName: 'RageClickCount', information: [{ sessionsCount: '120', sessionsWithMetricPercentage: 3.3, subTotal: '7' }] },
    ]
    const pages = [
      { metricName: 'Traffic', information: [{ totalSessionCount: '80', Url: 'https://shloimyeisenbach.com/' }, { totalSessionCount: '20', Url: 'https://shloimyeisenbach.com/tools?x=1' }] },
      { metricName: 'DeadClickCount', information: [{ subTotal: '5', Url: 'https://shloimyeisenbach.com/tools' }] },
    ]
    const s = summarize(totals, pages)
    expect(s).toMatchObject({ sessions: 120, bots: 4, users: 90, pages_per_session: 2.5, scroll_depth: 61.2, active_time: 75 })
    expect(s.signals.find((x) => x.metric === 'RageClickCount')).toEqual({ metric: 'RageClickCount', count: 7, sessions_pct: 3.3 })
    expect(s.signals.find((x) => x.metric === 'DeadClickCount')?.count).toBe(0)
    expect(s.pages[0]).toMatchObject({ url: '/', sessions: 80 })
    expect(s.pages.find((p) => p.url === '/tools')).toMatchObject({ sessions: 20, dead: 5 })
  })
  it('survives empty or broken responses', () => {
    expect(summarize(null, 'nope')).toMatchObject({ sessions: 0, pages: [] })
  })
})

import { validTarget, newCode, openShortLink } from '../functions/api/short'
describe('short links', () => {
  it('only shortens links to this site’s tools', () => {
    expect(validTarget('/tools/countdown#d=N4IgpgbmB2AuIC4Q')).toBe(true)
    expect(validTarget('/tools/countdown')).toBe(true)
    expect(validTarget('/tools/not-a-tool#d=abc')).toBe(false)
    expect(validTarget('https://evil.example/tools/countdown')).toBe(false)
    expect(validTarget('//evil.example')).toBe(false)
    expect(validTarget('/tools/countdown#d=<script>')).toBe(false)
    expect(validTarget('/tools/countdown"><x')).toBe(false)
  })
  it('makes readable random codes', () => {
    const c = newCode()
    expect(c).toMatch(/^[A-Za-z0-9]{7}$/)
    expect(c).not.toMatch(/[lIO01]/)
  })
  it('serves preview tags that send people on to the creation', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ target: '/tools/countdown#d=abc', title: 'Sarah & David <3', description: 'Sunday', image: 'https://x.supabase.co/storage/v1/object/public/media/share/abc1234.jpg' })))
    vi.stubGlobal('fetch', fetchMock)
    const r = await openShortLink({ request: new Request('https://shloimyeisenbach.com/s/abc1234'), env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', ASSETS: { fetch } } as never })
    const html = await r.text()
    expect(html).toContain('<meta property="og:title" content="Sarah &amp; David &lt;3">')
    expect(html).toContain('og:image" content="https://x.supabase.co/storage/v1/object/public/media/share/abc1234.jpg"')
    expect(html).toContain('http-equiv="refresh" content="0;url=/tools/countdown#d=abc"')
    vi.unstubAllGlobals()
  })
  it('refuses unknown codes without asking the database', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const r = await openShortLink({ request: new Request('https://shloimyeisenbach.com/s/../../x'), env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', ASSETS: { fetch } } as never })
    expect(r.status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
