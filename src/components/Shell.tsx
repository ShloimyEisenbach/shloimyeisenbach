import Lenis from 'lenis'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { prefersReducedMotion } from '@/lib/utils'

let lenis: Lenis | null = null
export const getLenis = () => lenis

export function SmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion() || matchMedia('(pointer: coarse)').matches) return
    lenis = new Lenis({ lerp: 0.16, wheelMultiplier: 1 }) // close behind the wheel, so it feels smooth but never late
    // keep GSAP ScrollTrigger (if a page uses it) in step with the smoothed scroll
    import('gsap/ScrollTrigger').then(({ ScrollTrigger }) => lenis?.on('scroll', ScrollTrigger.update)).catch(() => {})
    let raf = 0
    const loop = (t: number) => { lenis?.raf(t); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); lenis = null }
  }, [])
  return null
}

export function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { lenis ? lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0) }, [pathname])
  return null
}

/** Page transition: outgoing page fades, a silver curtain sweeps, incoming page rises. */
export function PageTransition({ children }: { children: ReactNode }) {
  const loc = useLocation()
  const reduce = useReducedMotion()
  const key = loc.pathname.split('/').slice(0, 3).join('/')
  if (reduce) return <>{children}</>
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={key} initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

/** The first-visit loading screen was removed in V2 (no forced loading screens); the hero's entrance replaces it. */
export const introDelay = () => 0
