import { useEffect, useState } from 'react'
import type { TimelineEntry } from '@/lib/types'
import { formatDate } from '@/lib/utils'
import { IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { MediaField } from './Media'
import { Field, Modal, Toggle, confirmDelete, useToast } from './ui'

const KINDS: TimelineEntry['kind'][] = ['milestone', 'project', 'achievement', 'life']

export function TimelineAdmin() {
  const toast = useToast()
  const [items, setItems] = useState<TimelineEntry[] | null>(null)
  const [edit, setEdit] = useState<TimelineEntry | null>(null)
  const load = () => must(db().from('timeline_entries').select('*').order('date')).then((d) => setItems(d as TimelineEntry[])).catch((e) => toast(e.message, 'error'))
  useEffect(() => { load() }, [])
  const save = async () => {
    if (!edit) return
    if (!edit.title.trim() || !edit.date) return toast('Add a date and a title.', 'error')
    const { id, ...row } = edit
    delete (row as Record<string, unknown>).created_at; delete (row as Record<string, unknown>).updated_at
    if (row.media_url === undefined) delete row.media_url // database not yet updated with migration 0010
    try { id ? await must(db().from('timeline_entries').update(row).eq('id', id)) : await must(db().from('timeline_entries').insert(row)); toast('Saved'); setEdit(null); load() } catch (e) { toast((e as Error).message, 'error') }
  }
  const remove = async (t: TimelineEntry) => { if (!confirmDelete(`“${t.title}”`)) return; await must(db().from('timeline_entries').delete().eq('id', t.id)).catch((e) => toast(e.message, 'error')); load() }
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-[640] tracking-[-0.04em]">Timeline</h1><p className="muted">Entries are shown in date order.</p></div>
        <button className="btn btn-primary" onClick={() => setEdit({ id: '', date: new Date().toISOString().slice(0, 10), title: '', description: '', kind: 'milestone', link: null, status: 'published', sort_order: 0 })}>New entry</button>
      </div>
      {!items ? <p className="muted">Loading…</p> : !items.length ? <p className="tile rounded-2xl p-10 text-center muted">No entries yet.</p> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
          {items.map((t) => (
            <div key={t.id} className="tile flex min-w-0 items-center gap-3 rounded-xl px-4 py-3 sm:gap-4">
              <span className="w-[4.5rem] shrink-0 sm:w-24 text-sm tabular-nums muted">{formatDate(t.date, { month: 'short', year: 'numeric' })}</span>
              <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(t)}><div className="truncate font-medium">{t.title}</div><div className="truncate text-sm capitalize muted">{t.kind}{t.status === 'draft' ? ' · hidden' : ''}</div></button>
              <button className="btn-icon" onClick={() => remove(t)} aria-label="Delete"><IconTrash /></button>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit entry' : 'New entry'}>
        {edit && (
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date"><input type="date" className="input" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field>
              <Field label="Kind"><select className="input capitalize" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as TimelineEntry['kind'] })}>{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select></Field>
            </div>
            <Field label="Title"><input className="input" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Description"><textarea className="input" rows={3} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <Field label="Link (optional)" hint="A page on this site like /projects/my-app, or a full URL."><input className="input" value={edit.link || ''} onChange={(e) => setEdit({ ...edit, link: e.target.value || null })} /></Field>
            <MediaField label="Image or video (optional)" accept="any" value={edit.media_url ?? null} onChange={(v) => setEdit({ ...edit, media_url: v })} />
            <Toggle checked={edit.status === 'published'} onChange={(v) => setEdit({ ...edit, status: v ? 'published' : 'draft' })} label="Show on the site" />
            <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={save}>Save entry</button></div>
          </div>
        )}
      </Modal>
    </div>
  )
}
