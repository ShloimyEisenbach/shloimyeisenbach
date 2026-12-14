import { useCallback, useEffect, useMemo, useState } from 'react'
import { db, deleteMedia, fmtBytes, must, uploadMedia, type MediaAsset } from './api'
import { Field, Modal, confirmDelete, useToast } from './ui'
import { cn } from '@/lib/utils'
import { imageUrl, isDrive } from '@/lib/drive'
import { goesToDrive, googleClientId, uploadToDrive } from './googleDrive'
import { IconTrash } from '@/components/Icons'

export function useMedia() {
  const [items, setItems] = useState<MediaAsset[]>([])
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    setLoading(true)
    try { setItems(((await must(db().from('media_assets').select('*').order('created_at', { ascending: false }))) || []) as MediaAsset[]) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  return { items, setItems, loading, reload: load }
}

export function Uploader({ onDone, folder = 'general' }: { onDone: (a: MediaAsset[]) => void; folder?: string }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const handle = async (files: FileList | File[]) => {
    const done: MediaAsset[] = []
    const driveOn = !!(await googleClientId())
    for (const f of Array.from(files)) {
      try {
        if (driveOn && goesToDrive(f)) {
          setBusy(`Uploading ${f.name} to Google Drive…`)
          const d = await uploadToDrive(f, (p) => setBusy(`Uploading ${f.name} to Google Drive… ${p}%`))
          done.push({ id: d.id, path: d.url, url: d.url, mime: 'drive', size_bytes: f.size, width: null, height: null, alt: f.name.replace(/\.[^.]+$/, ''), folder: 'Google Drive', created_at: new Date().toISOString() })
          toast(`${f.name} saved to Google Drive`)
        } else {
          setBusy(`Optimizing and uploading ${f.name}…`)
          done.push(await uploadMedia(f, folder))
        }
      } catch (e) { toast((e as Error).message, 'error') }
    }
    setBusy(null)
    if (done.length) { toast(`Uploaded ${done.length} file${done.length > 1 ? 's' : ''}`); onDone(done) }
  }
  return (
    <label onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files) }}
      className={cn('grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors', over ? 'border-[var(--fg)] bg-[var(--surface-2)]' : 'hairline')}>
      <input type="file" multiple className="sr-only" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,audio/*,video/mp4,video/webm" onChange={(e) => e.target.files && handle(e.target.files)} disabled={!!busy} />
      <span className="font-medium">{busy || 'Drop files here or click to upload'}</span>
      <span className="mt-1 text-sm muted">PDFs and documents go straight to your Google Drive (when connected). Images are resized and stored on the site, up to 10 MB. For videos, use a YouTube link.</span>
    </label>
  )
}

/** Paste a Google Drive (or any https) link instead of uploading. Free: the file stays in your Drive. */
export function LinkInput({ onUse }: { onUse: (url: string) => void }) {
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const use = () => {
    const url = v.trim()
    if (!/^https:\/\//.test(url)) return setErr('Paste a link that starts with https://')
    if (/drive\.google\.com\/drive\/folders/.test(url)) return setErr('That’s a folder link. Open the file itself, then Share → Copy link.')
    setErr(''); onUse(url); setV('')
  }
  return (
    <div className="grid gap-1.5">
      <div className="flex gap-2">
        <input className="input" placeholder="Paste a Google Drive link (or any https:// link)" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), use())} aria-label="Media link" />
        <button type="button" className="btn btn-primary btn-sm !h-11 shrink-0" onClick={use} disabled={!v.trim()}>Use link</button>
      </div>
      {err ? <p className="text-xs text-red-500">{err}</p> : <p className="text-xs muted">In Google Drive: Share → General access → <b>Anyone with the link</b>, then Copy link. Costs nothing and uses no site storage.</p>}
    </div>
  )
}

