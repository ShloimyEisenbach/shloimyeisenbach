import { useEffect, useState } from 'react'
import { isInstagram } from '@/lib/instagram'
import { InstagramEmbed } from '@/components/InstagramEmbed'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { Project } from '@/lib/types'
import { formatDate, slugify } from '@/lib/utils'
import { IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { MediaField, MediaPicker } from './Media'
import { RichEditor } from './RichEditor'
import { toLocalInput } from './Content'
import { imageUrl } from '@/lib/drive'
import { Field, TitleInput, SortableList, StatusBadge, TagInput, Toggle, confirmDelete, useToast } from './ui'

export function ProjectList() {
  const toast = useToast()
  const [items, setItems] = useState<Project[] | null>(null)
  useEffect(() => { must(db().from('projects').select('*').order('sort_order')).then((d) => setItems(d as Project[])).catch((e) => toast(e.message, 'error')) }, [])
  const reorder = async (next: Project[]) => {
    setItems(next)
    try { await Promise.all(next.map((n, i) => n.sort_order !== i ? db().from('projects').update({ sort_order: i }).eq('id', n.id) : null)); toast('Order saved') } catch (e) { toast((e as Error).message, 'error') }
  }
  const remove = async (p: Project) => {
    if (!confirmDelete(`“${p.title}”`)) return
    try { await must(db().from('projects').delete().eq('id', p.id)); setItems((x) => x!.filter((y) => y.id !== p.id)); toast('Deleted') } catch (e) { toast((e as Error).message, 'error') }
  }
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-[640] tracking-[-0.04em]">Projects</h1><p className="muted">Drag to reorder. Featured projects appear on the homepage.</p></div>
        <Link to="/admin/projects/new" className="btn btn-primary">New project</Link>
      </div>
      {!items ? <p className="muted">Loading…</p> : !items.length ? <p className="tile rounded-2xl p-10 text-center muted">No projects yet.</p> : (
        <SortableList items={items} onReorder={reorder} render={(p) => (
          <div className="tile flex items-center gap-2.5 rounded-xl px-3 py-3 sm:gap-4 sm:px-4">
            {p.cover_url ? <img src={imageUrl(p.cover_url, 200)!} referrerPolicy="no-referrer" alt="" className="hidden h-10 w-14 rounded-md object-cover sm:block" /> : <div className="hidden h-10 w-14 rounded-md bg-[var(--surface-2)] sm:block" />}
            <Link to={`/admin/projects/${p.id}`} className="min-w-0 flex-1"><div className="truncate font-medium">{p.title}{p.featured && <span className="ml-2 text-xs muted">★ featured</span>}</div><div className="truncate text-sm muted">{p.kind} · {p.status_label}</div></Link>
            <StatusBadge status={p.status} at={p.published_at} />
            <button className="btn-icon" onClick={() => remove(p)} aria-label={`Delete ${p.title}`}><IconTrash /></button>
          </div>
        )} />
      )}
    </div>
  )
}

const blank: Project = { id: '', slug: '', title: '', summary: '', description_html: '', cover_url: null, gallery: [], video_url: null, status_label: 'in-progress', kind: 'app', technologies: [], launch_date: null, external_url: null, story: null, featured: false, status: 'draft', visibility: 'public', published_at: null, sort_order: 0, seo_title: null, seo_description: null }

