import { useState } from 'react'
import { Link } from 'react-router-dom'
import { slugify } from '@/lib/utils'
import { db, must } from './api'
import { Field, Toggle, useToast } from './ui'
import { cn } from '@/lib/utils'
import { isInstagram } from '@/lib/instagram'
import { InstagramEmbed } from '@/components/InstagramEmbed'

interface Row { link: string; source: 'youtube' | 'instagram'; id?: string; title: string; channel?: string; vertical: boolean; url?: string; thumbnail?: string; error?: string; note?: string; keywords: string; include: boolean; done?: boolean; preview?: boolean }

const MEDIUMS: [string, string][] = [['video', 'Video'], ['music', 'Music'], ['other', 'Other']]

/**
 * Paste many YouTube or Instagram links; each becomes a Creative Studio post.
 * YouTube fills in the title and thumbnail. Instagram shares neither, so its rows ask for a title.
 */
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
    if (!links.length) return toast('Paste at least one YouTube or Instagram link.', 'error')
    if (links.length > 100) return toast('Up to 100 links at a time.', 'error')
    setBusy('Reading video details…')
    const out: Row[] = []
    for (let i = 0; i < links.length; i += 6) {
      const chunk = await Promise.all(links.slice(i, i + 6).map(async (link): Promise<Row> => {
        const source = isInstagram(link) ? 'instagram' : 'youtube'
        try {
          const r = await fetch(`/api/${source}?url=${encodeURIComponent(link)}`)
          const j = await r.json()
          if (!r.ok) return { link, source, title: '', vertical: false, keywords: '', error: j.error || 'Could not read this link', include: false }
          if (source === 'instagram') return { link, source, id: j.id, title: '', channel: j.account ? `@${j.account}` : 'Instagram', vertical: j.vertical, url: j.url, keywords: '', include: true, note: j.checked ? undefined : 'Couldn’t check with Instagram right now; it will still try to play.' }
          return { link, source, id: j.id, title: j.title, channel: j.channel, vertical: j.vertical, url: j.url, thumbnail: j.thumbnail, keywords: '', include: true }
        } catch { return { link, source, title: '', vertical: false, keywords: '', error: `Could not reach ${source === 'instagram' ? 'Instagram' : 'YouTube'}`, include: false } }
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
    const untitled = pick.filter((r) => !r.title.trim()).length
    if (untitled) return toast(`Type a title for ${untitled === 1 ? 'the video' : `all ${untitled} videos`} marked “Title needed”.`, 'error')
    setBusy('Creating posts…')
    try {
      const existing = new Set(((await must(db().from('content_items').select('slug,embed_url').eq('type', 'creative'))) as { slug: string; embed_url: string | null }[]).map((x) => x.slug))
      const now = new Date().toISOString()
      const split = (v: string) => v.split(',').map((t) => t.trim()).filter(Boolean)
      const tagList = split(tags)
      let made = 0
      for (const r of pick) {
        let base = slugify(r.title) || `video-${r.id!.toLowerCase()}`, slug = base, n = 2
        while (existing.has(slug)) slug = `${base}-${n++}`
        existing.add(slug)
        const row: Record<string, unknown> = {
          type: 'creative', subtype: medium, category: MEDIUMS.find((m) => m[0] === medium)?.[1] ?? 'Video',
          slug, title: r.title.trim(), excerpt: '', embed_url: r.url, cover_url: r.thumbnail ?? null, tags: [...new Set([...tagList, ...split(r.keywords)])],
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
        <p className="muted">Paste YouTube links (Public or Unlisted) or Instagram post and Reel links (public), one per line. Each one becomes a Creative Studio post. YouTube fills in the title; for Instagram you type it.</p>
      </div>
      <textarea className="input font-mono !text-sm" rows={6} placeholder={'https://youtu.be/…\nhttps://www.instagram.com/reel/…'} value={text} onChange={(e) => setText(e.target.value)} aria-label="YouTube or Instagram links" />
      <div className="flex flex-wrap gap-2"><button className="btn btn-primary" disabled={!!busy} onClick={lookup}>{busy && !rows.length ? busy : 'Read videos'}</button>{busy && rows.length > 0 && <span className="self-center text-sm muted" role="status">{busy}</span>}</div>

      {rows.length > 0 && (
        <>
          <div className="grid gap-2">
            {rows.map((r, i) => (
              <div key={r.link + i} className={cn('tile flex items-start gap-3 rounded-2xl p-3', (r.error || r.done) && 'opacity-60')}>
                <input type="checkbox" checked={r.include} disabled={!!r.error || r.done} onChange={(e) => upd(i, { include: e.target.checked })} aria-label="Include" className="h-5 w-5 shrink-0" />
                {r.thumbnail ? <img src={r.thumbnail} alt="" className={cn('shrink-0 rounded-lg object-cover', r.vertical ? 'h-20 w-12' : 'h-14 w-24')} />
                  : r.source === 'instagram' ? <div aria-hidden className={cn('grid shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,#f9ce34,#ee2a7b_55%,#6228d7)] text-[11px] font-semibold text-white', r.vertical ? 'h-20 w-12' : 'h-14 w-14')}>IG</div>
                  : <div className="h-14 w-24 shrink-0 rounded-lg bg-[var(--surface-2)]" />}
                <div className="min-w-0 flex-1">
                  {r.error ? <><div className="truncate text-sm">{r.link}</div><div className="text-sm text-red-500">{r.error}</div></> : <>
                    <input className={cn('input !h-9', !r.title.trim() && r.include && !r.done && '!border-amber-500')} value={r.title} onChange={(e) => upd(i, { title: e.target.value })} disabled={r.done} aria-label="Title" placeholder={r.source === 'instagram' ? 'Type a title' : 'Title'} />
                    <input className="input mt-1.5 !h-9 !text-sm" value={r.keywords} onChange={(e) => upd(i, { keywords: e.target.value })} disabled={r.done} aria-label="Keywords" placeholder="Keywords, comma separated" />
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs muted">
                      {r.channel && <span className="truncate">{r.channel}</span>}
                      <button type="button" className={cn('chip !h-6 !px-2 !text-[11px]', r.vertical && 'active')} onClick={() => upd(i, { vertical: !r.vertical })} disabled={r.done}>{r.vertical ? 'Vertical' : 'Wide'}</button>
                      {r.source === 'instagram' && !r.done && <button type="button" className="chip !h-6 !px-2 !text-[11px]" aria-expanded={!!r.preview} onClick={() => upd(i, { preview: !r.preview })}>{r.preview ? 'Hide preview' : 'Preview'}</button>}
                      {!r.title.trim() && r.include && !r.done && <span className="font-medium text-amber-600 dark:text-amber-400">Title needed</span>}
                      {r.done && <span className="font-medium text-[var(--fg)]">Created ✓</span>}
                    </div>
                    {r.note && <div className="mt-1 text-xs muted">{r.note}</div>}
                    {r.preview && r.url && <InstagramEmbed url={r.url} title={r.title || 'Instagram video'} maxWidth={320} className="mt-3 items-start" />}
                  </>}
                </div>
              </div>
            ))}
          </div>
          <div className="tile grid gap-4 rounded-2xl p-4 sm:grid-cols-3 sm:items-end">
            <Field label="Medium"><select className="input" value={medium} onChange={(e) => setMedium(e.target.value)}>{MEDIUMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <Field label="Tags for all (comma separated)"><input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ads, clients" /></Field>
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
