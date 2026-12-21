import { motion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAppearance, useMotionLevel } from '@/lib/appearance'
import { SolarSystemView } from '../universe/SolarSystemView'

/** The Universe, featured on the homepage. Scrolling through the section zooms the camera in. */
export function UniverseSection({ title, subtitle }: { title?: string; subtitle?: string }) {
  const a = useAppearance()
  const m = useMotionLevel()
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const zoom = useTransform(p, [0, 1], [0, 1])
  const headOpacity = useTransform(p, [0, 0.12, 0.55, 0.7], [1, 1, 1, 0])
  const pinned = !m.still
  const heading = title && title !== 'Shloimy’s Universe' ? title : a.universe_title
  return (
    <section id="universe" ref={ref} aria-label={heading} className={pinned ? "on-dark relative h-[200vh] scroll-mt-0" : "on-dark relative"}>
      <div className={pinned ? 'sticky top-0 h-[100svh]' : 'relative h-[100svh]'}>
        <SolarSystemView zoom={pinned ? zoom : undefined} back="/#universe" className="absolute inset-0" />
        <motion.div className="pointer-events-none absolute inset-x-0 top-[max(76px,11vh)] text-center text-white" style={pinned ? { opacity: headOpacity } : undefined}>
          <h2 className="wrap text-[clamp(2rem,6vw,5.4rem)] font-[640] leading-[0.95] tracking-[-0.05em]"><span className="liquid-metal">{heading}</span></h2>
          <p className="wrap mt-3 max-w-lg text-[15px] text-white/60 sm:text-base">{subtitle || a.universe_subtitle}</p>
        </motion.div>
        <div className="absolute bottom-[max(3rem,6svh)] left-1/2 -translate-x-1/2 whitespace-nowrap"><Link to="/universe" className="h-9 rounded-full bg-white/10 px-4 text-[13px] leading-9 text-white/80 backdrop-blur-md ring-1 ring-white/15 hover:bg-white/20 inline-block">Open the full universe</Link></div>
      </div>
    </section>
  )
}
