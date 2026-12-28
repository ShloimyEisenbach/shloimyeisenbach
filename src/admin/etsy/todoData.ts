import { db } from '../api'
import { NotSetUp, all } from './load'
import { addDays, orderState, type EtsyListing, type EtsyOrder } from './data'

/**
 * To-dos and workflows (0024_etsy_todos.sql), private per person since 0025_etsy_private_todos.sql: a manager only ever receives
 * their own, the owner everything. Comments came with 0026_etsy_todo_extras.sql. The database decides that, not this page, and fills in who did what and when.
 */
export interface Todo {
  id: number; title: string; notes: string
  assigned_to: string | null
  /** A calendar day, 2026-12-28. */
  due_on: string | null
  receipt_id: number | null; listing_id: number | null
  created_by: string | null
  /** A workflow of `created_by` made it. */
  by_workflow: boolean
  created_at: string
  done_at: string | null
  /** Null on a finished to-do means it was ticked off by itself. */
  done_by: string | null
}
export type TodoDraft = Pick<Todo, 'title' | 'notes' | 'assigned_to' | 'due_on' | 'receipt_id' | 'listing_id'>
export interface Member { user_id: string; name: string }
export type WorkflowKind = 'new_order' | 'personalized_order' | 'ship_soon' | 'low_stock' | 'weekly'
export interface Workflow {
  id: number; kind: WorkflowKind; steps: string[]
  amount: number | null
  /** 1 = Monday … 7 = Sunday */
  days: number[]
  due_days: number | null
  assigned_to: string | null
  auto_done: boolean
  enabled: boolean
  /** Null: the owner, before 0025. */
  made_by: string | null
}
export type WorkflowDraft = Omit<Workflow, 'id' | 'made_by'>

type Problem = { message: string; code?: string } | null
function check(error: Problem) {
  if (!error) return
  if (['PGRST205', 'PGRST204', 'PGRST202', '42P01', '42703', '42883'].includes(error.code ?? '')) throw new NotSetUp()
  // 23514: a rule of the tables, such as someone who just left the team
  throw new Error(error.code === '23514' && !error.message.includes('violates') ? error.message : 'That didn’t work. Try again.')
}

/** Who wrote a comment and when, for the list. */
export interface CommentHead { todo_id: number; created_by: string; created_at: string }
export interface Comment extends CommentHead { id: number; body: string }
export const MAX_COMMENT = 1000

export interface TodoData { todos: Todo[]; team: Member[]; me: string | null; /** Newest first. */ comments: CommentHead[] }
const COLUMNS = 'id,title,notes,assigned_to,due_on,receipt_id,listing_id,created_by,by_workflow,created_at,done_at,done_by'

/** Every open to-do (at most 1,000) and the 100 finished last. */
export async function loadTodos(): Promise<TodoData> {
  const [open, done, team, comments, session] = await Promise.all([
    db().from('etsy_todos').select(COLUMNS).is('done_at', null).order('due_on', { nullsFirst: false }).order('id').limit(1000),
    db().from('etsy_todos').select(COLUMNS).not('done_at', 'is', null).order('done_at', { ascending: false }).limit(100),
    db().rpc('etsy_team'),
    db().from('etsy_todo_comments').select('todo_id,created_by,created_at').order('created_at', { ascending: false }).limit(1000),
    db().auth.getSession(),
  ])
  for (const r of [open, done, team, comments]) check(r.error)
  return { todos: [...(open.data as Todo[]), ...(done.data as Todo[])], team: team.data as Member[], comments: comments.data as CommentHead[], me: session.data.session?.user.id ?? null }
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

export async function loadComments(todo: number): Promise<Comment[]> {
  const { data, error } = await db().from('etsy_todo_comments').select('id,todo_id,body,created_by,created_at').eq('todo_id', todo).order('id')
  check(error)
  return data as Comment[]
}
export async function addComment(todo: number, body: string) {
  const { data, error } = await db().from('etsy_todo_comments').insert({ todo_id: todo, body }).select('id')
  if (error?.code === '42501' || error?.code === '23503') throw new Error('This to-do is no longer there, or no longer yours.')
  check(error); changed(data)
}
export async function deleteComment(id: number) { check((await db().from('etsy_todo_comments').delete().eq('id', id)).error) }

/** Finished to-dos are removed after this many days. */
export const KEEP_DAYS = 90
/** Everything finished since `from`, newest first. Only the owner receives other people's. */
export const loadFinished = (from: Date) =>
  all<Todo>((a, b) => db().from('etsy_todos').select(COLUMNS).gte('done_at', from.toISOString()).order('done_at', { ascending: false }).order('id').range(a, b))

export async function loadWorkflows(): Promise<Workflow[]> {
  const { data, error } = await db().from('etsy_workflows').select('id,kind,steps,amount,days,due_days,assigned_to,auto_done,enabled,made_by').order('id')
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

/** Someone's name on screen. Managers only ever get to see themselves and the owner. */
export const nameOf = (id: string | null, data: Pick<TodoData, 'team' | 'me'>, owner: boolean) => (id === data.me ? 'you' : data.team.find((m) => m.user_id === id)?.name ?? (owner ? 'someone who left' : 'the owner'))

/** How many each person finished, most first. `id` null: ticked off by itself. People on the team who finished nothing are listed too. */
export function countFinished(todos: Todo[], team: Member[]): { id: string | null; n: number }[] {
  const n = new Map<string | null, number>(team.map((m) => [m.user_id, 0]))
  for (const t of todos) n.set(t.done_by, (n.get(t.done_by) ?? 0) + 1)
  return [...n].map(([id, count]) => ({ id, n: count })).sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.n - a.n)
}

/** The weeks (Sunday first) that show the month of `month`, days of the neighbouring months included. */
export function monthDays(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1), last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  return Array.from({ length: Math.ceil((first.getDay() + last.getDate()) / 7) * 7 }, (_, i) => addDays(first, i - first.getDay()))
}
export interface CalendarDay { orders: EtsyOrder[]; todos: Todo[] }
/** Orders still to ship by their ship-by date, and open to-dos by their due date. */
export function byDay(orders: EtsyOrder[], todos: Todo[]): Map<string, CalendarDay> {
  const days = new Map<string, CalendarDay>()
  const at = (k: string) => { let d = days.get(k); if (!d) days.set(k, (d = { orders: [], todos: [] })); return d }
  for (const o of orders) if (orderState(o) === 'open' && o.ship_by) at(dayKey(new Date(o.ship_by))).orders.push(o)
  for (const t of todos) if (!t.done_at && t.due_on) at(t.due_on).todos.push(t)
  return days
}

