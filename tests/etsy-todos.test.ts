import { afterEach, describe, expect, it, vi } from 'vitest'
import { afterEtsySync } from '../functions/_etsy-after-sync'
import { KINDS, about, byDay, checkWorkflow, countFinished, dayKey, dueLabel, monthDays, nameOf, pickTodos, whenText, type Todo } from '../src/admin/etsy/todoData'

const now = new Date(2026, 11, 28, 14, 0)
const todo = (id: number, extra: Partial<Todo> = {}): Todo => ({ id, title: `T${id}`, notes: '', assigned_to: null, due_on: null, receipt_id: null, listing_id: null, created_by: 'me', created_at: '', done_at: null, done_by: null, ...extra })

describe('to-dos', () => {
  it('shows mine and unassigned ones, earliest due date first', () => {
    const all = [todo(1), todo(2, { due_on: '2026-12-30' }), todo(3, { assigned_to: 'other', due_on: '2026-12-01' }), todo(4, { assigned_to: 'me', due_on: '2026-12-29' }), todo(5, { done_at: '2026-12-01' }), todo(6, { done_at: '2026-12-02' })]
    const ids = (f: 'mine' | 'open' | 'done') => pickTodos(all, f, 'me').map((t) => t.id)
    expect(ids('mine')).toEqual([4, 2, 1]); expect(ids('open')).toEqual([3, 4, 2, 1]); expect(ids('done')).toEqual([6, 5])
  })
  it('counts due dates in whole days', () => {
    expect(dayKey(now)).toBe('2026-12-28')
    expect(dueLabel('2026-12-28', now)).toEqual({ text: 'Due today', tone: 'warn' })
    expect(dueLabel('2026-12-29', now)).toEqual({ text: 'Due tomorrow' })
    expect(dueLabel('2026-12-27', now)).toEqual({ text: 'Late, was due Dec 27', tone: 'bad' })
  })
  it('still names an order or listing that is no longer in the synced copy', () => {
    expect(about(todo(1, { receipt_id: 7 }), [], [])).toEqual({ text: 'Order #7', url: null })
    expect(about(todo(1, { listing_id: 8 }), [], [])).toEqual({ text: 'Listing #8', url: null })
    expect(about(todo(1), [], [])).toBeNull()
  })
})

describe('calendar and finished to-dos', () => {
  it('shows whole weeks around a month', () => {
    const d = monthDays(new Date(2026, 11, 1))
    expect([d.length, dayKey(d[0]), dayKey(d[34])]).toEqual([35, '2026-11-29', '2027-01-02'])
    expect(monthDays(new Date(2026, 1, 1))).toHaveLength(28) // Sunday the 1st to Saturday the 28th
  })
  it('puts open orders and open to-dos on their day', () => {
    const order = (receipt_id: number, extra = {}) => ({ receipt_id, status: 'paid', is_paid: true, is_shipped: false, ship_by: new Date(2026, 11, 30, 9).toISOString(), items: [], ...extra }) as never
    const days = byDay([order(1), order(2, { is_shipped: true }), order(3, { ship_by: null }), order(4, { status: 'canceled' })], [todo(1, { due_on: '2026-12-30' }), todo(2, { due_on: '2026-12-30', done_at: 'x' }), todo(3)])
    expect([...days.keys()]).toEqual(['2026-12-30'])
    expect(days.get('2026-12-30')).toMatchObject({ orders: [{ receipt_id: 1 }], todos: [{ id: 1 }] })
  })
  it('counts who finished what', () => {
    const team = [{ user_id: 'me', name: 'Owner' }, { user_id: 'a', name: 'sarah' }, { user_id: 'b', name: 'david' }]
    const done = (id: number, done_by: string | null) => todo(id, { done_at: 'x', done_by })
    expect(countFinished([done(1, 'a'), done(2, null), done(3, null), done(4, 'a'), done(5, 'gone'), done(6, null)], team)).toEqual([{ id: 'a', n: 2 }, { id: 'gone', n: 1 }, { id: 'me', n: 0 }, { id: 'b', n: 0 }, { id: null, n: 3 }])
    const data = { team, me: 'me' }
    expect([nameOf('me', data, true), nameOf('a', data, true), nameOf('gone', data, true), nameOf('me', { team: [], me: 'a' }, false)]).toEqual(['you', 'sarah', 'someone who left', 'the owner'])
  })
})

describe('workflows', () => {
  it('describes when they start', () => {
    expect(whenText(KINDS.low_stock.start)).toBe('When a listing has 3 or fewer left')
    expect(whenText({ kind: 'weekly', amount: null, days: [5, 1] })).toBe('Every Mon, Fri')
    expect(whenText(KINDS.weekly.start)).toBe('Every weekday')
  })
  it('refuses incomplete ones and drops what a kind doesn’t use', () => {
    expect(checkWorkflow({ ...KINDS.new_order.start, steps: [' ', ''] })).toHaveProperty('error')
    expect(checkWorkflow({ ...KINDS.weekly.start, days: [] })).toHaveProperty('error')
    expect(checkWorkflow({ ...KINDS.low_stock.start, amount: null })).toHaveProperty('error')
    expect(checkWorkflow({ ...KINDS.ship_soon.start, steps: [' Ship ', ''], due_days: 4, days: [1] })).toMatchObject({ draft: { steps: ['Ship'], due_days: null, days: [], amount: 1 } })
  })
})

describe('after a sync', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' } as never
  const run = async (status: number) => {
    const asked: string[] = [], log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return new Response(status === 200 ? '2' : '{}', { status }) })
    await afterEtsySync(env, { state: 'not_connected' })
    return { asked, logged: log.mock.calls.length }
  }
  it('runs the workflows', async () => { expect(await run(200)).toEqual({ asked: ['etsy_run_workflows', 'etsy_printer_find'].map((f) => `https://x.supabase.co/rest/v1/rpc/${f}`), logged: 0 }) })
  it('stays quiet before the migration, and never throws', async () => {
    expect((await run(404)).logged).toBe(0)
    expect(await run(500)).toMatchObject({ asked: { length: 2 }, logged: 2 }) // one that fails doesn't stop the next
  })
})
