import { confirmDialog } from '@/lib/confirm'
import { useDialog } from '@/lib/dialog'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { createPortal } from 'react-dom'
import { tab } from '@/lib/storage'
import { readHashData, shareUrl, whatsappUrl, MAX_SHARE_URL } from '@/lib/share'
import { cn } from '@/lib/utils'
import { IconClose, IconDownload, IconExpand, IconQr, IconReset, IconShare, IconWhatsApp } from '@/components/Icons'
import { QrImage, useQrDataUrl } from '@/components/Qr'
import { downloadBlob, dataUrlToBlob } from '@/lib/download'
import { currentToolName, logEvent } from '@/lib/analytics'

/** Tool state that survives reloads in this tab only (gone when the tab closes), can be loaded from a share link (#d=…) and reset to defaults. */
/** The tool open on the page, so its work can be saved to / opened from a visitor's account. */
type Active = { key: string; get: () => object; set: (s: object) => void }
let active: Active | null = null
const activeListeners = new Set<() => void>()
export const activeTool = {
  get: () => active,
  subscribe(f: () => void) { activeListeners.add(f); return () => { activeListeners.delete(f) } },
}

export function useToolState<T extends object>(key: string, defaults: T, opts: { fromHash?: boolean; upgrade?: (saved: Partial<T>) => Partial<T> } = {}) {
  // `upgrade` fills in settings added since something was saved or shared, so older creations keep their look
  const open = (s: Partial<T>): T => ({ ...defaults, ...(opts.upgrade ? opts.upgrade(s) : s) })
  const [state, setState] = useState<T>(() => {
    if (opts.fromHash) { const h = readHashData<Partial<T>>(); if (h) return open(h) }
    const s = tab.get<Partial<T> | null>('tool:' + key, null)
    return s ? open(s) : defaults
  })
  const fromLink = useRef(opts.fromHash ? Boolean(readHashData()) : false)
  useEffect(() => { const t = setTimeout(() => tab.set('tool:' + key, state), 250); return () => clearTimeout(t) }, [key, state])
  const set = useCallback(<K extends keyof T>(k: K, v: T[K]) => setState((s) => ({ ...s, [k]: v })), [])
  const patch = useCallback((p: Partial<T>) => setState((s) => ({ ...s, ...p })), [])
  const reset = useCallback(() => { setState(defaults); tab.remove('tool:' + key); if (location.hash) history.replaceState(null, '', location.pathname) }, [key])
  const latest = useRef(state); latest.current = state
  useEffect(() => {
    const me: Active = { key, get: () => latest.current, set: (s) => setState(open(s as Partial<T>)) }
    active = me; activeListeners.forEach((f) => f())
    return () => { if (active === me) { active = null; activeListeners.forEach((f) => f()) } }
  }, [key])
  return { state, set, patch, reset, setState, fromLink: fromLink.current }
}

export function useFullscreen<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const f = () => setOn(document.fullscreenElement === ref.current)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const toggle = useCallback(async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (ref.current?.requestFullscreen) await ref.current.requestFullscreen().catch(() => setOn((v) => !v))
    else setOn((v) => !v) // iOS Safari fallback: CSS full-window
  }, [])
  return { ref, on, toggle }
}

/** Two-column tool layout: controls on the left, live preview on the right (stacks on mobile). */
export function ToolLayout({ controls, children, actions, wideControls }: { controls: ReactNode; children: ReactNode; actions?: ReactNode; wideControls?: boolean }) {
  return (
    <div className={cn('grid gap-6 lg:items-start', wideControls ? 'lg:grid-cols-[420px_minmax(0,1fr)]' : 'lg:grid-cols-[360px_minmax(0,1fr)]')}>
      <div className="tile order-2 grid gap-5 rounded-[24px] p-5 lg:order-1 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto" data-lenis-prevent>{controls}</div>
      <div className="order-1 min-w-0 lg:order-2">
        {actions && <div className="no-print mb-4 flex flex-wrap items-center gap-2">{actions}</div>}
        {children}
      </div>
    </div>
  )
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="grid gap-3"><legend className="mb-1 text-[13px] font-[620] text-[var(--fg)]">{title}</legend>{children}</fieldset>
}

export function L({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <label className={cn('field', className)}>{label}{children}</label>
}

export function ResetButton({ onReset }: { onReset: () => void }) {
  return <button className="btn btn-ghost btn-sm" onClick={async () => { if (await confirmDialog({ title: 'Start over?', body: 'Your current settings will be cleared.', action: 'Start over' })) onReset() }}><IconReset width={16} />Reset</button>
}

export function FullscreenButton({ onClick }: { onClick: () => void }) {
  return <button className="btn btn-ghost btn-sm" onClick={onClick}><IconExpand width={16} />Full screen</button>
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-[var(--surface-2)] p-1">
      {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={cn('flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all', value === v ? 'bg-[var(--bg)] shadow-sm text-[var(--fg)]' : 'muted')}>{l}</button>)}
    </div>
  )
}

/** Short link (/s/abc1234) with the creation's own preview picture; falls back to the full link if that fails. */
export async function makeShortLink(target: string, title: string, description: string, node: HTMLElement | null): Promise<string | null> {
  let image: string | undefined
  if (node) {
    try {
      await document.fonts?.ready
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const { toJpeg } = await import('html-to-image')
      image = await toJpeg(node, { width: 1200, height: 630, pixelRatio: 1, quality: 0.86, cacheBust: true })
      if (image.length > 520_000) image = await toJpeg(node, { width: 1200, height: 630, pixelRatio: 1, quality: 0.7 })
    } catch { image = undefined }
  }
  try {
    const r = await fetch('/api/short', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target, title, description, image }) })
    if (!r.ok) return null
    return ((await r.json()) as { url?: string }).url ?? null
  } catch { return null }
}

