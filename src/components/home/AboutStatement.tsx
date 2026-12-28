import { motion, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAppearance, useMotionLevel } from '@/lib/appearance'
import { enabledTools } from '@/lib/catalog'
import { useContentOf, useSite } from '@/lib/site'
import { imageUrl } from '@/lib/drive'
import { CountUp } from '../fx'
import { VelocityMarquee } from '../motion'
import { DiscoveryButton } from '../Discovery'

/** A large statement that lights up word by word as you scroll (and dims again on the way back up). */
export function AboutStatement() {
  const { bundle } = useSite()
  const st = bundle.settings
  const a = useAppearance()
  const m = useMotionLevel()
  const text = (a.about_statement || st.intro).trim()
  const words = text.split(/\s+/)
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start 35%', 'end end'] })
  const lightX = useTransform(p, [0, 1], ['15%', '85%'])
  const lightY = useTransform(p, [0, 1], ['70%', '30%'])
  const light = useTransform([lightX, lightY] as never, ([x, y]: string[]) => `radial-gradient(45% 55% at ${x} ${y}, color-mix(in srgb, var(--accent-2) 18%, transparent), transparent 70%)`)
  const tail = useTransform(p, [0.72, 0.85], [0, 1])
  const tailY = useTransform(p, [0.72, 0.85], [24, 0])
  const portraitY = useTransform(p, [0, 1], ['12%', '-12%'])
  const portraitScale = useTransform(p, [0, 1], [1.12, 1])
  const portrait = st.portrait_url
  const creative = useContentOf('creative')
  const years = bundle.timeline.length ? new Date().getFullYear() - Number(bundle.timeline.map((t) => t.date.slice(0, 4)).sort()[0]) : 0
  const stats = [
    { n: bundle.projects.length, label: bundle.projects.length === 1 ? 'Project' : 'Projects' },
    { n: enabledTools(bundle).length, label: 'Free tools' },
    { n: creative.length, label: 'Creative pieces' },
    { n: years, label: years === 1 ? 'Year on the timeline' : 'Years on the timeline' },
  ].filter((s) => s.n > 0)
  const pinned = !m.still

  return (
    <>
    <section ref={ref} aria-label="About" className={pinned ? 'relative h-[220vh]' : 'relative py-[14vh]'}>
      <div className={pinned ? 'sticky top-0 flex h-[100svh] items-center overflow-hidden' : 'relative'}>
        {pinned && m.effects && <motion.div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: light }} />}
        <div className="wrap relative grid items-center gap-12 md:grid-cols-[1fr_auto]">
          <div>
          <p className="max-w-[22ch] text-[clamp(2rem,5vw,4.6rem)] font-[600] leading-[1.06] tracking-[-0.045em]">
            <span className="sr-only">{text}</span><span aria-hidden>{words.map((w, i) => <Word key={i} p={p} range={[0.1 + (i / words.length) * 0.65, 0.1 + ((i + 1) / words.length) * 0.65]} still={!pinned}>{w}</Word>)}</span>
          </p>
          <motion.div className="relative mt-12" style={pinned ? { opacity: tail, y: tailY } : undefined}>
            {stats.length > 1 && (
              <dl className="grid max-w-3xl grid-cols-2 gap-8 md:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.label}><dt className="sr-only">{s.label}</dt><dd><CountUp value={s.n} className="block text-[clamp(2.4rem,4vw,3.4rem)] font-[640] leading-none tracking-[-0.05em]" /><span className="mt-2 block text-sm muted">{s.label}</span></dd></div>
                ))}
              </dl>
            )}
            <div className="mt-10 flex flex-wrap gap-3"><Link to="/about" className="btn btn-ghost">More about me</Link><DiscoveryButton variant="button" /></div>
          </motion.div>
          </div>
          {portrait && (
            <div className="relative mx-auto hidden aspect-[3/4] w-[min(28vw,340px)] overflow-hidden rounded-[32px] md:block">
              <motion.img src={imageUrl(portrait, 900)!} alt={st.name} referrerPolicy="no-referrer" loading="lazy" decoding="async"
                className="absolute inset-[-12%_0] h-[124%] w-full object-cover grayscale contrast-[1.05]" style={pinned ? { y: portraitY, scale: portraitScale } : undefined} />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-white/5" />
            </div>
          )}
        </div>
      </div>
    </section>
      {[...st.skills, ...st.interests].length > 0 && <VelocityMarquee words={[...st.skills, ...st.interests]} textClassName="chrome-text" className="relative py-[8vh] text-[clamp(2.4rem,7vw,6rem)] font-[640] leading-[1.1] tracking-[-0.045em]" />}
    </>
  )
}

function Word({ children, p, range, still }: { children: string; p: MotionValue<number>; range: [number, number]; still: boolean }) {
  const opacity = useTransform(p, range, [0.2, 1])
  return <motion.span aria-hidden style={still ? undefined : { opacity }}>{children} </motion.span>
}
