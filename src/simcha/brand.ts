import { PALETTES } from './art'
import { isText, type Layer, type Template, type TextLayer } from './types'

/** Every Simcha Studio design carries this credit along its right edge. */
export const BRAND_TEXT = 'shloimyeisenbach.com'
export const BRAND_ID = 'site-credit'

const isBrand = (l: Layer): l is TextLayer => l.type === 'text' && (!!l.brand || l.id === BRAND_ID)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** A starting colour that shows on the design's edge: built-in backgrounds know their edge colour. */
function edgeColor(t: Template): string | undefined {
  if (!t.background.startsWith('art:')) return undefined
  const p = PALETTES[t.background.split(':')[2]]
  if (!p) return undefined
  const hex = p.bg.replace('#', ''), [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const dark = 0.299 * r + 0.587 * g + 0.114 * b < 128
  return dark ? (p.gold ? '#d9bd73' : '#f5ecd7') : p.ink
}

/** The size limits for the credit on a design of this size (in design pixels). */
export function brandSizeRange(t: Pick<Template, 'width' | 'height'>) {
  const m = Math.min(t.width, t.height)
  return { min: Math.round(m * 0.018), max: Math.round(m * 0.04), base: Math.round(m * 0.025) }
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
    color: prev?.color ?? edgeColor(t) ?? firstText?.color ?? '#3b2f22',
    opacity: clamp(prev?.opacity ?? 1, 0.85, 1),
    ls: clamp(prev?.ls ?? 0.1, 0, 0.4),
    bold: prev?.bold ?? true, italic: !!prev?.italic, upper: !!prev?.upper, shadow: !!prev?.shadow,
  }
}

/** Makes sure the design has exactly one credit, in its fixed place, drawn on top. Returns the same object when nothing changes. */
export function withBrand(t: Template): Template {
  const found = t.layers.filter(isBrand)
  const want = brandLayer(t, found[found.length - 1])
  const last = t.layers[t.layers.length - 1]
  if (found.length === 1 && last === found[0] && JSON.stringify(last) === JSON.stringify(want)) return t
  return { ...t, layers: [...t.layers.filter((l) => !isBrand(l)), want] }
}

/** A soft backing behind the credit so it reads on any background: light behind dark words, dark behind light words. */
export function brandBacking(color: string) {
  const hex = color.replace('#', '').padEnd(6, '0'), [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
  const light = 0.299 * r + 0.587 * g + 0.114 * b > 150
  return light ? 'rgb(20 20 22 / 0.62)' : 'rgb(255 255 255 / 0.82)'
}

/** Visitors keep the design's own wording and ornaments where the designer put them; things they add stay movable. */
export function lockOwn(t: Template): Template {
  return { ...t, layers: t.layers.map((l) => (l.locked ? l : { ...l, locked: true })) }
}

export const isBrandLayer = (l: Layer): boolean => isBrand(l)
