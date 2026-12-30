import * as T from 'three'
import amatic from '@/assets/mind/amatic.woff2?url'
import caveat from '@/assets/mind/caveat.woff2?url'
import { rng } from './kit'

/** What is written on the sticky notes. A word starting with ~ is a doodle. The last one is the note that stays. */
export const NOTE_TEXT = ['Call back!!', 'New idea!', 'Fix the website', 'Automate this!', 'QR for the sign', 'Bar Mitzvah countdown', 'Poster idea', 'Video ad', 'Edit the video', 'Marketing plan', 'Don’t forget!', 'Where is that file?', 'חתונה!', 'Spin the wheel', 'New ad!!', '37 tabs open', 'Business idea', 'URGENT', 'Automate the orders', 'Big idea', 'מזל טוב', 'Send the invitation', 'Social media', 'Posters: print 200', '~bulb', '~list', '~star', '~arrows', '~scribble', 'Let’s talk!']
export const COLS = 6, ROWS = 5
const CELL = 256

/** All notes on one picture, in handwriting. White paper: each note's color is added by the scene. */
export function noteAtlas() {
  const c = document.createElement('canvas'); c.width = COLS * CELL; c.height = ROWS * CELL
  const x = c.getContext('2d')!, t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
  const draw = () => {
    const r = rng(4)
    NOTE_TEXT.forEach((s, i) => {
      const X = (i % COLS) * CELL, Y = Math.floor(i / COLS) * CELL
      x.save(); x.beginPath(); x.rect(X, Y, CELL, CELL); x.clip()
      const g = x.createLinearGradient(0, Y, 0, Y + CELL); g.addColorStop(0, '#d9d9d9'); g.addColorStop(0.17, '#eeeeee'); g.addColorStop(0.2, '#ffffff'); g.addColorStop(1, '#ededed'); x.fillStyle = g; x.fillRect(X, Y, CELL, CELL)
      x.translate(X + CELL / 2, Y + CELL / 2 + 8); x.rotate((r() - 0.5) * 0.14)
      x.fillStyle = x.strokeStyle = '#1d1c22'; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle'
      if (s[0] === '~') doodle(x, s.slice(1), r); else write(x, s)
      x.restore()
    })
    t.needsUpdate = true
  }
  draw()
  Promise.all([new FontFace('Mind Latin', `url(${caveat})`, { weight: '700' }).load(), new FontFace('Mind Hebrew', `url(${amatic})`, { weight: '700' }).load()])
    .then((f) => { f.forEach((y) => document.fonts.add(y)); draw() }).catch(() => {})
  return t
}

function write(x: CanvasRenderingContext2D, s: string) {
  const he = /[א-ת]/.test(s), lines: string[] = []; let l = ''
  for (const w of s.split(' ')) { if (l && (l + ' ' + w).length > 9) { lines.push(l); l = w } else l = l ? l + ' ' + w : w }
  lines.push(l)
  const font = (px: number) => { x.font = `700 ${px}px ${he ? '"Mind Hebrew"' : '"Mind Latin"'}, cursive` }
  let q = Math.min(he ? 96 : 78, 190 / lines.length); font(q)
  const m = Math.max(...lines.map((a) => x.measureText(a).width)); if (m > 212) { q *= 212 / m; font(q) }
  lines.forEach((a, k) => x.fillText(a, 0, (k - (lines.length - 1) / 2) * q * 0.86))
}

function doodle(x: CanvasRenderingContext2D, s: string, r: () => number) {
  const L = (f: () => void) => { x.beginPath(); f(); x.stroke() }
  if (s === 'bulb') { L(() => x.arc(0, -18, 48, 0.75, 2.4, true)); L(() => { x.moveTo(-34, 16); x.lineTo(-20, 48); x.lineTo(20, 48); x.lineTo(34, 16); x.moveTo(-16, 64); x.lineTo(16, 64); x.moveTo(-14, 4); x.lineTo(0, -14); x.lineTo(14, 4) }) }
  else if (s === 'list') for (let k = 0; k < 4; k++) { x.strokeRect(-78, -72 + k * 42, 22, 22); L(() => { x.moveTo(-36, -60 + k * 42); x.lineTo(40 + r() * 40, -62 + k * 42) }) }
  else if (s === 'star') L(() => { for (let k = 0; k <= 5; k++) { const a = k * 2.513 - 1.571; x.lineTo(Math.cos(a) * 74, Math.sin(a) * 74) } })
  else if (s === 'arrows') { L(() => { x.moveTo(-76, 50); x.quadraticCurveTo(-20, -80, 66, -40); x.moveTo(36, -66); x.lineTo(68, -39); x.lineTo(34, -14) }); L(() => x.arc(-40, 58, 22, 0, 6.3)) }
  else L(() => { for (let k = 0; k < 60; k++) x.lineTo(Math.cos(k * 1.3) * (20 + k), Math.sin(k * 1.7) * (16 + k * 0.9)) })
}