export function MediaPicker({ open, onClose, onPick, accept }: { open: boolean; onClose: () => void; onPick: (a: MediaAsset) => void; accept?: 'image' | 'any' }) {
  const { items, setItems, loading } = useMedia()
  const list = items.filter((i) => accept !== 'image' || i.mime.startsWith('image/'))
  return (
    <Modal open={open} onClose={onClose} title="Choose media" wide>
      <LinkInput onUse={(url) => onPick({ id: url, path: url, url, mime: 'link', size_bytes: 0, width: null, height: null, alt: '', folder: 'link', created_at: '' })} />
      <div className="my-5 flex items-center gap-3 text-xs muted"><span className="h-px flex-1 bg-[var(--line)]" />or upload to site storage<span className="h-px flex-1 bg-[var(--line)]" /></div>
      <Uploader onDone={(a) => { setItems((x) => [...a, ...x]); if (a.length === 1) onPick(a[0]) }} />
      {loading ? <p className="mt-6 muted">Loading…</p> : (
        <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {list.map((a) => (
            <button key={a.id} onClick={() => onPick(a)} className="group overflow-hidden rounded-xl ring-1 ring-[var(--line)] hover:ring-2 hover:ring-[var(--fg)]">
              {a.mime.startsWith('image/') ? <img src={a.url} alt={a.alt} className="aspect-square w-full object-cover" loading="lazy" /> : <div className="grid aspect-square place-items-center bg-[var(--surface-2)] text-xs muted">{a.mime.split('/')[1]}</div>}
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}

export function MediaField({ label, value, onChange, accept = 'image' }: { label: string; value: string | null; onChange: (v: string | null) => void; accept?: 'image' | 'any' }) {
  const [open, setOpen] = useState(false)
  return (
    <Field label={label}>
      <div className="flex items-center gap-3">
        {value && (accept === 'image' || /\.(webp|png|jpe?g|gif|avif)/i.test(value)) ? <img src={imageUrl(value, 400)!} referrerPolicy="no-referrer" alt="" className="h-16 w-24 rounded-lg object-cover ring-1 ring-[var(--line)]" /> : value ? <span className="truncate text-sm">{isDrive(value) ? 'Google Drive file' : value.split('/').pop()}</span> : <span className="text-sm">None</span>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>{value ? 'Change' : 'Choose'}</button>
        {value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>Remove</button>}
      </div>
      <MediaPicker open={open} onClose={() => setOpen(false)} accept={accept} onPick={(a) => { onChange(a.url); setOpen(false) }} />
    </Field>
  )
}

/** Full media library page. */
export function MediaLibrary() {
  const toast = useToast()
  const { items, setItems, loading } = useMedia()
  const [folder, setFolder] = useState('all')
  const [used, setUsed] = useState<Set<string> | null>(null)
  const [onlyUnused, setOnlyUnused] = useState(false)
  const folders = useMemo(() => [...new Set(items.map((i) => i.folder))], [items])
  const total = items.reduce((s, i) => s + i.size_bytes, 0)

  useEffect(() => {
    // Find every URL referenced anywhere in content, projects and settings
    (async () => {
      const s = db()
      const [c, p, st] = await Promise.all([s.from('content_items').select('cover_url,media_url,body_html'), s.from('projects').select('cover_url,gallery,description_html'), s.from('site_settings').select('data')])
      const blob = JSON.stringify([c.data, p.data, st.data])
      setUsed(new Set(items.filter((i) => blob.includes(i.url) || blob.includes(i.path)).map((i) => i.id)))
    })().catch(() => setUsed(null))
  }, [items])

  const list = items.filter((i) => (folder === 'all' || i.folder === folder) && (!onlyUnused || (used && !used.has(i.id))))
  const saveAlt = async (a: MediaAsset, alt: string) => {
    if (alt === a.alt) return
    try { await must(db().from('media_assets').update({ alt }).eq('id', a.id)); setItems((x) => x.map((y) => (y.id === a.id ? { ...y, alt } : y))); toast('Alt text saved') } catch (e) { toast((e as Error).message, 'error') }
  }
  const remove = async (a: MediaAsset) => {
    if (used?.has(a.id) && !window.confirm('This file is used on the site. Deleting it will break those images. Delete anyway?')) return
    if (!used?.has(a.id) && !confirmDelete(a.path.split('/').pop()!)) return
    try { await deleteMedia(a); setItems((x) => x.filter((y) => y.id !== a.id)); toast('Deleted') } catch (e) { toast((e as Error).message, 'error') }
  }
  const [uploadFolder, setUploadFolder] = useState('general')
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-[640] tracking-[-0.04em]">Media</h1><p className="muted">{items.length} files · {fmtBytes(total)} used</p></div>
        <Field label="Upload into folder"><input className="input !w-48" value={uploadFolder} onChange={(e) => setUploadFolder(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'general')} /></Field>
      </div>
      <Uploader folder={uploadFolder} onDone={(a) => {
        const site = a.filter((x) => x.mime !== 'drive'), drive = a.filter((x) => x.mime === 'drive')
        if (site.length) setItems((x) => [...site, ...x])
        if (drive.length) { navigator.clipboard?.writeText(drive.map((d) => d.url).join('\n')).catch(() => {}); toast(`Drive link${drive.length > 1 ? 's' : ''} copied — paste into any post`) }
      }} />
      <div className="mt-6 flex flex-wrap gap-2">
        <button className="chip" aria-pressed={folder === 'all'} onClick={() => setFolder('all')}>All folders</button>
        {folders.map((f) => <button key={f} className="chip" aria-pressed={folder === f} onClick={() => setFolder(f)}>{f}</button>)}
        <button className="chip" aria-pressed={onlyUnused} onClick={() => setOnlyUnused((v) => !v)} disabled={!used}>Unused only</button>
      </div>
      {loading ? <p className="mt-8 muted">Loading…</p> : !list.length ? <p className="mt-8 muted">No files here. Upload something above.</p> : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((a) => (
            <div key={a.id} className="tile overflow-hidden rounded-2xl">
              {a.mime.startsWith('image/') ? <img src={a.url} alt={a.alt} className="aspect-[4/3] w-full object-cover" loading="lazy" /> : <div className="grid aspect-[4/3] place-items-center bg-[var(--surface-2)] muted">{a.mime}</div>}
              <div className="grid gap-2 p-3">
                <div className="flex items-center justify-between text-xs muted"><span className="truncate">{a.folder} · {fmtBytes(a.size_bytes)}{a.width ? ` · ${a.width}×${a.height}` : ''}</span>{used && !used.has(a.id) && <span className="chip !h-5 !px-2 !text-[10px]">unused</span>}</div>
                <input className="input !h-9 !text-sm" defaultValue={a.alt} placeholder="Describe the image (alt text)" onBlur={(e) => saveAlt(a, e.target.value)} aria-label="Alt text" />
                <div className="flex gap-2">
                  <button className="btn btn-ghost btn-sm flex-1" onClick={() => { navigator.clipboard.writeText(a.url); toast('URL copied') }}>Copy URL</button>
                  <button className="btn-icon" onClick={() => remove(a)} aria-label="Delete file"><IconTrash /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
