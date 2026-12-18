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
    lenis = new Lenis({ duration: 1.1, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) })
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

// Decided once per page load, so the homepage can wait for the intro before animating the name
const introThisLoad = (() => { try { return !sessionStorage.getItem('se:intro') && !prefersReducedMotion() } catch { return false } })()
/** Seconds until the first-visit intro has lifted (0 when it isn't shown). */
export const introDelay = () => (introThisLoad && performance.now() < 4000 ? 1.75 : 0)

/** First-visit intro: the name draws itself in chrome, once per session. */
export function Loader({ name }: { name: string }) {
  const [show, setShow] = useState(introThisLoad)
  useEffect(() => {
    if (!show) return
    sessionStorage.setItem('se:intro', '1')
    const t = setTimeout(() => setShow(false), 1500)
    return () => clearTimeout(t)
  }, [show])
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-[200] grid place-items-center bg-black" exit={{ clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: 0.8, ease: [0.76, 0, 0.24, 1] }} aria-hidden>
          <div className="w-[min(80vw,560px)]">
            <motion.div className="display text-[clamp(1.8rem,5vw,3rem)] text-white" initial={{ opacity: 0, letterSpacing: '0.1em' }} animate={{ opacity: 1, letterSpacing: '-0.04em' }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}>{name}</motion.div>
            <div className="mt-5 h-px w-full bg-white/10"><motion.div className="h-px bg-gradient-to-r from-white/0 via-white to-white/0" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 1.2, ease: [0.65, 0, 0.35, 1] }} /></div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
