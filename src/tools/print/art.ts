import { OWN, ownPicture, type OwnTheme, type Piece } from './own'

/**
 * Eight designs shared by the printable tools (benchers, Shabbos sheets, place cards) and the RSVP pages.
 * Every design is drawn as SVG for the exact size it is used at, so it is sharp in print at any size.
 */
type DrawnId = 'midnight' | 'marble' | 'olive' | 'onyx' | 'terracotta' | 'blossom' | 'jerusalem' | 'emerald'
/** One of the drawn designs, or a design made as pictures (see own.ts). */
export type ThemeId = DrawnId | (string & {})

export interface Theme {
  id: ThemeId; name: string
  /** On the artwork: main words and small accents. */
  ink: string; gold: string
  /** On plain paper: background, words, and one color for headings and lines. */
  paper: string; text: string; tint: string
  /** The artwork's own main color, for backgrounds behind it. */
  base: string
  he: string; en: string
}

const FRANK = '"Frank Ruhl Libre Variable", serif', DAVID = '"David Libre", "Frank Ruhl Libre Variable", serif', BELLE = '"Bellefair", "Frank Ruhl Libre Variable", serif', SUEZ = '"Suez One", "Frank Ruhl Libre Variable", serif', NOTO = '"Noto Serif Hebrew", "Frank Ruhl Libre Variable", serif'
const CORM = '"Cormorant Garamond", "Frank Ruhl Libre Variable", Georgia, serif', PLAY = '"Playfair Display", "Frank Ruhl Libre Variable", Georgia, serif', BODONI = '"Bodoni Moda", "Frank Ruhl Libre Variable", Georgia, serif', CINZEL = '"Cinzel", "Frank Ruhl Libre Variable", Georgia, serif', FRAUN = '"Fraunces Variable", "Frank Ruhl Libre Variable", Georgia, serif'

export const THEMES: Theme[] = [
  { id: 'midnight', name: 'Midnight', ink: '#f8edd2', gold: '#dcb96d', paper: '#fffdf8', text: '#1b2440', tint: '#97701f', base: '#0f1b3a', he: FRANK, en: CORM },
  { id: 'marble', name: 'Marble', ink: '#2c2a2b', gold: '#a57c33', paper: '#ffffff', text: '#2a2829', tint: '#94702c', base: '#f2f0ee', he: BELLE, en: BODONI },
  { id: 'olive', name: 'Olive grove', ink: '#33402c', gold: '#6c8159', paper: '#fdfdf8', text: '#2d3827', tint: '#5c724a', base: '#f0f2e6', he: DAVID, en: CORM },
  { id: 'onyx', name: 'Onyx', ink: '#f4f5f7', gold: '#c3c8d0', paper: '#ffffff', text: '#16171a', tint: '#565b65', base: '#0b0c0f', he: FRANK, en: FRAUN },
  { id: 'terracotta', name: 'Terracotta', ink: '#5a2a1c', gold: '#a8502f', paper: '#fffaf4', text: '#4a2a20', tint: '#a8502f', base: '#f3dfcb', he: SUEZ, en: FRAUN },
  { id: 'blossom', name: 'Blossom', ink: '#6b2f45', gold: '#b45f7d', paper: '#fffbfb', text: '#4b2835', tint: '#ab5674', base: '#fbeaec', he: NOTO, en: PLAY },
  { id: 'jerusalem', name: 'Jerusalem', ink: '#fff3da', gold: '#f3c876', paper: '#fffcf6', text: '#2b2a4c', tint: '#8a5a24', base: '#2a2b5c', he: FRANK, en: CINZEL },
  { id: 'emerald', name: 'Emerald', ink: '#f7efd9', gold: '#d8b568', paper: '#fffdf6', text: '#123a30', tint: '#8c6a22', base: '#0d3a2e', he: BELLE, en: PLAY },
]
export const ownOf = (id: string): OwnTheme | undefined => OWN.find((t) => t.id === id)
export const themeOf = (id: string): Theme => ownOf(id) ?? THEMES.find((t) => t.id === id) ?? THEMES[0]
/** The designs one tool can offer: the ones made as pictures come first. */
export const themesFor = (piece: Piece): Theme[] => [...OWN.filter((t) => ownPicture(t, piece)), ...THEMES]
/** A saved choice can name a design this piece has no picture for. */
export const themeFor = (id: string, piece: Piece): Theme => { const own = ownOf(id); return own && !ownPicture(own, piece) ? THEMES[0] : themeOf(id) }

