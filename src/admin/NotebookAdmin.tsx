import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource/caveat/500.css'
import '@fontsource/caveat/600.css'
import '@fontsource/caveat/700.css'
import { cn } from '@/lib/utils'
import { db } from './api'
import { Field, SortableList, Toggle, confirmDelete, useToast } from './ui'
import { MediaField } from './Media'
import { NotebookScene } from '@/notebook/Scene'
import { NotebookGallery } from '@/notebook/Gallery'
import { DEFAULT_PAGES, DEFAULT_SETTINGS, STYLE_LABELS, newPage, rowToPage, type NotebookData, type NotebookPage, type NotebookSettings, type PageStyle, type Task } from '@/notebook/data'

const STATUSES = ['Idea', 'Exploring', 'Prototype', 'Building', 'Live', 'Paused']
const ZONES: string[] = (() => { try { return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone') } catch { return ['America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Europe/London', 'Asia/Jerusalem'] } })()
const linkOk = (v: string) => !v || /^https:\/\/\S+$/.test(v) || /^\/[A-Za-z0-9/_?=&#%.-]*$/.test(v)

const toRow = (p: NotebookPage) => ({
  sort: p.sort, title: p.title.trim().slice(0, 80), question: p.question.trim().slice(0, 160), description: p.description.trim().slice(0, 400),
  status: p.status.trim().slice(0, 40), link: p.link?.trim() || null, style: p.style,
  image: p.style === 'sketch' ? p.image : null,
  tasks: p.style === 'checklist' ? p.tasks.filter((t) => t.text.trim()).slice(0, 12).map((t) => ({ id: t.id, text: t.text.trim().slice(0, 60), done: t.done })) : [],
  event_at: p.style === 'countdown' ? p.event_at : null, timezone: p.timezone, published: p.published, hidden: p.hidden,
})

function useNotebookAdmin() {
  const [st, setSt] = useState<{ settings: NotebookSettings; pages: NotebookPage[]; missing: boolean; loading: boolean }>({ settings: DEFAULT_SETTINGS, pages: [], missing: false, loading: true })
  const load = useCallback(async () => {
    const s = db()
    const [a, b] = await Promise.all([s.from('notebook_settings').select('cover_title,opening_line').eq('id', 1).maybeSingle(), s.from('notebook_pages').select('*').order('sort').order('created_at')])
    const missing = [a, b].some((r) => r.error && /does not exist|schema cache|not find/i.test(r.error.message))
    setSt({ settings: { ...DEFAULT_SETTINGS, ...((a.data as NotebookSettings) ?? {}) }, pages: missing ? DEFAULT_PAGES : ((b.data as NotebookPage[]) ?? []).map(rowToPage), missing, loading: false })
  }, [])
  useEffect(() => { load() }, [load])
  return { ...st, reload: load }
}

export function NotebookAdmin() {
  const data = useNotebookAdmin()
  const toast = useToast()
  const [settings, setSettings] = useState<NotebookSettings>(DEFAULT_SETTINGS)
  const [editing, setEditing] = useState<NotebookPage | null>(null)
  const [drafts, setDrafts] = useState(true)
  const [focus, setFocus] = useState<{ index: number; key: number } | undefined>()
  useEffect(() => { setSettings(data.settings) }, [data.settings])

  // What the preview shows: the saved pages, with the page being edited swapped in as you type
  const previewPages = useMemo(() => {
    let list = data.pages.slice()
    if (editing) list = editing.id ? list.map((p) => (p.id === editing.id ? editing : p)) : [...list, editing]
    return list.filter((p) => !p.hidden && (drafts || p.published)).sort((a, b) => a.sort - b.sort)
  }, [data.pages, editing, drafts])
  const preview: NotebookData = { settings, pages: previewPages }
  const show = (p: NotebookPage) => { const i = previewPages.findIndex((x) => x === p || (p.id && x.id === p.id)); if (i >= 0) setFocus({ index: i, key: Date.now() }) }

  const saveSettings = async () => {
    const r = await db().from('notebook_settings').upsert({ id: 1, cover_title: settings.cover_title.trim().slice(0, 60) || 'Shloimy Eisenbach', opening_line: settings.opening_line.trim().slice(0, 200) })
    if (r.error) toast(r.error.message, 'error'); else { toast('Cover saved. It’s live on /notebook.'); data.reload() }
  }
  const patch = async (p: NotebookPage, change: Partial<NotebookPage>, msg: string) => {
    const r = await db().from('notebook_pages').update(change).eq('id', p.id)
    if (r.error) toast(r.error.message, 'error'); else { toast(msg); data.reload() }
  }
  const reorder = async (items: NotebookPage[]) => {
    const s = db()
    const changed = items.map((p, i) => ({ p, sort: (i + 1) * 10 })).filter((x) => x.p.sort !== x.sort)
    const res = await Promise.all(changed.map((x) => s.from('notebook_pages').update({ sort: x.sort }).eq('id', x.p.id)))
    const err = res.find((r) => r.error)
    if (err?.error) toast(err.error.message, 'error'); else toast('New order saved')
    data.reload()
  }
  const remove = async (p: NotebookPage) => {
    if (!confirmDelete(`the page “${p.title}”`)) return
    const r = await db().from('notebook_pages').delete().eq('id', p.id)
    if (r.error) toast(r.error.message, 'error'); else { toast('Page deleted'); data.reload() }
  }
  const savePage = async (p: NotebookPage) => {
    if (!p.question.trim() || !p.title.trim()) return toast('Add a title and an opening question.', 'error')
    if (!linkOk(p.link ?? '')) return toast('The link must start with https:// or with / for a page on this site.', 'error')
    if (p.style === 'countdown' && !p.event_at) return toast('Pick the event date and time for the countdown.', 'error')
    const s = db()
    const r = p.id ? await s.from('notebook_pages').update(toRow(p)).eq('id', p.id) : await s.from('notebook_pages').insert(toRow(p))
    if (r.error) return toast(r.error.message, 'error')
    toast(p.published ? 'Saved and live on /notebook' : 'Saved as a draft')
    setEditing(null); data.reload()
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="h2">Notebook</h1><p className="mt-1 muted">The idea notebook at <a className="link-u" href="/notebook" target="_blank" rel="noopener">/notebook</a>. Changes go live as soon as you save: no deploy needed.</p></div>
        </div>
        {data.missing && (
          <p className="mt-6 rounded-2xl bg-amber-500/10 p-4 text-sm leading-relaxed">
            <b>One-time setup:</b> run <code>supabase/migrations/0016_notebook.sql</code> in the Supabase SQL editor. Until then the notebook shows its two starting pages, and saving here won’t work.
          </p>
        )}

        {editing
          ? <PageEditor page={editing} onChange={setEditing} onCancel={() => setEditing(null)} onSave={savePage} onShow={() => show(editing)} disabled={data.missing} />
          : (<>
            <section className="tile mt-8 grid gap-4 p-5">
              <h2 className="text-lg font-[620]">Cover</h2>
              <Field label="Name on the cover"><input className="input" value={settings.cover_title} maxLength={60} onChange={(e) => setSettings({ ...settings, cover_title: e.target.value })} /></Field>
              <Field label="Opening line" hint="Shown beside the notebook (above it on phones)."><textarea className="input min-h-20" value={settings.opening_line} maxLength={200} onChange={(e) => setSettings({ ...settings, opening_line: e.target.value })} /></Field>
              <div><button className="btn btn-primary btn-sm" disabled={data.missing} onClick={saveSettings}>Save cover</button></div>
            </section>

            <section className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-[620]">Pages</h2>
                <button className="btn btn-primary btn-sm" disabled={data.missing} onClick={() => { const p = newPage(((data.pages.at(-1)?.sort ?? 0) + 10)); setEditing(p) }}>+ Add a page</button>
              </div>
              <p className="mt-1 text-sm muted">Drag to change the order. Hidden pages and drafts never show on the site.</p>
              <div className="mt-4">
                {data.loading ? <p className="muted">Loading…</p> : data.pages.length === 0 ? <p className="muted">No pages yet. Add the first one.</p> : (
                  <SortableList items={data.pages} onReorder={reorder} render={(p) => (
                    <div className="grid gap-3 rounded-2xl border hairline bg-[var(--bg)] p-4">
                      <div className="min-w-0">
                        <p className="truncate font-[600]">{p.title || 'Untitled'}</p>
                        <p className="truncate text-sm muted">{p.question}</p>
                        <p className="mt-1 flex flex-wrap gap-1.5 text-[12px]">
                          <span className="chip !h-6">{STYLE_LABELS[p.style]}</span>
                          {p.status && <span className="chip !h-6">{p.status}</span>}
                          <span className={cn('chip !h-6', p.published && !p.hidden ? '!bg-emerald-500/15' : '')}>{p.hidden ? 'Hidden' : p.published ? 'Live' : 'Draft'}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <Toggle checked={p.published} label="Published" onChange={(v) => patch(p, { published: v }, v ? 'Published' : 'Moved back to drafts')} />
                        <Toggle checked={!p.hidden} label="Visible" onChange={(v) => patch(p, { hidden: !v }, v ? 'Showing again' : 'Hidden')} />
                        <span className="flex-1" />
                        <button className="btn btn-ghost btn-sm" onClick={() => show(p)}>Preview</button>
                        <button className="btn btn-ghost btn-sm" disabled={data.missing} onClick={() => setEditing(p)}>Edit</button>
                        <button className="btn btn-ghost btn-sm" disabled={data.missing} onClick={() => remove(p)} aria-label={`Delete ${p.title}`}>Delete</button>
                      </div>
                    </div>
                  )} />
                )}
              </div>
            </section>
          </>)}
      </div>

      <PhonePreview data={preview} focus={focus} drafts={drafts} setDrafts={setDrafts} />
    </div>
  )
}

/** The editor for one page. Only the settings its style needs are shown. */
function PageEditor({ page: p, onChange, onCancel, onSave, onShow, disabled }: { page: NotebookPage; onChange: (p: NotebookPage) => void; onCancel: () => void; onSave: (p: NotebookPage) => void; onShow: () => void; disabled: boolean }) {
  const set = (c: Partial<NotebookPage>) => onChange({ ...p, ...c })
  const setTask = (i: number, c: Partial<Task>) => set({ tasks: p.tasks.map((t, k) => (k === i ? { ...t, ...c } : t)) })
  const move = (i: number, d: number) => { const t = p.tasks.slice(); const j = i + d; if (j < 0 || j >= t.length) return; [t[i], t[j]] = [t[j], t[i]]; set({ tasks: t }) }
  const [busy, setBusy] = useState(false)
  return (
    <section className="tile mt-8 grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-[620]">{p.id ? 'Edit page' : 'New page'}</h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onShow}>Show in preview</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project title"><input className="input" value={p.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Project status" hint="Shown circled in pencil, e.g. Exploring.">
          <input className="input" list="nb-statuses" value={p.status} maxLength={40} onChange={(e) => set({ status: e.target.value })} />
          <datalist id="nb-statuses">{STATUSES.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
      </div>
      <Field label="Opening question" hint="Handwritten at the top of the page."><input className="input" value={p.question} maxLength={160} onChange={(e) => set({ question: e.target.value })} /></Field>
      <Field label="Description" hint="A sentence or two. Shown on sketch and countdown pages, and on the project cards."><textarea className="input min-h-20" value={p.description} maxLength={400} onChange={(e) => set({ description: e.target.value })} /></Field>
      <Field label="Link (optional)" hint="https://… or a page on this site such as /tools/shabbos."><input className="input" value={p.link ?? ''} maxLength={500} placeholder="https://" onChange={(e) => set({ link: e.target.value || null })} /></Field>

      <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium">Page style</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Page style">
          {(Object.keys(STYLE_LABELS) as PageStyle[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={p.style === s} className="chip" aria-pressed={p.style === s} onClick={() => set({ style: s, ...(s === 'checklist' && !p.tasks.length ? { tasks: [{ id: crypto.randomUUID().slice(0, 8), text: 'First task', done: false }] } : {}) })}>{STYLE_LABELS[s]}</button>
          ))}
        </div>
      </fieldset>

      {p.style === 'sketch' && <MediaField label="Sketch or picture" value={p.image} onChange={(v) => set({ image: v })} />}

      {p.style === 'checklist' && (
        <div className="grid gap-2">
          <span className="font-medium">Tasks <span className="text-sm font-normal muted">(up to 12; ticked ones start ticked)</span></span>
          {p.tasks.map((t, i) => (
            <div key={t.id} className="flex items-center gap-2">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={t.done} onChange={(e) => setTask(i, { done: e.target.checked })} aria-label={`Task ${i + 1} starts ticked`} />
              <input className="input min-w-0 flex-1" value={t.text} maxLength={60} onChange={(e) => setTask(i, { text: e.target.value })} aria-label={`Task ${i + 1}`} />
              <button type="button" className="btn-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
              <button type="button" className="btn-icon" onClick={() => move(i, 1)} disabled={i === p.tasks.length - 1} aria-label="Move down">↓</button>
              <button type="button" className="btn-icon" onClick={() => set({ tasks: p.tasks.filter((_, k) => k !== i) })} aria-label={`Remove task ${i + 1}`}>✕</button>
            </div>
          ))}
          {p.tasks.length < 12 && <div><button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ tasks: [...p.tasks, { id: crypto.randomUUID().slice(0, 8), text: '', done: false }] })}>+ Add a task</button></div>}
        </div>
      )}

      {p.style === 'countdown' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Event date and time"><input type="datetime-local" className="input" value={p.event_at ?? ''} onChange={(e) => set({ event_at: e.target.value || null })} /></Field>
          <Field label="Time zone"><select className="input" value={p.timezone} onChange={(e) => set({ timezone: e.target.value })}>{ZONES.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</select></Field>
        </div>
      )}

      <div className="flex flex-wrap gap-6 border-t hairline pt-4">
        <Toggle checked={p.published} label="Published (live on the site)" onChange={(v) => set({ published: v })} />
        <Toggle checked={!p.hidden} label="Visible" onChange={(v) => set({ hidden: !v })} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary btn-sm" disabled={disabled || busy} onClick={async () => { setBusy(true); try { await onSave(p) } finally { setBusy(false) } }}>{p.published ? 'Save and publish' : 'Save draft'}</button>
        <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  )
}

/** A phone-sized window running the real notebook scene, with whatever you're editing. */
function PhonePreview({ data, focus, drafts, setDrafts }: { data: NotebookData; focus?: { index: number; key: number }; drafts: boolean; setDrafts: (v: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const gallery = useRef<HTMLElement>(null)
  const scale = 0.86
  return (
    <aside className="xl:sticky xl:top-6 xl:self-start" aria-label="Phone preview">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-[620]">Phone preview</h2>
        <Toggle checked={drafts} label="Include drafts" onChange={setDrafts} />
      </div>
      <div className="mx-auto rounded-[46px] bg-[#111] p-3 shadow-2xl" style={{ width: 390 * scale + 24 }}>
        <div className="overflow-hidden rounded-[36px] bg-[var(--bg)]" style={{ width: 390 * scale, height: 760 * scale }}>
          <div ref={box} className="overflow-y-auto overscroll-contain" style={{ width: 390, height: 760, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
            {data.pages.length
              ? <NotebookScene key={data.pages.map((p) => p.id + p.style).join('|')} data={data} scroller={box} navOffset={16} focus={focus} onViewProjects={() => { const g = gallery.current; if (g && box.current) box.current.scrollTo({ top: g.offsetTop, behavior: 'smooth' }) }} />
              : <p className="p-8 text-center muted">No visible pages.</p>}
            <NotebookGallery ref={gallery} pages={data.pages} stacked />
          </div>
        </div>
      </div>
      <p className="mt-3 max-w-[360px] text-center text-xs muted">Scroll inside the phone to see the real page turns. It updates as you type.</p>
    </aside>
  )
}
