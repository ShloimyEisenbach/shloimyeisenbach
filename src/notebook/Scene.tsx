import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { NotebookData, NotebookPage } from './data'
import { PageContent } from './Pages'
import './notebook.css'

/**
 * The notebook scene: one sticky stage driven only by native scroll position.
 * Every frame is a pure function of how far you've scrolled, so stopping halfway or scrolling back
 * replays exactly the same motion. Content comes in as data; this file only does the paper physics.
 */

const STRIPS = 14            // the turning sheet is built from this many thin strips, each bent a little more
const ASPECT = 1.36          // page height / width
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (t: number) => t * t * (3 - 2 * t)
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)

// Weights for how much of the bend each strip takes: the outer edge curls most
const W_RAW = Array.from({ length: STRIPS }, (_, k) => Math.pow(k + 1, 1.8))
const W_SUM = W_RAW.reduce((a, b) => a + b, 0)
const BEND = W_RAW.map((w) => w / W_SUM)

type Seg = { kind: 'hold' | 'cover' | 'read' | 'turn' | 'out'; len: number; i?: number }
function timeline(pages: NotebookPage[]): { segs: Seg[]; total: number } {
  const segs: Seg[] = [{ kind: 'hold', len: 0.3 }, { kind: 'cover', len: 0.9 }]
  pages.forEach((p, i) => {
    segs.push({ kind: 'read', i, len: p.style === 'checklist' ? 1.35 : 0.95 })
    if (i < pages.length - 1) segs.push({ kind: 'turn', i, len: 1 })
  })
  segs.push({ kind: 'out', len: 0.35 })
  return { segs, total: segs.reduce((a, s) => a + s.len, 0) }
}

/** How far each part of the motion has got, for a scroll position u (in screen heights). */
function state(segs: Seg[], u: number, n: number) {
  let cover = 0
  const turns = new Array(Math.max(0, n - 1)).fill(0) as number[]
  const reads = new Array(n).fill(0) as number[]
  let at = 0
  for (const s of segs) {
    const t = clamp((u - at) / s.len)
    if (s.kind === 'cover') cover = t
    else if (s.kind === 'turn') turns[s.i!] = t
    else if (s.kind === 'read') reads[s.i!] = t
    at += s.len
  }
  return { cover, turns, reads }
}

/** The checklist turns from pencil into a phone list during the first part of its reading pause. */
const morphFor = (p: NotebookPage, r: number) => (p.style === 'checklist' ? smooth(clamp((r - 0.18) / 0.4)) : 1)

interface Layout { sw: number; sh: number; mobile: boolean; W: number; H: number; left: number; top: number; line: { left: number; top: number; width: number; align: 'left' | 'center' } }

function measure(sw: number, sh: number, navOffset: number): Layout {
  const mobile = sw < 768
  if (mobile) {
    const lineH = Math.min(110, sw * 0.24)
    const cta = 70
    const availH = sh - navOffset - lineH - cta
    const W = Math.max(220, Math.min(sw * 0.88, availH / ASPECT))
    const H = W * ASPECT
    return { sw, sh, mobile, W, H, left: (sw - W) / 2 + W * 0.02, top: navOffset + lineH + Math.max(0, (availH - H) / 2), line: { left: sw * 0.07, top: navOffset + 6, width: sw * 0.86, align: 'center' } }
  }
  const lineW = Math.min(380, sw * 0.27)
  const regionL = sw * 0.06 + lineW + 40
  const regionW = sw * 0.96 - regionL
  const availH = sh - navOffset - 96
  const H = Math.max(300, Math.min(availH, (regionW / 2.08) * ASPECT, 860))
  const W = H / ASPECT
  const cx = regionL + regionW / 2
  return { sw, sh, mobile, W, H, left: cx - W / 2, top: navOffset + (availH - H) / 2 + 8, line: { left: sw * 0.06, top: 0, width: lineW, align: 'left' } }
}

