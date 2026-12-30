import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { useHome } from '@/lib/home'
import { useSite } from '@/lib/site'
import { safeHref } from '@/lib/utils'
import { Magnetic } from './motion'
import { Starfield } from './Starfield'

/** A link inside the site, or a normal link for anything else. */
export function GoTo({ url, className, children }: { url: string; className?: string; children: React.ReactNode }) {
  const u = safeHref(url)
  return u.startsWith('/') ? <Link to={u} className={className}>{children}</Link> : <a href={u} className={className} {...(u.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
}

/**
 * The entrance. The name arrives letter by letter in liquid chrome over drifting particles, while the words and
 * buttons are there from the first moment. Nothing is pinned: scrolling just moves on, and the particles rush past.
 */
export function Hero() {
  const { hero } = useHome()
  const { announcement: ann } = useSite().bundle.settings
  const m = useMotionLevel()
  const section = useRef<HTMLElement>(null)
  const { scrollYProgress: p } = useScroll({ target: section, offset: ['start start', 'end start'] })
  const speed = useRef(0)
  useMotionValueEvent(p, 'change', (v) => { speed.current = Math.min(1, v * 1.4) * m.amount })
  const y = useTransform(p, [0, 1], [0, 90 * m.amount])
  const scale = useTransform(p, [0, 1], [1, 1 - 0.08 * m.amount])
  const words = hero.headline.trim().split(/\s+/)
  const lines = words.length > 1 ? [words[0], words.slice(1).join(' ')] : words

  // pointer-driven highlight across the chrome letters
  const shift = useSpring(0, { stiffness: 40, damping: 20 })
  // The particles start a moment later, so the words and buttons are never kept waiting
  const [sky, setSky] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSky(true), innerWidth < 1024 ? 1200 : 200); return () => clearTimeout(t) }, [])
  const [arrived, setArrived] = useState(m.still)
  useEffect(() => { const r = requestAnimationFrame(() => setArrived(true)); return () => cancelAnimationFrame(r) }, [])

  return (
    <section ref={section} aria-label="Introduction" className="relative overflow-hidden" onPointerMove={(e) => { if (e.pointerType === 'mouse' && !m.still) shift.set((e.clientX / innerWidth - 0.5) * 240) }}>
      {m.particles > 0 && sky && <Starfield density={m.particles} speed={speed} still={m.still} />}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_40%_45%,color-mix(in_srgb,var(--accent-2)_12%,transparent),transparent_70%)]" />
      <div className="wrap relative flex min-h-[min(58svh,560px)] flex-col justify-end gap-7 pb-10 pt-28 lg:min-h-[min(56svh,620px)] lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:pb-14">
        <motion.div className="origin-bottom-left" style={m.still ? undefined : { y, scale }}>
          <h1 aria-label={hero.headline} className="display select-none text-[clamp(1.85rem,min(10.9vw,16.8svh),9.4rem)] uppercase">
            {lines.map((line, li) => <ChromeLine key={li} text={line} line={li} arrived={arrived} shift={shift} still={m.still} />)}
          </h1>
        </motion.div>
        <div className="max-w-[31rem] lg:max-w-[27rem] lg:pb-2">
          <p className="text-balance text-[clamp(1.2rem,1.55vw,1.5rem)] font-[600] leading-[1.2] tracking-[-0.03em]">{hero.subtitle}</p>
          <p className="mt-3 text-[17px] leading-[1.5] muted">{hero.description}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {hero.primary.label && <Magnetic><GoTo url={hero.primary.url} className="btn btn-primary">{hero.primary.label}</GoTo></Magnetic>}
            {hero.secondary.label && <Magnetic><GoTo url={hero.secondary.url} className="btn btn-ghost">{hero.secondary.label}</GoTo></Magnetic>}
          </div>
          {ann.enabled && ann.text && <p className="mt-5 text-[14px] leading-snug muted">{ann.link ? <GoTo url={ann.link} className="inline-block py-1 underline decoration-[var(--faint)] underline-offset-4 hover:text-[var(--fg)]">{ann.text}</GoTo> : ann.text}</p>}
        </div>
      </div>
    </section>
  )
}

/** One line of the name: letters arrive in a stagger; the chrome gradient stays continuous across letters. */
function ChromeLine({ text, line, arrived, shift, still }: { text: string; line: number; arrived: boolean; shift: MotionValue<number>; still: boolean }) {
  const row = useRef<HTMLSpanElement>(null)
  const [geo, setGeo] = useState<{ w: number; xs: number[] }>({ w: 0, xs: [] })
  useLayoutEffect(() => {
    const measure = () => {
      const el = row.current
      if (!el) return
      const kids = [...el.querySelectorAll<HTMLElement>('[data-l]')]
      setGeo({ w: el.offsetWidth, xs: kids.map((k) => k.offsetLeft) })
    }
    measure()
    document.fonts?.ready.then(measure)
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [text])
  return (
    <span aria-hidden className={line ? '-mt-[0.06em] block pb-[0.06em]' : 'block pb-[0.06em]'}>
      <span ref={row} className="chrome-sweep relative inline-block whitespace-nowrap" data-text={text} style={{ ['--sweep-delay' as string]: `${0.9 + line * 0.25}s` }}>
        {[...text].map((ch, i) => <Letter key={i} ch={ch} delay={0.05 + line * 0.14 + i * 0.03} shown={arrived || still} w={geo.w} x={geo.xs[i] ?? 0} shift={shift} />)}
      </span>
    </span>
  )
}

function Letter({ ch, delay, shown, w, x, shift }: { ch: string; delay: number; shown: boolean; w: number; x: number; shift: MotionValue<number> }) {
  const pos = useTransform(shift, (s) => `${s - x - 60}px`)
  return (
    <motion.span data-l className="inline-block" initial={false}
      animate={shown ? { opacity: 1, y: '0em', rotateX: 0, filter: 'blur(0px)' } : { opacity: 0, y: '0.3em', rotateX: -60, filter: 'blur(12px)' }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay }} style={{ transformPerspective: 800 }}>
      <motion.span className="chrome-text inline-block" style={{ backgroundSize: w ? `${w * 2.2}px 100%` : undefined, backgroundPositionX: pos }}>
        {ch === ' ' ? '\u00a0' : ch}
      </motion.span>
    </motion.span>
  )
}
