import { animate, motion, motionValue, useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { cn } from '@/lib/utils'

/**
 * How visible the navigation logo is (0–1). On the homepage the hero name shrinks into the logo,
 * so the hero drives this; everywhere else it stays at 1.
 */
export const navLogo = motionValue(1)

/** True while the element is on (or near) the screen: used to pause canvases, videos and 3D. */
export function useOnScreen<T extends Element>(ref: React.RefObject<T | null>, margin = '0px') {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, margin])
  return on
}

/** A soft light that follows the cursor across the whole site (mouse only, paused when the tab is hidden). */
export function CursorLight() {
  const m = useMotionLevel()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!m.cursorLight) return
    let x = innerWidth / 2, y = innerHeight / 3, tx = x, ty = y, raf = 0, running = false
    const loop = () => {
      x += (tx - x) * 0.12; y += (ty - y) * 0.12
      ref.current?.style.setProperty('transform', `translate3d(${x - 300}px, ${y - 300}px, 0)`)
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.5) raf = requestAnimationFrame(loop); else running = false
    }
    const on = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      tx = e.clientX; ty = e.clientY
      if (ref.current) ref.current.style.opacity = '1'
      if (!running) { running = true; raf = requestAnimationFrame(loop) }
    }
    addEventListener('pointermove', on, { passive: true })
    return () => { removeEventListener('pointermove', on); cancelAnimationFrame(raf) }
  }, [m.cursorLight])
  if (!m.cursorLight) return null
  return <div ref={ref} aria-hidden className="cursor-light pointer-events-none fixed left-0 top-0 z-[1] h-[600px] w-[600px] rounded-full opacity-0 transition-opacity duration-700" />
}

/**
 * The ambient light behind everything. It shifts and cools as you scroll; the change is written onto this one
 * layer (not the whole page), so scrolling never makes the browser restyle every element.
 */
export function ScrollVars() {
  const { pathname } = useLocation()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const set = () => {
      raf = 0
      const max = document.documentElement.scrollHeight - innerHeight
      const p = max > 0 ? Math.min(1, scrollY / max) : 0
      el.style.translate = `0 ${(-12 * p).toFixed(3)}vmax`
      el.style.filter = `hue-rotate(${(40 * p).toFixed(1)}deg)`
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(set) }
    set()
    addEventListener('scroll', on, { passive: true })
    addEventListener('resize', on)
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [pathname])
  return <div ref={ref} aria-hidden className="ambient" />
}

/** Counts up to a real number when it scrolls into view. */
export function CountUp({ value, className, suffix = '' }: { value: number; className?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' })
  const reduce = useReducedMotion()
  const [n, setN] = useState(reduce ? value : 0)
  useEffect(() => {
    if (!inView || reduce) { setN(value); return }
    const c = animate(0, value, { duration: 1.6, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setN(Math.round(v)) })
    return () => c.stop()
  }, [inView, value, reduce])
  return <span ref={ref} className={cn('tabular-nums', className)} aria-label={`${value}${suffix}`}>{n}{suffix}</span>
}

/** Image reveal: the frame wipes open from the bottom as it enters the screen. */
export function RevealMask({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={cn('overflow-hidden', className)}
      initial={reduce ? false : { clipPath: 'inset(100% 0% 0% 0% round 24px)' }}
      whileInView={{ clipPath: 'inset(0% 0% 0% 0% round 24px)' }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 1.2, ease: [0.76, 0, 0.24, 1], delay }}>
      <motion.div className="h-full w-full" initial={reduce ? false : { scale: 1.18 }} whileInView={{ scale: 1 }} viewport={{ once: true, margin: '0px 0px -8% 0px' }} transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1], delay }}>{children}</motion.div>
    </motion.div>
  )
}

/** Loads a heavy component (3D) only when its section is about to scroll into view. */
export function useNearViewport<T extends Element>(ref: React.RefObject<T | null>, margin = '600px') {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, margin, near])
  return near
}
