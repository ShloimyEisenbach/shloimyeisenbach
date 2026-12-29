import { confirmDialog } from '@/lib/confirm'
import { useEffect, useState } from 'react'
import { projects as idb, type SavedProject } from '@/lib/storage'
import { uid } from '@/lib/utils'
import { Group } from './kit'
import { IconTrash } from '@/components/Icons'

/** Save / open named projects for this tab only (gone when the tab closes). */
export function ProjectShelf<T>({ tool, current, onOpen, defaultName }: { tool: string; current: T; onOpen: (d: T) => void; defaultName: string }) {
  const [list, setList] = useState<SavedProject<T>[]>([])
  const [id, setId] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const load = () => idb.list<T>(tool).then(setList).catch(() => setList([]))
  useEffect(() => { load() }, [])
  const save = async (asNew = false) => {
    const existing = list.find((p) => p.id === id)
    const name = asNew || !existing ? prompt('Name this project', existing?.name || defaultName) : existing.name
    if (!name) return
    const pid = asNew || !existing ? uid() : existing.id
    await idb.put({ id: pid, tool, name, updated: Date.now(), data: current })
    setId(pid); setMsg('Saved until you close this tab'); setTimeout(() => setMsg(''), 1800); load()
  }
  return (
    <Group title="Saved projects">
      <div className="flex gap-2"><button className="btn btn-ghost btn-sm flex-1" onClick={() => save()}>{id ? 'Save' : 'Save project'}</button>{id && <button className="btn btn-ghost btn-sm" onClick={() => save(true)}>Save as new</button>}</div>
      {msg && <p className="text-xs muted" role="status">{msg}</p>}
      <p className="text-xs muted">For privacy, saved projects disappear when you close this tab. Download a copy to keep it.</p>
      {list.length > 0 && <ul className="grid gap-1">{list.map((p) => (
        <li key={p.id} className="flex items-center gap-2 text-sm">
          <button className="min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-left hover:bg-[var(--surface-2)]" onClick={() => { onOpen(p.data); setId(p.id) }}>{p.name}<span className="ml-2 text-xs muted">{new Date(p.updated).toLocaleDateString()}</span></button>
          <button className="btn-icon !h-7 !w-7" aria-label={`Delete ${p.name}`} onClick={async () => { if (await confirmDialog({ title: `Delete “${p.name}”?`, body: 'This saved project will be removed. This can’t be undone.', action: 'Delete' })) { await idb.remove(p.id); if (id === p.id) setId(null); load() } }}><IconTrash width={14} /></button>
        </li>))}</ul>}
    </Group>
  )
}
