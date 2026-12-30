import { confirmDialog } from '@/lib/confirm'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { readFileAsDataUrl } from '@/lib/download'
import { ART_NAMES, ORNAMENT_NAMES, PALETTES, ornamentSrc, resolveArt } from './art'
import { Design } from './Design'
import { brandSizeRange, isBrandLayer, lockOwn, measureEdge, withBrand } from './brand'
import { exportDesign, maxRatio, type Format } from './export'
import { fontCss } from './fonts'
import { LANG_LABELS, isText, uid, type Category, type FontDef, type ImageLayer, type Lang, type Layer, type Template, type TextLayer } from './types'

export interface AdminTools {
  categories: Category[]
  onSave: (t: Template) => Promise<void>
  /** Uploads an image and returns its public URL. */
  upload: (f: File) => Promise<string>
  saving?: boolean
}

type Tab = 'wording' | 'element' | 'background' | 'template'

const SIZES: [string, number, number][] = [['5 × 7 in portrait', 1500, 2100], ['7 × 5 in landscape', 2100, 1500], ['Square', 1800, 1800], ['A5 portrait', 1748, 2480], ['Phone story (9:16)', 1080, 1920], ['4 × 6 in portrait', 1200, 1800]]

/** Shrinks a picture the visitor adds, so the design stays light. */
async function shrink(file: File, max: number): Promise<string> {
  const url = await readFileAsDataUrl(file)
  if (file.type === 'image/svg+xml') return url
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
  const s = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.92)
}

const paletteOf = (bg: string) => (bg.startsWith('art:') ? bg.split(':')[2] : 'ivory')