/**
 * Share a creation. Makes a short link (shloimyeisenbach.com/s/…) whose WhatsApp preview shows `preview`
 * (rendered at 1200×630), with the full self-contained link as a fallback. Shows copy, WhatsApp and a QR code.
 */
export function ShareLink({ path, data, title, label = 'Share link', description = '', preview }: { path: string; data: unknown; title: string; label?: string; description?: string; preview?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const dialog = useDialog<HTMLDivElement>(open, () => setOpen(false))
  const [copied, setCopied] = useState(false)
  const [short, setShort] = useState<string | null | undefined>(undefined) // undefined = still making it
  const shot = useRef<HTMLDivElement>(null)
  const long = open ? shareUrl(path, data) : ''
  const tooLong = long.length > MAX_SHARE_URL
  useEffect(() => {
    if (!open || tooLong) return
    let alive = true
    setShort(undefined)
    makeShortLink(long.slice(location.origin.length), title, description, shot.current).then((u) => { if (alive) setShort(u) })
    return () => { alive = false }
  }, [open, long, tooLong, title, description])
  const url = short || long
  const ready = short !== undefined
  const qr = useQrDataUrl(open && !tooLong && ready ? url : '', { size: 800, ecl: 'L' })
  return (
    <>
      <button className="btn btn-primary btn-sm" onClick={() => { setOpen(true); logEvent('share', `${currentToolName()} link`) }}><IconShare width={16} />{label}</button>
      {createPortal(<>
      {open && preview && !tooLong && (
        <div aria-hidden className="pointer-events-none fixed left-[-20000px] top-0 h-[630px] w-[1200px] overflow-hidden">
          <div ref={shot} className="h-[630px] w-[1200px]">{preview}</div>
        </div>
      )}
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[150] grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
            <motion.div ref={dialog} tabIndex={-1} role="dialog" aria-modal aria-label="Share" className="relative w-full max-w-md rounded-[26px] bg-[var(--bg)] p-6 shadow-2xl ring-1 ring-[var(--line)]" initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }}>
              <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 text-xl font-[620] tracking-[-0.02em]">Share “{title}”</h2><button className="btn-icon shrink-0" onClick={() => setOpen(false)} aria-label="Close"><IconClose /></button></div>
              <p className="mt-2 text-sm muted">{short ? 'A short link with a preview picture, so it looks good in WhatsApp and messages. Anyone with the link can see it, so don’t include private details.' : 'Everything is stored inside the link itself. Anyone with the link can see it, so don’t include private details.'}</p>
              {tooLong ? <p className="mt-4 rounded-xl bg-amber-500/15 p-3 text-sm">This creation is too large to fit in a link (uploaded photos can’t be shared this way). Download it instead.</p> : !ready ? (
                <p className="mt-5 flex h-11 items-center gap-3 text-sm muted" role="status"><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />Making your link…</p>
              ) : (
                <>
                  <div className="mt-5 flex gap-2"><input readOnly value={short ? url.replace(/^https?:\/\//, '') : url} className={cn('input', short ? '!text-[15px]' : '!text-xs')} onFocus={(e) => e.target.select()} aria-label="Share link" /><button className="btn btn-primary btn-sm !h-11 shrink-0" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600) }}>{copied ? 'Copied' : 'Copy'}</button></div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a className="btn btn-ghost btn-sm" href={whatsappUrl(`${title}\n${url}`)} target="_blank" rel="noopener noreferrer"><IconWhatsApp width={16} />WhatsApp</a>
                    {'share' in navigator && <button className="btn btn-ghost btn-sm" onClick={() => navigator.share({ title, url }).catch(() => {})}><IconShare width={16} />More</button>}
                    {qr && <button className="btn btn-ghost btn-sm" onClick={async () => downloadBlob(await dataUrlToBlob(qr), 'qr-code.png')}><IconQr width={16} />Download QR</button>}
                  </div>
                  {qr && <img src={qr} alt="QR code for the share link" className="mx-auto mt-5 w-44 rounded-xl bg-white p-2" />}
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </>, document.body)}
    </>
  )
}

export function ExportButtons({ onPng, onPdf, busy }: { onPng?: () => void; onPdf?: () => void; busy?: boolean }) {
  return (
    <>
      {onPng && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onPng}><IconDownload width={16} />PNG</button>}
      {onPdf && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onPdf}><IconDownload width={16} />PDF</button>}
    </>
  )
}

/** Wraps an async export so the button shows progress and errors are reported, not swallowed. */
export function useBusy() {
  const [busy, setBusy] = useState(false)
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn() } catch (e) { alert('Export failed: ' + (e as Error).message) } finally { setBusy(false) }
  }, [])
  return { busy, run }
}

export function TemplatePicker<T>({ templates, onPick }: { templates: { name: string; config: Partial<T> }[]; onPick: (c: Partial<T>) => void }) {
  if (!templates.length) return null
  return (
    <L label="Templates">
      <select className="input" defaultValue="" onChange={(e) => { const t = templates[Number(e.target.value)]; if (t) onPick(t.config); e.target.value = '' }}>
        <option value="" disabled>Choose a template…</option>
        {templates.map((t, i) => <option key={i} value={i}>{t.name}</option>)}
      </select>
    </L>
  )
}

export function CopySettings({ data }: { data: unknown }) {
  const [ok, setOk] = useState(false)
  return <button type="button" className="text-left text-xs muted underline underline-offset-2" onClick={async () => { await navigator.clipboard.writeText(JSON.stringify(data, null, 2)); setOk(true); setTimeout(() => setOk(false), 1500) }}>{ok ? 'Settings copied' : 'Copy settings (for templates)'}</button>
}

export { QrImage }
