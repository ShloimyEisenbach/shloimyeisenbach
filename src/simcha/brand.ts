import { useEffect, useState } from 'react'
import { PALETTES } from './art'
import { isText, type Layer, type Template, type TextLayer } from './types'

/** Every Simcha Studio design carries this credit along its right edge. */
export const BRAND_TEXT = 'shloimyeisenbach.com'
export const BRAND_ID = 'site-credit'

const isBrand = (l: Layer): l is TextLayer => l.type === 'text' && (!!l.brand || l.id === BRAND_ID)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const LIGHT_INK = '#ffffff', DARK_INK = '#1f1f1f'

/** Whether the strip of background under the credit is dark, measured from the picture itself. */
const tones = new Map<string, boolean>()
const pending = new Map<string, Promise<boolean | undefined>>()
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b

export function edgeIsDark(bg: string): boolean | undefined {
  if (tones.has(bg)) return tones.get(bg)
  if (bg.startsWith('art:')) {
    const p = PALETTES[bg.split(':')[2]]
    if (!p) return undefined
    const hex = p.bg.replace('#', ''), [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
    return luma(r, g, b) < 140
  }
  return undefined
}

/** Measures the right-hand strip of a picture background once (in the browser) and remembers it. */
export function measureEdge(bg: string): Promise<boolean | undefined> {
  if (!bg || bg.startsWith('art:') || tones.has(bg) || typeof document === 'undefined') return Promise.resolve(edgeIsDark(bg))
  let job = pending.get(bg)
  if (!job) {
    job = new Promise<boolean | undefined>((done) => {
      const img = new Image()
      if (/^https?:/.test(bg)) img.crossOrigin = 'anonymous'
      img.onload = () => {
        try {
          const W = 200, H = 100, c = document.createElement('canvas'); c.width = W; c.height = H
          const x = c.getContext('2d', { willReadFrequently: true })!
          x.drawImage(img, 0, 0, W, H)
          // Exactly the strip the credit's letters sit on (about 96.5–99.5% across, the middle 60% down);
          // decided by most of the pixels, so a thin frame line or a flower doesn't tip it
          const d = x.getImageData(Math.floor(W * 0.965), Math.floor(H * 0.2), Math.ceil(W * 0.03), Math.floor(H * 0.6)).data
          let darkPx = 0, n = 0
          for (let i = 0; i < d.length; i += 4) { if (luma(d[i], d[i + 1], d[i + 2]) < 135) darkPx++; n++ }
          const dark = n ? darkPx / n > 0.5 : undefined
          if (dark !== undefined) tones.set(bg, dark)
          done(dark)
        } catch { done(undefined) }
      }
      img.onerror = () => done(undefined)
      img.src = bg
    })
    pending.set(bg, job)
  }
  return job
}

/** The size limits for the credit on a design of this size (in design pixels). */
export function brandSizeRange(t: Pick<Template, 'width' | 'height'>) {
  const m = Math.min(t.width, t.height)
  return { min: Math.round(m * 0.011), max: Math.round(m * 0.026), base: Math.round(m * 0.0155) }
}

/**
 * The credit as it must be: fixed words, fixed place (running down the right edge), fixed width and turn.
 * Only the look the visitor chose (font, colour, size within limits, opacity of at least 50%, style) is kept.
 */
export function brandLayer(t: Template, prev?: Partial<TextLayer>): TextLayer {
  const r = brandSizeRange(t)
  const size = clamp(Math.round(prev?.size ?? r.base), r.min, r.max)
  const firstText = t.layers.find((l) => isText(l) && !isBrand(l)) as TextLayer | undefined
  const lh = 1.2
  // Centre of the turned line: a small margin plus half the line's height in from the right edge
  const inset = Math.min(t.width, t.height) * 0.008 + (size * lh) / 2
  return {
    id: BRAND_ID, type: 'text', brand: true, locked: true, label: 'Site credit',
    text: BRAND_TEXT,
    x: +(100 - (inset / t.width) * 100).toFixed(2), y: 50,
    w: +((t.height * 0.62) / t.width * 100).toFixed(2), rot: 90,
    align: 'center', dir: 'ltr', lh,
    size,
    font: prev?.font ?? 'inter',
    autoColor: prev?.autoColor ?? true,
    color: autoInk(t, prev) ?? prev?.color ?? firstText?.color ?? DARK_INK,
    opacity: clamp(prev?.opacity ?? 0.9, 0.7, 1),
    ls: clamp(prev?.ls ?? 0.14, 0, 0.4),
    bold: !!prev?.bold, italic: !!prev?.italic, upper: !!prev?.upper, shadow: !!prev?.shadow,
  }
}

/** White on a dark edge, dark on a light edge, while the colour is automatic. */
function autoInk(t: Template, prev?: Partial<TextLayer>) {
  if (prev && prev.autoColor === false) return undefined
  const dark = edgeIsDark(t.background)
  return dark === undefined ? undefined : dark ? LIGHT_INK : DARK_INK
}

/** Makes sure the design has exactly one credit, in its fixed place, drawn on top. Returns the same object when nothing changes. */
export function withBrand(t: Template): Template {
  const found = t.layers.filter(isBrand)
  const want = brandLayer(t, found[found.length - 1])
  const last = t.layers[t.layers.length - 1]
  if (found.length === 1 && last === found[0] && JSON.stringify(last) === JSON.stringify(want)) return t
  return { ...t, layers: [...t.layers.filter((l) => !isBrand(l)), want] }
}

/** Visitors keep the design's own wording and ornaments where the designer put them; things they add stay movable. */
export function lockOwn(t: Template): Template {
  return { ...t, layers: t.layers.map((l) => (l.locked ? l : { ...l, locked: true })) }
}

export const isBrandLayer = (l: Layer): boolean => isBrand(l)

/** Re-renders once the background under the credit has been measured. */
export function useEdgeTone(bg: string) {
  const [, set] = useState(0)
  useEffect(() => { let on = true; measureEdge(bg).then(() => on && set((x) => x + 1)); return () => { on = false } }, [bg])
}
