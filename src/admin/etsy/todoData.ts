import { db } from '../api'
import { NotSetUp } from './load'
import type { EtsyListing, EtsyOrder } from './data'

/** To-dos and workflows (0024_etsy_todos.sql). The database decides who may do what, and fills in who did it and when. */
export interface Todo {
  id: number; title: string; notes: string
  assigned_to: string | null
  /** A calendar day, 2026-12-28. */
  due_on: string | null
  receipt_id: number | null; listing_id: number | null
  /** Null when a workflow made it. */
  created_by: string | null
  created_at: string
  done_at: string | null
  /** Null on a finished to-do means it was ticked off by itself. */
  done_by: string | null
}
export type TodoDraft = Pick<Todo, 'title' | 'notes' | 'assigned_to' | 'due_on' | 'receipt_id' | 'listing_id'>
export interface Member { user_id: string; name: string }
export type WorkflowKind = 'new_order' | 'ship_soon' | 'low_stock' | 'weekly'
export interface Workflow {
  id: number; kind: WorkflowKind; steps: string[]
  amount: number | null
  /** 1 = Monday … 7 = Sunday */
  days: number[]
  due_days: number | null
  assigned_to: string | null
  auto_done: boolean
  enabled: boolean
}
export type WorkflowDraft = Omit<Workflow, 'id'>

type Problem = { message: string; code?: string } | null
function check(error: Problem) {
  if (!error) return
  if (['PGRST205', 'PGRST202', '42P01', '42883'].includes(error.code ?? '')) throw new NotSetUp()
  // 23514: a rule of the tables, such as someone who just left the team
  throw new Error(error.code === '23514' && !error.message.includes('violates') ? error.message : 'That didn’t work. Try again.')
}

export interface TodoData { todos: Todo[]; team: Member[]; me: string | null }
const COLUMNS = 'id,title,notes,assigned_to,due_on,receipt_id,listing_id,created_by,created_at,done_at,done_by'

/** Every open to-do (at most 1,000) and the 100 finished last. */
export async function loadTodos(): Promise<TodoData> {
  const [open, done, team, session] = await Promise.all([
    db().from('etsy_todos').select(COLUMNS).is('done_at', null).order('due_on', { nullsFirst: false }).order('id').limit(1000),
    db().from('etsy_todos').select(COLUMNS).not('done_at', 'is', null).order('done_at', { ascending: false }).limit(100),
    db().rpc('etsy_team'),
    db().auth.getSession(),
  ])
  for (const r of [open, done, team]) check(r.error)
  return { todos: [...(open.data as Todo[]), ...(done.data as Todo[])], team: team.data as Member[], me: session.data.session?.user.id ?? null }
}

/** Without an answer row nothing was saved, for instance because someone else deleted it. */
function changed(rows: unknown[] | null) { if (!rows?.length) throw new Error('This is no longer there. It may have been deleted.') }

export async function saveTodo(id: number | null, d: TodoDraft) {
  const t = db().from('etsy_todos')
  const { data, error } = await (id === null ? t.insert(d) : t.update(d).eq('id', id)).select('id')
  check(error); changed(data)
}
export async function setDone(id: number, done: boolean) {
  const { data, error } = await db().from('etsy_todos').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id).select('id')
  check(error); changed(data)
}
export async function deleteTodo(id: number) { check((await db().from('etsy_todos').delete().eq('id', id)).error) }

export async function loadWorkflows(): Promise<Workflow[]> {
  const { data, error } = await db().from('etsy_workflows').select('id,kind,steps,amount,days,due_days,assigned_to,auto_done,enabled').order('id')
  check(error)
  return data as Workflow[]
}
export async function saveWorkflow(id: number | null, d: Partial<WorkflowDraft>) {
  const { kind, ...rest } = d // what starts a workflow can't change afterwards
  const t = db().from('etsy_workflows'), tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const { data, error } = await (id === null ? t.insert({ kind, ...rest, tz }) : t.update({ ...rest, tz }).eq('id', id)).select('id')
  check(error); changed(data)
}
export async function deleteWorkflow(id: number) { check((await db().from('etsy_workflows').delete().eq('id', id)).error) }

