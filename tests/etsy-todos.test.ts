import { afterEach, describe, expect, it, vi } from 'vitest'
import { afterEtsySync } from '../functions/_etsy-after-sync'
import { KINDS, about, checkWorkflow, dayKey, dueLabel, pickTodos, whenText, type Todo } from '../src/admin/etsy/todoData'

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
