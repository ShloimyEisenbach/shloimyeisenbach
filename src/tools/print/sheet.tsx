import '@/simcha/fontFiles'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { PDFDocument } from 'pdf-lib'
import { cn } from '@/lib/utils'
import { downloadBlob } from '@/lib/download'
import { artUrl, themesFor, type Area, type Piece, type ThemeId } from './art'

/** Printed pages are laid out at 96 pixels to the inch, the same as the browser's own inch. */
export const INCH = 96
export type Paper = 'letter' | 'a4'
export const PAPER: Record<Paper, { label: string; w: number; h: number }> = { letter: { label: 'Letter (US)', w: 8.5, h: 11 }, a4: { label: 'A4', w: 8.2677, h: 11.6929 } }
export const px = (inches: number) => Math.round(inches * INCH)

/** People in the US and Canada print on Letter, nearly everyone else on A4. */
export const homePaper = (): Paper => { try { return /-(US|CA|MX|PH)$/i.test(navigator.language) || /^America\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'letter' : 'a4' } catch { return 'letter' } }

/** Shows a page at full print size, scaled down to fit the space. The page itself stays unscaled, so it can be exported as it is. */
export function PageView({ w, h, children, pageRef, className, label }: { w: number; h: number; children: ReactNode; pageRef?: Ref<HTMLDivElement>; className?: string; label?: string }) {
  const box = useRef<HTMLDivElement>(null), [k, setK] = useState(0)
  useLayoutEffect(() => {
    const el = box.current!, fit = () => setK(el.clientWidth / w)
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect()
  }, [w])
  return (
    <figure className={cn('m-0', className)}>
      <div ref={box} className="relative w-full overflow-hidden rounded-[6px] bg-white shadow-[0_30px_70px_-34px_rgb(0_0_0/0.6)] ring-1 ring-black/10" style={{ height: Math.floor(h * k), contain: 'paint' }}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: w, height: h, transform: `scale(${k})` }}>
          <div ref={pageRef} dir="ltr" className="relative overflow-hidden bg-white" style={{ width: w, height: h, WebkitFontSmoothing: 'antialiased', textRendering: 'geometricPrecision' }}>{children}</div>
        </div>
      </div>
      {label && <figcaption className="mt-3 text-center text-[14px] muted">{label}</figcaption>}
    </figure>
  )
}

/** The design's picture, filling its box. */
export const Art = ({ id, piece, w, h, style }: { id: ThemeId; piece: Piece; w: number; h: number; style?: CSSProperties }) => <img data-art="" src={artUrl(id, piece)} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: w, height: h, maxWidth: 'none', objectFit: 'cover', ...style }} />

/** Centers words in the design's open area, and makes them smaller together when there are too many to fit. */
export function Words({ at, w, h, children, style }: { at: Area; w: number; h: number; children: ReactNode; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null), bw = at[2] * w, bh = at[3] * h
  useLayoutEffect(() => {
    const fit = () => { const el = ref.current; if (el) el.style.transform = `scale(${Math.min(1, bh / el.offsetHeight, bw / el.scrollWidth)})` }
    fit(); let live = true; document.fonts?.ready.then(() => live && fit()); const t = setTimeout(fit, 700)
    return () => { live = false; clearTimeout(t) }
  })
  return <div data-ink="" style={{ position: 'absolute', left: at[0] * w, top: at[1] * h, width: bw, height: bh, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div ref={ref} style={{ flex: 'none', width: bw, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', ...style }}>{children}</div></div>
}

/** Phones and iPads stop at about 16.7 million pixels in one picture. */
const ratioFor = (w: number, h: number, dpi: number) => Math.min(dpi / INCH, Math.sqrt(16_000_000 / (w * h)))

/** The page rules the browser needs when it draws a page on its own, away from the site's stylesheet. Everything else in a page is written inline. */
const BASE = '*{box-sizing:border-box;margin:0;padding:0;border:0 solid}p{text-wrap:pretty}img{display:block}'
/**
 * Draws a page at print quality. (html-to-image's own toCanvas rounds every type size down, which moves line breaks and
 * can print one line over another, so only its font embedding is used here.)
 */
const files = new Map<string, Promise<string>>()
const inlined = (url: string) => {
  let p = files.get(url)
  if (!p) {
    p = fetch(url).then((r) => { if (!r.ok) throw new Error('the design’s picture couldn’t be loaded'); return r.blob() }).then((b) => new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = no; f.readAsDataURL(b) }))
    p.catch(() => files.delete(url)); files.set(url, p)
  }
  return p
}
async function render(node: HTMLElement, dpi: number, layer?: 'art' | 'ink') {
  const { getFontEmbedCSS } = await import('html-to-image')
  await document.fonts?.ready
  const w = node.offsetWidth, h = node.offsetHeight, k = ratioFor(w, h, dpi), cs = getComputedStyle(node), copy = node.cloneNode(true) as HTMLElement
  copy.removeAttribute('class')
  // A page drawn on its own can't open other files, so pictures travel inside it
  await Promise.all([...copy.querySelectorAll('img')].map(async (i) => { const s = i.getAttribute('src') ?? ''; if (s && !s.startsWith('data:')) i.setAttribute('src', await inlined(s)) }))
  if (layer) copy.querySelectorAll(layer === 'art' ? '[data-ink]' : '[data-art]').forEach((x) => x.remove())
  Object.assign(copy.style, { position: 'relative', width: `${w}px`, height: `${h}px`, overflow: 'hidden', background: layer === 'ink' ? 'transparent' : '#fff', fontFamily: cs.fontFamily, fontSize: cs.fontSize, lineHeight: cs.lineHeight, color: cs.color, letterSpacing: cs.letterSpacing, fontFeatureSettings: cs.fontFeatureSettings })
  const fonts = await getFontEmbedCSS(node).catch(() => '')
  const style = document.createElement('style'); style.textContent = BASE + fonts; copy.prepend(style)
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}"><foreignObject width="${w}" height="${h}">${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`)}`
  const load = async () => { const i = new Image(); i.src = url; await i.decode(); return i }
  await load(); await new Promise((r) => setTimeout(r, 120)) // Safari can miss typefaces the first time
  const img = await load(), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k)
  const g = c.getContext('2d')!; if (layer !== 'ink') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height) } g.drawImage(img, 0, 0, c.width, c.height)
  return c
}
const blobOf = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('the picture couldn’t be made'))), type, q))

