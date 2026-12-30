import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/Blocks'
import { imageUrl } from '@/lib/drive'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import type { TimelineEntry } from '@/lib/types'
import { cn, formatDate } from '@/lib/utils'

const KIND: Record<TimelineEntry['kind'], string> = { milestone: 'Milestones', project: 'Projects', achievement: 'Achievements', life: 'Life' }
const useEntries = () => {
  const { bundle } = useSite()
  return useMemo(() => [...bundle.timeline].sort((a, b) => a.date.localeCompare(b.date)), [bundle.timeline])
}

export default function Timeline() {
  const all = useEntries()
  useMeta('Timeline', 'Milestones, projects and achievements, in order.')
  const [kind, setKind] = useState<TimelineEntry['kind'] | null>(null)
  const list = all.filter((e) => !kind || e.kind === kind)
  return (
    <>
      <PageHeader art="notes" title="The story so far" lede="The moments that changed what I do next.">
        <div className="flex flex-wrap gap-2">
          <button className="chip" aria-pressed={!kind} onClick={() => setKind(null)}>Everything</button>
          {(Object.keys(KIND) as TimelineEntry['kind'][]).filter((k) => all.some((e) => e.kind === k)).map((k) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND[k]}</button>)}
        </div>
      </PageHeader>
      <TimelineScroll entries={list} />
    </>
  )
}

const isVideo = (u: string) => /\.(mp4|webm|mov)(\?|$)/i.test(u)

/** A glowing line draws itself as you scroll; years in large type; milestones arrive from alternating sides and light up as they pass the middle of the screen. */
export function TimelineScroll({ entries, limit }: { entries?: TimelineEntry[]; limit?: number }) {
  const all = useEntries()
  const list = (entries ?? all).slice(limit ? -limit : 0)
  const ref = useRef<HTMLOListElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 65%', 'end 55%'] })
  const h = useSpring(scrollYProgress, { stiffness: 100, damping: 30 })
  const head = useTransform(h, (v) => `${v * 100}%`)
  if (!list.length) return null
  let lastYear = ''
  return (
    <section className="wrap overflow-x-clip">
      <ol ref={ref} className="relative pb-10">
        <div aria-hidden className="absolute bottom-0 left-[7px] top-0 w-px bg-[var(--line)] md:left-1/2" />
        <motion.div aria-hidden className="absolute left-[7px] top-0 h-full w-px origin-top bg-gradient-to-b from-[var(--accent-2)] via-[var(--fg)] to-[var(--fg)] shadow-[0_0_12px_1px_var(--accent-2)] md:left-1/2" style={{ scaleY: h }} />
        <motion.div aria-hidden className="absolute left-[7px] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--fg)] shadow-[0_0_20px_6px_color-mix(in_srgb,var(--accent-2)_70%,transparent)] md:left-1/2" style={{ top: head }} />
        {list.map((e, i) => {
          const year = e.date.slice(0, 4)
          const showYear = year !== lastYear
          lastYear = year
          return <Milestone key={e.id} e={e} side={i % 2 ? 'right' : 'left'} year={showYear ? year : null} />
        })}
      </ol>
    </section>
  )
}

function Milestone({ e, side, year }: { e: TimelineEntry; side: 'left' | 'right'; year: string | null }) {
  const ref = useRef<HTMLLIElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start 90%', 'end 20%'] })
  const opacity = useTransform(p, [0, 0.3, 0.6, 1], [0.96, 1, 1, 0.96])
  const x = useTransform(p, [0, 0.35], [side === 'left' ? -60 : 60, 0])
  const yearScale = useTransform(p, [0, 0.4], [0.85, 1])
  const dot = useTransform(p, [0.25, 0.4, 0.7, 0.85], [0, 1, 1, 0.3])
  const media = e.media_url
  return (
    <li ref={ref} className="relative pb-20">
      {year && (
        <div className="relative z-[1] mb-10 pl-10 md:mx-auto md:w-fit md:px-6">
          {/* A strip of page colour so the centre line passes behind the year instead of through it */}
          <span aria-hidden className="absolute inset-y-0 left-1/2 hidden w-10 -translate-x-1/2 bg-[var(--bg)] md:block" />
          <motion.div style={reduce ? undefined : { opacity, scale: yearScale }} className="display chrome-text relative origin-left py-2 text-[clamp(3.4rem,11vw,9rem)] leading-none md:origin-center md:text-center">{year}</motion.div>
        </div>
      )}
      <div className="relative pl-10 md:grid md:grid-cols-2 md:gap-16 md:pl-0">
      <span aria-hidden className="absolute left-[7px] top-2 h-[13px] w-[13px] -translate-x-1/2 rounded-full border-2 border-[var(--fg)] bg-[var(--bg)] md:left-1/2">
        <motion.span className="absolute inset-0.5 rounded-full bg-[var(--fg)] shadow-[0_0_14px_4px_var(--accent-2)]" style={{ opacity: reduce ? 1 : dot }} />
      </span>
      <motion.div style={reduce ? undefined : { opacity, x }} className={cn(side === 'left' ? 'md:col-start-1 md:text-right' : 'md:col-start-2')}>
        <div className="text-sm muted">{formatDate(e.date, { month: 'long', year: 'numeric' })} · {KIND[e.kind].replace(/s$/, '')}</div>
        <h3 className="mt-1 text-[clamp(1.4rem,2.4vw,2rem)] font-[610] leading-tight tracking-[-0.03em]">{e.title}</h3>
        {e.description && <p className={cn('mt-2 max-w-xl muted', side === 'left' && 'md:ml-auto')}>{e.description}</p>}
        {media && (
          <div className={cn('mt-5 max-w-md overflow-hidden rounded-[20px] ring-1 ring-[var(--line)]', side === 'left' && 'md:ml-auto')}>
            {isVideo(media) ? <video src={media} controls playsInline preload="metadata" className="aspect-video w-full bg-black object-cover" /> : <img src={imageUrl(media, 900)!} referrerPolicy="no-referrer" alt="" loading="lazy" decoding="async" className="aspect-[16/10] w-full object-cover" />}
          </div>
        )}
        {e.link && (/^https?:/.test(e.link)
          ? <a href={e.link} target="_blank" rel="noopener noreferrer" className="link-u mt-4 inline-block text-sm font-medium">Open link ↗</a>
          : <Link to={e.link} className="link-u mt-3 inline-block py-1.5 text-sm font-medium">Read more →</Link>)}
      </motion.div>
      </div>
    </li>
  )
}
