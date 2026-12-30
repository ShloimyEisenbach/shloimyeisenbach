import { motion, useInView, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAppearance, useMotionLevel } from '@/lib/appearance'
import { enabledTools } from '@/lib/catalog'
import { imageUrl } from '@/lib/drive'
import { contactEmail, pick, useHome, type LayoutSection } from '@/lib/home'
import { useContentOf, useSite } from '@/lib/site'
import type { ContentItem, Project } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PeekCardsCarousel } from '@/components/cilo/b-carousel-15'
import { withToolCount } from '@/tools/count'
import { Cover } from '../Cover'
import { IconArrow, IconPlay } from '../Icons'
import { Magnetic, Reveal } from '../motion'
import { ToolArt } from '../ToolArt'
import { CREATIVE_LABELS } from './labels'
import { coverOf, isVertical, isVideo, projectCover } from './media'

/** Six tools as large cards to swipe through. The next one always peeks in. */
export function FeaturedTools({ s }: { s: LayoutSection }) {
  const { bundle } = useSite()
  const { featured_tools } = useHome()
  const all = enabledTools(bundle)
  // Tools marked Featured first, then the most used ones, then the rest in their order
  const rank = (slug: string) => { const i = (bundle.popular_tools ?? []).indexOf(slug); return i < 0 ? 99 : i }
  const list = pick(featured_tools, all, [...all].sort((a, b) => Number(b.featured) - Number(a.featured) || rank(a.slug) - rank(b.slug) || a.order - b.order).slice(0, 6))
  if (!list.length) return null
  return (
    <section aria-label={s.title} className="section overflow-hidden">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div><h2 className="h2">{s.title}</h2>{s.subtitle && <p className="mt-4 max-w-[34ch] text-[1.125rem] leading-[1.5] muted">{withToolCount(s.subtitle, all.length)}</p>}</div>
        <Link to="/tools" className="more group max-md:hidden">See all {all.length} tools <IconArrow className="transition-transform group-hover:translate-x-1" /></Link>
      </div>
      <div className="mt-10 md:mt-14">
        <PeekCardsCarousel edge label="Tools to start with" slideClassName="basis-[78%] sm:basis-[21rem] lg:basis-[23rem]" slides={list.map((t, i) => ({ id: t.slug, content: (
          <Link to={`/tools/${t.slug}`} draggable={false} className={cn('tool-card group', i % 2 === 1 && 'tool-card-dark')}>
            <ToolArt slug={t.slug} glyph={t.glyph} className="tool-card-art" />
            <span className="block text-[1.5rem] font-[560] leading-[1.15] tracking-[-0.035em]">{t.title}</span>
            <span className="mt-2.5 text-[1.0625rem] leading-[1.45] text-[var(--c-muted)]">{t.description}</span>
          </Link>) }))} />
      </div>
      <p className="wrap mt-7 md:hidden"><Link to="/tools" className="more group">See all {all.length} tools <IconArrow className="transition-transform group-hover:translate-x-1" /></Link></p>
    </section>
  )
}

/** Two creative pieces and two projects, big enough to look at. */
export function SelectedWork({ s }: { s: LayoutSection }) {
  const { bundle } = useSite()
  const { featured_work, featured_projects } = useHome()
  const creative = useContentOf('creative')
  const publicProjects = bundle.projects.filter((p) => p.visibility !== 'unlisted')
  const pieces = pick(featured_work, creative, [...creative].sort((a, b) => Number(b.featured) - Number(a.featured) || Number(!!coverOf(b)) - Number(!!coverOf(a)))).slice(0, 2)
  const projects = pick(featured_projects, publicProjects, publicProjects.filter((p) => p.featured).sort((a, b) => a.sort_order - b.sort_order)).slice(0, 2)
  if (!pieces.length && !projects.length) return null
  return (
    <section aria-label={s.title} className="wrap section !pt-0">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-5 md:mb-14">
        <div><h2 className="h2">{s.title}</h2>{s.subtitle && <p className="mt-4 max-w-xl text-[1.125rem] leading-[1.5] muted">{s.subtitle}</p>}</div>
        <Link to="/studio" className="more group max-md:hidden">All creative work <IconArrow className="transition-transform group-hover:translate-x-1" /></Link>
      </div>
      <div className="grid gap-x-8 gap-y-14 md:grid-cols-12 md:gap-y-20">
        {pieces.map((c, i) => <Reveal key={c.id} className={pieces.length === 1 ? 'md:col-span-12' : i ? 'md:col-span-5' : 'md:col-span-7'}><Piece c={c} /></Reveal>)}
        {projects.map((p, i) => <Reveal key={p.id} className={projects.length === 1 ? 'md:col-span-12' : i ? 'md:col-span-7' : 'md:col-span-5'}><ProjectPiece p={p} /></Reveal>)}
      </div>
      <p className="mt-12 md:hidden"><Link to="/studio" className="more group">All creative work <IconArrow className="transition-transform group-hover:translate-x-1" /></Link></p>
    </section>
  )
}

