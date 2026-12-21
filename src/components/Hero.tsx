import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMotionLevel } from '@/lib/appearance'
import { navLogo } from './fx'
import { Magnetic } from './motion'
import { Starfield } from './Starfield'

/** Scroll position (px) where the pinned hero ends; the nav stays visible until then. */
export let heroEnd = 0

/**
 * The cinematic entrance.
 * Load: letters arrive one by one, a metallic highlight crosses the name, particles drift and react to the pointer.
 * Scroll (pinned): the name shrinks into the nav logo, particles rush toward you, the tagline appears one sentence at a time.
 */
export function Hero({ name, tagline }: { name: string; tagline: string }) {
  const m = useMotionLevel()
  const section = useRef<HTMLElement>(null)
  const nameRef = useRef<HTMLDivElement>(null)
  const pinned = !m.still
  const { scrollYProgress: p } = useScroll({ target: section, offset: ['start start', 'end end'] })
  const speed = useRef(0)
  useMotionValueEvent(p, 'change', (v) => { speed.current = Math.min(1, v * 1.6) * m.amount })

  // Where the name has to travel to land on the nav logo
  const [to, setTo] = useState({ x: 0, y: 0, s: 0.12 })
  useLayoutEffect(() => {
    if (!pinned) return
    const measure = () => {
      const logo = document.getElementById('nav-logo'), el = nameRef.current
      if (!logo || !el) return
      const a = el.getBoundingClientRect(), b = logo.getBoundingClientRect()
      const top = a.top + (scrollY - (section.current?.offsetTop ?? 0)) // as if not scrolled
      setTo({ x: b.left - a.left, y: b.top - top, s: Math.max(0.05, b.height / a.height * 1.9) })
      heroEnd = (section.current?.offsetTop ?? 0) + (section.current?.offsetHeight ?? 0) - innerHeight
    }
    measure()
    const t = setTimeout(measure, 400)
    addEventListener('resize', measure)
    return () => { clearTimeout(t); removeEventListener('resize', measure) }
  }, [pinned, name])
  useEffect(() => {
    if (!pinned) { navLogo.set(1); return }
    navLogo.set(p.get() > 0.5 ? 1 : 0)
    return () => { navLogo.set(1); heroEnd = 0 }
  }, [pinned, p])
  useMotionValueEvent(p, 'change', (v) => { if (pinned) navLogo.set(Math.min(1, Math.max(0, (v - 0.4) / 0.12))) })

  const sp = useSpring(p, { stiffness: 120, damping: 28, mass: 0.4 })
  const x = useTransform(sp, [0, 0.5], [0, to.x])
  const y = useTransform(sp, [0, 0.5], [0, to.y])
  const scale = useTransform(sp, [0, 0.5], [1, to.s])
  const nameOpacity = useTransform(sp, [0.4, 0.52], [1, 0])
  const cueOpacity = useTransform(p, [0, 0.08], [1, 0])

  const sentences = tagline.split(/(?<=[.!?])\s+/).filter(Boolean)
  const [first, ...rest] = name.split(' ')
  const lines = [first, rest.join(' ')].filter(Boolean)

  // pointer-driven highlight across the chrome letters
  const shift = useSpring(0, { stiffness: 40, damping: 20 })
  const [arrived, setArrived] = useState(m.still)
  useEffect(() => { const r = requestAnimationFrame(() => setArrived(true)); return () => cancelAnimationFrame(r) }, [])

  return (
    <section ref={section} aria-label="Introduction" className={pinned ? 'relative h-[240vh]' : 'relative'}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') shift.set((e.clientX / innerWidth - 0.5) * 240) }}>
      <motion.div className={pinned ? 'sticky top-0 h-[100svh] overflow-hidden' : 'relative min-h-[100svh] overflow-hidden'}>
        {m.particles > 0 && <Starfield density={m.particles} speed={speed} still={m.still} />}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_45%,color-mix(in_srgb,var(--accent-2)_14%,transparent),transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[var(--bg)] to-transparent" />

        <div className="wrap relative flex h-full flex-col justify-end pb-[14vh] pt-32 [@media(max-height:559px)]:pb-[8vh] [@media(max-height:559px)]:pt-20">
          <motion.div ref={nameRef} className="origin-top-left will-change-transform" style={pinned ? { x, y, scale, opacity: nameOpacity } : undefined}>
            <h1 aria-label={name} className="display select-none text-[clamp(2.6rem,min(15.5vw,24svh),15rem)] uppercase">
              {lines.map((line, li) => <ChromeLine key={li} text={line} line={li} arrived={arrived} shift={shift} still={m.still} />)}
            </h1>
          </motion.div>

          {/* Before scrolling: actions and the scroll cue. Without motion: the tagline sits here too. */}
          <motion.div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between" style={pinned ? { opacity: cueOpacity } : undefined}>
            {!pinned ? <p className="max-w-[24ch] text-[clamp(1.3rem,2.4vw,2rem)] font-[520] leading-[1.15] tracking-[-0.03em]">{tagline}</p> : <span />}
            <motion.div className="flex gap-3" initial={false} animate={arrived ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }} transition={{ delay: 1.4, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
              <Magnetic><Link to="/projects" className="btn btn-primary">See my work</Link></Magnetic>
              <Magnetic><Link to="/tools" className="btn btn-ghost">Free tools</Link></Magnetic>
            </motion.div>
          </motion.div>
        </div>

        {pinned && (
          <>
            <motion.div aria-hidden className="absolute bottom-7 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[11px] uppercase tracking-[0.25em] muted" style={{ opacity: cueOpacity }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2, duration: 1 }}>
              <span className="scroll-cue relative block h-10 w-[2px] overflow-hidden rounded-full bg-[var(--line)]" />
              Scroll
            </motion.div>
            {/* The tagline, one sentence at a time, while particles rush past */}
            <div className="pointer-events-none absolute inset-0 grid place-items-center px-6">
              <p className="text-center text-[clamp(1.8rem,min(6.4vw,11svh),6rem)] font-[620] leading-[1.02] tracking-[-0.05em]">
                {sentences.map((s, i) => <Sentence key={i} text={s} p={p} i={i} n={sentences.length} />)}
              </p>
            </div>
          </>
        )}
      </motion.div>
    </section>
  )
}

