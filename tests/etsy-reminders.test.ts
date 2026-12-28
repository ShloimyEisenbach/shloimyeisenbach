import { afterEach, describe, expect, it, vi } from 'vitest'
import { REMINDER_CRON, composeReminder, sendReminders, type ReminderMail } from '../functions/_etsy-reminders'
import { onRequestPost } from '../functions/api/etsy-reminders'

const wrangler = import.meta.glob<string>('../wrangler.toml', { query: '?raw', import: 'default', eager: true })['../wrangler.toml']
const todo = (title: string, due_on: string | null, extra = {}) => ({ title, due_on, receipt_id: null, listing_id: null, ...extra })
const mail = (id: string, extra: Partial<ReminderMail> = {}): ReminderMail => ({ user_id: id, email: `${id}@example.com`, today: '2026-12-28', include: 'all', total: 1, todos: [todo(`Job of ${id}`, null)], ...extra })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

/** Stands in for Supabase and Cloudflare. Nothing leaves this test. */
function world(answers: Record<string, unknown>, send = vi.fn(async (_: any) => ({}))) {
  const saved: Record<string, any> = {}
  vi.stubGlobal('fetch', async (u: string, init: RequestInit) => {
    const fn = u.split('/').pop()!
    saved[fn] = JSON.parse((init.body as string) || '{}')
    return Response.json(answers[fn] ?? null)
  })
  return { saved, send, env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 'k', EMAIL: { send } } as never }
}

describe('reminder emails', () => {
  it('has its own timer', () => { expect(wrangler).toMatch(new RegExp(`crons = \\[.*"${REMINDER_CRON.replace(/\*/g, '\\*')}"`)) })
  it('groups by due date and escapes what people typed', () => {
    const m = composeReminder(mail('a', { total: 60, todos: [todo('Old <b>one</b>', '2026-12-20', { receipt_id: 7 }), todo('Now', '2026-12-28'), todo('Next', '2027-01-02'), todo('Some\nday', null, { listing_id: 9 })] }))
    expect(m.subject).toBe('60 Etsy to-dos')
    expect(m.text).toContain('LATE\n- Old <b>one</b>, order #7, due Dec 20\n\nDUE TODAY\n- Now\n\nCOMING UP\n- Next, due Jan 2\n\nNO DUE DATE\n- Some day, listing #9\n\nAnd 56 more')
    expect(m.html).toContain('Old &lt;b&gt;one&lt;/b&gt;'); expect(m.html).not.toContain('<b>one')
  })
  it('sends each person only their own, and one that fails doesn’t stop the next', async () => {
    const send = vi.fn(async (m: any) => { if (m.to === 'a@example.com') throw Object.assign(new Error('x'), { code: 'E_RECIPIENT_NOT_ALLOWED' }); return {} })
    const w = world({ etsy_reminders_due: [mail('a'), mail('b')] }, send)
    await sendReminders(w.env)
    expect(send.mock.calls.map(([m]) => m.to)).toEqual(['a@example.com', 'b@example.com'])
    expect(send.mock.calls[1][0].text).toContain('Job of b'); expect(send.mock.calls[1][0].text).not.toContain('Job of a')
    expect(w.saved.etsy_reminders_done.p_results).toEqual([{ user_id: 'a', problem: expect.stringContaining('isn’t confirmed') }, { user_id: 'b', problem: null }])
  })
  it('does nothing without email sending, so nobody is marked as reminded', async () => {
    const w = world({}); await sendReminders({ ...(w.env as object), EMAIL: undefined } as never)
    expect(w.saved).toEqual({})
  })
})

describe('sending yourself a test', () => {
  const token = `x.${btoa(JSON.stringify({ sub: 'me' }))}.x`
  const ask = (env: never, auth = `Bearer ${token}`) => onRequestPost({ env, request: new Request('https://x/api/etsy/reminders', { method: 'POST', headers: { authorization: auth }, body: JSON.stringify({ email: 'victim@example.com', p_user: 'other' }) }) } as never)
  it('goes to the signed-in person, whatever the request says', async () => {
    const w = world({ is_admin: false, etsy_role: 'viewer', etsy_reminder_test: mail('me') })
    expect(await (await ask(w.env)).json()).toEqual({ sent_to: 'me@example.com' })
    expect(w.saved.etsy_reminder_test).toEqual({ p_user: 'me' }); expect(w.send.mock.calls[0][0].to).toBe('me@example.com')
  })
  it('refuses strangers and too many tests', async () => {
    const w = world({ is_admin: false, etsy_role: null })
    expect((await ask(w.env)).status).toBe(403); expect((await ask(w.env, '')).status).toBe(401)
    expect((await ask(world({ is_admin: true }).env)).status).toBe(429)
    expect(w.send).not.toHaveBeenCalled()
  })
})
