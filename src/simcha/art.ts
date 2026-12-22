/**
 * Built-in artwork for Simcha Studio, drawn as SVG so it stays crisp at print size.
 * Referenced from templates as "art:<name>:<palette>" (backgrounds and ornaments).
 */

export interface Palette { bg: string; bg2: string; accent: string; ink: string; gold?: boolean; panel?: string }

export const PALETTES: Record<string, Palette> = {
  ivory: { bg: '#fbf7ef', bg2: '#f1e6d0', accent: '#b8913f', ink: '#3b2f22', gold: true },
  navy: { bg: '#13203b', bg2: '#1f3157', accent: '#c9a45a', ink: '#f5ecd7', gold: true, panel: '#fbf6ec' },
  emerald: { bg: '#0e3b31', bg2: '#165645', accent: '#c9a45a', ink: '#f6efdc', gold: true, panel: '#fbf6ec' },
  burgundy: { bg: '#561326', bg2: '#741d35', accent: '#c9a45a', ink: '#f8ecd9', gold: true, panel: '#fbf5ea' },
  midnight: { bg: '#0b1330', bg2: '#1c2756', accent: '#d4b26a', ink: '#f3ead2', gold: true, panel: '#fbf6ec' },
  blush: { bg: '#fbf1ee', bg2: '#f1d6cf', accent: '#c08a7a', ink: '#5b3a35' },
  sky: { bg: '#f0f6fc', bg2: '#d4e5f4', accent: '#6f9cc6', ink: '#23415e' },
  sage: { bg: '#f3f5ef', bg2: '#dce5d2', accent: '#7f9a6e', ink: '#33402c' },
  rose: { bg: '#fdf2f5', bg2: '#f7d9e3', accent: '#de98ae', ink: '#6a3b4a' },
  white: { bg: '#ffffff', bg2: '#f3f1ed', accent: '#1f1f1f', ink: '#1d1d1d' },
  charcoal: { bg: '#1c1c1e', bg2: '#2b2b2e', accent: '#c9a45a', ink: '#f2ede2', gold: true, panel: '#f8f4ec' },
}

export const ART_NAMES: Record<string, string> = {
  classic: 'Classic frame', deco: 'Art deco', floral: 'Botanical', arch: 'Jerusalem arch', damask: 'Damask',
  watercolor: 'Watercolor', crown: 'Crown', stars: 'Starry night', minimal: 'Minimal',
}
export const ORNAMENT_NAMES: Record<string, string> = { divider: 'Divider', flourish: 'Flourish', crown: 'Crown', magen: 'Star of David', laurel: 'Laurel' }

const W = 1500, H = 2100

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const goldDefs = (p: Palette, w = W, h = H, id = 'g') => p.gold
  ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${h}"><stop offset="0" stop-color="#7d5e27"/><stop offset=".28" stop-color="#d9bd73"/><stop offset=".5" stop-color="#f6e7b0"/><stop offset=".72" stop-color="#b8913f"/><stop offset="1" stop-color="#8a6a2e"/></linearGradient>`
  : `<linearGradient id="${id}"><stop offset="0" stop-color="${p.accent}"/><stop offset="1" stop-color="${p.accent}"/></linearGradient>`

const paper = (dark: boolean) => `<filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 ${dark ? 1 : 0.35}  0 0 0 0 ${dark ? 1 : 0.28}  0 0 0 0 ${dark ? 1 : 0.18}  0 0 0 ${dark ? 0.05 : 0.07} 0"/></filter>`

const svg = (defs: string, body: string, w = W, h = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`

/** A scroll flourish for the top-left corner; mirrored for the others. */
const CORNER = `<g fill="none" stroke="url(#g)" stroke-linecap="round">
  <path stroke-width="5" d="M20 270C20 125 125 20 270 20"/>
  <path stroke-width="2.5" d="M62 270C62 150 150 62 270 62"/>
  <path stroke-width="4" d="M20 270c0 42 30 64 62 52c30-11 28-52-2-56c-20-3-31 16-19 28"/>
  <path stroke-width="4" d="M270 20c42 0 64 30 52 62c-11 30-52 28-56-2c-3-20 16-31 28-19"/>
  <path stroke-width="3" d="M100 100c30-6 55 4 70 26M100 100c-6 30 4 55 26 70"/>
</g><path fill="url(#g)" d="M100 78l22 22-22 22-22-22z"/>`

const corners = (inset: number, scale = 1) => {
  const g = (t: string) => `<g transform="${t} scale(${scale})">${CORNER}</g>`
  return g(`translate(${inset} ${inset})`) + g(`translate(${W - inset} ${inset}) scale(-1 1)`) + g(`translate(${inset} ${H - inset}) scale(1 -1)`) + g(`translate(${W - inset} ${H - inset}) scale(-1 -1)`)
}

const frame = (m: number, sw: number, rx = 0, stroke = 'url(#g)') => `<rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" rx="${rx}" fill="none" stroke="${stroke}" stroke-width="${sw}"/>`

function leaf(x: number, y: number, a: number, L: number, fill: string, op = 1) {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})" opacity="${op}"><path fill="${fill}" d="M0 0C${L * 0.3} ${-L * 0.3} ${L * 0.75} ${-L * 0.26} ${L} 0C${L * 0.75} ${L * 0.26} ${L * 0.3} ${L * 0.3} 0 0Z"/><path stroke="#fff" stroke-opacity=".35" stroke-width="1.6" d="M4 0L${L * 0.85} 0"/></g>`
}

