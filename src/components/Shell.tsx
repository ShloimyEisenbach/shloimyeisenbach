import Lenis from 'lenis'
import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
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

/** Page transition: the new page is there at once and settles into place. Nothing waits for the old one to leave. */
export function PageTransition({ children }: { children: ReactNode }) {
  const loc = useLocation()
  return <div key={loc.pathname.split('/').slice(0, 3).join('/')} className="page-in">{children}</div>
}
