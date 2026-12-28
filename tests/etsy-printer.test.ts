import { afterEach, describe, expect, it, vi } from 'vitest'

const access = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../functions/_etsy', async (original) => ({ ...(await original<object>()), getEtsyAccess: access.get }))
import { options, personalization } from '../functions/_etsy-personalization'
import { afterEtsySync } from '../functions/_etsy-after-sync'
import { orderRow } from '../functions/_etsy-sync'
import { onRequestPost } from '../functions/api/etsy-printer'

const personal = (value: string, name = 'Personalization') => ({ property_id: 54, formatted_name: name, formatted_value: value })
const size = { property_id: 100, formatted_name: 'Size', formatted_value: 'Large' }
const order = {
  receipt_id: 5, status: 'Paid', is_paid: true, name: 'Jane Buyer', formatted_address: 'Jane Buyer, 1 Main St', message_from_buyer: 'please hurry',
  transactions: [{ listing_id: 9, title: 'Mom&#39;s sign', quantity: 2, variations: [size, personal('<b>Levi</b>\nשלום')] }, { listing_id: 10, title: 'Plain mug', quantity: 1, variations: [size] }],
}
const PDF = new File(['%PDF-1.4 label'], 'Jane Buyer label.pdf', { type: 'application/pdf' })

/** Stands in for Supabase, Etsy and Cloudflare's email service. */
function world(o: { owner?: boolean; enabled?: boolean; status?: string; claim?: boolean; receipt?: object; sendError?: unknown; missing?: boolean } = {}) {
  access.get.mockResolvedValue({ accessToken: 't', shopId: 77, apiKey: 'a:b' })
  const send = vi.fn(async (_: any) => { if (o.sendError) throw o.sendError; return { messageId: 'm' } })
  const calls: Record<string, any> = {}
  const settings = { enabled: o.enabled ?? true, enabled_at: '2026-12-28T00:00:00Z', printer_email: 'printer@example.com', reply_to: 'me@example.com', note: '' }
  vi.stubGlobal('fetch', vi.fn(async (u: string, init: RequestInit = {}) => {
    const url = new URL(u), name = url.pathname.split('/').pop()!
    if (url.host === 'api.etsy.com') return Response.json(o.receipt ?? order)
    if (name === 'is_admin') return Response.json(o.owner ?? true)
    if (name === 'user') return Response.json({ email: 'owner@example.com' })
    if (o.missing && name.startsWith('etsy_printer')) return new Response('{}', { status: 404 })
    if (init.method && init.method !== 'GET') calls[name] = JSON.parse(String(init.body))
    if (name === 'etsy_printer_claim') return Response.json(o.claim ?? true)
    if (name === 'etsy_printer_find' || name === 'etsy_printer_done') return new Response(null, { status: 204 })
    if (name === 'etsy_printer_settings') return Response.json([init.method === 'PATCH' ? { ...settings, ...calls[name] } : settings])
    if (name === 'etsy_printer_emails') return Response.json([{ receipt_id: 5, status: o.status ?? 'waiting', times_sent: 0 }])
    if (name === 'etsy_connection') return Response.json([{ shop_name: 'My shop' }])
    return Response.json([{ listing_id: 9, image_url: 'https://i.etsystatic.com/x.jpg' }])
  }))
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 'k', EMAIL: { send } }
  const post = async (data: object, labels: File[] = []) => {
    const form = new FormData()
    form.set('data', JSON.stringify(data)); labels.forEach((f) => form.append('label', f))
    const r = await onRequestPost({ request: { headers: new Headers({ authorization: 'Bearer x' }), formData: async () => form }, env } as never) as Response
    return { status: r.status, body: await r.json() as any }
  }
  return { send, calls, post, env }
}
const ready = async (w: ReturnType<typeof world>) => ({ action: 'send', receipt_id: 5, seen: 'waiting', times: 0, digest: (await w.post({ action: 'preview', receipt_id: 5 })).body.mail.digest })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); access.get.mockReset() })

describe('personalization', () => {
  it('is told apart from normal options, and Etsy’s filler for an empty answer doesn’t count', () => {
    expect(personalization([size, personal('Levi', 'Name'), personal('Blue', 'Ink')])).toEqual([{ name: 'Name', value: 'Levi' }, { name: 'Ink', value: 'Blue' }])
    expect(options([size, personal('Levi')])).toEqual([{ name: 'Size', value: 'Large' }])
    expect(personalization([personal('Not requested on this item.'), personal(' ')])).toEqual([])
    expect(personalization(undefined)).toEqual([])
  })
  it('is only marked, not stored, by the sync', () => {
    const { items } = orderRow(order as never)
    expect(items.map((i) => 'personalized' in i)).toEqual([true, false]); expect(JSON.stringify(items)).not.toContain('Levi')
  })
})

