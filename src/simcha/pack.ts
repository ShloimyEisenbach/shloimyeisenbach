import data from './pack.json'
import type { Lang, Template, TextLayer } from './types'

/**
 * The 40 designs from the Custom Hebrew Simcha Pack: painted backgrounds in public/simcha/bg with
 * editable wording on top. The pack was laid out at 1080 × 1350; it is drawn here at 2400 × 3000
 * (8 × 10 inches at 300 dpi), so sizes are scaled up.
 *
 * The pack used 19 fonts from font.zip. Only Keter YG and Farissol CLM are openly licensed; the
 * others (Lia, Masterfont, AlefAlefAlef, Hagilda, Amit Maman and others) need a web licence, so each
 * one is swapped for the closest free font (see SIMCHA-FONT-LICENCES.md):
 *   Ateret, Shamaim → Keter YG · Hamossad → Suez One · Romantica → Stam Ashkenaz
 *   Shalehet, Lovely, Elis, Shemesh Brush → Hc Noga · Reponzel, Brownies, Anita → Yam Suf
 *   Rozeta, Frank (Alef Alef Alef) → Frank Ruhl Libre · Julliet → Bellefair · Halel, Batkol → Hc Avshalom
 * Text sizes were fitted to the free fonts the same way the pack's renderer fits them.
 */
const W = 2400, H = 3000, K = W / 1080

interface PackField { k: string; l: string; v: string; x: number; y: number; s: number; f: string; c: string; w: number; i?: number; b?: number; t?: number }
interface PackTemplate { id: string; cat: string; title: string; lang: string; fields: PackField[] }

const r = (n: number) => Math.round(n * 100) / 100

export const PACK_TEMPLATES: Template[] = (data as PackTemplate[]).map((t, i) => ({
  id: `starter-${t.id}`,
  slug: t.id,
  title: t.title,
  category: t.cat,
  lang: t.lang as Lang,
  width: W,
  height: H,
  background: `/simcha/bg/${t.id}.jpg`,
  published: true,
  // Before the site's own drawn designs (sort 1000), in pack order.
  sort: 100 + i,
  source: 'starter',
  layers: t.fields.map((f, j): TextLayer => ({
    id: `p${i}-${j}`,
    type: 'text',
    label: f.l,
    text: f.v,
    x: r(f.x * 100),
    y: r(f.y * 100),
    w: r(f.w * 100),
    size: Math.round(f.s * K),
    font: f.f,
    color: f.c,
    align: 'center',
    lh: 1.16,
    ...(f.b ? { bold: true } : {}),
    ...(f.i ? { italic: true } : {}),
    ...(f.t ? { ls: r(f.t / f.s) } : {}),
  })),
}))