/** A leafy branch following a curve, with leaves on alternating sides. */
function sprig(p0: number[], c1: number[], c2: number[], p1: number[], fill: string, fill2: string, seed: number, len = 70) {
  const r = rng(seed)
  const pt = (t: number) => [0, 1].map((i) => (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * c1[i] + 3 * (1 - t) * t * t * c2[i] + t ** 3 * p1[i])
  let out = `<path fill="none" stroke="${fill}" stroke-width="4" stroke-linecap="round" d="M${p0}C${c1} ${c2} ${p1}"/>`
  for (let i = 0, t = 0.06; t < 0.98; i++, t += 0.075) {
    const [x, y] = pt(t), [x2, y2] = pt(t + 0.01)
    const ang = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI
    const side = i % 2 ? 1 : -1
    const L = len * (1.15 - t * 0.55) * (0.85 + r() * 0.3)
    out += leaf(x, y, ang + side * (42 + r() * 14), L, i % 3 === 0 ? fill2 : fill, 0.92)
    if (r() > 0.72) out += `<circle cx="${(x + side * 22).toFixed(1)}" cy="${(y - 18).toFixed(1)}" r="${(6 + r() * 5).toFixed(1)}" fill="${fill2}" opacity=".8"/>`
  }
  return out + leaf(...(pt(1) as [number, number]), (Math.atan2(p1[1] - c2[1], p1[0] - c2[0]) * 180) / Math.PI, len * 0.75, fill, 1)
}

function scallops(m: number, d: number) {
  const edge = (len: number, dx: number, dy: number) => {
    const n = Math.max(1, Math.round(len / d)), s = len / n
    return Array.from({ length: n }, () => `a${s / 2} ${s / 2} 0 0 1 ${dx * s} ${dy * s}`).join('')
  }
  const w = W - 2 * m, h = H - 2 * m
  return `M${m} ${m}${edge(w, 1, 0)}${edge(h, 0, 1)}${edge(w, -1, 0)}${edge(h, 0, -1)}Z`
}

function star(cx: number, cy: number, r: number, points = 5, inner = 0.45) {
  let d = ''
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2, rr = i % 2 ? r * inner : r
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`
  }
  return d + 'Z'
}

function crownPath(cx: number, cy: number, w: number, h: number) {
  const x = (f: number) => (cx + f * w).toFixed(1), y = (f: number) => (cy - f * h).toFixed(1)
  const body = `M${x(-0.5)} ${y(0)}L${x(-0.5)} ${y(0.62)}L${x(-0.36)} ${y(0.32)}L${x(-0.25)} ${y(0.78)}L${x(-0.12)} ${y(0.36)}L${x(0)} ${y(1)}L${x(0.12)} ${y(0.36)}L${x(0.25)} ${y(0.78)}L${x(0.36)} ${y(0.32)}L${x(0.5)} ${y(0.62)}L${x(0.5)} ${y(0)}Z`
  const balls = [[-0.5, 0.62], [-0.25, 0.78], [0, 1], [0.25, 0.78], [0.5, 0.62]].map(([a, b]) => `<circle cx="${x(a)}" cy="${y(b + 0.06)}" r="${(w * 0.028).toFixed(1)}"/>`).join('')
  const band = `<rect x="${x(-0.52)}" y="${y(0.02)}" width="${(w * 1.04).toFixed(1)}" height="${(h * 0.2).toFixed(1)}" rx="${(h * 0.04).toFixed(1)}"/>`
  const gems = [-0.3, 0, 0.3].map((a) => `<path fill-opacity=".55" fill="#fff" d="M${x(a)} ${(cy + h * 0.03).toFixed(1)}l${w * 0.03} ${h * 0.07}l${-w * 0.03} ${h * 0.07}l${-w * 0.03} ${-h * 0.07}z"/>`).join('')
  return `<g fill="url(#g)"><path d="${body}"/>${balls}${band}</g>${gems}`
}

const magenPath = (cx: number, cy: number, r: number) => {
  const tri = (rot: number) => [0, 1, 2].map((i) => { const a = rot + (i * 2 * Math.PI) / 3; return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}` }).join('L')
  return `M${tri(-Math.PI / 2)}ZM${tri(Math.PI / 2)}Z`
}