export function Editor({ template: original, fonts, categories, admin, draftKey, header, share }: { template: Template; fonts: FontDef[]; categories?: Category[]; admin?: AdminTools; draftKey?: string; header?: ReactNode; share?: ReactNode | ((t: Template, renderPreview: () => Promise<string | undefined>) => ReactNode) }) {
  // Every design carries the site credit in its fixed place
  const template = useMemo(() => withBrand(admin ? original : lockOwn(original)), [original, admin])
  const [t, setT] = useState<Template>(template)
  const [restored, setRestored] = useState(false)
  const hist = useRef<{ past: Template[]; future: Template[] }>({ past: [], future: [] })
  const [, force] = useState(0)
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(admin ? 'template' : 'wording')

  // Restore a visitor's unfinished design for this template
  useEffect(() => {
    setT(template); hist.current = { past: [], future: [] }; setSel(null)
    if (!draftKey) return
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || 'null')
      if (d?.layers) {
        // The design's own elements stay locked, even in a draft saved before they were
        const own = new Set(template.layers.map((l) => l.id))
        const layers = (d.layers as Layer[]).map((l) => (own.has(l.id) && !admin ? { ...l, locked: true } : l))
        setT(withBrand({ ...template, layers, background: d.background ?? template.background })); setRestored(true)
      }
    } catch { /* */ }
  }, [template, draftKey])
  const pending = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!draftKey) return
    const save = () => {
      pending.current = null
      try {
        if (t.layers === template.layers && t.background === template.background) localStorage.removeItem(draftKey)
        else localStorage.setItem(draftKey, JSON.stringify({ layers: t.layers, background: t.background, at: Date.now() }))
      } catch { /* storage full or blocked */ }
    }
    pending.current = save
    const id = setTimeout(save, 400)
    return () => clearTimeout(id)
  }, [t, draftKey, template])
  // Save straight away if the page is closed or left before the short delay is up
  useEffect(() => {
    const flush = () => pending.current?.()
    addEventListener('pagehide', flush)
    return () => { removeEventListener('pagehide', flush); flush() }
  }, [])

  // Once the background under the credit is measured, the credit's automatic colour follows it
  useEffect(() => { let on = true; measureEdge(t.background).then(() => { if (on) apply((c) => c, false) }); return () => { on = false } }, [t.background]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Applies a change. `snapshot` false merges it into the previous undo step (drags, sliders, typing). */
  const cur = useRef(t)
  cur.current = t
  const apply = useCallback((fn: (t: Template) => Template, snapshot = true) => {
    const prev = cur.current, next = withBrand(fn(prev))
    if (next === prev) return
    if (snapshot) { hist.current.past.push(prev); if (hist.current.past.length > 80) hist.current.past.shift(); hist.current.future = [] }
    cur.current = next
    setT(next)
    if (snapshot) force((x) => x + 1)
  }, [])
  const patchLayer = useCallback((id: string, patch: Partial<Layer>, snapshot = true) => apply((c) => ({ ...c, layers: c.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)) }), snapshot), [apply])
  const undo = () => { const p = hist.current.past.pop(); if (p) { hist.current.future.push(t); setT(p); force((x) => x + 1) } }
  const redo = () => { const f = hist.current.future.pop(); if (f) { hist.current.past.push(t); setT(f); force((x) => x + 1) } }

  // Typing and slider moves share one undo step until the user pauses
  const typing = useRef<{ key: string; at: number }>({ key: '', at: 0 })
  const soft = (key: string) => { const now = Date.now(), same = typing.current.key === key && now - typing.current.at < 1200; typing.current = { key, at: now }; return !same }

  const layer = t.layers.find((l) => l.id === sel) ?? null
  const removeLayer = (id: string) => { apply((c) => ({ ...c, layers: c.layers.filter((l) => l.id !== id) })); setSel(null) }
  const canDelete = (l: Layer) => !isBrandLayer(l) && (!!admin || !l.locked)

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [contenteditable]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return }
      if (!layer) return
      if (e.key === 'Escape') setSel(null)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && canDelete(layer)) { e.preventDefault(); removeLayer(layer.id) }
      else if (e.key.startsWith('Arrow') && !isBrandLayer(layer) && (admin || !layer.locked)) {
        e.preventDefault()
        const step = e.shiftKey ? 1 : 0.2
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]!
        patchLayer(layer.id, { x: +(layer.x + d[0]).toFixed(2), y: +(layer.y + d[1]).toFixed(2) }, soft('nudge' + layer.id))
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  const mainColor = (t.layers.find((l) => isText(l) && !isBrandLayer(l)) as TextLayer | undefined)?.color ?? '#222222'
  const addText = (lang: Lang) => {
    const id = uid()
    const l: TextLayer = { id, type: 'text', label: lang === 'en' ? 'New text' : 'טקסט חדש', text: lang === 'en' ? 'New text' : lang === 'yi' ? 'נייער טעקסט' : 'טקסט חדש', x: 50, y: 50, w: 70, size: 64, font: lang === 'en' ? 'cormorant' : 'frank', color: mainColor, align: 'center', lh: 1.3 }
    apply((c) => ({ ...c, layers: [...c.layers, l] })); setSel(id); setTab('element')
  }
  const addImage = (src: string, w = 30, label = 'Ornament') => {
    const id = uid()
    apply((c) => ({ ...c, layers: [...c.layers, { id, type: 'image', label, src, x: 50, y: 50, w } as ImageLayer] })); setSel(id); setTab('element')
  }
  const duplicate = (l: Layer) => { const id = uid(); apply((c) => ({ ...c, layers: [...c.layers, { ...l, id, locked: false, x: Math.min(95, l.x + 2), y: Math.min(95, l.y + 2) }] })); setSel(id) }
  const reorder = (l: Layer, dir: 1 | -1) => apply((c) => { const i = c.layers.findIndex((x) => x.id === l.id), j = i + dir; if (j < 0 || j >= c.layers.length) return c; const a = c.layers.slice(); [a[i], a[j]] = [a[j], a[i]]; return { ...c, layers: a } })
  const startOver = async () => { if (await confirmDialog({ title: 'Start over with the original design?', body: 'Your changes will be lost.', action: 'Start over' })) { apply(() => template); setSel(null); setRestored(false) } }

  // ── Fit the canvas into its pane
  const pane = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.3)
  useLayoutEffect(() => {
    const el = pane.current
    if (!el) return
    const fit = () => { const r = el.getBoundingClientRect(); setScale(Math.max(0.05, Math.min((r.width - 24) / t.width, (r.height - 24) / t.height))) }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [t.width, t.height])

  // ── Download
  const [busy, setBusy] = useState<Format | null>(null)
  const [dlOpen, setDlOpen] = useState(false)
  const [quality, setQuality] = useState<1 | 2>(2)
  const full = useRef<HTMLDivElement>(null)
  const download = async (f: Format) => {
    setBusy(f); setDlOpen(false)
    try {
      await new Promise((r) => setTimeout(r, 60))
      await exportDesign(full.current!, t, f, quality, t.slug || 'simcha-invitation')
    } catch (e) { alert(`Sorry, the download didn’t work: ${(e as Error).message}`) } finally { setBusy(null) }
  }

  // A 1200 × 630 picture of the design for link previews (WhatsApp, iMessage…)
  const [shot, setShot] = useState(false)
  const shotRef = useRef<HTMLDivElement>(null)
  const renderPreview = async () => {
    setShot(true)
    try {
      await new Promise((r) => setTimeout(r, 80))
      await document.fonts?.ready
      const node = shotRef.current
      if (!node) return undefined
      await Promise.all([...node.querySelectorAll('img')].map((i) => (i.complete ? i.decode().catch(() => {}) : new Promise((r) => { i.onload = i.onerror = r }))))
      const { toJpeg } = await import('html-to-image')
      const o = { width: 1200, height: 630, pixelRatio: 1, cacheBust: true, filter: (n: HTMLElement) => !(n.dataset && 'ui' in n.dataset) }
      await toJpeg(node, { ...o, quality: 0.5 }) // warms fonts and images
      let img = await toJpeg(node, { ...o, quality: 0.86 })
      if (img.length > 520_000) img = await toJpeg(node, { ...o, quality: 0.7 })
      return img
    } catch { return undefined } finally { setShot(false) }
  }

  const select = (id: string | null) => { setSel(id); if (id) setTab('element') }
  const texts = t.layers.filter((l) => isText(l) && !isBrandLayer(l)) as TextLayer[]
  const ordered = useMemo(() => texts.slice().sort((a, b) => a.y - b.y || b.x - a.x), [texts])

  return (
    <div className="simcha-editor grid min-h-0 gap-4 lg:h-[calc(100svh-7rem)] lg:grid-cols-[minmax(0,1fr)_400px]">
      <style>{`.simcha-editor [data-layer]:hover .simcha-hover{opacity:1!important}`}</style>
      <section className="simcha-stage flex min-h-0 flex-col overflow-hidden rounded-[24px] border hairline bg-[var(--surface)]">
        <div className="flex flex-wrap items-center gap-2 border-b hairline px-3 py-2">
          {header}
          <div className="ms-auto flex items-center gap-1">
            <button className="btn-icon" onClick={undo} disabled={!hist.current.past.length} aria-label="Undo" title="Undo (Ctrl+Z)"><Ico d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></button>
            <button className="btn-icon" onClick={redo} disabled={!hist.current.future.length} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><Ico d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></button>
            {typeof share === 'function' ? share(t, renderPreview) : share}
            <div className="relative">
              <button className="btn btn-primary btn-sm" onClick={() => setDlOpen((o) => !o)} aria-expanded={dlOpen} disabled={!!busy}>
                {busy ? `Preparing ${busy.toUpperCase()}…` : <><Ico d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />Download</>}
              </button>
              {dlOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-64 rounded-2xl border hairline bg-[var(--bg)] p-2 shadow-2xl">
                  {([['png', 'PNG', 'Best quality, for sharing'], ['jpg', 'JPG', 'Smaller file, for WhatsApp'], ['pdf', 'PDF', 'For printing']] as const).map(([f, l, d]) => (
                    <button key={f} className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-[var(--surface-2)]" onClick={() => download(f)}>
                      <span><b className="font-[620]">{l}</b><span className="block text-[12.5px] muted">{d}</span></span><span aria-hidden className="opacity-40">↓</span>
                    </button>
                  ))}
                  <div className="mt-1 flex gap-1 border-t hairline p-1 pt-2 text-[13px]">
                    {([1, 2] as const).map((q) => <button key={q} className={cn('chip flex-1 justify-center', quality === q && 'active')} onClick={() => setQuality(q)}>{q === 1 ? 'Standard' : 'High resolution'}</button>)}
                  </div>
                  <p className="px-2 pb-1 pt-2 text-[11.5px] muted">{Math.round(t.width * Math.min(quality, maxRatio(t)))} × {Math.round(t.height * Math.min(quality, maxRatio(t)))} px · no watermark</p>
                </div>
              )}
            </div>
          </div>
        </div>
        {restored && !admin && (
          <div className="flex items-center justify-between gap-3 border-b hairline bg-[var(--surface-2)] px-4 py-2 text-[13px]">
            <span>We kept your last changes on this device.</span>
            <button className="underline" onClick={startOver}>Start over</button>
          </div>
        )}
        <div ref={pane} className="simcha-pane relative grid h-[min(62svh,640px)] min-h-0 place-items-center bg-[repeating-conic-gradient(var(--surface-2)_0_25%,transparent_0_50%)] bg-[length:22px_22px] lg:h-auto lg:flex-1" onPointerDown={(e) => { if (e.target === e.currentTarget) setSel(null) }}>
          <div className="shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)]">
            <Design t={t} fonts={fonts} scale={scale} ui={{ selected: sel, canMoveLocked: !!admin, onSelect: select, onChange: (id, p, s) => patchLayer(id, p, s), onEdit: (id) => { select(id); setTimeout(() => document.getElementById('simcha-text')?.focus(), 50) } }} />
          </div>
        </div>
        <p className="border-t hairline px-4 py-2 text-[12px] muted max-lg:hidden">{admin ? 'Tap an element to edit it, drag to move it, and use the blue handles to resize. Pink lines show when it is centred.' : 'Tap any text to change its words, font and colour. Things you add yourself can be dragged and resized.'}</p>
      </section>

      <aside className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border hairline bg-[var(--surface)]">
        <div role="tablist" className="flex gap-1 border-b hairline p-2">
          {([...(admin ? [['template', 'Template']] : []), ['wording', 'Wording'], ['element', 'Selected'], ['background', 'Background']] as [Tab, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('min-h-11 flex-1 rounded-xl px-2 py-2 text-[14px] transition-colors', tab === k ? 'bg-[var(--surface-2)] font-[600]' : 'muted hover:text-[var(--fg)]')}>{l}</button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4" data-lenis-prevent>
          {tab === 'template' && admin && <TemplatePanel t={t} admin={admin} set={(p) => apply((c) => ({ ...c, ...p }))} />}

          {tab === 'wording' && (
            <div className="grid gap-3">
              {ordered.map((l) => (
                <label key={l.id} className={cn('grid gap-1 rounded-2xl p-2 transition-colors', sel === l.id && 'bg-[var(--surface-2)]')}>
                  <span className="text-[13px] font-medium muted">{l.label || 'Text'}</span>
                  <textarea dir="auto" rows={Math.min(5, l.text.split('\n').length)} className="input !h-auto resize-y py-2 leading-snug" value={l.text}
                    onFocus={() => setSel(l.id)} onChange={(e) => patchLayer(l.id, { text: e.target.value }, soft('text' + l.id))} />
                </label>
              ))}
              <div className="grid grid-cols-3 gap-2 pt-2">
                <button className="btn btn-ghost btn-sm" onClick={() => addText('he')}>+ עברית</button>
                <button className="btn btn-ghost btn-sm" onClick={() => addText('yi')}>+ אידיש</button>
                <button className="btn btn-ghost btn-sm" onClick={() => addText('en')}>+ English</button>
              </div>
              <AddArt palette={paletteOf(t.background)} onAdd={(src) => addImage(src)} onPhoto={async (f) => { try { addImage(admin ? await admin.upload(f) : await shrink(f, 1800), 45, 'Picture') } catch (e) { alert((e as Error).message) } }} />
              {!admin && <button className="mt-2 text-[13px] underline muted hover:text-[var(--fg)]" onClick={startOver}>Start over with the original design</button>}
            </div>
          )}

          {tab === 'element' && (layer
            ? <LayerPanel l={layer} t={t} fonts={fonts} admin={!!admin} patch={(p, key) => patchLayer(layer.id, p, key ? soft(key + layer.id) : true)}
                onDelete={canDelete(layer) ? () => removeLayer(layer.id) : undefined} onDuplicate={() => duplicate(layer)} onOrder={(d) => reorder(layer, d)} />
            : <p className="py-10 text-center muted">Tap a text or an ornament on the design to change it.</p>)}

          {tab === 'background' && <BackgroundPanel t={t} original={template.background} set={(bg) => apply((c) => ({ ...c, background: bg }))} upload={admin?.upload} />}
        </div>
        {admin && (
          <div className="flex items-center gap-2 border-t hairline p-3">
            <span className="text-[12.5px] muted">{t.published ? 'Published' : 'Draft'} · {categories?.find((c) => c.id === t.category)?.name ?? t.category}</span>
            <button className="btn btn-primary btn-sm ms-auto" disabled={admin.saving} onClick={() => admin.onSave(t)}>{admin.saving ? 'Saving…' : 'Save template'}</button>
          </div>
        )}
      </aside>

      {shot && createPortal(
        <div aria-hidden style={{ position: 'fixed', left: -100000, top: 0, pointerEvents: 'none' }}>
          <div ref={shotRef} style={{ width: 1200, height: 630, display: 'grid', placeItems: 'center', background: 'radial-gradient(120% 120% at 50% 0%, #2a2a2e, #0d0d0f)' }}>
            <div style={{ boxShadow: '0 30px 60px -20px rgb(0 0 0 / .7)' }}><Design t={t} fonts={fonts} scale={570 / Math.max(t.height, t.width * 570 / 1100)} /></div>
          </div>
        </div>, document.body)}
      {busy && createPortal(
        <div aria-hidden style={{ position: 'fixed', left: -100000, top: 0, pointerEvents: 'none' }}><Design ref={full} t={t} fonts={fonts} /></div>, document.body)}
    </div>
  )
}

function Ico({ d }: { d: string }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
}

function Range({ label, value, min, max, step = 1, onChange, unit = '' }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit?: string }) {
  return (
    <label className="grid gap-1 text-[13px]">
      <span className="flex justify-between"><span className="muted">{label}</span><span className="tabular-nums">{+value.toFixed(2)}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-[var(--fg)]" />
    </label>
  )
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, ReactNode, string][]; onChange: (v: T) => void }) {
  return <div className="flex gap-1 rounded-xl bg-[var(--surface-2)] p-1">{options.map(([v, l, title]) => <button key={v} type="button" title={title} aria-label={title} aria-pressed={value === v} onClick={() => onChange(v)} className={cn('flex-1 rounded-lg px-2 py-1.5 text-[13px]', value === v ? 'bg-[var(--bg)] font-[600] shadow-sm' : 'muted')}>{l}</button>)}</div>
}

