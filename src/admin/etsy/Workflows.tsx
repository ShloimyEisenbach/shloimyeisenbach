import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Field, Modal, Toggle, useToast } from '../ui'
import { cn } from '@/lib/utils'
import { plural } from './data'
import { TeamSelect } from './Todos'
import { KINDS, WEEKDAYS, checkWorkflow, deleteWorkflow, loadWorkflows, nameOf, saveWorkflow, whenText, type TodoData, type Workflow, type WorkflowDraft, type WorkflowKind } from './todoData'

const number = (v: string) => (/^\d{1,3}$/.test(v) ? Number(v) : null)
/** What switching it on does with what is already there. Matches etsy_run_workflows in 0026. */
const FIRST: Record<WorkflowKind, string> = {
  new_order: 'Starts with orders placed after you switch it on.',
  personalized_order: 'Only orders with personalization, placed after you switch it on. If you also have a workflow for every new order, both add their to-dos.',
  ship_soon: 'Includes orders that are already waiting to ship, except those more than 30 days late.',
  low_stock: 'Listings that are already low are skipped until they are restocked and run low again.',
  weekly: 'If today is one of the days, today counts too.',
}

function WorkflowForm({ start, isNew, choose, data, onSave, onCancel }: { start: WorkflowDraft; isNew: boolean; /** Whether it can make to-dos for somebody else */ choose: boolean; data: TodoData; onSave: (d: WorkflowDraft) => Promise<void>; onCancel: () => void }) {
  const [d, setD] = useState(start)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (p: Partial<WorkflowDraft>) => { setD({ ...d, ...p }); setErr('') }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const r = checkWorkflow(d)
    if ('error' in r) return setErr(r.error)
    setBusy(true)
    try { await onSave(r.draft) } catch (x) { setErr((x as Error).message); setBusy(false) }
  }
  return (
    <form className="grid grid-cols-[minmax(0,1fr)] gap-4" noValidate onSubmit={submit}>
      <Field label="When" hint={isNew ? FIRST[d.kind] : undefined}>
        <select className="input" disabled={!isNew} value={d.kind} onChange={(e) => { setD({ ...KINDS[e.target.value as WorkflowKind].start, assigned_to: d.assigned_to }); setErr('') }}>
          {(Object.keys(KINDS) as WorkflowKind[]).map((k) => <option key={k} value={k}>{KINDS[k].name}</option>)}
        </select>
      </Field>
      {d.kind === 'ship_soon' && <Field label="Days before the ship-by date"><input className="input" inputMode="numeric" value={d.amount ?? ''} onChange={(e) => set({ amount: number(e.target.value) })} /></Field>}
      {d.kind === 'low_stock' && <Field label="This many left, or fewer"><input className="input" inputMode="numeric" value={d.amount ?? ''} onChange={(e) => set({ amount: number(e.target.value) })} /></Field>}
      {d.kind === 'weekly' && (
        <div role="group" aria-label="Days" className="flex flex-wrap gap-2">
          {WEEKDAYS.map((name, i) => <button key={name} type="button" className="chip" aria-pressed={d.days.includes(i + 1)} onClick={() => set({ days: d.days.includes(i + 1) ? d.days.filter((x) => x !== i + 1) : [...d.days, i + 1] })}>{name}</button>)}
        </div>
      )}
      <Field label="Create these to-dos" hint="One per line, up to 8."><textarea className="input" rows={4} value={d.steps.join('\n')} onChange={(e) => set({ steps: e.target.value.split('\n').slice(0, 8).map((s) => s.slice(0, 200)) })} /></Field>
      <div className={cn('grid items-start gap-4', choose && 'grid-cols-2')}>
        {choose && <Field label="For"><TeamSelect team={data.team} me={data.me} value={d.assigned_to} onChange={(assigned_to) => set({ assigned_to })} /></Field>}
        {d.kind === 'ship_soon' ? <Field label="Due"><input className="input" disabled value="Ship-by date" /></Field> : (
          <Field label="Due">
            <select className="input" value={d.due_days ?? ''} onChange={(e) => set({ due_days: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">No due date</option>
              {[...new Set([0, 1, 2, 3, 5, 7, 14, ...(d.due_days === null ? [] : [d.due_days])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n === 0 ? 'The same day' : `${plural(n, 'day')} later`}</option>)}
            </select>
          </Field>
        )}
      </div>
      {d.kind !== 'weekly' && <Toggle checked={d.auto_done} onChange={(auto_done) => set({ auto_done })} label={d.kind === 'low_stock' ? 'Tick off by itself when it’s back in stock' : 'Tick off by itself when the order ships or is canceled'} />}
      {d.kind === 'personalized_order' && d.auto_done && <p className="text-sm muted">Buying a shipping label on Etsy marks the order as shipped, so these can be ticked off before the item is made. Orders already marked as shipped when they are copied get no to-do.</p>}
      {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : isNew ? 'Switch on' : 'Save'}</button>
      </div>
    </form>
  )
}

/** Rules that add to-dos by themselves. A manager has their own, for themselves; the owner sees all of them. The database decides that. */
export function Workflows({ owner, data, onBack }: { owner: boolean; data: TodoData; onBack: () => void }) {
  const toast = useToast()
  const [list, setList] = useState<Workflow[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [edit, setEdit] = useState<Workflow | 'new' | null>(null)
  const load = useCallback(() => loadWorkflows().then((w) => { setList(w); setFailed(false) }, () => setFailed(true)), [])
  useEffect(() => { load() }, [load])
  const run = async (job: Promise<void>, done: string) => {
    try { await job; toast(done) } catch (e) { toast((e as Error).message, 'error') }
    await load()
  }
  const who = (id: string | null) => (id ? nameOf(id, data, owner) : 'no one yet')
  /** Made by a manager, so it's only ever for that manager. Never true for managers looking at their own. */
  const theirs = (w: Workflow) => owner && !!w.made_by && data.team.find((m) => m.user_id === w.made_by)?.name !== 'Owner'
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>Back to to-dos</button>
        <button className="btn btn-primary btn-sm" onClick={() => setEdit('new')}>Add workflow</button>
      </div>
      <p className="text-sm muted">Workflows create to-dos for you. They run after each sync, so a new to-do can take up to about 2 hours to appear{owner && ', or press Sync now'}. They never change the Etsy shop or message anyone. {owner ? 'You see everyone’s workflows. Each manager sees only their own.' : 'Only you and the owner can see yours.'}</p>
      {failed && <p role="alert">Couldn’t load the workflows. <button className="underline" onClick={load}>Try again</button></p>}
      {!list ? !failed && <p className="muted">Loading…</p> : list.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">No workflows yet. Add one to have to-dos created for new orders, low stock or set days.</p> : (
        <ul className="grid gap-2">{list.map((w) => (
          <li key={w.id} className="tile grid gap-3 rounded-2xl px-4 py-3">
            <div className="min-w-0">
              <div className="font-medium">{whenText(w)}{!w.enabled && <span className="font-normal muted"> (switched off)</span>}</div>
              <ul className="mt-1 list-disc pl-5 text-sm">{w.steps.map((s, i) => <li key={i} className="break-words">{s}</li>)}</ul>
              <div className="mt-1 text-sm muted">{theirs(w) ? `Made by ${who(w.made_by)}, for themselves` : `For ${who(w.assigned_to)}`}{w.kind === 'ship_soon' ? ' · Due on the ship-by date' : w.due_days === null ? '' : w.due_days === 0 ? ' · Due the same day' : ` · Due ${plural(w.due_days, 'day')} later`}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Toggle label="On" checked={w.enabled} onChange={(enabled) => run(saveWorkflow(w.id, { enabled }), enabled ? 'Switched on' : 'Switched off')} />
              <button className="btn btn-ghost btn-sm ml-auto" onClick={() => setEdit(w)} aria-label={`Edit: ${whenText(w)}`}>Edit</button>
              <button className="btn btn-ghost btn-sm" aria-label={`Delete: ${whenText(w)}`} onClick={() => { if (window.confirm('Delete this workflow? The to-dos it already made stay.')) run(deleteWorkflow(w.id), 'Workflow deleted') }}>Delete</button>
            </div>
          </li>
        ))}</ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Add workflow' : 'Edit workflow'}>
        {edit && <WorkflowForm key={edit === 'new' ? 'new' : edit.id} isNew={edit === 'new'} choose={owner && (edit === 'new' || !theirs(edit))} start={edit === 'new' ? { ...KINDS.new_order.start, assigned_to: data.me } : edit} data={data} onCancel={() => setEdit(null)}
          onSave={async (d) => { const { kind, steps, amount, days, due_days, assigned_to, auto_done, enabled } = d; await saveWorkflow(edit === 'new' ? null : edit.id, { kind, steps, amount, days, due_days, assigned_to, auto_done, enabled }); await load(); toast(edit === 'new' ? 'Workflow switched on' : 'Saved'); setEdit(null) }} />}
      </Modal>
    </div>
  )
}
