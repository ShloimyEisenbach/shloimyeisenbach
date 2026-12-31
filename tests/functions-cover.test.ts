import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet } from '../functions/api/cover'
import { coverUrl } from '../src/lib/drive'

const YT = 'abcdefghijk', DRIVE = '1XB9Pu5cgwO6UW1HcQQyGorq3zQ8TC5Rl'
let kept: Map<string, Response>, asked: string[]
const jpeg = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } })
const get = async (q: string) => {
  const wait: Promise<unknown>[] = []
  const r = await onRequestGet({ request: new Request(`https://x.test/api/cover?${q}`), env: { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'k' }, waitUntil: (p: Promise<unknown>) => { wait.push(p) } } as never)
  await Promise.all(wait)
  return r
}
let answer: (url: string) => Response
beforeEach(() => {
  kept = new Map(); asked = []; answer = jpeg
  vi.stubGlobal('caches', { default: { match: async (k: Request) => kept.get(k.url)?.clone(), put: async (k: Request, r: Response) => { kept.set(k.url, r) } } })
  vi.stubGlobal('fetch', async (u: string) => {
    if (String(u).startsWith('https://db.test')) return new Response(JSON.stringify({ content: [{ cover_url: `https://i.ytimg.com/vi/${YT}/hqdefault.jpg` }, { media_url: `https://drive.google.com/file/d/${DRIVE}/view` }] }))
    asked.push(String(u)); return answer(String(u))
  })
})
afterEach(() => { vi.unstubAllGlobals() })

describe('covers from the site itself', () => {
  it('turns YouTube and Drive covers into the site address and leaves others alone', () => {
    expect(coverUrl(`https://i.ytimg.com/vi/${YT}/hqdefault.jpg`, 640)).toBe(`/api/cover?y=${YT}&w=640`)
    expect(coverUrl(`https://drive.google.com/file/d/${DRIVE}/view?usp=drivesdk`)).toBe(`/api/cover?d=${DRIVE}&w=1600`)
    expect(coverUrl('/home/site.webp')).toBe('/home/site.webp')
    expect(coverUrl(null)).toBeNull()
  })
  it('sends the picture and keeps it', async () => {
    const r = await get(`y=${YT}&w=1600`)
    expect([r.status, r.headers.get('content-type')]).toEqual([200, 'image/jpeg'])
    await get(`y=${YT}&w=1600`)
    expect(asked).toEqual([`https://i.ytimg.com/vi/${YT}/maxresdefault.jpg`])
  })
  it('uses the smaller YouTube picture when there is no large one', async () => {
    answer = (u) => u.includes('maxres') ? new Response('', { status: 404 }) : jpeg()
    expect((await get(`y=${YT}&w=1600`)).status).toBe(200)
    expect(asked.at(-1)).toContain('hqdefault')
  })
  it('sends the visitor to the original when it cannot be copied, and never copies unpublished or non-picture files', async () => {
    answer = () => new Response('<html>', { headers: { 'content-type': 'text/html' } })
    const r = await get(`d=${DRIVE}&w=640`)
    expect([r.status, r.headers.get('location')]).toEqual([302, `https://lh3.googleusercontent.com/d/${DRIVE}=w640`])
    expect(kept.has(`https://cache.internal/cover-v1/d/${DRIVE}/640`)).toBe(false)
    asked = []; answer = jpeg
    expect((await get('y=zzzzzzzzzzz')).status).toBe(302)
    expect(asked).toEqual([])
    expect((await get('d=../../etc')).status).toBe(404)
  })
})
