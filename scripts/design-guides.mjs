/**
 * Draws the blank guide pictures for people who design artwork for the printable tools and RSVP pages (in Canva, for example).
 * Run: node scripts/design-guides.mjs <folder>
 * Sizes are 300 dots to the inch (cards 600). The dashed box is where the tool prints its words.
 */
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const out = process.argv[2] ?? 'design-guides'
// words: [left, top, right, bottom] margins of the text area, as parts of the width and height
export const PIECES = [
  { file: '1-invitation-and-table-sign', name: 'Invitation and table sign', w: 1500, h: 2100, inches: '5 × 7 in', words: [.1, .13, .1, .13], say: 'Names, date, time and place\n(or the table number)' },
  { file: '2-envelope', name: 'RSVP envelope', w: 2100, h: 1428, inches: 'screen only', envelope: true },
  { file: '3-bencher-cover', name: 'Bencher cover', w: 1100, h: 2550, inches: '3.67 × 8.5 in', words: [.1, .22, .1, .22], say: 'ברכת המזון\nNames, date and place', trim: [0, .045] },
  { file: '4-shabbos-sheet-top', name: 'Top of the Shabbos sheet', w: 2550, h: 1172, inches: '8.5 × 3.9 in', words: [.15, .08, .15, .2], say: 'Shul name, parsha and date', trim: [.045, 0], covered: .155 },
  { file: '5-place-card', name: 'Place card', w: 2100, h: 1200, inches: '3.5 × 2 in', words: [.1, .09, .1, .14], say: 'Guest name and table, a small line on top' },
]
const box = (l, t, r, b, w, h, extra = '') => `<div style="position:absolute;left:${l * w}px;top:${t * h}px;right:${r * w}px;bottom:${b * h}px;${extra}"></div>`
const page = (p) => {
  const u = Math.min(p.w, p.h) / 1000 * (p.w > p.h * 1.5 ? 1 : p.h > p.w * 2 ? .95 : 1), edge = .04 * Math.min(p.w, p.h), t = p.trim ?? [0, 0]
  let s = ''
  if (p.envelope) s = `<svg style="position:absolute;inset:0" width="${p.w}" height="${p.h}"><g fill="none" stroke="#9aa3b2" stroke-width="4" stroke-dasharray="18 14"><path d="M0 0L${p.w / 2} ${p.h * .62}L${p.w} 0M0 ${p.h}L${p.w * .465} ${p.h * .5}M${p.w} ${p.h}L${p.w * .535} ${p.h * .5}"/><circle cx="${p.w / 2}" cy="${p.h * .61}" r="${p.w * .095}" fill="#dfe6f3" stroke="#3557a5"/></g></svg>
    <div class="t" style="left:0;right:0;top:${p.h * .17}px"><b>${p.name}</b><i>${p.w} × ${p.h} px</i></div><div class="t" style="left:${p.w * .41}px;width:${p.w * .18}px;top:${p.h * .565}px;font-size:${34 * u}px">Wax seal<br>goes here</div><div class="t" style="left:0;right:0;top:${p.h * .82}px;font-size:${38 * u}px">Paper color, texture or a pattern. The lines show where it folds.</div>`
  else {
    const [l, a, r, b] = p.words
    s = (t[0] ? box(0, 0, 1 - t[0], 0, p.w, p.h, 'background:#f6dcd6') + box(1 - t[0], 0, 0, 0, p.w, p.h, 'background:#f6dcd6') : '') + (t[1] ? box(0, 0, 0, 1 - t[1], p.w, p.h, 'background:#f6dcd6') + box(0, 1 - t[1], 0, 0, p.w, p.h, 'background:#f6dcd6') : '')
      + (p.covered ? `<div class="t" style="left:7%;right:7%;bottom:0;height:${p.covered * p.h}px;background:#f6dcd6;display:grid;place-items:center;font-size:${38 * u}px">Covered by the candle lighting times</div>` : '')
      + `<div style="position:absolute;inset:${edge}px;border:4px solid #d08a7c"></div>`
      + `<div class="t" style="left:${l * p.w}px;top:${a * p.h}px;right:${r * p.w}px;bottom:${b * p.h}px;border:6px dashed #3557a5;background:#e9eefa;display:flex;flex-direction:column;justify-content:center;gap:${22 * u}px"><b>${p.name}</b><i>${p.w} × ${p.h} px</i><span style="font-size:${42 * u}px;white-space:pre-line">Keep this area calm.\nThe tool prints here:\n${p.say}</span></div>`
  }
  if (p.trim) s += `<div class="t" style="${t[1] ? `left:0;right:0;top:${edge * 1.3}px` : `left:${-p.h * .5 + p.w * t[0] / 2}px;width:${p.h}px;top:${p.h / 2 - 24 * u}px;transform:rotate(-90deg)`};font-size:${30 * u}px">Can be cut off on A4 paper</div>`
  return `<meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{width:${p.w}px;height:${p.h}px;position:relative;overflow:hidden;background:#fff;font:400 ${44 * u}px/1.35 Inter,Arial,sans-serif;color:#1d2a4d}.t{position:absolute;text-align:center}b{display:block;font-size:${66 * u}px;font-weight:650;line-height:1.15}i{display:block;font-style:normal;font-size:${46 * u}px;color:#3557a5}</style>${s}`
}
const b = await chromium.launch()
for (const p of PIECES) {
  const g = await b.newPage({ viewport: { width: p.w, height: p.h } })
  await g.setContent(page(p)); await g.screenshot({ path: `${out}/${p.file}.png` }); await g.close()
}
await b.close()