const n = (x: number) => +x.toFixed(1)
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const foil = (id: string, a: string, b: string, c: string) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".3" stop-color="${b}"/><stop offset=".5" stop-color="${c}"/><stop offset=".7" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient>`
const GOLD = foil('g', '#a27a35', '#dcbc72', '#fbedbd')

/** A leaf from (0,0) along the x axis. */
const leafPath = (L: number, k = .24) => `M0 0C${n(L * .28)} ${n(-L * k)} ${n(L * .74)} ${n(-L * k)} ${n(L)} 0C${n(L * .74)} ${n(L * k)} ${n(L * .28)} ${n(L * k)} 0 0Z`

/** An olive branch that starts at (0,0) and grows along the x axis with a gentle bend. */
function branch(len: number, seed: number, colors: string[]) {
  const r = rng(seed), bend = len * .16, y = (t: number) => -Math.sin(t * Math.PI * .9) * bend
  let out = '', stem = 'M0 0'
  for (let i = 1; i <= 24; i++) stem += `L${n(i / 24 * len)} ${n(y(i / 24))}`
  for (let i = 0, t = .07; t < .99; i++, t += .062) {
    const side = i % 2 ? 1 : -1, L = len * (.2 - t * .1) * (.85 + r() * .3), a = Math.atan2(y(t + .02) - y(t), .02 * len) * 57.3 + side * (34 + r() * 20)
    out += `<g transform="translate(${n(t * len)} ${n(y(t))}) rotate(${n(a)})"><path d="${leafPath(L, .15)}" fill="${colors[i % colors.length]}"/><path d="M${n(L * .06)} 0H${n(L * .9)}" stroke="#fff" stroke-opacity=".3" stroke-width="${n(len * .0022)}"/></g>`
    if (i % 4 === 2) out += `<ellipse cx="${n(t * len + side * 4)}" cy="${n(y(t) + side * len * .035)}" rx="${n(len * .017)}" ry="${n(len * .023)}" fill="${colors[colors.length - 1]}"/>`
  }
  return `<path d="${stem}" fill="none" stroke="${colors[0]}" stroke-width="${n(len * .007)}" stroke-linecap="round"/>${out}`
}

/** A soft open flower, petals layered like ink on wet paper. */
function flower(x: number, y: number, R: number, seed: number, c: string[]) {
  const r = rng(seed); let out = ''
  for (let ring = 0; ring < 3; ring++) {
    const k = 1 - ring * .27, m = 7 - ring, off = r() * 60
    for (let i = 0; i < m; i++) {
      const a = off + i * 360 / m + (r() - .5) * 12, L = R * k * (.9 + r() * .2), w = L * (.44 + r() * .08)
      out += `<g transform="rotate(${n(a)})"><path fill="${c[(i + ring) % c.length]}" fill-opacity="${n(.42 + ring * .13)}" d="M0 0C${n(L * .3)} ${n(-w)} ${n(L * .92)} ${n(-w * 1.05)} ${n(L)} ${n(-w * .18)}C${n(L * 1.02)} ${n(w * .5)} ${n(L * .55)} ${n(w * .95)} 0 0Z"/><path d="M${n(L * .16)} 0Q${n(L * .5)} ${n(-w * .12)} ${n(L * .82)} ${n(-w * .1)}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="${n(R * .008)}"/></g>`
    }
  }
  for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = R * (.07 + r() * .15); out += `<path d="M0 0L${n(Math.cos(a) * d)} ${n(Math.sin(a) * d)}" stroke="#c9974a" stroke-width="${n(R * .007)}"/><circle cx="${n(Math.cos(a) * d)}" cy="${n(Math.sin(a) * d)}" r="${n(R * .017)}" fill="#d9a94f"/>` }
  return `<g transform="translate(${n(x)} ${n(y)})">${out}</g>`
}