const shot = 'relative block aspect-[5/4] overflow-hidden rounded-[26px] bg-[var(--surface-2)] ring-1 ring-[var(--line)] md:aspect-auto md:h-[clamp(300px,37vw,580px)] md:rounded-[32px]'
const zoom = 'transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.03]'
function Piece({ c }: { c: ContentItem }) {
  return (
    <Link to={`/studio/${c.slug}`} className="group block">
      <span className={shot}><Cover src={coverOf(c)} seed={c.slug} className={cn(zoom, isVertical(c) && 'object-contain')} />{isVideo(c) && <span aria-hidden className="absolute bottom-4 left-4 grid h-12 w-12 place-items-center rounded-full bg-black/55 text-white transition-transform duration-300 group-hover:scale-110"><IconPlay fill="currentColor" /></span>}</span>
      <Caption title={c.title} text={CREATIVE_LABELS[c.subtype || 'other']} />
    </Link>
  )
}
function ProjectPiece({ p }: { p: Project }) {
  return (
    <Link to={`/projects/${p.slug}`} className="group block">
      <span className={shot}><Cover src={projectCover(p)} seed={p.slug} className={cn(zoom, 'object-left-top')} /></span>
      <Caption title={p.title} text="Project" />
    </Link>
  )
}
const Caption = ({ title, text }: { title: string; text: string }) => <span className="mt-5 block"><span dir="auto" className="block text-left text-[1.375rem] font-[540] leading-[1.25] tracking-[-0.03em]">{title}</span><span className="mt-1.5 block text-[1rem] muted">{text}</span></span>

/** Who this is, in one sentence that brightens as it passes, and where to read more. */
export function AboutShort({ s }: { s: LayoutSection }) {
  const { bundle } = useSite()
  const st = bundle.settings
  const a = useAppearance()
  const m = useMotionLevel()
  const text = (s.subtitle || a.about_statement || st.intro).trim(), words = text.split(/\s+/)
  const ref = useRef<HTMLParagraphElement>(null)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start 88%', 'end 55%'] })
  return (
    <section aria-label={s.title} className="about-band"><div className="wrap section grid items-center gap-14 lg:grid-cols-[1fr_auto] lg:gap-24">
      <div>
        <h2 className="text-[1.125rem] muted">{s.title}</h2>
        <p ref={ref} className="mt-7 max-w-[21ch] text-[clamp(2.25rem,5.4vw,5.2rem)] font-[500] leading-[1.08] tracking-[-0.048em]">
          <span className="sr-only">{text}</span><span aria-hidden>{words.map((w, i) => <Word key={i} p={p} at={[i / words.length, (i + 1) / words.length]} still={m.still}>{w}</Word>)}</span>
        </p>
        <div className="mt-11 flex flex-wrap items-center gap-x-10 gap-y-3">
          <Link to="/about" className="more group">More about me <IconArrow className="transition-transform group-hover:translate-x-1" /></Link>
          <Link to="/universe" className="more muted hover:text-[var(--fg)]"><span aria-hidden className="planet" />Explore my universe</Link>
        </div>
      </div>
      {st.portrait_url && <img src={imageUrl(st.portrait_url, 800)!} alt={st.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="aspect-[4/5] w-[min(70vw,320px)] rounded-[32px] object-cover" />}
    </div></section>
  )
}
function Word({ children, p, at, still }: { children: string; p: MotionValue<number>; at: [number, number]; still: boolean }) {
  const opacity = useTransform(p, at, [0.55, 1])
  return <motion.span style={still ? undefined : { opacity }}>{children} </motion.span>
}

/** The one invitation to get in touch. It closes the homepage in the dark, with the sculpture up close. */
export function ClosingContact({ s }: { s: LayoutSection }) {
  const st = useSite().bundle.settings
  const email = contactEmail(st)
  // The large picture is fetched only when it is about to be seen
  const ref = useRef<HTMLElement>(null), near = useInView(ref, { once: true, margin: '900px' })
  return (
    <section ref={ref} aria-label="Contact" data-theme="dark" className="closing">
      <div aria-hidden className={cn('closing-art', near && 'cover-s')} />
      <div className="wrap relative">
        <h2 className="max-w-[9ch] text-[clamp(3.5rem,10.5vw,10rem)] font-[520] leading-[0.95] tracking-[-0.06em]">{s.title}</h2>
        <p className="mt-7 max-w-[30ch] text-[1.1875rem] leading-[1.5] text-[#b9bcc3] md:mt-9 md:text-[1.35rem]">{s.subtitle || st.collaboration_note}</p>
        <div className="mt-10 flex flex-col items-start gap-x-9 gap-y-5 sm:flex-row sm:items-center"><Magnetic className="max-sm:w-full"><Link to="/contact" className="btn btn-primary btn-lg max-sm:w-full">Contact me</Link></Magnetic>{email && <a href={`mailto:${email}`} className="more [overflow-wrap:anywhere]">{email}</a>}</div>
      </div>
    </section>
  )
}
