import { useEffect, useState, useSyncExternalStore } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { activeTool } from '@/tools/kit'
import { saved, useVisitor, type SavedItem } from '@/lib/account'
import { IconTrash } from './Icons'
import { GoogleButton } from './GoogleButton'
import { logEvent } from '@/lib/analytics'

const guessName = (s: object | undefined, fallback: string) => {
  const o = (s ?? {}) as Record<string, unknown>
  for (const k of ['title', 'names', 'name', 'event', 'heading', 'question']) if (typeof o[k] === 'string' && (o[k] as string).trim()) return (o[k] as string).trim().slice(0, 80)
  return fallback
}

/** "Save to my account" for the tool on the page. Only shown when visitor accounts are on. */
export function SaveBar({ slug, title }: { slug: string; title: string }) {
  const { ready, user } = useVisitor()
  const tool = useSyncExternalStore(activeTool.subscribe, activeTool.get)
  const [params, setParams] = useSearchParams()
  const [current, setCurrent] = useState<{ id: string; name: string } | null>(null)
  const [name, setName] = useState('')
  const [items, setItems] = useState<Omit<SavedItem, 'data'>[] | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const refresh = () => saved.list(slug).then(setItems).catch((e) => setMsg(e.message))
  useEffect(() => { if (user) refresh(); else { setItems(null); setCurrent(null) } }, [user?.id, slug])

  const load = async (id: string) => {
    setBusy(true); setMsg('')
    try {
      const it = await saved.get(id)
      if (!it || it.tool !== slug) throw new Error('That saved item wasn’t found.')
      activeTool.get()?.set(it.data)
      setCurrent({ id: it.id, name: it.name }); setName(it.name); setOpen(false); setMsg(`Opened “${it.name}”`)
    } catch (e) { setMsg((e as Error).message) } finally { setBusy(false) }
  }
  // Opened from the account page: /tools/<slug>?open=<id>
  const openId = params.get('open')
  useEffect(() => {
    if (!openId || !user || !tool) return
    load(openId).then(() => { params.delete('open'); setParams(params, { replace: true }) })
  }, [openId, user?.id, tool?.key])

  if (!ready) return null
  if (!user) return (
    <div className="tile grid gap-3 rounded-2xl px-4 py-3 sm:flex sm:items-center sm:justify-between">
      <p className="text-[15px] muted">Sign in to save this and open it again on any device.</p>
      <div className="flex shrink-0 items-center gap-3">
        <div className="w-full min-w-0 sm:w-[240px]"><GoogleButton size="medium" onError={setMsg} /></div>
        <Link to="/account" className="shrink-0 whitespace-nowrap text-sm underline muted">or use email</Link>
      </div>
      {msg && <p role="alert" className="w-full text-sm text-red-500">{msg}</p>}
    </div>
  )

  const save = async (asNew = false) => {
    const data = activeTool.get()?.get()
    if (!data) return setMsg('Nothing to save yet.')
    setBusy(true); setMsg('')
    try {
      const n = (name || guessName(data, title)).trim()
      const id = await saved.save({ id: asNew ? undefined : current?.id, tool: slug, name: n, data })
      setCurrent({ id, name: n }); setName(n); setMsg('Saved to your account'); refresh(); logEvent('save', title)
    } catch (e) { setMsg((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="tile grid gap-3 rounded-2xl px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="input !h-10 min-w-0 flex-1 basis-48" aria-label="Name" placeholder={guessName(tool?.get(), title)} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => save()}>{current ? 'Save changes' : 'Save'}</button>
        {current && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => save(true)}>Save as new</button>}
        <button className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>My saved{items ? ` (${items.length})` : ''}</button>
      </div>
      {msg && <p role="status" className="text-sm muted">{msg}</p>}
      {open && (
        <ul className="grid gap-1 border-t hairline pt-2">
          {items?.length === 0 && <li className="py-2 text-sm muted">Nothing saved for this tool yet.</li>}
          {items?.map((it) => (
            <li key={it.id} className="flex items-center gap-2">
              <button className="min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-left hover:bg-[var(--surface-2)]" onClick={() => load(it.id)}>
                {it.name}<span className="ml-2 text-xs muted">{new Date(it.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
              </button>
              <button className="btn-icon" aria-label={`Delete ${it.name}`} onClick={async () => { if (!confirm(`Delete “${it.name}”?`)) return; await saved.remove(it.id).catch((e) => setMsg(e.message)); if (current?.id === it.id) setCurrent(null); refresh() }}><IconTrash width={16} /></button>
            </li>
          ))}
          <li className="pt-1 text-sm"><Link to="/account" className="underline muted">Everything you’ve saved</Link></li>
        </ul>
      )}
    </div>
  )
}
