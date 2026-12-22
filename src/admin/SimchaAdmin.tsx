import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { db } from './api'
import { Field, SortableList, Toggle, confirmDelete, useToast } from './ui'
import { Editor } from '@/simcha/Editor'
import { TemplateThumb } from '@/pages/Simcha'
import { merge, type FontRow, type TemplateRow } from '@/simcha/data'
import { registerFonts } from '@/simcha/fonts'
import { STARTER_TEMPLATES } from '@/simcha/starters'
import { LANG_LABELS, uid, type Category, type Template } from '@/simcha/types'

const BUCKET = 'simcha'
const FONT_TYPES: Record<string, string> = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' }
const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']

async function uploadFile(file: File, folder: 'bg' | 'fonts' | 'art') {
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
  const type = folder === 'fonts' ? FONT_TYPES[ext] : file.type
  if (!type || (folder !== 'fonts' && !IMG_TYPES.includes(type))) throw new Error(folder === 'fonts' ? `${file.name}: use a TTF, OTF, WOFF or WOFF2 font file.` : `${file.name}: use a JPG, PNG, WebP or SVG picture.`)
  if (file.size > 20 * 1048576) throw new Error(`${file.name} is larger than 20 MB.`)
  const base = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'file'
  const path = `${folder}/${Date.now().toString(36)}-${base}.${ext}`
  const s = db()
  const up = await s.storage.from(BUCKET).upload(path, file, { contentType: type, cacheControl: '31536000', upsert: false })
  if (up.error) throw new Error(/bucket not found/i.test(up.error.message) ? 'Run the Simcha Studio database update first (see the message at the top of this page).' : up.error.message)
  return { path, url: s.storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
}

const imageSize = (url: string) => new Promise<{ w: number; h: number } | null>((res) => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res(null); i.src = url })
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || `design-${uid()}`

const toRow = (t: Template) => ({ slug: t.slug, title: t.title, category: t.category, lang: t.lang, width: t.width, height: t.height, background: t.background, layers: t.layers, preview: t.preview ?? null, published: t.published, sort: t.sort })

function useSimchaAdmin() {
  const [state, setState] = useState<{ cats: Category[] | null; rows: TemplateRow[]; fonts: FontRow[]; missing: boolean; loading: boolean }>({ cats: null, rows: [], fonts: [], missing: false, loading: true })
  const load = useCallback(async () => {
    const s = db()
    const [c, t, f] = await Promise.all([s.from('simcha_categories').select('*').order('sort'), s.from('simcha_templates').select('*').order('sort'), s.from('simcha_fonts').select('*').order('sort')])
    const missing = [c, t, f].some((r) => r.error && /does not exist|schema cache|not find/i.test(r.error.message))
    setState({ cats: (c.data as Category[]) ?? null, rows: (t.data as TemplateRow[]) ?? [], fonts: (f.data as FontRow[]) ?? [], missing, loading: false })
  }, [])
  useEffect(() => { load() }, [load])
  const merged = useMemo(() => merge(state.cats, state.rows, state.fonts, true), [state])
  useEffect(() => { registerFonts(merged.fonts) }, [merged.fonts])
  const rowsFonts = (id: string) => state.fonts.find((f) => `u-${f.id}` === id)
  return { ...state, ...merged, rowsFonts, reload: load }
}

function SetupNotice() {
  return (
    <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-[14px]">
      <b>One-time setup:</b> run <code>supabase/migrations/0014_simcha_studio.sql</code> in the Supabase SQL editor. Until then the gallery shows the built-in designs, and saving, uploads and categories here won’t work.
    </div>
  )
}

