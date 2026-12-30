import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost } from '../functions/api/rsvp'
import { validTarget } from '../functions/api/short'

const ID = '0b6c7c1e-2f1a-4c55-9d7e-1a2b3c4d5e6f', KEY = '986a7f42-0398-4a77-bf57-4b5bcd2b819d'
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-0123456789' }
const send = (body: object, headers: Record<string, string> = {}) => onRequestPost({ request: new Request('https://site.test/api/rsvp', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4', ...headers }, body: JSON.stringify(body) }), env } as never) as Promise<Response>
const good = { event: ID, key: KEY, name: ' Moshe ', status: 'yes', men: 1, women: 2, children: 0, phone: '', note: 'Mazel\ntov', elapsed: 9000 }
const answer = (j: object) => { const f = vi.fn(async (_u: string, _o: RequestInit) => new Response(JSON.stringify(j))); vi.stubGlobal('fetch', f); return f }
afterEach(() => vi.unstubAllGlobals())

describe('a guest’s reply', () => {
  it('is cleaned and stored with a scrambled key and connection', async () => {
    const f = answer({ ok: true }); expect((await send(good)).status).toBe(200)
    const b = JSON.parse(String(f.mock.calls[0][1].body))
    expect(b).toMatchObject({ p_event: ID, p_name: 'Moshe', p_status: 'yes', p_men: 1, p_women: 2, p_note: 'Mazel\ntov' })
    expect(b.p_key).toMatch(/^[0-9a-f]{64}$/); expect(JSON.stringify(b)).not.toContain('1.2.3.4'); expect(JSON.stringify(b)).not.toContain(KEY)
  })
  it('is refused when something is wrong with it', async () => {
    const f = answer({ ok: true })
    for (const x of [{ name: ' ' }, { status: 'x' }, { men: 51 }, { men: 1.5 }, { men: 0, women: 0 }, { event: 'x' }, { key: '' }]) expect((await send({ ...good, ...x })).status).toBe(400)
    expect((await send(good, { origin: 'https://evil.test' })).status).toBe(403)
    expect((await send({ ...good, website: 'spam' })).status).toBe(200)
    expect(f).not.toHaveBeenCalled()
  })
  it('counts nobody when they can’t come', async () => { const f = answer({ ok: true }); await send({ ...good, status: 'no', men: 4 }); expect(JSON.parse(String(f.mock.calls[0][1].body))).toMatchObject({ p_men: 0, p_women: 0, p_children: 0 }) })
  it('says when replies are closed, the page is gone, or it is too busy', async () => {
    for (const [e, code] of [['closed', 409], ['gone', 404], ['busy', 429]] as const) { answer({ ok: false, error: e }); expect((await send(good)).status).toBe(code) }
  })
})
describe('its link', () => {
  it('can have a short link', () => { expect(validTarget(`/rsvp/${ID}`)).toBe(true); expect(validTarget('/rsvp/x')).toBe(false); expect(validTarget(`/rsvp/${ID}/../../admin`)).toBe(false) })
})
