import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { Card } from '../Visitors'
import { Field, Modal, confirmDelete, useToast } from '../ui'
import { NotSetUp, type Shop } from './load'
import { orderState, plural } from './data'
import { Comments } from './Comments'
import { Finished } from './Finished'
import { about, deleteTodo, dueLabel, loadTodos, nameOf, orderName, pickTodos, saveTodo, setDone, type Member, type Todo, type TodoData, type TodoDraft, type TodoFilter } from './todoData'
import { MySettings } from './Reminders'
import { Workflows } from './Workflows'

/** `now` changes whenever the shop is loaded again, for instance after a sync, which may have run workflows. */
export function useTodos(now: Date) {
  const [data, setData] = useState<TodoData | null>(null)
  const [err, setErr] = useState<'' | 'setup' | 'failed'>('')
  const load = useCallback(() => loadTodos().then((d) => { setData(d); setErr('') }, (e) => setErr(e instanceof NotSetUp ? 'setup' : 'failed')), [])
  // Others tick things off too, so look again now and then
  useEffect(() => { load(); const t = setInterval(load, 2 * 60_000); return () => clearInterval(t) }, [load, now])
  return { data, err, load }
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function Due({ due, now }: { due: string; now: Date }) {
  const { text, tone } = dueLabel(due, now)
  return <span className={cn('inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium', tone === 'bad' ? 'bg-red-500/15' : tone === 'warn' ? 'bg-amber-500/20' : 'bg-[var(--surface-2)]')}>{text}</span>
}

export function TeamSelect({ team, me, value, onChange }: { team: Member[]; me: string | null; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">No one yet</option>
      {team.map((m) => <option key={m.user_id} value={m.user_id}>{m.user_id === me ? `Me (${m.name})` : m.name}</option>)}
    </select>
  )
}

function TodoForm({ start, shop, data, owner, onSave, onCancel, onDelete }: { start: TodoDraft; shop: Shop; data: TodoData; owner: boolean; onSave: (d: TodoDraft) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const [d, setD] = useState(start)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (p: Partial<TodoDraft>) => { setD({ ...d, ...p }); setErr('') }
  const link = d.receipt_id ? `o${d.receipt_id}` : d.listing_id ? `l${d.listing_id}` : ''
  const orders = shop.orders.filter((o) => orderState(o) === 'open' || o.receipt_id === d.receipt_id)
  const listings = shop.listings.filter((l) => l.state === 'active' || l.state === 'sold_out' || l.listing_id === d.listing_id).sort((a, b) => a.title.localeCompare(b.title))
  // Its order or listing may no longer be in the synced copy; keep the link anyway
  const lost = (d.receipt_id && !orders.some((o) => o.receipt_id === d.receipt_id)) || (d.listing_id && !listings.some((l) => l.listing_id === d.listing_id))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const title = d.title.trim()
    if (!title) return setErr('Write what has to be done.')
    setBusy(true)
    try { await onSave({ ...d, title }) } catch (x) { setErr((x as Error).message); setBusy(false) }
  }
  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-4" noValidate onSubmit={submit}>
      <Field label="To-do"><input className="input" autoFocus maxLength={200} value={d.title} onChange={(e) => set({ title: e.target.value })} /></Field>
      <div className={cn('grid gap-4', owner && 'grid-cols-2')}>
        {owner && <Field label="For"><TeamSelect team={data.team} me={data.me} value={d.assigned_to} onChange={(assigned_to) => set({ assigned_to })} /></Field>}
        <Field label="Due"><input className="input" type="date" value={d.due_on ?? ''} onChange={(e) => set({ due_on: e.target.value || null })} /></Field>
      </div>
      <Field label="About">
        <select className="input" value={link} onChange={(e) => { const v = e.target.value, n = Number(v.slice(1)); set({ receipt_id: v[0] === 'o' ? n : null, listing_id: v[0] === 'l' ? n : null }) }}>
          <option value="">Nothing in particular</option>
          {lost && <option value={link}>{about(d, [], [])!.text}</option>}
          {orders.length > 0 && <optgroup label="Orders to ship">{orders.map((o) => <option key={o.receipt_id} value={`o${o.receipt_id}`}>{orderName(o)}</option>)}</optgroup>}
          {listings.length > 0 && <optgroup label="Listings">{listings.map((l) => <option key={l.listing_id} value={`l${l.listing_id}`}>{l.title}</option>)}</optgroup>}
        </select>
      </Field>
      <Field label="Notes" hint={owner ? 'Only you and the person it’s for can read this.' : 'Only you and the owner can read this.'}><textarea className="input" rows={3} maxLength={2000} value={d.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onDelete && <button type="button" className="btn btn-ghost mr-auto" disabled={busy} onClick={onDelete}>Delete</button>}
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

function Row({ t, shop, data, owner, busy, onDone, onOpen }: { t: Todo; shop: Shop; data: TodoData; owner: boolean; busy: boolean; onDone: () => void; onOpen: () => void }) {
  const who = (id: string | null) => nameOf(id, data, owner)
  const said = data.comments.filter((c) => c.todo_id === t.id)
  const link = about(t, shop.orders, shop.listings)
  const small: ReactNode[] = []
  if (link) small.push(link.url ? <a href={link.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">{link.text}</a> : link.text)
  if (t.done_at) small.push(t.done_by ? `Done by ${who(t.done_by)}, ${day(t.done_at)}` : `Ticked off by itself, ${day(t.done_at)}`)
  else if (owner) small.push(t.assigned_to ? `For ${who(t.assigned_to)}` : 'For no one yet')
  if (t.by_workflow) small.push('From a workflow')
  if (said.length) small.push(<b className="font-medium text-[var(--fg)]">{plural(said.length, 'comment')}, last by {who(said[0].created_by)} {day(said[0].created_at)}</b>)
  return (
    <li className="tile flex items-start gap-3 rounded-2xl px-4 py-3">
      <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--fg)]" checked={!!t.done_at !== busy} disabled={busy} onChange={onDone} aria-label={`Done: ${t.title}`} />
      <div className="min-w-0 flex-1">
        <button className={cn('break-words text-left font-medium underline-offset-4 hover:underline', t.done_at && 'muted line-through')} onClick={onOpen}>{t.title}</button>
        <div className="mt-0.5 break-words text-sm muted">{small.map((s, i) => <span key={i}>{i > 0 && ' · '}{s}</span>)}</div>
        {t.notes && <p className="mt-1 line-clamp-2 whitespace-pre-line break-words text-sm">{t.notes}</p>}
      </div>
      {t.due_on && !t.done_at && <Due due={t.due_on} now={shop.now} />}
    </li>
  )
}

const BLANK: TodoDraft = { title: '', notes: '', assigned_to: null, due_on: null, receipt_id: null, listing_id: null }
const toDraft = ({ title, notes, assigned_to, due_on, receipt_id, listing_id }: Todo): TodoDraft => ({ title, notes, assigned_to, due_on, receipt_id, listing_id })

/** The To-dos view: someone's own list (the owner's holds everyone's), the workflows that add to it, and their settings. */
export function Todos({ shop, owner }: { shop: Shop; owner: boolean }) {
  const toast = useToast()
  const { data, err, load } = useTodos(shop.now)
  const [params, setParams] = useSearchParams()
  const [f, setF] = useState<TodoFilter>('mine')
  const [shown, setShown] = useState(50)
  const [edit, setEdit] = useState<Todo | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  // "Add to-do" on an order or listing opens this page with its number (AddTodo below)
  const id = (k: string) => (/^\d{1,18}$/.test(params.get(k) ?? '') ? Number(params.get(k)) : null)
  const adding = params.has('add')
  const show = (p: Record<string, string>) => setParams({ view: 'todos', ...p }, { replace: true })
  const close = () => { setEdit(null); if (adding) show({}) }

  if (err === 'setup') return <p role="status" className="rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]">{owner ? <>To start with to-dos, run <b className="font-[620]">supabase/migrations/0026_etsy_todo_extras.sql</b> in the Supabase SQL Editor, then refresh this page.</> : 'To-dos aren’t switched on yet. Ask the owner.'}</p>
  if (!data) return err ? <p role="alert">Couldn’t load the to-dos. <button className="underline" onClick={load}>Try again</button></p> : <p className="muted">Loading…</p>
  if (params.get('show') === 'settings') return <MySettings owner={owner} onBack={() => show({})} />
  if (owner && params.get('show') === 'finished') return <Finished shop={shop} data={data} onBack={() => show({})} />
  if (params.get('show') === 'workflows') return <Workflows owner={owner} data={data} onBack={() => { load(); show({}) }} />

  const list = pickTodos(data.todos, f, data.me)
  const tick = async (t: Todo) => {
    setBusy(t.id)
    try { await setDone(t.id, !t.done_at) } catch (e) { toast((e as Error).message, 'error') }
    await load(); setBusy(null)
  }
  const save = async (d: TodoDraft) => { await saveTodo(edit?.id ?? null, d); await load(); toast(edit ? 'Saved' : 'To-do added'); close() }
  const remove = async (t: Todo) => {
    if (!confirmDelete(`“${t.title}”`)) return
    try { await deleteTodo(t.id); setEdit(null) } catch (e) { toast((e as Error).message, 'error') }
    await load()
  }
  const chips: [TodoFilter, string][] = owner ? [['mine', 'For me'], ['open', 'All'], ['done', 'Done']] : [['mine', 'To do'], ['done', 'Done']]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter to-dos" className="flex flex-wrap gap-2">{chips.map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={f === v} onClick={() => { setF(v); setShown(50) }}>{l}{v !== 'done' && ` · ${pickTodos(data.todos, v, data.me).length}`}</button>)}</div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => show({ show: 'settings' })}>My settings</button>
          {owner && <button className="btn btn-ghost btn-sm" onClick={() => show({ show: 'finished' })}>Who finished what</button>}
          <Link className="btn btn-ghost btn-sm" to="?view=orders&show=calendar">Calendar</Link>
          <button className="btn btn-ghost btn-sm" onClick={() => show({ show: 'workflows' })}>Workflows</button>
          <button className="btn btn-primary btn-sm" onClick={() => show({ add: '1' })}>Add to-do</button>
        </div>
      </div>
      <p className="text-sm muted">{owner ? 'You see everyone’s to-dos. Each manager sees only their own.' : 'Only you and the owner can see your to-dos.'}</p>
      {err && <p role="alert" className="text-sm">Couldn’t refresh the to-dos, so this may be out of date. <button className="underline" onClick={load}>Try again</button></p>}
      {list.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">{f === 'done' ? 'Nothing finished yet. Finished to-dos stay here for 90 days.' : 'Nothing to do right now.'}</p>
        : <ul className="grid gap-2">{list.slice(0, shown).map((t) => <Row key={t.id} t={t} shop={shop} data={data} owner={owner} busy={busy === t.id} onDone={() => tick(t)} onOpen={() => setEdit(t)} />)}</ul>}
      {list.length > shown && <button className="btn btn-ghost justify-self-center" onClick={() => setShown(shown + 50)}>Show more</button>}
      <Modal open={adding || !!edit} onClose={close} title={edit ? 'Edit to-do' : 'Add to-do'}>
        {(adding || edit) && <TodoForm key={edit?.id ?? 'new'} start={edit ? toDraft(edit) : { ...BLANK, assigned_to: data.me, receipt_id: id('order'), listing_id: id('order') ? null : id('listing') }} shop={shop} data={data} owner={owner} onSave={save} onCancel={close} onDelete={edit && (owner || edit.created_by === data.me) ? () => remove(edit) : undefined} />}
        {edit && <Comments todo={edit} data={data} owner={owner} onChange={load} />}
      </Modal>
    </div>
  )
}

/** On the overview. Stays away until to-dos are set up and there is something to do. */
export function TodoCard({ now }: { now: Date }) {
  const { data } = useTodos(now)
  const list = data ? pickTodos(data.todos, 'mine', data.me) : []
  if (!list.length) return null
  return (
    <Card title={`Your to-dos · ${list.length}`}>
      <ul className="grid text-sm">{list.slice(0, 4).map((t) => <li key={t.id} className="flex items-center justify-between gap-3 border-t py-1.5 hairline first:border-0"><span className="min-w-0 truncate">{t.title}</span>{t.due_on && <Due due={t.due_on} now={now} />}</li>)}</ul>
      <Link className="btn btn-ghost btn-sm mt-3" to="?view=todos">{list.length > 4 ? `See all ${plural(list.length, 'to-do')}` : 'Open to-dos'}</Link>
    </Card>
  )
}

/** A link on an order or listing that starts a to-do about it. */
export const AddTodo = ({ order, listing, name }: { order?: number; listing?: number; name: string }) => (
  <Link className="btn btn-ghost btn-sm mt-2" to={`?view=todos&add=1&${order ? `order=${order}` : `listing=${listing}`}`} aria-label={`Add a to-do about ${name}`}>Add to-do</Link>
)