type Draw = (w: number, h: number, s: number) => { defs: string; body: string }
const DRAW: Record<DrawnId, Draw> = {
  // Fine gold arcs opening from two corners, and a scatter of small stars
  midnight(w, h, s) {
    const r = rng(11); let arcs = '', stars = ''
    for (let i = 0; i < 26; i++) { const R = s * (.12 + i * .034); arcs += `<circle r="${n(R)}" stroke-opacity="${n(Math.max(.08, 1 - i * .038) * 100) / 100}" stroke-width="${n(s * (i % 5 === 0 ? .0042 : .0016))}"/>` }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; arcs += `<path d="M${n(Math.cos(a) * s * .06)} ${n(Math.sin(a) * s * .06)}L${n(Math.cos(a) * s * .115)} ${n(Math.sin(a) * s * .115)}" stroke-width="${n(s * .003)}"/>` }
    for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, q = s * (.0014 + r() ** 4 * .009); if (((x / w - .5) / .4) ** 2 + ((y / h - .5) / .34) ** 2 < 1) continue; stars += q > s * .005 ? `<path transform="translate(${n(x)} ${n(y)})" d="M0 ${n(-q * 2)}Q0 0 ${n(q * 2)} 0Q0 0 0 ${n(q * 2)}Q0 0 ${n(-q * 2)} 0Q0 0 0 ${n(-q * 2)}Z"/>` : `<circle cx="${n(x)}" cy="${n(y)}" r="${n(q)}" opacity=".6"/>` }
    return { defs: GOLD + `<radialGradient id="b" cx=".5" cy=".42" r=".85"><stop offset="0" stop-color="#21356b"/><stop offset=".6" stop-color="#142248"/><stop offset="1" stop-color="#0a1230"/></radialGradient><radialGradient id="q"><stop offset=".35" stop-color="#1a2b5b" stop-opacity=".9"/><stop offset="1" stop-color="#1a2b5b" stop-opacity="0"/></radialGradient>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g fill="#e6c983">${stars}</g><g fill="none" stroke="url(#g)" stroke-linecap="round"><g transform="translate(${w} 0)">${arcs}</g><g transform="translate(0 ${h})">${arcs}</g></g><ellipse cx="${w / 2}" cy="${h / 2}" rx="${n(w * .56)}" ry="${n(h * .46)}" fill="url(#q)"/>` }
  },
  // Soft grey veins and a few cracks filled with gold
  marble(w, h, s) {
    const r = rng(23)
    const crack = (x: number, y: number, a: number, len: number) => { let d = `M${n(x)} ${n(y)}`; for (let i = 0; i < 16; i++) { a += (r() - .5) * .75; x += Math.cos(a) * len / 16; y += Math.sin(a) * len / 16; d += `L${n(x)} ${n(y)}` } return d }
    const L = Math.hypot(w, h), c = [crack(-.02 * w, h * .2, -.35, L * .62), crack(w * 1.02, h * .74, 2.75, L * .6), crack(w * .18, h * .1, 1.9, L * .2), crack(w * .8, h * .86, -.5, L * .24)]
    return { defs: GOLD + `<filter id="v" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(1.5 / s).toFixed(5)} ${(3.4 / s).toFixed(5)}" numOctaves="6" seed="9"/><feColorMatrix values="0 0 0 0 .46  0 0 0 0 .45  0 0 0 0 .47  2.6 0 0 0 -1.02"/><feComponentTransfer><feFuncA type="table" tableValues="0 .1 .46 .1 .03 .12 .3 .08 0"/></feComponentTransfer></filter><radialGradient id="c"><stop offset=".3" stop-color="#fff" stop-opacity=".88"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`,
      body: `<rect width="${w}" height="${h}" fill="#f8f7f5"/><g transform="rotate(-28 ${w / 2} ${h / 2}) scale(1)"><rect x="${n(-L * .5)}" y="${n(-L * .5)}" width="${n(L * 2)}" height="${n(L * 2)}" filter="url(#v)"/></g><ellipse cx="${w / 2}" cy="${h / 2}" rx="${n(w * .58)}" ry="${n(h * .5)}" fill="url(#c)"/><g fill="none" stroke="url(#g)" stroke-linejoin="round" stroke-linecap="round">${c.map((d, i) => `<path d="${d}" stroke-width="${n(s * [.0085, .0085, .0035, .0035][i])}"/>`).join('')}</g>` }
  },
  olive(w, h, s) {
    const c = ['#5f7550', '#7f9569', '#a3b58a', '#8a9c74', '#4b5f3f'], b = (x: number, y: number, a: number, len: number, seed: number) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${a})">${branch(len, seed, c)}</g>`
    const q = (seed: number) => b(w * 1.03, -s * .03, 148, s * .66, seed) + b(w * 1.02, -s * .02, 112, s * .62, seed + 1) + b(w * 1.02, 0, 174, s * .5, seed + 2)
    return { defs: `<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfbf3"/><stop offset="1" stop-color="#e6ebd8"/></linearGradient><filter id="wash" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${n(s * .07)}"/></filter>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g filter="url(#wash)" fill="#bccaa3" opacity=".6"><circle cx="${w}" cy="0" r="${n(s * .34)}"/><circle cx="0" cy="${h}" r="${n(s * .36)}"/></g>${q(3)}<g transform="rotate(180 ${w / 2} ${h / 2})">${q(8)}</g>` }
  },
  // Silver threads that cross like woven light
  onyx(w, h, s) {
    let a = ''
    const N = 46
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1); let d = ''
      for (let j = 0; j <= 60; j++) { const t = j / 60, x = -s * .05 + t * (w + s * .1), y = h * .84 + Math.sin(t * 5.2 + u * 2.6) * s * .19 * (1 - u * .55) + Math.sin(t * 2.3 - u * 3.4) * s * .14 + (u - .5) * s * .12; d += `${j ? 'L' : 'M'}${n(x)} ${n(y)}` }
      a += `<path d="${d}" stroke-opacity="${n((.16 + Math.sin(u * 3.14) * .66) * 100) / 100}"/>`
    }
    return { defs: `<linearGradient id="sv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6d727c"/><stop offset=".25" stop-color="#eef0f3"/><stop offset=".5" stop-color="#868c97"/><stop offset=".75" stop-color="#ffffff"/><stop offset="1" stop-color="#7b818b"/></linearGradient><radialGradient id="b" cx=".5" cy=".3" r=".95"><stop offset="0" stop-color="#2a2d34"/><stop offset=".55" stop-color="#131419"/><stop offset="1" stop-color="#050506"/></radialGradient><radialGradient id="q"><stop offset=".45" stop-color="#15161b" stop-opacity=".88"/><stop offset="1" stop-color="#15161b" stop-opacity="0"/></radialGradient>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g fill="none" stroke="url(#sv)" stroke-width="${n(s * .0026)}">${a}<g transform="rotate(180 ${w / 2} ${h / 2})">${a}</g></g><ellipse cx="${w / 2}" cy="${h / 2}" rx="${n(w * .52)}" ry="${n(h * .42)}" fill="url(#q)"/>` }
  },
  // Sun and stacked arches in warm clay
  terracotta(w, h, s) {
    const arch = (cx: number, base: number, R: number, H: number, c: string) => `<path fill="${c}" d="M${n(cx - R)} ${n(base)}V${n(base - H)}A${n(R)} ${n(R)} 0 0 1 ${n(cx + R)} ${n(base - H)}V${n(base)}Z"/>`
    const set = (cx: number, base: number, R: number, H: number, cs: string[]) => cs.map((c, i) => arch(cx, base, R * (1 - i * .2), H, c)).join('')
    let rays = ''; const sx = w * .84, sy = s * .16, sr = s * .13
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; rays += `M${n(sx + Math.cos(a) * sr * 1.22)} ${n(sy + Math.sin(a) * sr * 1.22)}L${n(sx + Math.cos(a) * sr * (i % 2 ? 1.5 : 1.75))} ${n(sy + Math.sin(a) * sr * (i % 2 ? 1.5 : 1.75))}` }
    let dots = ''; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) dots += `<circle cx="${n(w * .05 + i * s * .035)}" cy="${n(h * .05 + j * s * .035)}" r="${n(s * .005)}"/>`
    return { defs: `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbeedd"/><stop offset="1" stop-color="#f1d6bd"/></linearGradient><filter id="p" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .4  0 0 0 0 .2  0 0 0 0 .1  0 0 0 .13 0"/></filter>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g fill="#c4683f" opacity=".7">${dots}</g><circle cx="${n(sx)}" cy="${n(sy)}" r="${n(sr)}" fill="#e39a4b"/><path d="${rays}" stroke="#e39a4b" stroke-width="${n(s * .007)}" stroke-linecap="round"/>
      ${set(w * .5, h * 1.01, s * .3, s * .02, ['#ecc7a4', '#e4ae84', '#f3dcc2'])}${set(w * .12, h * 1.01, s * .27, s * .1, ['#b5583a', '#d98558', '#efc29b', '#8d3d28', '#f6e2cb'])}${set(w * .9, h * 1.01, s * .22, s * .03, ['#d98558', '#a64a2e', '#f0c9a4', '#c4683f'])}<rect width="${w}" height="${h}" filter="url(#p)"/>` }
  },
  blossom(w, h, s) {
    const c = ['#e8a0b4', '#f4bfc9', '#d77f9b', '#f9d6d9'], g = ['#9db39a', '#b9c8b1', '#84a084']
    const set = (k: number) => `<g transform="translate(${n(w - s * .2)} ${n(s * .2)}) rotate(136)">${branch(s * .25, k, g)}</g><g transform="translate(${n(w - s * .16)} ${n(s * .2)}) rotate(92)">${branch(s * .3, k + 1, g)}</g>${flower(w - s * .13, s * .12, s * .23, k, c)}${flower(w - s * .4, s * .05, s * .12, k + 2, c)}${flower(w - s * .03, s * .4, s * .13, k + 4, c)}`
    return { defs: `<linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffafa"/><stop offset="1" stop-color="#fae3e6"/></linearGradient><filter id="wash" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${n(s * .08)}"/></filter>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g filter="url(#wash)" opacity=".55"><circle cx="${w}" cy="0" r="${n(s * .4)}" fill="#f6c5cf"/><circle cx="0" cy="${h}" r="${n(s * .4)}" fill="#f8cdb9"/></g>${set(5)}<g transform="rotate(180 ${w / 2} ${h / 2})">${set(17)}</g>` }
  },
  // The old city at dusk, in layers of light
  jerusalem(w, h, z) {
    const s = Math.min(z, h * .95)
    const r = rng(31)
    const row = (base: number, H: number, c: string, light: number) => {
      let d = `M${n(-s * .1)} ${n(h * 1.02)}V${n(base)}`, x = -s * .1, win = ''
      while (x < w + s * .1) {
        const bw = s * (.07 + r() * .09), t = base - H * (.25 + r() * .75), k = r()
        d += `L${n(x)} ${n(t)}`
        if (k < .32) d += `H${n(x + bw * .12)}A${n(bw * .38)} ${n(bw * .4)} 0 0 1 ${n(x + bw * .88)} ${n(t)}H${n(x + bw)}`
        else if (k < .46) { const q = bw * .4, u = q / 5; d += `H${n(x + bw * .3)}V${n(t - H * .34)}`; for (let i = 0; i < 3; i++) d += `V${n(t - H * .34 - u)}H${n(x + bw * .3 + u * (i * 2 + 1))}V${n(t - H * .34)}${i < 2 ? `H${n(x + bw * .3 + u * (i * 2 + 2))}` : ''}`; d += `V${n(t)}H${n(x + bw)}` }
        else if (k < .66) { const m = 4, u = bw / (m * 2 - 1); for (let i = 0; i < m; i++) d += `V${n(t - u * .8)}H${n(x + u * (i * 2 + 1))}V${n(t)}${i < m - 1 ? `H${n(x + u * (i * 2 + 2))}` : ''}` }
        else d += `H${n(x + bw)}`
        if (light) for (let i = 0; i < 3; i++) if (r() < light) { const q = s * .008, wx = x + bw * (.2 + r() * .6), wy = t + H * (.2 + r() * .7); win += `<path d="M${n(wx - q)} ${n(wy + q * 2.4)}V${n(wy)}A${n(q)} ${n(q)} 0 0 1 ${n(wx + q)} ${n(wy)}V${n(wy + q * 2.4)}Z"/>` }
        x += bw
      }
      return `<path d="${d}V${n(h * 1.02)}Z" fill="${c}"/><g fill="#ffd98a" opacity=".9">${win}</g>`
    }
    let st = ''; for (let i = 0; i < 60; i++) st += `<circle cx="${n(r() * w)}" cy="${n(r() ** 1.5 * h * .55)}" r="${n(s * (.0012 + r() ** 3 * .0035))}" opacity="${n(.3 + r() * .7)}"/>`
    return { defs: `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#15183d"/><stop offset=".45" stop-color="#353772"/><stop offset=".72" stop-color="#8a5b86"/><stop offset=".88" stop-color="#e09a72"/><stop offset="1" stop-color="#f6c987"/></linearGradient><radialGradient id="m"><stop offset="0" stop-color="#ffe9bd" stop-opacity=".5"/><stop offset="1" stop-color="#ffe9bd" stop-opacity="0"/></radialGradient>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g fill="#fff3d2">${st}</g><circle cx="${n(w * .82)}" cy="${n(s * .17)}" r="${n(s * .22)}" fill="url(#m)"/><circle cx="${n(w * .82)}" cy="${n(s * .17)}" r="${n(s * .06)}" fill="#fdeec6"/>${row(h - s * .17, s * .15, '#74507f', 0)}${row(h - s * .1, s * .13, '#46386b', .3)}${row(h - s * .035, s * .1, '#1f1f46', .55)}` }
  },
  // Gold fans on deep green
  emerald(w, h, s) {
    const R = s * .115; let fan = ''
    for (let i = 1; i <= 5; i++) fan += `<circle r="${n(R * i / 5)}" fill="none" stroke-width="${n(R * (i === 5 ? .036 : .016))}"/>`
    let out = ''
    for (let y = Math.ceil(h / (R / 2)) + 2, k = 0; y >= -1; y--, k++) for (let x = -1; x <= Math.ceil(w / (R * 2)) + 1; x++) out = `<use href="#f" x="${n(x * R * 2 + (y % 2 ? R : 0))}" y="${n(y * R / 2)}"/>` + out
    return { defs: GOLD + `<radialGradient id="b" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#17604c"/><stop offset=".6" stop-color="#0e4335"/><stop offset="1" stop-color="#072820"/></radialGradient><g id="f"><circle r="${n(R)}" fill="#0f4637"/><g fill="none" stroke="#d3b064">${fan}</g></g><radialGradient id="k" cx=".5" cy=".5" r=".62"><stop offset=".52" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient><mask id="q"><rect width="${w}" height="${h}" fill="url(#k)"/></mask>`,
      body: `<rect width="${w}" height="${h}" fill="url(#b)"/><g mask="url(#q)" opacity=".85">${out}</g>` }
  },
}

const cache = new Map<string, string>()
/** The design's artwork at this size, as an address an <img> or a CSS background can show. */
/** `k` makes the motifs smaller, for pieces that carry a lot of words. */
export function artUrl(id: ThemeId, w: number, h: number, k = 1, piece?: Piece): string {
  const own = ownOf(id)
  if (own) return ownPicture(own, piece) ?? Object.values(own.files)[0]
  const key = `${id}:${w}:${h}:${k}`
  let url = cache.get(key)
  if (!url) {
    // Motifs follow the short side, so a small card and a full page both look composed
    const size = k * Math.min(Math.min(w, h) * 1.25, Math.sqrt(w * h), ['olive', 'blossom', 'terracotta', 'onyx'].includes(id) && w > h * 1.3 ? w * .44 : id === 'olive' || id === 'blossom' ? Math.min(w, h) * 1.06 : Infinity) // branches stay clear of the words on wide pieces
    const { defs, body } = (DRAW[id as DrawnId] ?? DRAW.midnight)(w, h, size)
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`.replace(/\s*\n\s*/g, ''))}`
    if (cache.size > 60) cache.clear()
    cache.set(key, url)
  }
  return url
}