export type TodoFilter = 'mine' | 'open' | 'done'
/** "Mine" includes what nobody has been given yet, which only the owner receives, so it can't be overlooked. Earliest due date first, then oldest. */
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
  personalized_order: { name: 'A new personalized order comes in', start: { kind: 'personalized_order', steps: ['Check the personalization', 'Send it to the printing company'], amount: null, days: [], due_days: 1, assigned_to: null, auto_done: false, enabled: true } },
  ship_soon: { name: 'An order has to ship soon', start: { kind: 'ship_soon', steps: ['Ship this order'], amount: 1, days: [], due_days: null, assigned_to: null, auto_done: true, enabled: true } },
  low_stock: { name: 'A listing runs low', start: { kind: 'low_stock', steps: ['Restock this listing'], amount: 3, days: [], due_days: null, assigned_to: null, auto_done: true, enabled: true } },
  weekly: { name: 'On set days of the week', start: { kind: 'weekly', steps: ['Answer Etsy messages'], amount: null, days: [1, 2, 3, 4, 5], due_days: 0, assigned_to: null, auto_done: false, enabled: true } },
}

/** When a workflow starts, as a sentence. */
export function whenText(w: Pick<Workflow, 'kind' | 'amount' | 'days'>): string {
  if (w.kind === 'new_order') return 'When a new order comes in'
  if (w.kind === 'personalized_order') return 'When a new personalized order comes in'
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

/** Reminder emails (0025). Everyone reads and saves only their own row. */
export interface ReminderDraft { enabled: boolean; include: 'due' | 'soon' | 'all'; hour: number; days: number[] }
export interface Reminders extends ReminderDraft { sent_at: string | null; problem: string | null }
export const DEFAULT_REMINDERS: ReminderDraft = { enabled: false, include: 'due', hour: 8, days: [1, 2, 3, 4, 5] }
export const INCLUDE: [ReminderDraft['include'], string][] = [['due', 'Due today or late'], ['soon', 'Late, or due in the next 3 days'], ['all', 'Everything that is open']]
export const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`

export async function loadReminders(): Promise<{ row: Reminders | null; email: string }> {
  const [{ data, error }, session] = await Promise.all([db().from('etsy_reminders').select('enabled,include,hour,days,sent_at,problem').limit(1), db().auth.getSession()])
  check(error)
  return { row: (data as Reminders[])[0] ?? null, email: session.data.session?.user.email ?? '' }
}
export async function saveReminders(d: ReminderDraft) {
  const { data: s } = await db().auth.getSession()
  const { data, error } = await db().from('etsy_reminders').upsert({ user_id: s.session?.user.id, ...d, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }, { onConflict: 'user_id' }).select('user_id')
  check(error); changed(data)
}
/** The server sends it to the signed-in person's own address, whatever the page says. */
export async function testReminder(): Promise<{ sent_to?: string; error?: string }> {
  const { data } = await db().auth.getSession()
  const r = await fetch('/api/etsy/reminders', { method: 'POST', headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` } }).catch(() => null)
  const j = r && ((await r.json().catch(() => null)) as { sent_to?: string; error?: string } | null)
  return j && (j.sent_to || j.error) ? j : { error: 'Couldn’t reach the server. Try again in a minute.' }
}
