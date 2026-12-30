import { useRef, useState } from 'react'
import { useDialog } from '@/lib/dialog'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { visitorClient } from '@/lib/account'
import { supabaseConfig } from '@/lib/supabase'
import { whatsappUrl } from '@/lib/share'
import { dataUrlToBlob, downloadBlob } from '@/lib/download'
import { logEvent } from '@/lib/analytics'
import { IconClose, IconQr, IconShare, IconWhatsApp } from '@/components/Icons'
import { useQrDataUrl } from '@/components/Qr'
import { withBrand } from './brand'
import type { Layer, Template } from './types'

/** What a shared design stores: enough to draw it again exactly. */
export interface SharedData { width: number; height: number; background: string; layers: Layer[] }
export interface Shared { id: string; template_slug: string; title: string; data: SharedData; updated_at: string }

const BUCKET = 'simcha-shares'

/** Pictures the visitor added are inside the design as data. Shared designs keep them as files instead. */
async function uploadPictures(t: Template, uid: string, done: Map<string, string>): Promise<Template> {
  const c = await visitorClient()
  if (!c) throw new Error('Sharing isn’t available right now.')
  const up = async (src: string) => {
    if (!src.startsWith('data:image/')) return src
    const hit = done.get(src)
    if (hit) return hit
    const blob = await dataUrlToBlob(src)
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${uid}/${crypto.randomUUID()}.${ext}`
    const { error } = await c.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false })
    if (error) throw new Error('A picture in the design couldn’t be uploaded. Try again, or use a smaller picture.')
    const url = c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
    done.set(src, url)
    return url
  }
  const background = await up(t.background)
  const layers: Layer[] = []
  for (const l of t.layers) layers.push(l.type === 'image' ? { ...l, src: await up(l.src) } : l)
  return { ...t, background, layers }
}

/** Saves (or updates) the visitor's shared copy of this design and returns its id. */
async function saveShare(t: Template, existing: string | null, done: Map<string, string>): Promise<string> {
  const c = await visitorClient()
  if (!c) throw new Error('Sharing isn’t available right now.')
  const { data: u } = await c.auth.getUser()
  if (!u.user) throw new Error('Sign in to share your design.')
  const ready = withBrand(await uploadPictures(t, u.user.id, done))
  const data: SharedData = { width: ready.width, height: ready.height, background: ready.background, layers: ready.layers }
  if (JSON.stringify(data).length > 590_000) throw new Error('This design is too large to share. Remove a picture and try again.')
  const row = { template_slug: t.slug, title: t.title.slice(0, 120), data }
  if (existing) {
    const { data: upd, error } = await c.from('simcha_shares').update(row).eq('id', existing).select('id')
    if (!error && upd && upd.length) return existing
  }
  const { data: ins, error } = await c.from('simcha_shares').insert(row).select('id').single()
  if (error || !ins) throw new Error(/too many/i.test(error?.message ?? '') ? error!.message : 'Couldn’t make the link. Try again in a moment.')
  return (ins as { id: string }).id
}

async function shortLink(id: string, title: string, image: string | undefined): Promise<string | null> {
  try {
    const r = await fetch('/api/short', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target: `/simcha/v/${id}`, title, description: 'Designed with Simcha Studio · shloimyeisenbach.com', image }) })
    if (!r.ok) return null
    return ((await r.json()) as { url?: string }).url ?? null
  } catch { return null }
}

/** Opens a shared design by its id (anyone with the link can). */
export async function loadShare(id: string): Promise<Shared | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const c = await supabaseConfig()
  if (!c) return null
  try {
    const r = await fetch(`${c.url}/rest/v1/rpc/get_simcha_share`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: c.key, ...(c.key.startsWith('eyJ') ? { authorization: `Bearer ${c.key}` } : {}) }, body: JSON.stringify({ p_id: id }) })
    if (!r.ok) return null
    const rows = (await r.json()) as Shared[]
    const s = rows[0]
    return s && s.data && Array.isArray(s.data.layers) ? s : null
  } catch { return null }
}

/** Share button for the editor: saves the design, makes a short link with a preview picture, and offers copy, WhatsApp and a QR code. */
export function ShareDesign({ t, renderPreview, shareKey }: { t: Template; renderPreview: () => Promise<string | undefined>; shareKey: string }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<{ busy: boolean; url?: string; id?: string; error?: string }>({ busy: false })
  const [copied, setCopied] = useState(false)
  const uploaded = useRef(new Map<string, string>())
  const qr = useQrDataUrl(open && state.url ? state.url : '', { size: 800, ecl: 'L' })
  const dialog = useDialog<HTMLDivElement>(open, () => setOpen(false))

  const make = async () => {
    setOpen(true); setCopied(false); setState({ busy: true })
    logEvent('share', 'Simcha Studio link')
    try {
      let prev: string | null = null
      try { prev = localStorage.getItem(shareKey) } catch { /* */ }
      const [id, image] = await Promise.all([saveShare(t, prev, uploaded.current), renderPreview()])
      try { localStorage.setItem(shareKey, id) } catch { /* */ }
      const url = (await shortLink(id, t.title, image)) ?? `${location.origin}/simcha/v/${id}`
      setState({ busy: false, url, id })
    } catch (e) { setState({ busy: false, error: (e as Error).message }) }
  }

  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={make} disabled={state.busy}><IconShare width={16} />Share</button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div className="fixed inset-0 z-[150] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
              <motion.div ref={dialog} tabIndex={-1} role="dialog" aria-modal aria-label="Share your design" className="relative w-full max-w-md rounded-[26px] bg-[var(--bg)] p-6 shadow-2xl ring-1 ring-[var(--line)]" initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }}>
                <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 text-xl font-[620] tracking-[-0.02em]">Share your design</h2><button className="btn-icon shrink-0" onClick={() => setOpen(false)} aria-label="Close"><IconClose /></button></div>
                <p className="mt-2 text-sm muted">Anyone with the link can see this design and download it. Sharing again later updates the same link.</p>
                {state.busy && <p className="mt-5 flex h-11 items-center gap-3 text-sm muted" role="status"><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Making your link…</p>}
                {state.error && <p role="alert" className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{state.error}</p>}
                {state.url && (
                  <>
                    <div className="mt-5 flex gap-2">
                      <input readOnly value={state.url.replace(/^https?:\/\//, '')} className="input !text-[15px]" onFocus={(e) => e.target.select()} aria-label="Share link" />
                      <button className="btn btn-primary btn-sm !h-11 shrink-0" onClick={async () => { await navigator.clipboard.writeText(state.url!); setCopied(true); setTimeout(() => setCopied(false), 1600) }}>{copied ? 'Copied' : 'Copy'}</button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a className="btn btn-ghost btn-sm" href={whatsappUrl(`${t.title}\n${state.url}`)} target="_blank" rel="noopener noreferrer"><IconWhatsApp width={16} />WhatsApp</a>
                      {'share' in navigator && <button className="btn btn-ghost btn-sm" onClick={() => navigator.share({ title: t.title, url: state.url }).catch(() => {})}><IconShare width={16} />More</button>}
                      {qr && <button className="btn btn-ghost btn-sm" onClick={async () => downloadBlob(await dataUrlToBlob(qr), 'qr-code.png')}><IconQr width={16} />Download QR</button>}
                    </div>
                    {state.id && <Link className="btn btn-primary mt-3 w-full" to={`/tools/rsvp?design=${state.id}&title=${encodeURIComponent(t.title.slice(0, 120))}`}>Let guests reply (RSVP)</Link>}
                    {qr && <img src={qr} alt="QR code for the share link" className="mx-auto mt-5 w-40 rounded-xl bg-white p-2" />}
                  </>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>, document.body)}
    </>
  )
}
