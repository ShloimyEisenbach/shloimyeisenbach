import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost, validDay } from '../functions/api/target-ingest'

const KEY = 'k'.repeat(43)
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 's' }
const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10)
const send = (body: unknown, key = KEY) => onRequestPost({ env, request: new Request('https://s.test/api/target/ingest', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: typeof body === 'string' ? body : JSON.stringify(body) }) } as never)
afterEach(() => vi.unstubAllGlobals())

describe('Target extension endpoint', () => {
  it('saves hundredths under the key’s fingerprint, never the key', async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => Response.json(true)); vi.stubGlobal('fetch', f)
    expect((await send({ day: yesterday, spend: 12.345, sales: 40 })).status).toBe(200)
    const sent = String(f.mock.calls[0][1].body)
    expect(JSON.parse(sent)).toMatchObject({ p_day: yesterday, p_spend: 1235, p_sales: 4000 }); expect(sent).not.toContain(KEY)
  })
  it('refuses wrong keys and unreadable numbers', async () => {
    const f = vi.fn(async () => Response.json(false)); vi.stubGlobal('fetch', f)
    expect((await send({ day: yesterday, spend: 1, sales: 1 })).status).toBe(401)
    expect((await send({}, 'short')).status).toBe(401)
    for (const b of ['{', {}, { day: yesterday, spend: null, sales: 1 }, { day: yesterday, spend: -1, sales: 1 }, { day: '2026-02-30', spend: 1, sales: 1 }, { day: yesterday, spend: 1e12, sales: 1 }]) expect((await send(b)).status).toBe(422)
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('says when the database file is missing', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }))
    expect((await (await send({ day: yesterday, spend: 1, sales: 1 })).json() as { error: string }).error).toContain('0027')
  })
  it('knows real days', () => { const now = Date.parse('2026-12-29T01:00:00Z'); expect(['2026-12-28', '2026-12-31', '2020-01-01'].map((d) => validDay(d, now))).toEqual([true, false, false]) })
})