export function SimchaAdmin() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') ?? 'templates') as 'templates' | 'categories' | 'fonts'
  const data = useSimchaAdmin()
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h3">Simcha Studio</h1>
          <p className="muted mt-1 text-[14px]">Invitation templates, simcha categories and fonts for <Link className="underline" to="/simcha" target="_blank">/simcha</Link>. Changes show on the site straight away.</p>
        </div>
      </div>
      {data.missing && <SetupNotice />}
      <div role="tablist" className="mb-6 flex gap-1 rounded-2xl bg-[var(--surface-2)] p-1 sm:w-fit">
        {(['templates', 'categories', 'fonts'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams({ tab: k })} className={cn('flex-1 rounded-xl px-4 py-2 text-[14px] capitalize sm:flex-none', tab === k ? 'bg-[var(--bg)] font-[600] shadow-sm' : 'muted')}>{k}</button>
        ))}
      </div>
      {data.loading ? <p className="muted">Loading…</p> : tab === 'templates' ? <Templates data={data} /> : tab === 'categories' ? <Categories data={data} /> : <Fonts data={data} />}
    </div>
  )
}

type Data = ReturnType<typeof useSimchaAdmin>

function Templates({ data }: { data: Data }) {
  const toast = useToast()
  const nav = useNavigate()
  const [cat, setCat] = useState('all')
  const [busy, setBusy] = useState(false)
  const saved = new Map(data.rows.map((r) => [r.slug, r]))
  const list = data.templates.filter((t) => cat === 'all' || t.category === cat)
  const starterSlugs = new Set(STARTER_TEMPLATES.map((s) => s.slug))

  const save = async (t: Template, patch: Partial<Template> = {}) => {
    const row = { ...toRow(t), ...patch }
    const existing = saved.get(t.slug)
    const r = existing ? await db().from('simcha_templates').update(row).eq('id', existing.id) : await db().from('simcha_templates').insert(row)
    if (r.error) throw new Error(r.error.message)
  }
  const togglePublish = async (t: Template) => {
    try { await save(t, { published: !t.published }); toast(t.published ? 'Hidden from the gallery' : 'Published'); data.reload() } catch (e) { toast((e as Error).message, 'error') }
  }
  const duplicate = async (t: Template) => {
    const slug = `${t.slug.replace(/-copy(-\d+)?$/, '')}-copy-${uid().slice(0, 4)}`
    try { await save({ ...t, slug, title: `${t.title} (copy)`, published: false }); toast('Copied as a draft'); nav(`/admin/simcha/t/${slug}`) } catch (e) { toast((e as Error).message, 'error') }
  }
  const remove = async (t: Template) => {
    const row = saved.get(t.slug)
    if (!row) return
    const starter = starterSlugs.has(t.slug)
    if (!window.confirm(starter ? 'Undo your changes and go back to the built-in version of this design?' : `Delete “${t.title}”? This can’t be undone.`)) return
    const r = await db().from('simcha_templates').delete().eq('id', row.id)
    if (r.error) toast(r.error.message, 'error'); else { toast(starter ? 'Back to the built-in version' : 'Deleted'); data.reload() }
  }
  const bulk = async (files: FileList) => {
    setBusy(true)
    let made = 0
    const category = cat !== 'all' ? cat : data.categories[0]?.id ?? 'wedding'
    for (const f of [...files]) {
      try {
        const { url } = await uploadFile(f, 'bg')
        const size = await imageSize(url)
        const t: Template = { ...blankTemplate(category), slug: `${slugify(f.name.replace(/\.[^.]+$/, ''))}-${uid().slice(0, 4)}`, title: f.name.replace(/\.[^.]+$/, ''), background: url, width: size?.w ?? 1500, height: size?.h ?? 2100 }
        await save(t); made++
      } catch (e) { toast((e as Error).message, 'error') }
    }
    setBusy(false)
    if (made) { toast(`${made} draft template${made > 1 ? 's' : ''} created. Open each to add the wording.`); data.reload() }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <select className="input !h-10 !w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="all">All categories ({data.templates.length})</option>
          {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({data.templates.filter((t) => t.category === c.id).length})</option>)}
        </select>
        <div className="ms-auto flex flex-wrap gap-2">
          <label className={cn('btn btn-ghost btn-sm cursor-pointer', busy && 'pointer-events-none opacity-60')} title="Each picture becomes a draft template">
            {busy ? 'Uploading…' : 'Upload backgrounds'}
            <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { if (e.target.files?.length) bulk(e.target.files); e.target.value = '' }} />
          </label>
          <Link to={`/admin/simcha/t/new${cat !== 'all' ? `?c=${cat}` : ''}`} className="btn btn-primary btn-sm">New template</Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {list.map((t) => {
          const row = saved.get(t.slug), starter = starterSlugs.has(t.slug)
          return (
            <div key={t.id} className="grid content-start gap-2">
              <Link to={`/admin/simcha/t/${t.slug}`} className={cn('block overflow-hidden rounded-xl ring-1 ring-[var(--line)] transition-opacity hover:opacity-90', !t.published && 'opacity-50')}>
                <TemplateThumb t={t} fonts={data.fonts} />
              </Link>
              <div className="min-w-0">
                <div dir="auto" className="truncate text-[14px] font-[560]">{t.title}</div>
                <div className="flex flex-wrap gap-1 pt-1 text-[11px]">
                  <span className={cn('chip !h-5 !px-2 !text-[11px]', t.published && 'active')}>{t.published ? 'Published' : 'Hidden'}</span>
                  <span className="chip !h-5 !px-2 !text-[11px]">{starter ? (row ? 'Built-in · edited' : 'Built-in') : 'Yours'}</span>
                  <span className="chip !h-5 !px-2 !text-[11px]">{LANG_LABELS[t.lang]}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]">
                <Link className="underline" to={`/admin/simcha/t/${t.slug}`}>Edit</Link>
                <button className="underline" onClick={() => togglePublish(t)}>{t.published ? 'Unpublish' : 'Publish'}</button>
                <button className="underline" onClick={() => duplicate(t)}>Copy</button>
                {row && <button className="underline text-red-600" onClick={() => remove(t)}>{starter ? 'Revert' : 'Delete'}</button>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function blankTemplate(category: string): Template {
  const L = (label: string, text: string, y: number, size: number, font = 'frank') => ({ id: uid(), type: 'text' as const, label, text, x: 50, y, w: 78, size, font, color: '#3b2f22', align: 'center' as const, lh: 1.3 })
  return {
    id: 'new', slug: '', title: 'New template', category, lang: 'he', width: 1500, height: 2100, background: 'art:minimal:white', preview: null, published: false, sort: 100, source: 'db',
    layers: [L('Top', 'בס״ד', 7, 34), L('Opening', 'בשבח והודיה להשי״ת', 16, 52), L('Heading', 'כותרת', 28, 150, 'keter'), L('Invitation', 'הננו מתכבדים להזמינכם להשתתף בשמחתנו', 40, 52), L('Names', 'שם ושם', 50, 100, 'keter'), L('Date', 'שתתקיים אי״ה ביום ... בשעה ...', 62, 50), L('Place', 'באולם ...', 70, 48), L('Family', 'משפחת ...', 82, 64, 'keter')],
  }
}

export function SimchaDesigner() {
  const { slug = 'new' } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const data = useSimchaAdmin()
  const [saving, setSaving] = useState(false)
  const found = slug === 'new' ? null : data.templates.find((t) => t.slug === slug)
  const template = useMemo(() => found ?? blankTemplate(params.get('c') ?? data.categories[0]?.id ?? 'wedding'), [found?.id, found?.slug, data.loading]) // eslint-disable-line react-hooks/exhaustive-deps

  if (data.loading) return <p className="muted">Loading…</p>
  if (slug !== 'new' && !found) return <p>That template doesn’t exist. <Link className="underline" to="/admin/simcha">Back to the templates</Link></p>

  const onSave = async (t: Template) => {
    const s = t.slug || slugify(t.title)
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(s)) { toast('The web address can use only English letters, numbers and dashes.', 'error'); return }
    const existing = data.rows.find((r) => r.slug === (found?.slug ?? s))
    if (data.rows.some((r) => r.slug === s && r.id !== existing?.id) || (!found && STARTER_TEMPLATES.some((x) => x.slug === s))) { toast('Another template already uses that web address.', 'error'); return }
    setSaving(true)
    const row = { ...toRow(t), slug: s }
    const r = existing ? await db().from('simcha_templates').update(row).eq('id', existing.id) : await db().from('simcha_templates').insert(row)
    setSaving(false)
    if (r.error) { toast(/foreign key/i.test(r.error.message) ? 'Pick a category that exists (run the database update if the list is empty).' : r.error.message, 'error'); return }
    toast(t.published ? 'Saved. It’s live in the gallery.' : 'Saved as a draft.')
    await data.reload()
    if (s !== slug) nav(`/admin/simcha/t/${s}`, { replace: true })
  }

  return (
    <div className="-mx-2 sm:mx-0">
      {data.missing && <SetupNotice />}
      <Editor key={template.slug || 'new'} template={template} fonts={data.fonts} categories={data.categories}
        admin={{ categories: data.categories, onSave, saving, upload: async (f) => (await uploadFile(f, 'bg')).url }}
        header={<>
          <Link to="/admin/simcha" className="btn btn-ghost btn-sm">← <span className="hidden sm:inline">Templates</span></Link>
          {found && <a href={`/simcha/${found.slug}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">View</a>}
        </>} />
    </div>
  )
}

function Categories({ data }: { data: Data }) {
  const toast = useToast()
  const [items, setItems] = useState<Category[]>(data.categories)
  const [draft, setDraft] = useState({ name: '', name_he: '' })
  useEffect(() => setItems(data.categories), [data.categories])
  const upd = async (c: Category, patch: Partial<Category>) => {
    setItems((x) => x.map((y) => (y.id === c.id ? { ...y, ...patch } : y)))
    const r = await db().from('simcha_categories').update(patch).eq('id', c.id)
    if (r.error) toast(r.error.message, 'error')
  }
  const reorder = async (next: Category[]) => {
    setItems(next)
    const res = await Promise.all(next.map((c, i) => db().from('simcha_categories').update({ sort: i }).eq('id', c.id)))
    const err = res.find((r) => r.error)
    if (err?.error) toast(err.error.message, 'error'); else data.reload()
  }
  const add = async () => {
    if (!draft.name.trim()) return
    const id = slugify(draft.name)
    const r = await db().from('simcha_categories').insert({ id, name: draft.name.trim(), name_he: draft.name_he.trim(), sort: items.length })
    if (r.error) toast(/duplicate/i.test(r.error.message) ? 'A category with that name already exists.' : r.error.message, 'error')
    else { setDraft({ name: '', name_he: '' }); toast('Category added'); data.reload() }
  }
  const remove = async (c: Category) => {
    if (!confirmDelete(`the “${c.name}” category`)) return
    const r = await db().from('simcha_categories').delete().eq('id', c.id)
    if (r.error) toast(/foreign key/i.test(r.error.message) ? 'Some saved templates use this category. Move them to another category first, or hide it instead.' : r.error.message, 'error')
    else { toast('Deleted'); data.reload() }
  }
  const builtIns = new Set(STARTER_TEMPLATES.map((t) => t.category))
  return (
    <div className="grid max-w-3xl gap-6">
      <SortableList items={items} onReorder={reorder} render={(c) => (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 rounded-2xl border hairline p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
          <input className="input !h-10" value={c.name} aria-label="English name" onChange={(e) => setItems((x) => x.map((y) => (y.id === c.id ? { ...y, name: e.target.value } : y)))} onBlur={(e) => upd(c, { name: e.target.value })} />
          <input className="input !h-10 text-right" dir="rtl" value={c.name_he} aria-label="Hebrew name" onChange={(e) => setItems((x) => x.map((y) => (y.id === c.id ? { ...y, name_he: e.target.value } : y)))} onBlur={(e) => upd(c, { name_he: e.target.value })} />
          <Toggle checked={c.enabled} onChange={(v) => upd(c, { enabled: v })} label={c.enabled ? 'Shown' : 'Hidden'} />
          <button className="text-[13px] text-red-600 underline disabled:opacity-40" disabled={builtIns.has(c.id)} title={builtIns.has(c.id) ? 'Built-in designs use this category. Hide it instead.' : undefined} onClick={() => remove(c)}>Delete</button>
        </div>
      )} />
      <div className="grid gap-2 rounded-2xl border hairline p-4">
        <b className="text-[14px]">Add a category</b>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input className="input" placeholder="English name, e.g. Chumash Party" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className="input text-right" dir="rtl" placeholder="שם בעברית" value={draft.name_he} onChange={(e) => setDraft({ ...draft, name_he: e.target.value })} />
          <button className="btn btn-primary btn-sm" onClick={add}>Add</button>
        </div>
      </div>
    </div>
  )
}

function Fonts({ data }: { data: Data }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const upload = async (files: FileList) => {
    setBusy(true)
    for (const f of [...files]) {
      try {
        const { url, path } = await uploadFile(f, 'fonts')
        const label = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
        const r = await db().from('simcha_fonts').insert({ label, url, path, script: 'he', licensed: false })
        if (r.error) throw new Error(r.error.message)
      } catch (e) { toast((e as Error).message, 'error') }
    }
    setBusy(false); data.reload()
  }
  const upd = async (f: FontRow, patch: Partial<FontRow>) => { const r = await db().from('simcha_fonts').update(patch).eq('id', f.id); if (r.error) toast(r.error.message, 'error'); else data.reload() }
  const remove = async (f: FontRow) => {
    if (!confirmDelete(`the font “${f.label}”`)) return
    if (f.path) await db().storage.from(BUCKET).remove([f.path])
    const r = await db().from('simcha_fonts').delete().eq('id', f.id)
    if (r.error) toast(r.error.message, 'error'); else data.reload()
  }
  return (
    <div className="grid max-w-4xl gap-6">
      <div className="rounded-2xl border hairline bg-[var(--surface-2)] p-4 text-[14px] leading-relaxed">
        <b>About font licences.</b> Putting a font on a website lets every visitor download it, so it needs a <i>web</i> licence, not just a desktop one.
        A new font stays private (only you see it here) until you tick <b>Licensed for web use</b>. Most commercial Hebrew fonts (MasterFont, Fontimonim, AlefAlefAlef, Hagilda, Fontbit, Beit Alef, Lia) sell a separate web licence.
        The site already includes {data.fonts.filter((f) => !f.url).length} free fonts with open licences.
      </div>
      <label className={cn('btn btn-primary btn-sm w-fit cursor-pointer', busy && 'pointer-events-none opacity-60')}>
        {busy ? 'Uploading…' : 'Upload fonts (TTF, OTF, WOFF, WOFF2)'}
        <input type="file" multiple accept=".ttf,.otf,.woff,.woff2" className="sr-only" onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = '' }} />
      </label>
      {data.fonts.filter((f) => f.url).length === 0 && <p className="muted text-[14px]">No uploaded fonts yet.</p>}
      <div className="grid gap-3">
        {data.fonts.filter((f) => f.url).map((fd) => {
          const f = data.rowsFonts(fd.id)
          if (!f) return null
          return (
            <div key={f.id} className="grid gap-3 rounded-2xl border hairline p-4">
              <div dir="auto" className="truncate text-[30px] leading-tight" style={{ fontFamily: fd.family }}>{f.script === 'he' ? 'שמחה וששון · מזל טוב' : 'Mazel Tov · Simcha'}</div>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <Field label="Name in the font list"><input className="input" defaultValue={f.label} onBlur={(e) => e.target.value !== f.label && upd(f, { label: e.target.value })} /></Field>
                <Field label="Letters"><select className="input" value={f.script} onChange={(e) => upd(f, { script: e.target.value as 'he' | 'en' })}><option value="he">Hebrew / Yiddish</option><option value="en">English</option></select></Field>
              </div>
              <Field label="Licence note (where you bought it, licence type)"><input className="input" defaultValue={f.license_note} placeholder="e.g. Web licence from MasterFont, order 1234" onBlur={(e) => e.target.value !== f.license_note && upd(f, { license_note: e.target.value })} /></Field>
              <div className="flex flex-wrap items-center gap-5">
                <Toggle checked={f.licensed} onChange={(v) => upd(f, { licensed: v })} label="Licensed for web use" />
                <Toggle checked={f.enabled} onChange={(v) => upd(f, { enabled: v })} label="Shown to visitors" />
                <span className={cn('chip !h-6 !text-[12px]', f.licensed && f.enabled && 'active')}>{f.licensed && f.enabled ? 'Visitors can use it' : 'Only you can see it'}</span>
                <button className="ms-auto text-[13px] text-red-600 underline" onClick={() => remove(f)}>Delete</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