const isDark = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 110 }

const BACKGROUNDS: Record<string, (p: Palette) => string> = {
  classic: (p) => svg(goldDefs(p) + paper(isDark(p.bg)) + `<radialGradient id="v" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="${p.bg}"/><stop offset="1" stop-color="${p.bg2}"/></radialGradient>`,
    `<rect width="${W}" height="${H}" fill="url(#v)"/><rect width="${W}" height="${H}" filter="url(#paper)"/>${frame(56, 6)}${frame(78, 2)}${corners(96)}
    <g transform="translate(${W / 2} 150)"><path fill="none" stroke="url(#g)" stroke-width="3" stroke-linecap="round" d="M-170 0C-110 0-80-28-40-28C-12-28 0-10 0 0C0-10 12-28 40-28C80-28 110 0 170 0"/><path fill="url(#g)" d="M0 -14l14 14-14 14-14-14z"/></g>
    <g transform="translate(${W / 2} ${H - 150}) scale(1 -1)"><path fill="none" stroke="url(#g)" stroke-width="3" stroke-linecap="round" d="M-170 0C-110 0-80-28-40-28C-12-28 0-10 0 0C0-10 12-28 40-28C80-28 110 0 170 0"/><path fill="url(#g)" d="M0 -14l14 14-14 14-14-14z"/></g>`),

  deco: (p) => {
    const m = 60, s = 70, m2 = 100, s2 = 46
    const outer = `M${m + s} ${m}H${W - m - s}L${W - m} ${m + s}V${H - m - s}L${W - m - s} ${H - m}H${m + s}L${m} ${H - m - s}V${m + s}Z`
    const inner = `M${m2} ${m2 + s2}H${m2 + s2}V${m2}H${W - m2 - s2}V${m2 + s2}H${W - m2}V${H - m2 - s2}H${W - m2 - s2}V${H - m2}H${m2 + s2}V${H - m2 - s2}H${m2}Z`
    let fan = ''
    for (let i = 0; i <= 18; i++) { const a = Math.PI + (Math.PI * i) / 18; fan += `M${W / 2} 330L${(W / 2 + Math.cos(a) * 230).toFixed(1)} ${(330 + Math.sin(a) * 230).toFixed(1)}` }
    return svg(goldDefs(p) + paper(true) + `<linearGradient id="bgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg2}"/><stop offset=".5" stop-color="${p.bg}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#bgg)"/><rect width="${W}" height="${H}" filter="url(#paper)"/>
      <path d="${outer}" fill="none" stroke="url(#g)" stroke-width="6"/><path d="${inner}" fill="none" stroke="url(#g)" stroke-width="2.5"/>
      <path d="${fan}" stroke="url(#g)" stroke-width="2" opacity=".55"/><path d="M${W / 2 - 240} 330H${W / 2 + 240}" stroke="url(#g)" stroke-width="3"/>
      <path fill="url(#g)" d="M${W / 2} 300l30 30-30 30-30-30z"/>
      <g opacity=".9"><path d="M${W / 2 - 300} ${H - 230}H${W / 2 + 300}" stroke="url(#g)" stroke-width="2.5"/><path fill="url(#g)" d="M${W / 2} ${H - 252}l22 22-22 22-22-22z"/><path fill="url(#g)" d="M${W / 2 - 320} ${H - 238}l8 8-8 8-8-8zM${W / 2 + 320} ${H - 238}l8 8-8 8-8-8z"/></g>`)
  },

  floral: (p) => svg(goldDefs(p) + paper(false) + `<linearGradient id="bgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.bg}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient>`,
    `<rect width="${W}" height="${H}" fill="url(#bgg)"/><rect width="${W}" height="${H}" filter="url(#paper)"/>${frame(70, 2.5)}
    <g transform="translate(1500 0) scale(.7) translate(-1500 0)">${sprig([1460, 40], [1250, 80], [1060, 260], [930, 470], p.accent, p.bg2, 3, 82)}${sprig([1460, 40], [1440, 260], [1340, 480], [1210, 640], p.accent, p.bg2, 9, 70)}${sprig([1460, 40], [1300, 160], [1180, 160], [1040, 120], p.accent, p.bg2, 17, 52)}</g>
    <g transform="translate(${W} ${H}) rotate(180) translate(1500 0) scale(.7) translate(-1500 0)">${sprig([1460, 40], [1250, 80], [1060, 260], [930, 470], p.accent, p.bg2, 5, 82)}${sprig([1460, 40], [1440, 260], [1340, 480], [1210, 640], p.accent, p.bg2, 11, 70)}${sprig([1460, 40], [1300, 160], [1180, 160], [1040, 120], p.accent, p.bg2, 21, 52)}</g>`),

  arch: (p) => {
    const panel = p.panel ?? '#fbf6ec', x0 = 170, x1 = W - 170, top = 230, r = (x1 - x0) / 2, bottom = H - 150
    const arch = (i: number) => `M${x0 + i} ${bottom - i}V${top + r}A${r - i} ${r - i} 0 0 1 ${x1 - i} ${top + r}V${bottom - i}Z`
    return svg(goldDefs(p) + paper(true) + `<radialGradient id="bgg" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="${p.bg2}"/><stop offset="1" stop-color="${p.bg}"/></radialGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#bgg)"/><rect width="${W}" height="${H}" filter="url(#paper)"/>
      <path d="${arch(-26)}" fill="none" stroke="url(#g)" stroke-width="3"/><path d="${arch(0)}" fill="${panel}"/><path d="${arch(0)}" fill="none" stroke="url(#g)" stroke-width="9"/><path d="${arch(24)}" fill="none" stroke="url(#g)" stroke-width="2"/>
      <path fill="url(#g)" d="M${W / 2 - 34} ${top - 30}h68l-14 64h-40z"/><path d="M${x0 - 60} ${bottom}H${x1 + 60}" stroke="url(#g)" stroke-width="5"/>
      <path d="M${W / 2} ${top + 120}l14 14-14 14-14-14z" fill="url(#g)"/>`)
  },

  damask: (p) => {
    const panel = p.panel ?? '#fbf6ec'
    const motif = `<path fill="${p.accent}" fill-opacity=".16" d="M60 8C70 30 92 38 112 40C92 42 70 50 60 72C50 50 28 42 8 40C28 38 50 30 60 8Z"/><circle cx="0" cy="0" r="7" fill="${p.accent}" fill-opacity=".14"/><circle cx="120" cy="0" r="7" fill="${p.accent}" fill-opacity=".14"/><circle cx="0" cy="80" r="7" fill="${p.accent}" fill-opacity=".14"/><circle cx="120" cy="80" r="7" fill="${p.accent}" fill-opacity=".14"/>`
    const m = 150
    return svg(goldDefs(p) + paper(true) + `<pattern id="pt" width="120" height="80" patternUnits="userSpaceOnUse">${motif}</pattern>`,
      `<rect width="${W}" height="${H}" fill="${p.bg}"/><rect width="${W}" height="${H}" fill="url(#pt)"/><rect width="${W}" height="${H}" filter="url(#paper)"/>
      <rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" fill="${panel}"/><rect x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" fill="none" stroke="url(#g)" stroke-width="8"/>
      <rect x="${m + 26}" y="${m + 26}" width="${W - 2 * m - 52}" height="${H - 2 * m - 52}" fill="none" stroke="url(#g)" stroke-width="2"/>${corners(m + 40, 0.55)}`)
  },

  watercolor: (p) => {
    const r = rng(7)
    const blobs = [[120, 120], [1380, 160], [140, 1980], [1360, 1940], [760, -60], [760, 2160]].map(([x, y], i) =>
      `<circle cx="${x + (r() - 0.5) * 80}" cy="${y + (r() - 0.5) * 80}" r="${300 + r() * 140}" fill="${i % 2 ? p.accent : p.bg2}" opacity="${0.42 + r() * 0.2}"/>`).join('')
    return svg(goldDefs(p) + paper(false) + `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="80"/></filter>`,
      `<rect width="${W}" height="${H}" fill="${p.bg}"/><g filter="url(#soft)">${blobs}</g><rect width="${W}" height="${H}" filter="url(#paper)"/>
      <path d="${scallops(110, 64)}" fill="#fff" fill-opacity=".55" stroke="${p.accent}" stroke-width="4"/><rect x="150" y="150" width="${W - 300}" height="${H - 300}" fill="none" stroke="${p.accent}" stroke-width="1.6" stroke-dasharray="2 10" stroke-linecap="round"/>`)
  },

  crown: (p) => svg(goldDefs(p) + paper(true) + `<radialGradient id="bgg" cx=".5" cy=".25" r=".9"><stop offset="0" stop-color="${p.bg2}"/><stop offset="1" stop-color="${p.bg}"/></radialGradient>`,
    `<rect width="${W}" height="${H}" fill="url(#bgg)"/><rect width="${W}" height="${H}" filter="url(#paper)"/>${frame(60, 5)}${frame(84, 1.6)}${corners(100, 0.7)}
    ${crownPath(W / 2, 360, 300, 190)}<path d="M${W / 2 - 330} 420H${W / 2 - 190}M${W / 2 + 190} 420H${W / 2 + 330}" stroke="url(#g)" stroke-width="3"/>`),

  stars: (p) => {
    const r = rng(42)
    let st = ''
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H, s = 3 + r() ** 3 * 16; st += `<path d="${star(x, y, s, 4, 0.32)}" fill="url(#g)" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>` }
    return svg(goldDefs(p) + `<linearGradient id="bgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient><mask id="moon"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="1255" cy="235" r="96" fill="#000"/></mask>`,
      `<rect width="${W}" height="${H}" fill="url(#bgg)"/>${st}<circle cx="1210" cy="270" r="110" fill="url(#g)" mask="url(#moon)"/>${frame(56, 3)}${frame(74, 1.2)}`)
  },

  minimal: (p) => svg(goldDefs(p),
    `<rect width="${W}" height="${H}" fill="${p.bg}"/>${frame(80, 2, 0, p.accent)}<path d="M${W / 2} 190l12 12-12 12-12-12z" fill="${p.accent}"/><path d="M${W / 2 - 90} 202h60M${W / 2 + 30} 202h60" stroke="${p.accent}" stroke-width="2"/>`),
}

