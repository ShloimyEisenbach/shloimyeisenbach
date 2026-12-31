import { useEffect, useRef, useState, type ReactNode } from 'react'
import { canShow3D, quick3D, start3D, useMotionLevel } from '@/lib/appearance'
import { coverUrl } from '@/lib/drive'
import { useContentOf } from '@/lib/site'
import { cn } from '@/lib/utils'
import { coverOf } from '../home/media'
import { untilSwept } from '../Shell'
import type { Kind, PageScene } from './pages'

const STILL = import.meta.glob<string>('../../assets/mind/page-*.webp', { eager: true, query: '?url', import: 'default' })
/** Fetches the still pictures ahead, so a page never opens with an empty space. */
export const preloadStills = () => { for (const u of Object.values(STILL)) new Image().src = u }
const SPARE = ['/home/site.webp', '/art/wheel.webp', '/home/toolbox.webp', '/art/countdown.webp', '/art/timer.webp', '/art/collage.webp']
/** Sharp on small screens, and never more pixels than an ordinary computer can draw smoothly. */
export const sharpness = (w: number, h: number) => Math.min(devicePixelRatio || 1, 1.75, Math.max(.9, Math.sqrt(2.3e6 / Math.max(1, w * h))))

/** The top of a page: a large 3D scene about its subject that turns by itself, follows a drag and flies apart on scroll. */
export function Opening({ kind, children, className }: { kind: Kind; children: ReactNode; className?: string }) {
  const art = useRef<HTMLDivElement>(null), slot = useRef<HTMLDivElement>(null)
  const { still } = useMotionLevel(), creative = useContentOf('creative')
  const [on, setOn] = useState(false)
  const covers = kind === 'work' ? creative.map(coverOf).filter(Boolean).slice(0, 6).map((c) => coverUrl(c!, 640)!) : [], key = covers.join()

  const list = useRef(covers), live3d = useRef<PageScene | null>(null)
  list.current = covers
  useEffect(() => { live3d.current?.covers(list.current) }, [key])

  useEffect(() => {
    if (still || !canShow3D()) return
    const el = art.current!, box = slot.current!
    let scene: PageScene | null = null, dead = false, seen = true, raf = 0, last = 0, clock = 0, turn = 0, push = 0, p = 0, live = 0, dpr = sharpness(el.clientWidth, el.clientHeight), slow = 0, mx = 0, my = 0, tx = 0, ty = 0, hold: number | null = null
    const size = () => scene?.size(box.clientWidth, box.clientHeight, dpr, innerWidth >= 1024 ? .6 : 1)
    const frame = (now: number) => {
      raf = 0; if (!scene || !seen || document.hidden) { last = 0; return }
      raf = requestAnimationFrame(frame)
      const gap = last ? now - last : 16; last = now
      slow = gap > 22 ? slow + 1 : Math.max(0, slow - .5); if (slow > 14 && dpr > .75) { dpr *= .8; slow = 0; size() }
      const dt = Math.min(.05, gap / 1000), away = Math.min(1, Math.max(0, scrollY / (el.clientHeight * .95)))
      live = Math.min(1, live + dt / 1.1); clock += dt * live; p += (away - p) * (1 - Math.exp(-dt * 10)); push *= Math.exp(-dt * 2.4); turn += (hold === null ? .22 * dt * live : 0) + push * dt
      mx += (tx - mx) * .06; my += (ty - my) * .06
      scene.draw(1, p, turn + p * 2.2, clock, mx, my)
    }
    const wake = () => { if (!raf && scene) raf = requestAnimationFrame(frame) }
    const load = async () => {
      try {
        const files = import('./pages')
        // The files download at once; the scene itself waits until the sticky notes of the page change are gone
        await new Promise((r) => setTimeout(r, untilSwept()))
        const m = await files
        if (dead) return
        const made = await m.pageScene(kind, list.current, SPARE)
        if (dead) return
        scene = live3d.current = made; made.covers(list.current); box.append(made.canvas); made.canvas.addEventListener('webglcontextlost', lost); size(); scene.draw(1, p, turn, clock, 0, 0); setOn(true); wake()
        if (quick3D()) later = window.setTimeout(() => m.prepareScenes(list.current, SPARE), 1500)
      } catch { /* the still picture stays */ }
    }
    let later = 0
    // The still picture is painted first
    let cancel = () => {}
    const first = requestAnimationFrame(() => { cancel = start3D(load, 0) })
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() }); io.observe(el)
    const move = (e: PointerEvent) => { if (hold !== null) { push = Math.max(-9, Math.min(9, (e.clientX - hold) * .5)); turn += (e.clientX - hold) * .006; hold = e.clientX } else if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1 } }
    const down = (e: PointerEvent) => { hold = e.clientX }, up = () => { hold = null }, lost = (e: Event) => { e.preventDefault(); if (!dead) { setOn(false); scene = live3d.current = null } }
    addEventListener('pointermove', move, { passive: true }); el.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('resize', size); document.addEventListener('visibilitychange', wake)
    return () => {
      dead = true; clearTimeout(later); cancelAnimationFrame(first); cancel(); cancelAnimationFrame(raf); io.disconnect()
      removeEventListener('pointermove', move); el.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('resize', size); document.removeEventListener('visibilitychange', wake)
      scene?.canvas.removeEventListener('webglcontextlost', lost); scene?.canvas.remove(); live3d.current = null; setOn(false)
    }
  }, [kind, still])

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