export function NotebookScene({ data, scroller, navOffset = 84, onViewProjects, focus }: { data: NotebookData; scroller?: RefObject<HTMLElement | null>; navOffset?: number; onViewProjects: () => void; /** Scroll to the middle of this page's reading pause (used by the admin preview) */ focus?: { index: number; key: number } }) {
  const { pages, settings } = data
  const n = pages.length
  const { segs, total } = useMemo(() => timeline(pages), [pages])
  const [L, setL] = useState<Layout | null>(null)
  const [active, setActive] = useState(-1)       // the sheet being turned right now, if any
  const activeRef = useRef(-1)
  // The sheet that will turn next. Its strip copies are drawn while you're still reading, so the turn starts without a hitch
  const [stripPage, setStripPage] = useState(0)
  const stripRef = useRef(0)

  const section = useRef<HTMLElement>(null)
  const book = useRef<HTMLDivElement>(null)
  const coverLayer = useRef<HTMLDivElement>(null)
  const cover = useRef<HTMLDivElement>(null)
  const layers = useRef<(HTMLDivElement | null)[]>([])
  const sheets = useRef<(HTMLDivElement | null)[]>([])
  const fronts = useRef<(HTMLDivElement | null)[]>([])
  const strips = useRef<(HTMLDivElement | null)[]>([])
  const shades = useRef<{ f: HTMLDivElement | null; b: HTMLDivElement | null; h: HTMLDivElement | null }[]>([])
  const cast = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const cta = useRef<HTMLButtonElement>(null)
  const sheetState = useRef<string[]>([])

  // Size everything from the scroll area (the window, or the phone frame in the admin preview)
  useLayoutEffect(() => {
    const el = scroller?.current
    const read = () => {
      const sw = el ? el.clientWidth : window.innerWidth
      const sh = el ? el.clientHeight : window.innerHeight
      setL((prev) => (prev && prev.sw === sw && Math.abs(prev.sh - sh) < 2 ? prev : measure(sw, sh, navOffset)))
    }
    read()
    if (el) { const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect() }
    addEventListener('resize', read)
    return () => removeEventListener('resize', read)
  }, [scroller, navOffset])

  const frame = useCallback(() => {
    const sec = section.current, lay = L
    if (!sec || !lay) return
    const el = scroller?.current
    const top0 = el ? el.getBoundingClientRect().top : 0
    const u = clamp((top0 - sec.getBoundingClientRect().top) / lay.sh, 0, total)
    const s = state(segs, u, n)
    const W = lay.W

    // Cover: a stiff board that swings around the spine
    const ca = -180 * smooth(s.cover)
    if (cover.current) cover.current.style.transform = `rotateY(${ca.toFixed(2)}deg)`
    if (coverLayer.current) coverLayer.current.style.zIndex = ca > -90 ? '300' : '5'
    if (book.current) book.current.style.transform = lay.mobile ? '' : `translateX(${(W / 2 * smooth(s.cover)).toFixed(1)}px)`
    if (line.current && lay.mobile) line.current.style.opacity = String(1 - 0.35 * smooth(s.cover))
    // The shortcut fades away as the notebook hands over to the project list
    if (cta.current) { const o = clamp((total - 0.2 - u) / 0.15); cta.current.style.opacity = String(o); cta.current.style.visibility = o < 0.02 ? 'hidden' : 'visible' }

    // Each sheet: flat on the right, turning (drawn by the strips), or turned onto the left
    let turning = -1
    for (let i = 0; i < n; i++) {
      const t = i < n - 1 ? s.turns[i] : 0
      const st = t <= 0.0005 ? 'right' : t >= 0.9995 ? 'left' : 'turning'
      if (st === 'turning') turning = i
      if (sheetState.current[i] !== st) {
        sheetState.current[i] = st
        const layer = layers.current[i], sheet = sheets.current[i]
        if (layer && sheet) {
          layer.style.zIndex = st === 'left' ? String(20 + i) : String(200 - i)
          sheet.style.visibility = st === 'turning' ? 'hidden' : 'visible'
          sheet.style.transform = st === 'left' ? 'rotateY(-180deg)' : 'rotateY(0deg)'
        }
      }
      // Reading progress drives the page's own change (pencil checklist → phone)
      const f = fronts.current[i]
      if (f) {
        const m = s.reads[i] > 0 || (i < n - 1 && s.turns[i] > 0) ? morphFor(pages[i], Math.max(s.reads[i], s.turns[i] > 0 ? 1 : 0)) : morphFor(pages[i], 0)
        f.style.setProperty('--m', m.toFixed(3))
        f.dataset.live = m > 0.55 && st === 'right' ? '1' : '0'
      }
    }
    if (turning !== activeRef.current) { activeRef.current = turning; setActive(turning) }
    const next = turning >= 0 ? turning : Math.min(n - 2, s.turns.filter((t) => t >= 0.9995).length)
    if (next >= 0 && next !== stripRef.current) { stripRef.current = next; setStripPage(next) }

    // The turning sheet: lift the outer corner first, curl it around the spine, lay it down flat
    const c = cast.current
    if (turning >= 0) {
      const t = s.turns[turning]
      const base = -180 * easeInOut(t)
      const bend = Math.min(78 * Math.sin(Math.PI * t), 0.85 * (180 + base))
      let phi = base, xe = 0
      const sw = W / STRIPS
      for (let k = 0; k < STRIPS; k++) {
        const rel = (k === 0 ? base : 0) - bend * BEND[k]
        phi += k === 0 ? -bend * BEND[k] : rel
        const el2 = strips.current[k]
        if (el2) {
          el2.style.transform = `rotateY(${rel.toFixed(2)}deg)`
          // Shading goes straight onto each strip's shade layers (not inherited values), so nothing else restyles
          const cos = Math.cos((phi * Math.PI) / 180), sh = shades.current[k]
          if (sh?.f) sh.f.style.opacity = ((1 - cos) * 0.28).toFixed(3)
          if (sh?.b) sh.b.style.opacity = ((1 + cos) * 0.22).toFixed(3)
          if (sh?.h) sh.h.style.opacity = clamp(bend / 78 * BEND[k] * STRIPS * 0.35, 0, 0.5).toFixed(3)
        }
        xe += sw * Math.cos((phi * Math.PI) / 180)
      }
      // Its shadow moves across the page underneath
      if (c) {
        const a = 0.5 * Math.sin(Math.PI * t)
        c.style.opacity = '1'
        c.style.left = `${Math.max(0, xe).toFixed(1)}px`
        c.style.width = `${(W * 0.42).toFixed(1)}px`
        c.style.background = `linear-gradient(to right, rgb(0 0 0 / ${xe > 0 ? a : a * 0.5}), transparent)`
      }
    } else if (c) c.style.opacity = '0'
  }, [L, scroller, segs, total, n, pages])

  useEffect(() => {
    sheetState.current = []
    let raf = 0
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; frame() }) }
    const target: HTMLElement | Window = scroller?.current ?? window
    target.addEventListener('scroll', on, { passive: true })
    frame()
    return () => { target.removeEventListener('scroll', on); cancelAnimationFrame(raf) }
  }, [frame, scroller])
  // Jump to a page's reading pause (admin preview)
  useEffect(() => {
    if (!focus || !L || !section.current) return
    let at = 0
    for (const sg of segs) { if (sg.kind === 'read' && sg.i === focus.index) { at += sg.len * 0.75; break } at += sg.len }
    const el = scroller?.current
    const secTop = el ? section.current.offsetTop : section.current.getBoundingClientRect().top + window.scrollY
    const y = secTop + at * L.sh
    if (el) el.scrollTo({ top: y }); else window.scrollTo({ top: y })
  }, [focus?.key, L]) // eslint-disable-line react-hooks/exhaustive-deps

  // After the strips re-render for a new sheet, place them straight away
  useLayoutEffect(() => { frame() }, [active]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!L) return <section ref={section} className="nb" style={{ height: '200vh' }} />
  const { W, H } = L
  const sw = W / STRIPS
  const turningPage = n > 1 ? pages[stripPage] ?? null : null

  // Nested strips: each one hangs off the right edge of the one before, so small turns add up to a curve
  const renderStrips = (k: number): React.ReactNode => k >= STRIPS ? null : (
    <div className="nb-strip" ref={(el) => { strips.current[k] = el }} style={{ width: sw + (k < STRIPS - 1 ? 0.6 : 0) }}>
      <div className="nb-face">
        <div className="nb-clip" style={{ left: -k * sw, width: W }}>
          <div className="nb-paper" style={{ '--m': 1 } as React.CSSProperties}>{turningPage && <PageContent page={turningPage} index={stripPage} live={false} inert />}</div>
        </div>
        <div className="nb-shade" ref={(el) => { (shades.current[k] ??= { f: null, b: null, h: null }).f = el }} /><div className="nb-shine" ref={(el) => { (shades.current[k] ??= { f: null, b: null, h: null }).h = el }} />
      </div>
      <div className="nb-face back">
        <div className="nb-clip" style={{ left: -(STRIPS - 1 - k) * sw, width: W }}><div className="nb-paper is-back" /></div>
        <div className="nb-shade" ref={(el) => { (shades.current[k] ??= { f: null, b: null, h: null }).b = el }} />
      </div>
      {renderStrips(k + 1)}
    </div>
  )

  return (
    <section ref={section} aria-label="Idea notebook" className="nb relative" style={{ height: L.sh * (1 + total) }}>
      <div className="sticky top-0 overflow-hidden" style={{ height: L.sh }}>
        <p ref={line} className="nb-line absolute" style={{ left: L.line.left, width: L.line.width, textAlign: L.line.align, fontSize: L.mobile ? Math.max(20, Math.min(30, L.sw * 0.06)) : Math.max(28, Math.min(44, L.sw * 0.026)), ...(L.mobile ? { top: L.line.top } : { top: '50%', translate: '0 -50%' }) }}>
          {settings.opening_line}
        </p>

        <div ref={book} className="nb-book" style={{ left: L.left, top: L.top, width: W, height: H, '--pw': `${W}px` } as React.CSSProperties}>
          <div className="nb-glow" aria-hidden />
          <div className="nb-block" aria-hidden />

          {pages.map((p, i) => (
            <div key={p.id} ref={(el) => { layers.current[i] = el }} className="nb-layer" style={{ zIndex: 200 - i }}>
              <div ref={(el) => { sheets.current[i] = el }} className="nb-sheet">
                <div ref={(el) => { fronts.current[i] = el }} className="nb-face nb" data-live="0" style={{ '--m': 0 } as React.CSSProperties}>
                  <div className="nb-paper"><PageContent page={p} index={i} /></div>
                </div>
                <div className="nb-face back" aria-hidden><div className="nb-paper is-back" /></div>
              </div>
            </div>
          ))}

          <div ref={cast} className="nb-castshadow" aria-hidden style={{ opacity: 0 }} />

          <div className="nb-layer" aria-hidden style={{ zIndex: 250, visibility: active >= 0 ? 'visible' : 'hidden' }} {...{ inert: '' }}>
            <div className="nb-sheet">{renderStrips(0)}</div>
          </div>

          <div ref={coverLayer} className="nb-layer" style={{ zIndex: 300 }}>
            <div ref={cover} className="nb-sheet">
              <div className="nb-face"><div className="nb-cover"><p className="nb-emboss">{settings.cover_title}<i aria-hidden /></p></div></div>
              <div className="nb-face back" aria-hidden><div className="nb-endpaper"><p>This notebook belongs to<br />{settings.cover_title}</p></div></div>
            </div>
          </div>

          <div className="nb-spine" aria-hidden />
        </div>

        <button ref={cta} type="button" className="nb-cta btn btn-ghost btn-sm" style={{ bottom: L.mobile ? 14 : 22 }} onClick={onViewProjects}>View projects ↓</button>
      </div>
    </section>
  )
}