const ORNAMENTS: Record<string, (p: Palette) => string> = {
  divider: (p) => svg(goldDefs(p, 600, 80), `<g fill="none" stroke="url(#g)" stroke-width="3" stroke-linecap="round"><path d="M20 40H250M350 40H580"/><path d="M250 40c20 0 30-18 50-18s30 18 50 18M250 40c20 0 30 18 50 18s30-18 50-18"/></g><path fill="url(#g)" d="M300 26l14 14-14 14-14-14z"/><circle cx="20" cy="40" r="5" fill="url(#g)"/><circle cx="580" cy="40" r="5" fill="url(#g)"/>`, 600, 80),
  flourish: (p) => svg(goldDefs(p, 600, 110), `<g fill="none" stroke="url(#g)" stroke-width="3.5" stroke-linecap="round"><path d="M300 60C240 60 220 20 170 20C120 20 110 60 140 66C165 71 170 44 150 40M300 60C360 60 380 20 430 20C480 20 490 60 460 66C435 71 430 44 450 40"/><path d="M300 60C250 64 200 90 120 90M300 60C350 64 400 90 480 90" stroke-width="2"/></g><path fill="url(#g)" d="M300 42l18 18-18 18-18-18z"/>`, 600, 110),
  crown: (p) => svg(goldDefs(p, 400, 280), crownPath(200, 230, 360, 210), 400, 280),
  magen: (p) => svg(goldDefs(p, 300, 300), `<path d="${magenPath(150, 150, 130)}" fill="none" stroke="url(#g)" stroke-width="10" stroke-linejoin="round"/>`, 300, 300),
  laurel: (p) => svg(goldDefs(p, 600, 330), sprig([300, 300], [180, 300], [90, 220], [60, 60], 'url(#g)', 'url(#g)', 2, 46) + `<g transform="translate(600 0) scale(-1 1)">${sprig([300, 300], [180, 300], [90, 220], [60, 60], 'url(#g)', 'url(#g)', 4, 46)}</g>`, 600, 330),
}

const cache = new Map<string, string>()

/** Resolves "art:<name>:<palette>" (or any other URL, unchanged) to something an <img> can show. */
export function resolveArt(src: string): string {
  if (!src.startsWith('art:')) return src
  let url = cache.get(src)
  if (!url) {
    const [, name, pal] = src.split(':')
    const p = PALETTES[pal] ?? PALETTES.ivory
    const make = BACKGROUNDS[name] ?? ORNAMENTS[name.replace(/^o-/, '')] ?? BACKGROUNDS.classic
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(make(p).replace(/\s*\n\s*/g, ''))}`
    cache.set(src, url)
  }
  return url
}

export const ornamentSrc = (name: string, palette: string) => `art:o-${name}:${palette}`
