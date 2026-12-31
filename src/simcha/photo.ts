import { ornamentSrc } from './art'
import data from './photo.json'
import type { ImageLayer, Lang, Template, TextLayer } from './types'

/**
 * Shloimy's photo designs: pictures in public/simcha/bg/photo-*.webp, each with wording in Hebrew, Yiddish and English.
 * The three languages of a design share the same `design`, so the gallery shows it once and the editor offers the others.
 */
interface PhotoField { l?: string; v?: string; o?: number; x: number; y: number; w: number; s?: number; f?: string; c?: string; h?: number; b?: number; i?: number }
interface PhotoTemplate { d: string; bg: string; cat: string; lang: string; name: string; fields: PhotoField[] }

const LANGS = ['he', 'yi', 'en']

export const PHOTO_TEMPLATES: Template[] = (data as PhotoTemplate[]).map((t, i) => ({
  id: `starter-photo-${t.d}-${t.lang}`,
  slug: `photo-${t.d}-${t.lang}`,
  design: `photo-${t.d}`,
  title: t.name,
  category: t.cat,
  lang: t.lang as Lang,
  width: 1500,
  height: 2100,
  background: `/simcha/bg/photo-${t.bg}.webp`,
  published: true,
  // First in the gallery; mourning always last
  sort: (t.cat === 'sympathy' ? 2000 : 10) + Math.floor(i / 3) + LANGS.indexOf(t.lang) / 10,
  source: 'starter',
  layers: t.fields.map((f, j): TextLayer | ImageLayer => {
    const at = { id: `h${i}-${j}`, x: f.x, y: f.y, w: f.w }
    if (f.o) return { ...at, type: 'image', label: 'Ornament', src: ornamentSrc('divider', 'ivory') }
    return { ...at, type: 'text', label: f.l, text: f.v!, size: f.s!, font: f.f!, color: f.c!, align: 'center', lh: f.h, ...(f.b ? { bold: true } : {}), ...(f.i ? { italic: true } : {}) }
  }),
}))
