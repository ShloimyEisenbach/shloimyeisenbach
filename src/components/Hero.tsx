import { motion, useMotionValue, useScroll, useSpring, useTransform, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FieldBackground } from './FieldBackground'
import { Magnetic } from './motion'
import { introDelay } from './Shell'

/** The signature moment: the name in liquid chrome. The highlight follows the pointer across the letters. */
export function Hero({ name, tagline }: { name: string; tagline: string }) {
  const ref = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  // Scrolling away: the two names drift apart, soften and fade — like a camera pulling focus
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '18%'])
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, 0])
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.96])
  const splitL = useTransform(scrollYProgress, [0, 1], ['0vw', '-14vw'])
  const splitR = useTransform(scrollYProgress, [0, 1], ['0vw', '14vw'])
  const blur = useTransform(scrollYProgress, [0.15, 0.85], ['blur(0px)', 'blur(8px)'])
  // The chrome highlight sweeps across once on arrival, then follows the pointer
  const mx = useMotionValue(reduce ? 0.5 : 0)
  const sx = useSpring(mx, { stiffness: 40, damping: 20 })
  const bgPos = useTransform(sx, [0, 1], ['100% 50%', '0% 50%'])
  const wait = useRef(introDelay()).current
  useEffect(() => { if (reduce) return; const t = setTimeout(() => mx.set(0.62), (wait + 0.5) * 1000); return () => clearTimeout(t) }, [reduce, mx])
  const [first, ...rest] = name.split(' ')
  const last = rest.join(' ')
  // Arrival: each name comes into focus from a soft, wide blur and settles into tight spacing
  // (Driven by state, because the page transition turns off first-render animations)
  const [shown, setShown] = useState(!!reduce)
  useEffect(() => { const r = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(r) }, [])
  const arrive = (i: number) => ({
    initial: false as const,
    animate: shown ? { opacity: 1, filter: 'blur(0px)', letterSpacing: '-0.055em', y: '0em' } : { opacity: 0, filter: 'blur(22px)', letterSpacing: '0.06em', y: '0.18em' },
    transition: { duration: 1.8, ease: [0.22, 1, 0.36, 1] as const, delay: wait + 0.15 + i * 0.18 },
  })
  return (
    <section ref={ref} className="relative flex min-h-[100svh] items-end overflow-hidden pb-[12vh] pt-32"
      onPointerMove={(e) => mx.set(e.clientX / window.innerWidth)}>
      <FieldBackground />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[var(--bg)] to-transparent" />
      <motion.div className="wrap relative" style={reduce ? undefined : { y, opacity, scale }}>
        <h1 aria-label={name} className="display select-none text-[clamp(3.6rem,15.5vw,15rem)] uppercase">
          <motion.span aria-hidden className="block pb-[0.06em]" style={reduce ? undefined : { x: splitL, filter: blur }}>
            <motion.span className="chrome-text inline-block" style={{ backgroundPosition: bgPos as never }} {...arrive(0)}>{first}</motion.span>
          </motion.span>
          <motion.span aria-hidden className="-mt-[0.06em] block pb-[0.06em]" style={reduce ? undefined : { x: splitR, filter: blur }}>
            <motion.span className="chrome-text inline-block" style={{ backgroundPosition: bgPos as never }} {...arrive(1)}>{last}</motion.span>
          </motion.span>
        </h1>
        <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <motion.p initial={false} animate={shown ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: 14, filter: 'blur(8px)' }} transition={{ delay: wait + 0.9, duration: 1.1, ease: [0.22, 1, 0.36, 1] }} className="max-w-[24ch] text-[clamp(1.3rem,2.4vw,2rem)] font-[520] leading-[1.15] tracking-[-0.03em]">{tagline}</motion.p>
          <motion.div className="flex gap-3" initial={false} animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }} transition={{ delay: wait + 1.3, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
            <Magnetic><Link to="/projects" className="btn btn-primary">See my work</Link></Magnetic>
            <Magnetic><Link to="/tools" className="btn btn-ghost">Free tools</Link></Magnetic>
          </motion.div>
        </div>
      </motion.div>
    </section>
  )
}
