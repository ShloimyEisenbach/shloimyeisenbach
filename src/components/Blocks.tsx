import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { ContentItem, Project } from '@/lib/types'
import { cn, formatDate, readingTime } from '@/lib/utils'
import { Cover } from './Cover'
import { ParallaxMedia, RevealText, Tilt } from './motion'
import { prefersReducedMotion } from '@/lib/utils'

gsap.registerPlugin(ScrollTrigger)
// Phones: the address bar showing and hiding shouldn't restart pinned sections
ScrollTrigger.config({ ignoreMobileResize: true })

export function PageHeader({ title, lede, children }: { title: string; lede?: string; children?: ReactNode }) {
  return (
    <header className="wrap pb-14 pt-40 md:pt-48">
      <RevealText as="h1" text={title} className="h1 max-w-[16ch]" />
      {lede && <motion.p className="lede mt-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35, duration: 0.8 }}>{lede}</motion.p>}
      {children && <div className="mt-10">{children}</div>}
    </header>
  )
}

export function SectionHead({ title, subtitle, link, linkLabel }: { title: string; subtitle?: string; link?: string; linkLabel?: string }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div>
        <RevealText text={title} className="h2" />
        {subtitle && <p className="mt-3 max-w-xl muted text-[1.05rem]">{subtitle}</p>}
      </div>
      {link && <Link to={link} className="btn btn-ghost btn-sm">{linkLabel || 'View all'}</Link>}
    </div>
  )
}

const STATUS: Record<Project['status_label'], string> = { idea: 'Idea', 'in-progress': 'In progress', live: 'Live', paused: 'Paused', archived: 'Archived' }
export const projectStatus = (p: Project) => STATUS[p.status_label]

export function ProjectCard({ p, large }: { p: Project; large?: boolean }) {
  return (
    <Tilt max={5} className="h-full rounded-[28px]">
      <Link to={`/projects/${p.slug}`} className="group tile flex h-full flex-col overflow-hidden rounded-[28px]">
        <div className={cn('overflow-hidden', large ? 'aspect-[16/10]' : 'aspect-[4/3]')}>
          <div className="h-full transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]"><ParallaxMedia amount={7}><Cover src={p.cover_url} seed={p.slug} alt={p.title} /></ParallaxMedia></div>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-6">
          <div className="flex items-center gap-2 text-[13px] muted">
            <span className={cn('h-1.5 w-1.5 rounded-full', p.status_label === 'live' ? 'bg-[var(--fg)]' : 'bg-[var(--faint)]')} />
            {projectStatus(p)}{p.launch_date && <span>· {formatDate(p.launch_date, { year: 'numeric', month: 'short' })}</span>}
          </div>
          <h3 className="h3">{p.title}</h3>
          <p className="muted line-clamp-2">{p.summary}</p>
        </div>
      </Link>
    </Tilt>
  )
}

/** Desktop: vertical scroll drives a pinned horizontal track. Touch / reduced motion: native swipe. */
export function HorizontalGallery({ children }: { children: ReactNode }) {
  const section = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return
    const ctx = gsap.context(() => {
      const dist = () => Math.max(0, track.current!.scrollWidth - window.innerWidth + 48)
      if (dist() < 40) return
      gsap.to(track.current, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: section.current, start: 'top 12%', end: () => '+=' + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true },
      })
    }, section)
    return () => ctx.revert()
  }, [])
  return (
    <div ref={section} className="overflow-hidden">
      <div ref={track} className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-[clamp(1.25rem,4vw,3rem)] pb-4 [scrollbar-width:none] md:overflow-visible md:[padding-left:max(clamp(1.25rem,4vw,3rem),calc((100vw-1320px)/2+3rem))]">
        {children}
      </div>
    </div>
  )
}

export function ArticleRow({ a }: { a: ContentItem }) {
  return (
    <Link to={`/ideas/${a.slug}`} className="group grid gap-2 border-t hairline py-8 md:grid-cols-[180px_1fr_auto] md:items-baseline md:gap-10">
      <span className="text-sm muted">{formatDate(a.published_at, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
      <div>
        <h3 className="h3 transition-transform duration-500 group-hover:translate-x-1.5">{a.title}</h3>
        <p className="mt-2 muted max-w-2xl">{a.excerpt}</p>
      </div>
      <span className="text-sm muted">{readingTime(a.body_html)} min read</span>
    </Link>
  )
}

/** Scroll-linked intro: words brighten as you read. */
export function ScrollParagraph({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 45%'] })
  const words = text.split(' ')
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => <Word key={i} p={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} reduce={!!reduce}>{w}</Word>)}
    </p>
  )
}
function Word({ children, p, range, reduce }: { children: string; p: ReturnType<typeof useScroll>['scrollYProgress']; range: [number, number]; reduce: boolean }) {
  const o = useTransform(p, range, [0.16, 1])
  return <motion.span style={{ opacity: reduce ? 1 : o }}>{children} </motion.span>
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="tile grid place-items-center rounded-[28px] px-6 py-20 text-center">
      <div><h3 className="h3">{title}</h3><p className="mx-auto mt-2 max-w-md muted">{body}</p>{action && <div className="mt-6">{action}</div>}</div>
    </div>
  )
}
