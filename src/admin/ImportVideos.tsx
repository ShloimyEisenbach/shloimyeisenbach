import { useState } from 'react'
import { Link } from 'react-router-dom'
import { slugify } from '@/lib/utils'
import { db, must } from './api'
import { Field, Toggle, useToast } from './ui'
import { cn } from '@/lib/utils'

interface Row { link: string; id?: string; title: string; channel?: string; vertical: boolean; url?: string; thumbnail?: string; error?: string; include: boolean; done?: boolean }

const MEDIUMS: [string, string][] = [['video', 'Video'], ['music', 'Music'], ['other', 'Other']]

/** Paste many YouTube links; each becomes a Creative Studio post with title, thumbnail and shape filled in. */
export function ImportVideos() {
  const toast = useToast()
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState('')
  const [publish, setPublish] = useState(false)
  const [medium, setMedium] = useState('video')
  const [tags, setTags] = useState('')

  const lookup = async () => {
    const links = [...new Set(text.split(/[\s,]+/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s)))]
    if (!links.length) return toast('Paste at least one YouTube link.', 'error')
    if (links.length > 100) return toast('Up to 100 links at a time.', 'error')
    setBusy('Reading video details…')
    const out: Row[] = []
    for (let i = 0; i < links.length; i += 6) {
      const chunk = await Promise.all(links.slice(i, i + 6).map(async (link): Promise<Row> => {
        try {
          const r = await fetch(`/api/youtube?url=${encodeURIComponent(link)}`)
          const j = await r.json()
          if (!r.ok) return { link, title: '', vertical: false, error: j.error || 'Could not read this link', include: false }
          return { link, id: j.id, title: j.title, channel: j.channel, vertical: j.vertical, url: j.url, thumbnail: j.thumbnail, include: true }
        } catch { return { link, title: '', vertical: false, error: 'Could not reach YouTube', include: false } }
      }))
      out.push(...chunk)
      setRows([...out]); setBusy(`Reading video details… ${out.length}/${links.length}`)
    }
    setBusy('')
  }

  const upd = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...p } : x)))

  const create = async () => {
    const pick = rows.filter((r) => r.include && r.id && !r.done)
    if (!pick.length) return toast('Nothing selected.', 'error')
    setBusy('Creating posts…')
    try {
      const existing = new Set(((await must(db().from('content_items').select('slug,embed_url').eq('type', 'creative'))) as { slug: string; embed_url: string | null }[]).map((x) => x.slug))
      const now = new Date().toISOString()
      const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean)
      let made = 0
      for (const r of pick) {
        let base = slugify(r.title) || `video-${r.id!.toLowerCase()}`, slug = base, n = 2
        while (existing.has(slug)) slug = `${base}-${n++}`
        existing.add(slug)
        const row: Record<string, unknown> = {
          type: 'creative', subtype: medium, category: MEDIUMS.find((m) => m[0] === medium)?.[1] ?? 'Video',
          slug, title: r.title.trim() || 'Untitled video', excerpt: '', embed_url: r.url, cover_url: r.thumbnail, tags: tagList,
          status: publish ? 'published' : 'draft', published_at: publish ? now : null, visibility: 'public', sort_order: 0,
          media_aspect: r.vertical ? '9:16' : 'auto',
        }
        let { error } = await db().from('content_items').insert(row)
        if (error && error.message.includes('media_aspect')) { delete row.media_aspect; ({ error } = await db().from('content_items').insert(row)) }
        if (error) throw new Error(`${r.title}: ${error.message}`)
        made++
        setRows((all) => all.map((x) => (x === r ? { ...x, done: true } : x)))
      }
      toast(`${made} post${made === 1 ? '' : 's'} created ${publish ? 'and published' : 'as drafts'}`)
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy('') }
  }

  const ready = rows.filter((r) => r.include && r.id && !r.done).length
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-3xl font-[640] tracking-[-0.04em]">Import videos</h1>
        <p className="muted">Paste YouTube links (Public or Unlisted), one per line. Each one becomes a Creative Studio post with its title, thumbnail and shape filled in.</p>
      </div>
      <textarea className="input font-mono !text-sm" rows={6} placeholder={'https://youtu.be/…\nhttps://www.youtube.com/shorts/…'} value={text} onChange={(e) => setText(e.target.value)} aria-label="YouTube links" />
      <div className="flex flex-wrap gap-2"><button className="btn btn-primary" disabled={!!busy} onClick={lookup}>{busy && !rows.length ? busy : 'Read videos'}</button>{busy && rows.length > 0 && <span className="self-center text-sm muted" role="status">{busy}</span>}</div>

      {rows.length > 0 && (
        <>
          <div className="grid gap-2">
            {rows.map((r, i) => (
              <div key={r.link + i} className={cn('tile flex items-center gap-3 rounded-2xl p-3', (r.error || r.done) && 'opacity-60')}>
                <input type="checkbox" checked={r.include} disabled={!!r.error || r.done} onChange={(e) => upd(i, { include: e.target.checked })} aria-label="Include" className="h-5 w-5 shrink-0" />
                {r.thumbnail ? <img src={r.thumbnail} alt="" className={cn('shrink-0 rounded-lg object-cover', r.vertical ? 'h-20 w-12' : 'h-14 w-24')} /> : <div className="h-14 w-24 shrink-0 rounded-lg bg-[var(--surface-2)]" />}
                <div className="min-w-0 flex-1">
                  {r.error ? <><div className="truncate text-sm">{r.link}</div><div className="text-sm text-red-500">{r.error}</div></> : <>
                    <input className="input !h-9" value={r.title} onChange={(e) => upd(i, { title: e.target.value })} disabled={r.done} aria-label="Title" />
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs muted">
                      {r.channel && <span className="truncate">{r.channel}</span>}
                      <button type="button" className={cn('chip !h-6 !px-2 !text-[11px]', r.vertical && 'active')} onClick={() => upd(i, { vertical: !r.vertical })} disabled={r.done}>{r.vertical ? 'Vertical' : 'Wide'}</button>
                      {r.done && <span className="font-medium text-[var(--fg)]">Created ✓</span>}
                    </div>
                  </>}
                </div>
              </div>
            ))}
          </div>
          <div className="tile grid gap-4 rounded-2xl p-4 sm:grid-cols-3 sm:items-end">
            <Field label="Medium"><select className="input" value={medium} onChange={(e) => setMedium(e.target.value)}>{MEDIUMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Tags (comma separated)"><input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ads, clients" /></Field>
            <Toggle checked={publish} onChange={setPublish} label={publish ? 'Publish right away' : 'Save as drafts'} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={!ready || !!busy} onClick={create}>{busy || `Create ${ready} post${ready === 1 ? '' : 's'}`}</button>
            <Link to="/admin/content/creative" className="btn btn-ghost">Go to Creative work</Link>
          </div>
        </>
      )}
    </div>
  )
}
