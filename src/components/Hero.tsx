import { motion, useMotionValue, useScroll, useSpring, useTransform, useReducedMotion } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { FieldBackground } from './FieldBackground'
import { Magnetic, RevealText } from './motion'

/** The signature moment: the name in liquid chrome. The highlight follows the pointer across the letters. */
export function Hero({ name, tagline }: { name: string; tagline: string }) {
  const ref = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '28%'])
  const opacity = useTransform(scrollYProgress, [0, 0.75], [1, 0])
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.94])
  const mx = useMotionValue(0.5)
  const sx = useSpring(mx, { stiffness: 60, damping: 18 })
  const bgPos = useTransform(sx, [0, 1], ['100% 50%', '0% 50%'])
  const [first, ...rest] = name.split(' ')
  const last = rest.join(' ')
  const letters = (word: string, offset: number) => word.split('').map((ch, i) => (
    <motion.span key={i} className="inline-block" initial={reduce ? false : { y: '110%', rotateX: -70, opacity: 0 }} animate={{ y: '0%', rotateX: 0, opacity: 1 }}
      transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.25 + (offset + i) * 0.045 }}>{ch}</motion.span>
  ))
  return (
    <section ref={ref} className="relative flex min-h-[100svh] items-end overflow-hidden pb-[12vh] pt-32"
      onPointerMove={(e) => mx.set(e.clientX / window.innerWidth)}>
      <FieldBackground />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[var(--bg)] to-transparent" />
      <motion.div className="wrap relative" style={reduce ? undefined : { y, opacity, scale }}>
        <h1 aria-label={name} className="display select-none text-[clamp(3.6rem,15.5vw,15rem)] uppercase [perspective:800px]">
          <motion.span aria-hidden className="chrome-text block overflow-hidden pb-[0.06em]" style={{ backgroundPosition: bgPos as never }}>{letters(first, 0)}</motion.span>
          <motion.span aria-hidden className="chrome-text -mt-[0.06em] block overflow-hidden pb-[0.06em]" style={{ backgroundPosition: bgPos as never }}>{letters(last, first.length)}</motion.span>
        </h1>
        <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <RevealText as="p" text={tagline} delay={0.9} className="max-w-[24ch] text-[clamp(1.3rem,2.4vw,2rem)] font-[520] leading-[1.15] tracking-[-0.03em]" />
          <motion.div className="flex gap-3" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
            <Magnetic><Link to="/projects" className="btn btn-primary">See my work</Link></Magnetic>
            <Magnetic><Link to="/tools" className="btn btn-ghost">Free tools</Link></Magnetic>
          </motion.div>
        </div>
      </motion.div>
    </section>
  )
}