describe('printer emails', () => {
  it('are for the owner only', async () => {
    const w = world({ owner: false })
    expect((await w.post({ action: 'list' })).status).toBe(403); expect(w.calls).toEqual({})
  })
  it('list open orders apart from finished ones', async () => {
    const w = world(); await w.post({ action: 'list' })
    const asked = vi.mocked(fetch).mock.calls.map(([u]) => String(u)).filter((u) => u.includes('etsy_printer_emails?'))
    expect(asked).toHaveLength(2); expect(asked[0]).toContain('waiting,failed,unclear,sending'); expect(asked[0]).toContain('maybe_sent')
  })
  it('show the personalized items without the buyer’s name, address or message', async () => {
    const { body } = await world().post({ action: 'preview', receipt_id: 5 })
    expect(body.mail).toMatchObject({ to: 'printer@example.com', subject: 'Order 5: 2 personalized items to print', items: [{ title: "Mom's sign", quantity: 2, options: [{ name: 'Size', value: 'Large' }], personalization: [{ value: '<b>Levi</b>\nשלום' }] }] })
    expect(body.mail.items).toHaveLength(1); expect(JSON.stringify(body)).not.toMatch(/Jane|Main St|hurry/)
  })
  it('go out once with the label attached under a plain name', async () => {
    const w = world(), { status, body } = await w.post(await ready(w), [PDF])
    expect([status, body.sent_to]).toEqual([200, 'printer@example.com'])
    expect(w.calls.etsy_printer_claim).toEqual({ p_receipt: 5, p_seen: 'waiting', p_times: 0 })
    const m = w.send.mock.calls[0][0]
    expect(m.attachments).toMatchObject([{ filename: 'shipping-label-5.pdf', type: 'application/pdf' }])
    expect(m.html).toContain('&lt;b&gt;Levi&lt;/b&gt;<br>שלום'); expect(m.text).toContain('<b>Levi</b>\nשלום')
    expect(JSON.stringify({ ...m, attachments: m.attachments.map((a: any) => a.filename) })).not.toMatch(/Jane/)
    expect(w.calls.etsy_printer_done).toMatchObject({ p_status: 'sent', p_label: true, p_to: 'printer@example.com' })
  })
  it('aren’t sent when the order was already claimed, changed since the preview, or lacks its label', async () => {
    const taken = world({ claim: false })
    expect((await taken.post(await ready(taken), [PDF])).status).toBe(409); expect(taken.send).not.toHaveBeenCalled()
    const w = world(), go = await ready(w)
    expect((await w.post({ ...go, digest: 'old' }, [PDF])).body.changed).toBe(true)
    expect((await w.post(go)).body.error).toMatch(/shipping label/)
    expect((await w.post(go, [new File(['<html>'], 'label.pdf', { type: 'application/pdf' })])).body.error).toMatch(/PDF, PNG or JPG/)
    expect(w.send).not.toHaveBeenCalled(); expect(w.calls.etsy_printer_claim).toBeUndefined()
    expect((await w.post({ ...go, no_label: true })).status).toBe(200)
    expect(w.calls.etsy_printer_done.p_label).toBe(false)
  })
  it('refuse canceled orders and do nothing while switched off', async () => {
    expect((await world({ receipt: { ...order, status: 'Canceled' } }).post({ action: 'preview', receipt_id: 5 })).body.error).toMatch(/canceled/)
    expect((await world({ enabled: false }).post({ action: 'preview', receipt_id: 5 })).body.error).toMatch(/switched off/)
  })
  it('say whether a failed email may have gone out', async () => {
    const refused = world({ sendError: Object.assign(new Error('x'), { code: 'E_RECIPIENT_NOT_ALLOWED' }) })
    expect((await refused.post(await ready(refused), [PDF])).body.error).toMatch(/isn’t confirmed in Cloudflare/)
    expect(refused.calls.etsy_printer_done.p_status).toBe('failed')
    const lost = world({ sendError: new Error('connection lost') })
    await lost.post(await ready(lost), [PDF])
    expect(lost.calls.etsy_printer_done.p_status).toBe('unclear')
  })
  it('test only goes to the owner’s own address', async () => {
    const w = world({ enabled: false })
    expect((await w.post({ action: 'test', printer_email: 'else@example.com' })).body.sent_to).toBe('owner@example.com')
    expect(w.send.mock.calls[0][0]).toMatchObject({ to: 'owner@example.com', subject: expect.stringMatching(/^Test:/) })
  })
  it('can’t be switched on without an address, and note when they were switched on', async () => {
    const w = world({ enabled: false })
    expect((await w.post({ action: 'settings', enabled: true, printer_email: '' })).status).toBe(400)
    expect((await w.post({ action: 'settings', enabled: true, printer_email: 'a@b.com, c@d.com' })).status).toBe(400)
    await w.post({ action: 'settings', enabled: true, printer_email: 'Printer@example.com' })
    expect(w.calls.etsy_printer_settings.printer_email).toBe('printer@example.com')
    expect(Date.now() - Date.parse(w.calls.etsy_printer_settings.enabled_at)).toBeLessThan(5000)
    const on = world()
    await on.post({ action: 'settings', enabled: true, printer_email: 'printer@example.com', note: 'Hi' })
    expect(on.calls.etsy_printer_settings.enabled_at).toBe('2026-12-28T00:00:00Z')
  })
  it('after a sync fills the list and sends nothing, and a missing migration is no problem', async () => {
    const w = world(), ran = { state: 'ran', complete: true, orders: 1, listings: 1, errors: [] } as const
    await afterEtsySync(w.env as never, ran); expect(Object.keys(w.calls)).toEqual(['etsy_run_workflows', 'etsy_printer_find']); expect(w.send).not.toHaveBeenCalled()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await afterEtsySync(world({ missing: true }).env as never, ran); expect(log).not.toHaveBeenCalled()
  })
})