export function ProjectEditor() {
  const { id = 'new' } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const [p, setP] = useState<Project | null>(id === 'new' ? blank : null)
  const [slugTouched, setSlugTouched] = useState(id !== 'new')
  const [saving, setSaving] = useState(false)
  const [galleryPicker, setGalleryPicker] = useState(false)
  useEffect(() => { if (id !== 'new') must(db().from('projects').select('*').eq('id', id).single()).then((d) => setP(d as Project)).catch((e) => toast(e.message, 'error')) }, [id])
  if (!p) return <p className="muted">Loading…</p>
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP((x) => ({ ...x!, [k]: v, ...(k === 'title' && !slugTouched ? { slug: slugify(String(v)) } : {}) }))
  const save = async (mode?: 'publish' | 'draft') => {
    if (!p.title.trim()) return toast('Add a title first.', 'error')
    let { status, published_at } = p
    if (mode === 'publish') { status = 'published'; published_at = published_at || new Date().toISOString() }
    if (mode === 'draft') status = 'draft'
    if (status === 'scheduled' && !published_at) return toast('Pick a publish date.', 'error')
    const { id: _i, updated_at: _u, ...rest } = p as Project & { created_at?: string }
    delete (rest as { created_at?: string }).created_at
    const row = { ...rest, slug: slugify(p.slug || p.title), status, published_at: status !== 'draft' ? published_at || new Date().toISOString() : published_at }
    setSaving(true)
    try {
      const res = id === 'new' ? await must(db().from('projects').insert(row).select().single()) : await must(db().from('projects').update(row).eq('id', id).select().single())
      setP(res as Project); toast(status === 'draft' ? 'Draft saved' : 'Saved — live within two minutes')
      if (id === 'new') nav(`/admin/projects/${(res as Project).id}`, { replace: true })
    } catch (e) { const m = (e as Error).message; toast(m.includes('duplicate') ? 'That URL slug is taken.' : m.includes('media_aspect') ? 'One-time update needed: run supabase/migrations/0002_media_aspect.sql in the Supabase SQL Editor, then save again.' : m, 'error') } finally { setSaving(false) }
  }
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/projects" className="text-sm muted hover:text-[var(--fg)]">Projects</Link>
        <div className="admin-actions fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t hairline bg-[var(--bg)]/92 p-3 backdrop-blur-xl md:static md:z-auto md:flex-wrap md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none [&>*]:min-w-0 [&>*]:flex-1 [&>*]:!px-2 [&>*]:text-[13.5px] pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-0 md:[&>*]:flex-none md:[&>*]:!px-4 md:[&>*]:text-[14px]">
          {p.id && p.status !== 'draft' && <a className="btn btn-ghost btn-sm" href={`/projects/${p.slug}`} target="_blank" rel="noreferrer">View live</a>}
          <button className="btn btn-ghost btn-sm" disabled={saving} onClick={() => save(p.status === 'draft' ? undefined : 'draft')}>{p.status === 'draft' ? 'Save draft' : 'Unpublish'}</button>
          <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => save(p.status === 'scheduled' ? undefined : 'publish')}>{p.status === 'published' ? 'Update' : p.status === 'scheduled' ? 'Save schedule' : 'Publish'}</button>
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid content-start gap-5">
          <TitleInput placeholder="Project name" label="Project name" value={p.title} onChange={(v) => set('title', v)} />
          <Field label="URL" hint={`/projects/${p.slug || 'your-slug'}`}><input className="input" value={p.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)) }} /></Field>
          <Field label="One-line summary"><textarea className="input" rows={2} value={p.summary} onChange={(e) => set('summary', e.target.value)} /></Field>
          <div><div className="mb-1.5 text-sm font-medium">Description</div><RichEditor value={p.description_html} onChange={(v) => set('description_html', v)} /></div>
          <Field label="Behind the creation" hint="Inspiration, process and the story behind it."><textarea className="input" rows={4} value={p.story || ''} onChange={(e) => set('story', e.target.value || null)} /></Field>
          <div>
            <div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium">Gallery</span><button type="button" className="btn btn-ghost btn-sm" onClick={() => setGalleryPicker(true)}>Add image</button></div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {p.gallery.map((g, i) => (
                <div key={g} className="group relative"><img src={imageUrl(g, 400)!} referrerPolicy="no-referrer" alt="" className="aspect-square w-full rounded-lg object-cover" />
                  <div className="absolute inset-x-1 bottom-1 flex justify-between opacity-0 group-hover:opacity-100">
                    <button type="button" className="btn-icon !h-7 !w-7 bg-black/60 text-white" disabled={i === 0} onClick={() => { const g2 = [...p.gallery];[g2[i - 1], g2[i]] = [g2[i], g2[i - 1]]; set('gallery', g2) }} aria-label="Move left">‹</button>
                    <button type="button" className="btn-icon !h-7 !w-7 bg-black/60 text-white" onClick={() => set('gallery', p.gallery.filter((x) => x !== g))} aria-label="Remove image">×</button>
                  </div>
                </div>
              ))}
            </div>
            <MediaPicker open={galleryPicker} accept="image" onClose={() => setGalleryPicker(false)} onPick={(a) => { if (!p.gallery.includes(a.url)) set('gallery', [...p.gallery, a.url]); setGalleryPicker(false) }} />
          </div>
        </div>
        <aside className="grid content-start gap-5">
          <div className="tile grid gap-4 rounded-2xl p-4">
            <Field label="Status"><select className="input" value={p.status} onChange={(e) => set('status', e.target.value as Project['status'])}><option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option></select></Field>
            {p.status === 'scheduled' && <Field label="Publish at"><input type="datetime-local" className="input" value={toLocalInput(p.published_at)} onChange={(e) => set('published_at', e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>}
            <Field label="Visibility"><select className="input" value={p.visibility} onChange={(e) => set('visibility', e.target.value as Project['visibility'])}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></Field>
            <Toggle checked={p.featured} onChange={(v) => set('featured', v)} label="Featured on homepage" />
          </div>
          <Field label="Type"><select className="input" value={p.kind} onChange={(e) => set('kind', e.target.value as Project['kind'])}><option value="app">Application</option><option value="website">Website</option><option value="business">Business</option><option value="experiment">Experiment</option><option value="technology">Technology</option></select></Field>
          <Field label="Project status"><select className="input" value={p.status_label} onChange={(e) => set('status_label', e.target.value as Project['status_label'])}><option value="idea">Idea</option><option value="in-progress">In progress</option><option value="live">Live</option><option value="paused">Paused</option><option value="archived">Archived</option></select></Field>
          <MediaField label="Cover image" value={p.cover_url} onChange={(v) => set('cover_url', v)} />
          <Field label="Video (YouTube, Instagram, Vimeo or Google Drive link)"><input className="input" value={p.video_url || ''} onChange={(e) => set('video_url', e.target.value || null)} placeholder="https://" /></Field>
          {isInstagram(p.video_url) && <InstagramEmbed url={p.video_url!} title={`${p.title || 'Project'} video`} maxWidth={320} className="items-start" />}
<Field label="Video shape" hint="Auto reads it from the video. Pick one if it looks wrong.">
            <select className="input" value={p.media_aspect || 'auto'} onChange={(e) => set('media_aspect', e.target.value)}>
              <option value="auto">Auto</option><option value="9:16">Vertical (9:16) — phone, Reels, Shorts</option><option value="4:5">Portrait (4:5)</option><option value="1:1">Square (1:1)</option><option value="16:9">Wide (16:9)</option>
            </select>
          </Field>
          <Field label="Technologies"><TagInput value={p.technologies} onChange={(v) => set('technologies', v)} /></Field>
          <Field label="Launch date"><input type="date" className="input" value={p.launch_date || ''} onChange={(e) => set('launch_date', e.target.value || null)} /></Field>
          <Field label="Website"><input className="input" value={p.external_url || ''} onChange={(e) => set('external_url', e.target.value || null)} placeholder="https://" /></Field>
          <details className="tile rounded-2xl p-4"><summary className="cursor-pointer text-sm font-medium">Search & sharing</summary>
            <div className="mt-4 grid gap-4">
              <Field label="SEO title"><input className="input" value={p.seo_title || ''} onChange={(e) => set('seo_title', e.target.value || null)} placeholder={p.title} /></Field>
              <Field label="SEO description"><textarea className="input" rows={3} value={p.seo_description || ''} onChange={(e) => set('seo_description', e.target.value || null)} placeholder={p.summary} /></Field>
            </div>
          </details>
          {p.updated_at && <p className="text-xs muted">Last saved {formatDate(p.updated_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>}
        </aside>
      </div>
    </div>
  )
}
