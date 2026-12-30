import Lenis from 'lenis'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { prefersReducedMotion } from '@/lib/utils'

let lenis: Lenis | null = null
export const getLenis = () => lenis

export function SmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion() || matchMedia('(pointer: coarse)').matches) return
    lenis = new Lenis({ lerp: 0.16, wheelMultiplier: 1 }) // close behind the wheel, so it feels smooth but never late
    let raf = 0
    const loop = (t: number) => { lenis?.raf(t); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); lenis = null }
  }, [])
  return null
}

export function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { lenis ? lenis.scrollTo(0, { immediate: true, force: true }) : window.scrollTo(0, 0) }, [pathname])
  return null
}

const NOTES = ['Next idea!', 'Automate this!', 'Video ad', 'Poster', 'Call back!!', 'New ad!!', 'Free tools', 'Mazal tov!', 'Big idea', 'Marketing']
const NOTE_COLORS = ['#ffd23f', '#ff86ad', '#6fc3ff', '#a4e57c', '#ffa552']
/** Moving to another part of the site: sticky notes cover the screen for an instant and fly away from the new page. */
/** When the sticky notes of the last page change are out of the way. The new page's 3D scene waits for it, so they never compete. */
let sweepEnds = 0
export const untilSwept = () => Math.max(0, sweepEnds - performance.now())
export function NotesSweep() {
  const { pathname } = useLocation(), { still } = useMotionLevel()
  const area = pathname.split('/')[1], [from, setFrom] = useState(area), [run, setRun] = useState(0)
  // Set while rendering, so the notes are there in the same frame as the new page
  if (area !== from) { setFrom(area); if (!still) { sweepEnds = performance.now() + 900; setRun((n) => n + 1) } }
  useEffect(() => { if (!run) return; const t = setTimeout(() => setRun(0), 1300); return () => clearTimeout(t) }, [run])
  if (!run) return null
  const cols = innerWidth < innerHeight ? 3 : 5, w = 100 / cols, side = innerWidth / cols, rows = Math.ceil(innerHeight / side) + 1
  return (
    <div key={run} aria-hidden className="notes-sweep">
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols - (cols - 1) / 2, y = Math.floor(i / cols) - (rows - 1) / 2, r = ((i * 7919) % 97) / 97, a = Math.atan2(y * side || .1, x * side || (r - .5)), far = Math.hypot(innerWidth, innerHeight) / 2 + side * 1.1, turn = (r - .5) * 26
        return <i key={i} style={{ left: `${(i % cols) * w - w * .22}%`, top: Math.floor(i / cols) * side - side * .35, width: `${w * 1.44}%`, height: side * 1.44, ['--c' as string]: NOTE_COLORS[(i * 3 + Math.floor(i / cols)) % 5], ['--r' as string]: `${turn}deg`, ['--a' as string]: `${turn + (r - .5) * 150}deg`, ['--x' as string]: `${Math.round(Math.cos(a) * far)}px`, ['--y' as string]: `${Math.round(Math.sin(a) * far)}px`, ['--w' as string]: `${(.06 + (1 - Math.min(1, Math.hypot(x * side, y * side) / far)) * .16).toFixed(3)}s` }}>{NOTES[(i * 3) % NOTES.length]}</i>
      })}
    </div>
  )
}

/** Page transition: the new page is there at once and settles into place. Nothing waits for the old one to leave. */
export function PageTransition({ children }: { children: ReactNode }) {
  const loc = useLocation(), area = loc.pathname.split('/')[1]
  // When the sticky notes cover the change, the page itself stays still under them
  const [seen, setSeen] = useState({ area, path: loc.pathname, swept: false })
  if (seen.path !== loc.pathname) setSeen({ area, path: loc.pathname, swept: seen.area !== area })
  return <div key={loc.pathname.split('/').slice(0, 3).join('/')} className={seen.swept ? 'page-still' : 'page-in'}>{children}</div>
}
