import { useEffect, useRef, useState, type ReactNode } from 'react'
import { canShow3D, useMotionLevel } from '@/lib/appearance'
import { imageUrl } from '@/lib/drive'
import { useContentOf } from '@/lib/site'
import { cn } from '@/lib/utils'
import { coverOf } from '../home/media'
import type { Kind } from './pages'

const STILL = import.meta.glob<string>('../../assets/mind/page-*.webp', { eager: true, query: '?url', import: 'default' })
/** Fetches the still pictures ahead, so a page never opens with an empty space. */
export const preloadStills = () => { for (const u of Object.values(STILL)) new Image().src = u }
const SPARE = ['/home/site.webp', '/art/wheel.webp', '/home/toolbox.webp', '/art/countdown.webp', '/art/timer.webp', '/art/collage.webp']
const FIRST = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'scroll', 'keydown'] as const
/** True once one 3D opening has run: the engine is ready, and the next ones start soon after the page change. */
let warm = false
/** The scene takes over from the still picture only when the page change has finished, so the two never compete. */
const AFTER_CHANGE = 1400
/** Sharp on small screens, and never more pixels than an ordinary computer can draw smoothly. */
export const sharpness = (w: number, h: number) => Math.min(devicePixelRatio || 1, 1.75, Math.max(.9, Math.sqrt(2.3e6 / Math.max(1, w * h))))

/** The top of a page: a large 3D scene about its subject that turns by itself, follows a drag and flies apart on scroll. */
export function Opening({ kind, children, className }: { kind: Kind; children: ReactNode; className?: string }) {
  const art = useRef<HTMLDivElement>(null), slot = useRef<HTMLDivElement>(null)
  const { still } = useMotionLevel(), creative = useContentOf('creative')
  const [on, setOn] = useState(false)
  const covers = kind === 'work' ? creative.map(coverOf).filter(Boolean).slice(0, 6).map((c) => imageUrl(c!, 640)!) : [], key = covers.join()

  useEffect(() => {
    if (still || !canShow3D()) return
    const el = art.current!, box = slot.current!
    let scene: Awaited<ReturnType<typeof import('./pages')['createPageScene']>> | null = null, dead = false, asked = false, seen = true, raf = 0, last = 0, clock = 0, turn = 0, push = 0, p = 0, live = 0, dpr = sharpness(el.clientWidth, el.clientHeight), slow = 0, mx = 0, my = 0, tx = 0, ty = 0, hold: number | null = null
    const size = () => scene?.size(box.clientWidth, box.clientHeight, dpr, innerWidth >= 1024 ? .6 : 1)
    const frame = (now: number) => {
      raf = 0; if (!scene || !seen || document.hidden) { last = 0; return }
      raf = requestAnimationFrame(frame)
      const gap = last ? now - last : 16; last = now
      slow = gap > 22 ? slow + 1 : Math.max(0, slow - .5); if (slow > 14 && dpr > .75) { dpr *= .8; slow = 0; size() }
      const dt = Math.min(.05, gap / 1000), away = Math.min(1, Math.max(0, scrollY / (el.clientHeight * .95)))
      live = Math.min(1, live + dt / 1.6); clock += dt * live; p += (away - p) * (1 - Math.exp(-dt * 10)); push *= Math.exp(-dt * 2.4); turn += (hold === null ? .22 * dt * live : 0) + push * dt
      mx += (tx - mx) * .06; my += (ty - my) * .06
      scene.draw(1, p, turn + p * 2.2, clock, mx, my)
    }
    const wake = () => { if (!raf && scene) raf = requestAnimationFrame(frame) }
    const load = async () => {
      if (asked || dead) return
      asked = true; for (const e of FIRST) removeEventListener(e, load)
      try {
        const m = await import('./pages')
        if (dead) return
        const made = await m.createPageScene(kind, covers, SPARE)
        if (dead) return made.dispose()
        scene = made; warm = true; box.append(made.canvas); made.canvas.addEventListener('webglcontextlost', lost); size(); scene.draw(1, p, turn, clock, 0, 0); setOn(true); wake()
      } catch { /* the still picture stays */ }
    }
    let idle = 0
    const settle = () => { idle = window.setTimeout(load, 1800) }
    if (warm) idle = window.setTimeout(load, AFTER_CHANGE); else { for (const e of FIRST) addEventListener(e, load, { passive: true }); if (document.readyState === 'complete') settle(); else addEventListener('load', settle, { once: true }) }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() }); io.observe(el)
    const move = (e: PointerEvent) => { if (hold !== null) { push = Math.max(-9, Math.min(9, (e.clientX - hold) * .5)); turn += (e.clientX - hold) * .006; hold = e.clientX } else if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1 } }
    const down = (e: PointerEvent) => { hold = e.clientX }, up = () => { hold = null }, lost = (e: Event) => { e.preventDefault(); if (!dead) { setOn(false); scene = null } }
    addEventListener('pointermove', move, { passive: true }); el.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('resize', size); document.addEventListener('visibilitychange', wake)
    return () => {
      dead = true; clearTimeout(idle); cancelAnimationFrame(raf); io.disconnect(); for (const e of FIRST) removeEventListener(e, load)
      removeEventListener('load', settle); removeEventListener('pointermove', move); el.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('resize', size); document.removeEventListener('visibilitychange', wake)
      scene?.canvas.removeEventListener('webglcontextlost', lost); scene?.dispose(); setOn(false)
    }
  }, [kind, still, key])

  return (
    <header className="opening">
      <div ref={art} aria-hidden className="opening-art" data-on={on || undefined}>
        <img src={STILL[`../../assets/mind/page-${kind}.webp`]} alt="" fetchPriority="high" decoding="async" draggable={false} />
        <div ref={slot} className="opening-3d" />
      </div>
      <div className={cn('wrap opening-words', className)}>{children}</div>
    </header>
  )
}
