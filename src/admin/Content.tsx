import { useEffect, useMemo, useState } from 'react'
import { isInstagram } from '@/lib/instagram'
import { InstagramEmbed } from '@/components/InstagramEmbed'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { ContentItem, ContentType } from '@/lib/types'
import { formatDate, readingTime, slugify } from '@/lib/utils'
import { sanitizeHtml } from '@/lib/sanitize'
import { imageUrl } from '@/lib/drive'
import { IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { MediaField } from './Media'
import { RichEditor } from './RichEditor'
import { Field, TitleInput, Modal, SortableList, StatusBadge, TagInput, Toggle, confirmDelete, useToast } from './ui'

export const TYPE_META: Record<ContentType, { label: string; singular: string; path: string; subtypes?: [string, string][] }> = {
  article: { label: 'Articles', singular: 'article', path: '/ideas/' },
  creative: { label: 'Creative work', singular: 'creative piece', path: '/studio/', subtypes: [['photo', 'Photography'], ['ai-art', 'AI artwork'], ['design', 'Graphic design'], ['video', 'Video'], ['music', 'Music'], ['document', 'Document'], ['other', 'Other']] },
  lab: { label: 'Lab', singular: 'experiment', path: '/lab/', subtypes: [['live', 'Live demo'], ['experiment', 'Experiment'], ['upcoming', 'Coming soon']] },
  now: { label: 'Currently', singular: 'entry', path: '/now', subtypes: [['building', 'Building'], ['exploring', 'Exploring'], ['learning', 'Learning'], ['planning', 'Planning']] },
}

export function ContentList() {
  const { type = 'article' } = useParams() as { type: ContentType }
  const meta = TYPE_META[type]
  const toast = useToast()
  const [items, setItems] = useState<ContentItem[] | null>(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  useEffect(() => {
    setItems(null)
    must(db().from('content_items').select('*').eq('type', type).order('sort_order').order('published_at', { ascending: false })).then((d) => setItems(d as ContentItem[])).catch((e) => toast(e.message, 'error'))
  }, [type])
  const filtered = useMemo(() => (items || []).filter((i) => (status === 'all' || i.status === status) && (!q || i.title.toLowerCase().includes(q.toLowerCase()))), [items, q, status])
  const reorder = async (next: ContentItem[]) => {
    setItems(next)
    try { await Promise.all(next.map((n, i) => n.sort_order !== i ? db().from('content_items').update({ sort_order: i }).eq('id', n.id) : null)); toast('Order saved') } catch (e) { toast((e as Error).message, 'error') }
  }
  const remove = async (i: ContentItem) => {
    if (!confirmDelete(`“${i.title}”`)) return
    try { await must(db().from('content_items').delete().eq('id', i.id)); setItems((x) => x!.filter((y) => y.id !== i.id)); toast('Deleted') } catch (e) { toast((e as Error).message, 'error') }
  }
  const canDrag = !q && status === 'all'
  const row = (i: ContentItem) => (
    <div className="tile flex items-center gap-2.5 rounded-xl px-3 py-3 sm:gap-4 sm:px-4">
      <Link to={`/admin/content/${type}/${i.id}`} className="min-w-0 flex-1">
        <div className="truncate font-medium">{i.title}{i.featured && <span className="ml-2 text-xs muted">★ featured</span>}</div>
        <div className="truncate text-sm muted">{i.subtype ? (meta.subtypes?.find((s) => s[0] === i.subtype)?.[1] ?? i.subtype) + ' · ' : ''}{i.published_at ? formatDate(i.published_at, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not published'}{i.visibility !== 'public' ? ` · ${i.visibility}` : ''}</div>
      </Link>
      <StatusBadge status={i.status} at={i.published_at} />
      <button className="btn-icon" onClick={() => remove(i)} aria-label={`Delete ${i.title}`}><IconTrash /></button>
    </div>
  )
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-[640] tracking-[-0.04em]">{meta.label}</h1><p className="muted">Drag to set the order they appear on the site.</p></div>
        <Link to={`/admin/content/${type}/new`} className="btn btn-primary">New {meta.singular}</Link>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input !h-9 !w-56" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        {['all', 'draft', 'scheduled', 'published'].map((s) => <button key={s} className="chip capitalize" aria-pressed={status === s} onClick={() => setStatus(s)}>{s}</button>)}
      </div>
      {!items ? <p className="muted">Loading…</p> : !filtered.length ? <p className="tile rounded-2xl p-10 text-center muted">Nothing here yet. Create your first {meta.singular}.</p>
        : canDrag ? <SortableList items={filtered} onReorder={reorder} render={row} /> : <div className="grid gap-1">{filtered.map((i) => <div key={i.id}>{row(i)}</div>)}</div>}
    </div>
  )
}

const blank = (type: ContentType): ContentItem => ({
  id: '', type, slug: '', title: '', excerpt: '', body_html: '', cover_url: null, category: null, tags: [], status: 'draft', visibility: 'public', featured: false,
  published_at: null, sort_order: 0, seo_title: null, seo_description: null, subtype: TYPE_META[type].subtypes?.[0][0] ?? null, media_url: null, embed_url: null, story: null,
})

export const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')

export function ContentEditor() {
  const { type = 'article', id = 'new' } = useParams() as { type: ContentType; id: string }
  const meta = TYPE_META[type]
  const nav = useNavigate()
  const toast = useToast()
  const [item, setItem] = useState<ContentItem | null>(id === 'new' ? blank(type) : null)
  const [slugTouched, setSlugTouched] = useState(id !== 'new')
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    if (id === 'new') return
    must(db().from('content_items').select('*').eq('id', id).single()).then((d) => setItem(d as ContentItem)).catch((e) => toast(e.message, 'error'))
  }, [id])
  useEffect(() => {
    const on = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault() }
    window.addEventListener('beforeunload', on); return () => window.removeEventListener('beforeunload', on)
  }, [dirty])
  if (!item) return <p className="muted">Loading…</p>
  const set = <K extends keyof ContentItem>(k: K, v: ContentItem[K]) => { setDirty(true); setItem((x) => ({ ...x!, [k]: v, ...(k === 'title' && !slugTouched ? { slug: slugify(String(v)) } : {}) })) }

  const save = async (publish?: 'publish' | 'draft') => {
    if (!item.title.trim()) return toast('Add a title first.', 'error')
    const slug = slugify(item.slug || item.title) || `item-${Date.now().toString(36)}`
    let { status, published_at } = item
    if (publish === 'publish') { status = 'published'; published_at = published_at && new Date(published_at) <= new Date() ? published_at : new Date().toISOString() }
    if (publish === 'draft') status = 'draft'
    if (status === 'scheduled' && !published_at) return toast('Pick a date and time to publish.', 'error')
    if (status === 'published' && !published_at) published_at = new Date().toISOString()
    const { id: _id, updated_at: _u, ...rest } = item as ContentItem & { created_at?: string }
    delete (rest as { created_at?: string }).created_at
    const row = { ...rest, slug, status, published_at, category: type === 'creative' ? meta.subtypes?.find((s) => s[0] === item.subtype)?.[1] ?? item.category : item.category }
    setSaving(true)
    try {
      const res = id === 'new' ? await must(db().from('content_items').insert(row).select().single()) : await must(db().from('content_items').update(row).eq('id', id).select().single())
      setItem(res as ContentItem); setDirty(false)
      toast(status === 'draft' ? 'Draft saved' : status === 'scheduled' && new Date(published_at!) > new Date() ? `Scheduled for ${formatDate(published_at)}` : 'Published — live within two minutes')
      if (id === 'new') nav(`/admin/content/${type}/${(res as ContentItem).id}`, { replace: true })
    } catch (e) {
      const m = (e as Error).message
      toast(m.includes('duplicate') ? 'That URL slug is already used. Change it and save again.' : m.includes('media_aspect') ? 'One-time update needed: run supabase/migrations/0002_media_aspect.sql in the Supabase SQL Editor, then save again.' : m, 'error')
    } finally { setSaving(false) }
  }

  const liveUrl = type === 'now' ? '/now' : meta.path + item.slug
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to={`/admin/content/${type}`} className="text-sm muted hover:text-[var(--fg)]">{meta.label}</Link>
        <div className="admin-actions fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t hairline bg-[var(--bg)]/92 p-3 backdrop-blur-xl md:static md:z-auto md:flex-wrap md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none [&>*]:min-w-0 [&>*]:flex-1 [&>*]:!px-2 [&>*]:text-[13.5px] pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-0 md:[&>*]:flex-none md:[&>*]:!px-4 md:[&>*]:text-[14px]">
          <button className="btn btn-ghost btn-sm" onClick={() => setPreview(true)}>Preview</button>
          {item.id && item.status !== 'draft' && <a className="btn btn-ghost btn-sm" href={liveUrl} target="_blank" rel="noreferrer">View live</a>}
          <button className="btn btn-ghost btn-sm" disabled={saving} onClick={() => save(item.status === 'draft' ? undefined : 'draft')}>{item.status === 'draft' ? 'Save draft' : 'Unpublish'}</button>
          {item.status === 'scheduled'
            ? <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => save()}>Save schedule</button>
            : <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => save('publish')}>{item.status === 'published' ? 'Update' : 'Publish'}</button>}
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid content-start gap-5">
          <TitleInput placeholder="Title" label="Title" value={item.title} onChange={(v) => set('title', v)} />
          {type !== 'now' && (
            <Field label="URL" hint={`shloimyeisenbach.com${meta.path}${item.slug || 'your-slug'}`}>
              <input className="input" value={item.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)) }} />
            </Field>
          )}
          <Field label={type === 'now' ? 'Short note (optional)' : 'Summary'} hint="Shown in lists and link previews."><textarea className="input" rows={2} maxLength={600} value={item.excerpt} onChange={(e) => set('excerpt', e.target.value)} /></Field>
          {type !== 'now' && <div><div className="mb-1.5 text-sm font-medium">{type === 'article' ? 'Article' : 'Description'}</div><RichEditor value={item.body_html} onChange={(v) => set('body_html', v)} />{type === 'article' && <p className="mt-1.5 text-xs muted">{readingTime(item.body_html)} min read</p>}</div>}
          {type !== 'article' && type !== 'now' && <Field label="Behind the creation" hint="The inspiration, process and story. Optional."><textarea className="input" rows={4} value={item.story || ''} onChange={(e) => set('story', e.target.value || null)} /></Field>}
        </div>
        <aside className="grid content-start gap-5">
          <div className="tile grid gap-4 rounded-2xl p-4">
            <Field label="Status">
              <select className="input" value={item.status} onChange={(e) => set('status', e.target.value as ContentItem['status'])}>
                <option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option>
              </select>
            </Field>
            {item.status !== 'draft' && <Field label={item.status === 'scheduled' ? 'Publish at' : 'Publish date'}><input type="datetime-local" className="input" value={toLocalInput(item.published_at)} onChange={(e) => set('published_at', e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>}
            <Field label="Visibility" hint="Unlisted pages work by link but don’t appear in lists.">
              <select className="input" value={item.visibility} onChange={(e) => set('visibility', e.target.value as ContentItem['visibility'])}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select>
            </Field>
            <Toggle checked={item.featured} onChange={(v) => set('featured', v)} label="Featured" />
          </div>
          {meta.subtypes && <Field label={type === 'now' ? 'Group' : type === 'lab' ? 'State' : 'Medium'}><select className="input" value={item.subtype || ''} onChange={(e) => set('subtype', e.target.value)}>{meta.subtypes.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
          {type !== 'now' && <MediaField label="Cover image" value={item.cover_url} onChange={(v) => set('cover_url', v)} />}
          {type === 'creative' && <MediaField label="Media file — Google Drive link or upload (image, video, music or PDF)" accept="any" value={item.media_url} onChange={(v) => set('media_url', v)} />}
          {(type === 'creative' || type === 'lab') && <Field label={type === 'lab' ? 'Demo link or embed' : 'Embed (YouTube, Instagram, Vimeo, Spotify, SoundCloud or Google Drive)'} hint={type === 'lab' ? 'A site path like /universe opens directly.' : isInstagram(item.embed_url) ? 'Instagram doesn’t share titles, so the title above is the one shown. Add keywords as tags.' : 'Videos and music play from there, so they use no site storage.'}><input className="input" value={item.embed_url || ''} onChange={(e) => set('embed_url', e.target.value || null)} placeholder="https://" /></Field>}
          {type === 'creative' && isInstagram(item.embed_url) && <InstagramEmbed url={item.embed_url!} title={item.title || 'Instagram video'} maxWidth={320} className="items-start" />}
          {(type === 'creative' || type === 'lab') && <Field label="Video shape" hint="Auto reads it from the video. Pick one if it looks wrong.">
            <select className="input" value={item.media_aspect || 'auto'} onChange={(e) => set('media_aspect', e.target.value)}>
              <option value="auto">Auto</option><option value="9:16">Vertical (9:16) — phone, Reels, Shorts</option><option value="4:5">Portrait (4:5)</option><option value="1:1">Square (1:1)</option><option value="16:9">Wide (16:9)</option>
            </select>
          </Field>}
          {type === 'article' && <Field label="Category"><input className="input" value={item.category || ''} onChange={(e) => set('category', e.target.value || null)} /></Field>}
          {type !== 'now' && <Field label="Tags"><TagInput value={item.tags} onChange={(v) => set('tags', v)} /></Field>}
          {type !== 'now' && (
            <details className="tile rounded-2xl p-4">
              <summary className="cursor-pointer text-sm font-medium">Search & sharing</summary>
              <div className="mt-4 grid gap-4">
                <Field label="SEO title" hint={`${(item.seo_title || item.title).length}/60 characters`}><input className="input" maxLength={120} value={item.seo_title || ''} onChange={(e) => set('seo_title', e.target.value || null)} placeholder={item.title} /></Field>
                <Field label="SEO description" hint={`${(item.seo_description || item.excerpt).length}/155 characters`}><textarea className="input" rows={3} maxLength={300} value={item.seo_description || ''} onChange={(e) => set('seo_description', e.target.value || null)} placeholder={item.excerpt} /></Field>
              </div>
            </details>
          )}
        </aside>
      </div>
      <Modal open={preview} onClose={() => setPreview(false)} title="Preview" wide>
        <article>
          {item.cover_url && <img src={imageUrl(item.cover_url)!} referrerPolicy="no-referrer" alt="" className="mb-8 aspect-[16/8] w-full rounded-2xl object-cover" />}
          <h1 className="h2">{item.title || 'Untitled'}</h1>
          {item.excerpt && <p className="lede mt-4">{item.excerpt}</p>}
          <div className="prose-se mt-8" dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.body_html) }} />
          {item.story && <div className="tile mt-8 rounded-2xl p-6"><h2 className="font-[600]">Behind the creation</h2><p className="mt-2 font-serif muted">{item.story}</p></div>}
        </article>
      </Modal>
    </div>
  )
}