function Sentence({ text, p, i, n }: { text: string; p: MotionValue<number>; i: number; n: number }) {
  const start = 0.5 + (i / n) * 0.3, end = start + 0.3 / n
  const opacity = useTransform(p, [start, end], [0, 1])
  const y = useTransform(p, [start, end], [40, 0])
  const blur = useTransform(p, [start, end], ['blur(14px)', 'blur(0px)'])
  return <motion.span className={i === n - 1 ? 'liquid-metal block' : 'block'} style={{ opacity, y, filter: blur }}>{text}</motion.span>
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
        {[...text].map((ch, i) => <Letter key={i} ch={ch} delay={0.1 + line * 0.22 + i * 0.045} shown={arrived || still} w={geo.w} x={geo.xs[i] ?? 0} shift={shift} />)}
      </span>
    </span>
  )
}

function Letter({ ch, delay, shown, w, x, shift }: { ch: string; delay: number; shown: boolean; w: number; x: number; shift: MotionValue<number> }) {
  const pos = useTransform(shift, (s) => `${s - x - 60}px`)
  return (
    <motion.span data-l className="inline-block" initial={false}
      animate={shown ? { opacity: 1, y: '0em', rotateX: 0, filter: 'blur(0px)' } : { opacity: 0, y: '0.35em', rotateX: -70, filter: 'blur(12px)' }}
      transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay }} style={{ transformPerspective: 800 }}>
      <motion.span className="chrome-text inline-block" style={{ backgroundSize: w ? `${w * 2.2}px 100%` : undefined, backgroundPositionX: pos }}>
        {ch === ' ' ? '\u00a0' : ch}
      </motion.span>
    </motion.span>
  )
}
