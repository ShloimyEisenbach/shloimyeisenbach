import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as instagram } from '../functions/api/instagram'

describe('Instagram check endpoint', () => {
  afterEach(() => vi.restoreAllMocks())
  const call = (url: string) => instagram({ request: new Request(`https://site.test/api/instagram?url=${encodeURIComponent(url)}`), env: {}, waitUntil: () => {} } as never)
  const cacheStub = { match: async () => undefined, put: async () => undefined }
  it('returns the account for a public post and asks no token', async () => {
    vi.stubGlobal('caches', { default: cacheStub })
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ author_name: 'shloimy', html: '<blockquote></blockquote>' }), { status: 200 }))
    const r = await call('https://www.instagram.com/reel/C9xYz_Ab12/?igsh=1')
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ id: 'C9xYz_Ab12', kind: 'reel', vertical: true, account: 'shloimy', checked: true, url: 'https://www.instagram.com/reel/C9xYz_Ab12/' })
    expect(String(f.mock.calls[0][0])).toContain('graph.facebook.com/v25.0/instagram_oembed')
    expect(String(f.mock.calls[0][0])).not.toContain('access_token')
  })
  it('explains when a post is private or missing', async () => {
    vi.stubGlobal('caches', { default: cacheStub })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 404 }))
    const r = await call('https://www.instagram.com/p/DAbc-123xy/')
    expect(r.status).toBe(422)
  })
  it('still allows the post when Instagram is unreachable', async () => {
    vi.stubGlobal('caches', { default: cacheStub })
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down'))
    const r = await call('https://www.instagram.com/p/DAbc-123xy/')
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ checked: false, vertical: false })
  })
  it('refuses links that aren’t Instagram posts', async () => {
    expect((await call('https://www.youtube.com/watch?v=abcdefghijk')).status).toBe(400)
  })
})