export async function savePdf(nodes: (HTMLElement | null)[], name: string, opts: { dpi?: number; subject?: string } = {}) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(name); pdf.setCreator('shloimyeisenbach.com'); if (opts.subject) pdf.setSubject(opts.subject)
  for (const n of nodes) {
    if (!n) continue
    const w = n.offsetWidth * .75, h = n.offsetHeight * .75, c = await render(n, opts.dpi ?? 360)
    const img = await pdf.embedJpg(new Uint8Array(await (await blobOf(c, 'image/jpeg', .94)).arrayBuffer()))
    c.width = c.height = 0 // frees the memory before the next page
    pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h })
  }
  downloadBlob(new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' }), `${fileName(name)}.pdf`)
}
/**
 * Many pages that share the same artwork: the art goes into the file once and only the words are added for each page,
 * so hundreds of cards still make a small file. `show(i)` puts page i in `node`. Mark parts with data-art and data-ink.
 */
export async function saveManyPdf(node: () => HTMLElement | null, count: number, show: (i: number) => Promise<void>, name: string, onStep?: (i: number) => void) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(name); pdf.setCreator('shloimyeisenbach.com')
  let art: Awaited<ReturnType<typeof pdf.embedJpg>> | null = null
  for (let i = 0; i < count; i++) {
    onStep?.(i); await show(i)
    const n = node(); if (!n) throw new Error('the page closed')
    const w = n.offsetWidth * .75, h = n.offsetHeight * .75
    if (!art) { const c = await render(n, 360, 'art'); art = await pdf.embedJpg(new Uint8Array(await (await blobOf(c, 'image/jpeg', .94)).arrayBuffer())); c.width = c.height = 0 }
    const c = await render(n, 300, 'ink'), ink = await pdf.embedPng(new Uint8Array(await (await blobOf(c, 'image/png')).arrayBuffer())); c.width = c.height = 0
    const page = pdf.addPage([w, h]); page.drawImage(art, { x: 0, y: 0, width: w, height: h }); page.drawImage(ink, { x: 0, y: 0, width: w, height: h })
  }
  downloadBlob(new Blob([(await pdf.save()) as BlobPart], { type: 'application/pdf' }), `${fileName(name)}.pdf`)
}
export async function savePicture(node: HTMLElement | null, name: string) {
  if (node) downloadBlob(await blobOf(await render(node, 200), 'image/png'), `${fileName(name)}.png`)
}
const fileName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'download'

export function ThemePicker({ value, piece, onChange }: { value: ThemeId; piece: Piece; onChange: (id: ThemeId) => void }) {
  const wide = piece === 'card'
  return (
    <div role="radiogroup" aria-label="Design" className={cn('grid gap-x-2.5 gap-y-3', wide ? 'grid-cols-3' : 'grid-cols-4')}>
      {themesFor(piece).map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} onClick={() => onChange(t.id)} className="group grid content-start gap-1.5 text-center text-[12.5px] leading-tight">
          <span className={cn('block overflow-hidden rounded-[12px] ring-offset-2 ring-offset-[var(--bg)] transition-shadow', wide ? 'aspect-[7/4]' : piece === 'bencher' ? 'aspect-[1/2]' : 'aspect-[5/7]', value === t.id ? 'ring-2 ring-[var(--fg)]' : 'ring-1 ring-[var(--line)] group-hover:ring-[var(--muted)]')}><img src={artUrl(t.id, piece, true)} alt="" loading="lazy" className="h-full w-full object-cover" /></span>
          <span className={value === t.id ? 'font-[600]' : 'muted'}>{t.name}</span>
        </button>
      ))}
    </div>
  )
}

/** Sizes everything inside (which must use em) so it fills a fixed box without spilling out. */
export function FitBox({ w, h, max, min, k, children, style }: { w: number; h: number; max: number; min: number; k: string; children: ReactNode; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let live = true
    const run = () => {
      const el = ref.current
      if (!el || !live) return
      const fits = (s: number) => { el.style.fontSize = `${s}px`; return el.scrollWidth <= w + 1 && el.scrollHeight <= h + 1 }
      let lo = min, hi = max
      if (fits(max)) lo = max
      else for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m }
      el.style.fontSize = `${Math.floor(lo * 20) / 20}px`
    }
    run(); document.fonts?.ready.then(run); const t = setTimeout(run, 700)
    return () => { live = false; clearTimeout(t) }
  }, [w, h, max, min, k])
  return <div ref={ref} style={{ width: w, height: h, overflow: 'hidden', ...style }}>{children}</div>
}

/** One line under the preview about getting the print right. */
export const PrintTip = ({ children }: { children: ReactNode }) => <p className="mx-auto mt-6 max-w-[62ch] text-center text-[15px] leading-relaxed muted">{children}</p>
