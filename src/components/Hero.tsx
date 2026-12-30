import { motion, useScroll, useSpring, useTransform } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { useHome } from '@/lib/home'
import { useSite } from '@/lib/site'
import { safeHref } from '@/lib/utils'
import { IconArrow } from './Icons'
import { Magnetic } from './motion'

/** A link inside the site, or a normal link for anything else. */
export function GoTo({ url, className, children }: { url: string; className?: string; children: React.ReactNode }) {
  const u = safeHref(url)
  return u.startsWith('/') ? <Link to={u} className={className}>{children}</Link> : <a href={u} className={className} {...(u.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
}

const EASE = [0.16, 1, 0.3, 1] as const

/** The entrance: one sculpted S on an empty page, the name in large type, and one thing to press. The words are there at once; only the S arrives. */
export function Hero() {
  const { hero } = useHome()
  const { announcement: ann } = useSite().bundle.settings
  const m = useMotionLevel()
  const section = useRef<HTMLElement>(null)
  const { scrollYProgress: p } = useScroll({ target: section, offset: ['start start', 'end start'] })
  const lift = useTransform(p, [0, 1], [0, -90 * m.amount]), turn = useTransform(p, [0, 1], [0, 9 * m.amount])
  // The sculpture leans a little toward the pointer
  const rx = useSpring(0, { stiffness: 50, damping: 18 }), ry = useSpring(0, { stiffness: 50, damping: 18 })
  const words = hero.headline.trim().split(/\s+/)
  const lines = words.length > 1 ? [words[0], words.slice(1).join(' ')] : words
  const [arrived, setArrived] = useState(m.still)
  useEffect(() => { const r = requestAnimationFrame(() => setArrived(true)); return () => cancelAnimationFrame(r) }, [])

  return (
    <section ref={section} aria-label="Introduction" className="hero relative overflow-hidden" onPointerMove={(e) => { if (e.pointerType !== 'mouse' || m.still) return; ry.set((e.clientX / innerWidth - 0.5) * 16); rx.set((0.5 - e.clientY / innerHeight) * 10) }}>
      <div className="wrap hero-grid">
        <motion.div aria-hidden className="hero-art" style={m.still ? undefined : { y: lift, rotate: turn }}>
          <motion.div className="hero-s" initial={false} animate={arrived ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.94 }} transition={{ duration: 1.3, ease: EASE }} style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100 }} />
        </motion.div>
        <div className="hero-words">
          <h1 aria-label={hero.headline} className="hero-name">
            {lines.map((l, i) => <span key={i} aria-hidden className="block">{l}</span>)}
          </h1>
          <p className="mt-5 text-[1.25rem] font-[540] leading-[1.3] tracking-[-0.025em] lg:mt-8 lg:text-[1.55rem]">{hero.subtitle}</p>
          <p className="mt-2.5 max-w-[33ch] text-[1.0625rem] leading-[1.55] muted lg:text-[1.2rem]">{hero.description}</p>
          <div className="mt-8 flex flex-col gap-x-9 gap-y-2 sm:flex-row sm:items-center lg:mt-11">
            {hero.primary.label && <Magnetic><GoTo url={hero.primary.url} className="btn btn-primary btn-lg max-sm:w-full">{hero.primary.label}</GoTo></Magnetic>}
            {hero.secondary.label && <GoTo url={hero.secondary.url} className="more group max-sm:justify-center">{hero.secondary.label}<IconArrow className="transition-transform duration-300 group-hover:translate-x-1" /></GoTo>}
          </div>
          {ann.enabled && ann.text && <p className="mt-6 max-w-[40ch] text-[15px] leading-[1.5] muted lg:mt-10">{ann.link ? <GoTo url={ann.link} className="inline-block py-1 underline decoration-[var(--faint)] underline-offset-[5px] hover:text-[var(--fg)]">{ann.text}</GoTo> : ann.text}</p>}
        </div>
      </div>
    </section>
  )
}
