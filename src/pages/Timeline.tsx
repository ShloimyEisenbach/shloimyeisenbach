import { motion, useScroll, useSpring } from 'motion/react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/Blocks'
import { Reveal } from '@/components/motion'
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
  const ref = useRef<HTMLOListElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 70%', 'end 60%'] })
  const h = useSpring(scrollYProgress, { stiffness: 100, damping: 30 })
  let lastYear = ''
  return (
    <>
      <PageHeader title="The story so far" lede="The moments that changed what I do next.">
        <div className="flex flex-wrap gap-2">
          <button className="chip" aria-pressed={!kind} onClick={() => setKind(null)}>Everything</button>
          {(Object.keys(KIND) as TimelineEntry['kind'][]).filter((k) => all.some((e) => e.kind === k)).map((k) => <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND[k]}</button>)}
        </div>
      </PageHeader>
      <section className="wrap">
        <ol ref={ref} className="relative ml-2 md:ml-[200px]">
          <div aria-hidden className="absolute bottom-0 left-0 top-0 w-px bg-[var(--line)]" />
          <motion.div aria-hidden className="absolute left-0 top-0 w-px origin-top bg-[var(--fg)]" style={{ scaleY: h, height: '100%' }} />
          {list.map((e) => {
            const year = e.date.slice(0, 4)
            const showYear = year !== lastYear
            lastYear = year
            return (
              <li key={e.id} className="relative pb-16 pl-10">
                {showYear && <div className="display chrome-text mb-4 text-[clamp(2.6rem,6vw,4.5rem)] md:absolute md:-left-[200px] md:top-[-0.15em] md:mb-0">{year}</div>}
                <span aria-hidden className="absolute -left-[5px] top-2 h-[11px] w-[11px] rounded-full border-2 border-[var(--fg)] bg-[var(--bg)]" />
                <Reveal>
                  <div className="text-sm muted">{formatDate(e.date, { month: 'long', year: 'numeric' })} · {KIND[e.kind].replace(/s$/, '')}</div>
                  <h2 className="h3 mt-1">{e.title}</h2>
                  <p className="mt-2 max-w-xl muted">{e.description}</p>
                  {e.link && <Link to={e.link} className="mt-3 inline-block text-sm font-medium underline underline-offset-4">Read more</Link>}
                </Reveal>
              </li>
            )
          })}
        </ol>
      </section>
    </>
  )
}

/** Home page version: a draggable horizontal strip. */
export function TimelineStrip() {
  const list = useEntries()
  const [active, setActive] = useState(list.length - 1)
  const e = list[active]
  if (!list.length) return null
  return (
    <div className="wrap">
      <div className="relative">
        <div className="absolute inset-x-0 top-[13px] h-px bg-[var(--line)]" aria-hidden />
        <ol className="relative flex justify-between gap-2 overflow-x-auto pb-2 [scrollbar-width:none]" role="tablist" aria-label="Timeline">
          {list.map((x, i) => (
            <li key={x.id} className="flex shrink-0 flex-col items-center">
              <button role="tab" aria-selected={i === active} onClick={() => setActive(i)} onMouseEnter={() => setActive(i)} className="group flex flex-col items-center gap-3 px-2">
                <span className={cn('h-[11px] w-[11px] rounded-full border-2 transition-all duration-300', i === active ? 'scale-150 border-[var(--fg)] bg-[var(--fg)]' : 'border-[var(--faint)] bg-[var(--bg)] group-hover:border-[var(--fg)]')} />
                <span className={cn('text-sm tabular-nums transition-colors', i === active ? 'text-[var(--fg)]' : 'muted')}>{x.date.slice(0, 4)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {e && (
        <motion.div key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="mt-10 max-w-2xl">
          <div className="text-sm muted">{formatDate(e.date, { month: 'long', year: 'numeric' })}</div>
          <h3 className="mt-2 text-[clamp(1.6rem,3vw,2.4rem)] font-[600] tracking-[-0.035em]">{e.title}</h3>
          <p className="mt-3 text-lg muted">{e.description}</p>
        </motion.div>
      )}
    </div>
  )
}