function FontPicker({ fonts, value, onChange, sample }: { fonts: FontDef[]; value: string; onChange: (id: string) => void; sample: string }) {
  const [open, setOpen] = useState(false)
  const cur = fonts.find((f) => f.id === value) ?? fonts[0]
  const he = /[\u0590-\u05FF]/.test(sample)
  const groups: [string, FontDef[]][] = [['Hebrew & Yiddish', fonts.filter((f) => f.script === 'he')], ['English', fonts.filter((f) => f.script === 'en')]]
  if (!he) groups.reverse()
  const preview = (sample.split('\n').find((s) => s.trim()) ?? '').slice(0, 22) || (he ? 'שמחה' : 'Simcha')
  return (
    <div className="grid gap-1 text-[13px]">
      <span className="muted">Font</span>
      <button type="button" className="input flex items-center justify-between !h-12 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="truncate text-[20px]" style={{ fontFamily: cur.family }}>{cur.label}</span><span aria-hidden className="opacity-50">▾</span>
      </button>
      {open && (
        <div className="max-h-80 overflow-y-auto rounded-2xl border hairline bg-[var(--bg)] p-1" data-lenis-prevent>
          {groups.map(([g, list]) => (
            <div key={g}>
              <div className="px-3 pb-1 pt-2 text-[11px] uppercase tracking-[0.14em] muted">{g}</div>
              {list.map((f) => (
                <button key={f.id} type="button" onClick={() => { onChange(f.id); setOpen(false) }} className={cn('grid w-full gap-0.5 rounded-xl px-3 py-2 text-left hover:bg-[var(--surface-2)]', f.id === value && 'bg-[var(--surface-2)]')}>
                  <span dir="auto" className="truncate text-[22px] leading-tight" style={{ fontFamily: f.family }}>{f.script === 'he' && !he ? 'שמחה וברכה' : preview}</span>
                  <span className="text-[11.5px] muted">{f.label}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function LayerPanel({ l, t, fonts, admin, patch, onDelete, onDuplicate, onOrder }: { l: Layer; t: Template; fonts: FontDef[]; admin: boolean; patch: (p: Partial<Layer>, key?: string) => void; onDelete?: () => void; onDuplicate: () => void; onOrder: (d: 1 | -1) => void }) {
  const colors = useMemo(() => [...new Set([...t.layers.filter(isText).map((x) => x.color), '#1d1d1d', '#ffffff', '#a47c32', '#d9bd73', '#8b1e3f', '#1f3a5f', '#2f5d50'])].slice(0, 12), [t.layers])
  const brand = isBrandLayer(l)
  const movable = !brand && (admin || !l.locked)
  const sizes = brandSizeRange(t)
  return (
    <div className="grid gap-4">
      {brand && <p className="rounded-2xl bg-[var(--surface-2)] p-3 text-[13px] leading-snug"><b className="font-[600]">shloimyeisenbach.com</b> stays on every design, in the same place. You can change its font, colour, size and style.</p>}
      {l.type === 'text' && (<>
        {!brand && <label className="grid gap-1 text-[13px]">
          <span className="muted">{l.label || 'Text'}</span>
          <textarea id="simcha-text" dir="auto" rows={Math.max(2, Math.min(6, l.text.split('\n').length))} className="input !h-auto resize-y py-2 text-[16px] leading-snug" style={{ fontFamily: fontCss(fonts, l.font) }} value={l.text} onChange={(e) => patch({ text: e.target.value }, 'text')} />
        </label>}
        <FontPicker fonts={fonts} value={l.font} sample={l.text} onChange={(font) => patch({ font })} />
        <Range label="Size" value={l.size} min={brand ? sizes.min : 12} max={brand ? sizes.max : 400} onChange={(size) => patch({ size }, 'size')} unit="px" />
        <div className="grid gap-1 text-[13px]">
          <span className="muted">Colour</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {brand && <button type="button" title="Automatic: white on dark backgrounds, dark on light ones" aria-label="Automatic colour" aria-pressed={l.autoColor !== false} onClick={() => patch({ autoColor: true } as Partial<Layer>)} className={cn('h-8 rounded-full border-2 px-2.5 text-[12px] font-[600]', l.autoColor !== false ? 'border-[var(--fg)]' : 'border-[var(--line)]')}>Auto</button>}
            {colors.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => patch({ color: c, ...(brand ? { autoColor: false } : {}) } as Partial<Layer>)} className={cn('h-8 w-8 rounded-full border-2 shadow-sm', l.color.toLowerCase() === c.toLowerCase() && !(brand && l.autoColor !== false) ? 'border-[var(--fg)]' : 'border-[var(--line)]')} style={{ background: c }} />)}
            <label className="relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-[var(--line)] bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Any colour">
              <input type="color" value={l.color} onChange={(e) => patch({ color: e.target.value, ...(brand ? { autoColor: false } : {}) } as Partial<Layer>, 'color')} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          </div>
        </div>
        <div className={cn('grid gap-2', brand ? 'grid-cols-1' : 'grid-cols-2')}>
          {!brand && <Seg value={l.align} onChange={(align) => patch({ align })} options={[['right', '⇥', 'Align right'], ['center', '≡', 'Centre'], ['left', '⇤', 'Align left']]} />}
          <div className="flex gap-1 rounded-xl bg-[var(--surface-2)] p-1">
            {([['bold', 'B', 'Bold', 'font-bold'], ['italic', 'I', 'Italic', 'italic'], ['upper', 'AA', 'Capitals', 'text-[11px]'], ['shadow', 'S', 'Shadow', '[text-shadow:0_1px_3px_rgb(0_0_0/.5)]']] as const).map(([k, lab, title, cls]) => (
              <button key={k} type="button" title={title} aria-label={title} aria-pressed={!!l[k]} onClick={() => patch({ [k]: !l[k] })} className={cn('flex-1 rounded-lg py-1.5 text-[13px]', cls, l[k] ? 'bg-[var(--bg)] shadow-sm' : 'muted')}>{lab}</button>
            ))}
          </div>
        </div>
        {!brand && <Seg value={l.dir ?? 'auto'} onChange={(dir) => patch({ dir })} options={[['auto', 'Auto', 'Detect direction'], ['rtl', 'ימין ← שמאל', 'Right to left'], ['ltr', 'Left → right', 'Left to right']]} />}
        {!brand && <Range label="Line spacing" value={l.lh ?? 1.3} min={0.8} max={2.4} step={0.05} onChange={(lh) => patch({ lh }, 'lh')} />}
        <Range label="Letter spacing" value={l.ls ?? 0} min={-0.05} max={0.4} step={0.01} onChange={(ls) => patch({ ls }, 'ls')} unit="em" />
      </>)}
      {l.type === 'image' && <img src={resolveArt(l.src)} alt="" className="mx-auto max-h-28 rounded-xl bg-[var(--surface-2)] p-2" />}
      {movable && (<>
        <Range label="Width" value={l.w} min={4} max={100} step={0.5} onChange={(w) => patch({ w }, 'w')} unit="%" />
        <Range label="Rotation" value={l.rot ?? 0} min={-180} max={180} onChange={(rot) => patch({ rot }, 'rot')} unit="°" />
      </>)}
      <Range label="Opacity" value={Math.round((l.opacity ?? 1) * 100)} min={brand ? 50 : 10} max={100} onChange={(o) => patch({ opacity: o / 100 }, 'op')} unit="%" />
      {movable && (
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => patch({ x: 50 })}>Centre across</button>
          <button className="btn btn-ghost btn-sm" onClick={onDuplicate}>Duplicate</button>
          <button className="btn btn-ghost btn-sm" onClick={() => onOrder(1)}>Bring forward</button>
          <button className="btn btn-ghost btn-sm" onClick={() => onOrder(-1)}>Send back</button>
        </div>
      )}
      {admin && !brand && (
        <div className="grid gap-3 rounded-2xl border hairline p-3">
          <label className="grid gap-1 text-[13px]"><span className="muted">Name in the editor (e.g. “Bride’s name”)</span><input className="input" value={l.label ?? ''} onChange={(e) => patch({ label: e.target.value }, 'label')} /></label>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={!!l.locked} onChange={(e) => patch({ locked: e.target.checked })} /> Lock position (visitors can edit the words but not move or delete it)</label>
          <div className="grid grid-cols-2 gap-2 text-[13px]">
            <label className="grid gap-1"><span className="muted">Across %</span><input type="number" step="0.1" className="input" value={l.x} onChange={(e) => patch({ x: +e.target.value }, 'x')} /></label>
            <label className="grid gap-1"><span className="muted">Down %</span><input type="number" step="0.1" className="input" value={l.y} onChange={(e) => patch({ y: +e.target.value }, 'y')} /></label>
          </div>
        </div>
      )}
      {onDelete && <button className="btn btn-ghost btn-sm !text-red-600" onClick={onDelete}>Delete this {l.type === 'text' ? 'text' : 'item'}</button>}
    </div>
  )
}

function AddArt({ palette, onAdd, onPhoto }: { palette: string; onAdd: (src: string) => void; onPhoto: (f: File) => void }) {
  return (
    <div className="grid gap-2 pt-2">
      <span className="text-[12px] font-medium muted">Add an ornament or picture</span>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(ORNAMENT_NAMES).map(([k, label]) => (
          <button key={k} type="button" onClick={() => onAdd(ornamentSrc(k, palette))} className="grid h-16 place-items-center rounded-xl border hairline bg-[var(--bg)] p-2 hover:bg-[var(--surface-2)]" title={label} aria-label={`Add ${label}`}>
            <img src={resolveArt(ornamentSrc(k, palette))} alt="" className="max-h-10 max-w-full" />
          </button>
        ))}
        <label className="grid h-16 cursor-pointer place-items-center rounded-xl border border-dashed hairline text-center text-[12px] muted hover:bg-[var(--surface-2)]">
          + Your photo
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPhoto(f); e.target.value = '' }} />
        </label>
      </div>
    </div>
  )
}

function BackgroundPanel({ t, original, set, upload }: { t: Template; original: string; set: (bg: string) => void; upload?: (f: File) => Promise<string> }) {
  const art = t.background.startsWith('art:') ? t.background.split(':') : null
  const [busy, setBusy] = useState(false)
  const pal = art?.[2] ?? 'ivory', style = art?.[1] ?? 'classic'
  const own = async (f: File) => { setBusy(true); try { set(upload ? await upload(f) : await shrink(f, 3000)) } catch (e) { alert((e as Error).message) } finally { setBusy(false) } }
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <span className="text-[13px] muted">Style</span>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(ART_NAMES).map(([k, label]) => (
            <button key={k} type="button" onClick={() => set(`art:${k}:${pal}`)} className={cn('overflow-hidden rounded-xl border-2 text-[11.5px]', style === k && art ? 'border-[var(--fg)]' : 'border-transparent')}>
              <img src={resolveArt(`art:${k}:${pal}`)} alt="" className="aspect-[5/7] w-full object-cover" /><span className="block py-1 muted">{label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <span className="text-[13px] muted">Colours</span>
        <div className="flex flex-wrap gap-2">
          {Object.entries(PALETTES).map(([k, p]) => (
            <button key={k} type="button" title={k} aria-label={`Colours: ${k}`} onClick={() => set(`art:${style}:${k}`)} className={cn('h-9 w-9 overflow-hidden rounded-full border-2', pal === k && art ? 'border-[var(--fg)]' : 'border-[var(--line)]')} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.accent} 50%)` }} />
          ))}
        </div>
        <p className="text-[12px] muted">Changing to a dark background? Pick a light colour for the text under Selected.</p>
      </div>
      <label className="btn btn-ghost btn-sm cursor-pointer">{busy ? 'Uploading…' : 'Use my own background picture'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) own(f); e.target.value = '' }} /></label>
      {t.background !== original && <button className="text-[13px] underline muted" onClick={() => set(original)}>Back to the original background</button>}
    </div>
  )
}

function TemplatePanel({ t, admin, set }: { t: Template; admin: AdminTools; set: (p: Partial<Template>) => void }) {
  const [busy, setBusy] = useState(false)
  const up = async (f: File, key: 'background' | 'preview') => {
    setBusy(true)
    try {
      const url = await admin.upload(f)
      if (key === 'background') {
        const img = new Image(); img.src = url; await img.decode().catch(() => {})
        set(img.naturalWidth ? { background: url, width: img.naturalWidth, height: img.naturalHeight } : { background: url })
      } else set({ preview: url })
    } catch (e) { alert((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4 text-[13px]">
      <label className="grid gap-1"><span className="muted">Title</span><input className="input" dir="auto" value={t.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="grid gap-1"><span className="muted">Web address</span><div className="flex items-center gap-1"><span className="muted">/simcha/</span><input className="input" value={t.slug} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') })} /></div></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1"><span className="muted">Category</span>
          <select className="input" value={t.category} onChange={(e) => set({ category: e.target.value })}>{admin.categories.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.name_he}</option>)}</select>
        </label>
        <label className="grid gap-1"><span className="muted">Language</span>
          <select className="input" value={t.lang} onChange={(e) => set({ lang: e.target.value as Lang })}>{Object.entries(LANG_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={t.published} onChange={(e) => set({ published: e.target.checked })} /> Published (shows in the gallery)</label>
      <label className="grid gap-1"><span className="muted">Order in the gallery (lower comes first)</span><input type="number" className="input" value={t.sort} onChange={(e) => set({ sort: +e.target.value })} /></label>
      <label className="grid gap-1"><span className="muted">Size</span>
        <select className="input" value={`${t.width}x${t.height}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); set({ width: w, height: h }) }}>
          {!SIZES.some(([, w, h]) => w === t.width && h === t.height) && <option value={`${t.width}x${t.height}`}>{t.width} × {t.height} (background size)</option>}
          {SIZES.map(([l, w, h]) => <option key={l} value={`${w}x${h}`}>{l} · {w} × {h}</option>)}
        </select>
      </label>
      <div className="grid gap-2 rounded-2xl border hairline p-3">
        <b className="font-[600]">Background artwork</b>
        <p className="muted">Upload the template’s artwork without the wording (PNG or JPG, ideally 1500 × 2100 or larger). The size follows the picture.</p>
        <label className="btn btn-ghost btn-sm cursor-pointer">{busy ? 'Uploading…' : 'Upload background'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) up(f, 'background'); e.target.value = '' }} /></label>
        <p className="muted">Or pick a built-in style under Background.</p>
      </div>
      <div className="grid gap-2 rounded-2xl border hairline p-3">
        <b className="font-[600]">Gallery picture (optional)</b>
        <p className="muted">A finished picture of the design to show in the gallery. Leave empty to show the design itself.</p>
        {t.preview && <img src={t.preview} alt="" className="max-h-40 rounded-xl object-contain" />}
        <div className="flex gap-2">
          <label className="btn btn-ghost btn-sm flex-1 cursor-pointer">Upload<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) up(f, 'preview'); e.target.value = '' }} /></label>
          {t.preview && <button className="btn btn-ghost btn-sm" onClick={() => set({ preview: null })}>Remove</button>}
        </div>
      </div>
      <p className="muted">Default wording: edit the texts under Wording. Add text, then drag it into place on the design.</p>
    </div>
  )
}