/** 2026-12-28 in the person's own time zone. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** "Today", "Late, was due Dec 24"… */
export function dueLabel(due: string, now: Date): { text: string; tone?: 'warn' | 'bad' } {
  const [y, m, d] = due.split('-').map(Number), date = new Date(y, m - 1, d)
  const days = Math.round((date.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
  const text = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  if (days < 0) return { text: `Late, was due ${text}`, tone: 'bad' }
  return days === 0 ? { text: 'Due today', tone: 'warn' } : { text: days === 1 ? 'Due tomorrow' : `Due ${text}` }
}

export type TodoFilter = 'mine' | 'open' | 'done'
/** "Mine" includes what nobody has been given yet, so it can't be overlooked. Earliest due date first, then oldest. */
export function pickTodos(todos: Todo[], f: TodoFilter, me: string | null): Todo[] {
  if (f === 'done') return todos.filter((t) => t.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!))
  return todos.filter((t) => !t.done_at && (f === 'open' || !t.assigned_to || t.assigned_to === me))
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.id - b.id)
}

export const orderName = (o: Pick<EtsyOrder, 'receipt_id' | 'items'>) => `Order #${o.receipt_id}${o.items.length ? `, ${o.items.map((i) => i.title).join(', ')}` : ''}`
/** What a to-do is about. The details come from the synced shop, so a number alone is shown when they are gone. */
export function about(t: Pick<Todo, 'receipt_id' | 'listing_id'>, orders: EtsyOrder[], listings: EtsyListing[]): { text: string; url: string | null } | null {
  if (t.receipt_id) { const o = orders.find((x) => x.receipt_id === t.receipt_id); return { text: orderName(o ?? { receipt_id: t.receipt_id, items: [] }), url: null } }
  if (t.listing_id) { const l = listings.find((x) => x.listing_id === t.listing_id); return { text: l?.title ?? `Listing #${t.listing_id}`, url: l?.url ?? null } }
  return null
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const KINDS: Record<WorkflowKind, { name: string; start: WorkflowDraft }> = {
  new_order: { name: 'A new order comes in', start: { kind: 'new_order', steps: ['Make the item', 'Pack and ship'], amount: null, days: [], due_days: 2, assigned_to: null, auto_done: true, enabled: true } },
  ship_soon: { name: 'An order has to ship soon', start: { kind: 'ship_soon', steps: ['Ship this order'], amount: 1, days: [], due_days: null, assigned_to: null, auto_done: true, enabled: true } },
  low_stock: { name: 'A listing runs low', start: { kind: 'low_stock', steps: ['Restock this listing'], amount: 3, days: [], due_days: null, assigned_to: null, auto_done: true, enabled: true } },
  weekly: { name: 'On set days of the week', start: { kind: 'weekly', steps: ['Answer Etsy messages'], amount: null, days: [1, 2, 3, 4, 5], due_days: 0, assigned_to: null, auto_done: false, enabled: true } },
}

/** When a workflow starts, as a sentence. */
export function whenText(w: Pick<Workflow, 'kind' | 'amount' | 'days'>): string {
  if (w.kind === 'new_order') return 'When a new order comes in'
  if (w.kind === 'ship_soon') return w.amount === 0 ? 'On the day an order has to ship' : `When an order has to ship within ${w.amount === 1 ? 'a day' : `${w.amount} days`}`
  if (w.kind === 'low_stock') return w.amount === 0 ? 'When a listing sells out' : `When a listing has ${w.amount} or fewer left`
  const days = [...w.days].sort()
  return days.length === 7 ? 'Every day' : days.join() === '1,2,3,4,5' ? 'Every weekday' : `Every ${days.map((d) => WEEKDAYS[d - 1]).join(', ')}`
}

/** Tidies a workflow form, or says what is missing. */
export function checkWorkflow(d: WorkflowDraft): { error: string } | { draft: WorkflowDraft } {
  const steps = d.steps.map((s) => s.trim()).filter(Boolean)
  if (!steps.length) return { error: 'Write at least one to-do.' }
  if (d.kind === 'weekly' && !d.days.length) return { error: 'Choose at least one day.' }
  const needs = d.kind === 'ship_soon' || d.kind === 'low_stock'
  if (needs && (d.amount === null || !Number.isInteger(d.amount) || d.amount < 0 || d.amount > 999)) return { error: 'Enter a whole number from 0 to 999.' }
  return { draft: { ...d, steps, amount: needs ? d.amount : null, days: d.kind === 'weekly' ? d.days : [], due_days: d.kind === 'ship_soon' ? null : d.due_days, auto_done: d.kind !== 'weekly' && d.auto_done } }
}
