import { motion, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAppearance, useMotionLevel } from '@/lib/appearance'
import { enabledTools } from '@/lib/catalog'
import { imageUrl } from '@/lib/drive'
import { contactEmail, pick, useHome, type LayoutSection } from '@/lib/home'
import { useContentOf, useSite } from '@/lib/site'
import type { ContentItem, Project } from '@/lib/types'
import { cn } from '@/lib/utils'
import { withToolCount } from '@/tools/count'
import { CopyEmail } from '../CopyEmail'
import { Cover } from '../Cover'
import { IconArrow, IconPlay, IconSearch } from '../Icons'
import { Magnetic, Reveal } from '../motion'
import { openSearch, warmSearch } from '../SiteSearch'
import { Starfield } from '../Starfield'
import { CREATIVE_LABELS } from './labels'
import { coverOf, isVertical, isVideo, projectCover } from './media'

const TITLE = 'text-[clamp(1.9rem,3.6vw,3rem)] font-[630] leading-[1.03] tracking-[-0.045em]'
const more = 'inline-flex min-h-11 items-center gap-2 text-[16px] font-[560] tracking-[-0.01em] group/more'

/** Six tools as a plain list, with the site search beside it. */
export function FeaturedTools({ s }: { s: LayoutSection }) {
  const { bundle } = useSite()
  const { featured_tools, search } = useHome()
  const all = enabledTools(bundle)
  // Tools marked Featured first, then the most used ones, then the rest in their order
  const rank = (slug: string) => { const i = (bundle.popular_tools ?? []).indexOf(slug); return i < 0 ? 99 : i }
  const list = pick(featured_tools, all, [...all].sort((a, b) => Number(b.featured) - Number(a.featured) || rank(a.slug) - rank(b.slug) || a.order - b.order).slice(0, 6))
  if (!list.length) return null
  return (
    <section aria-label={s.title} className="wrap grid grid-cols-[minmax(0,1fr)] gap-8 py-20 md:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div className="lg:sticky lg:top-28 lg:self-start">
        <h2 className={TITLE}>{s.title}</h2>
        {s.subtitle && <p className="mt-4 max-w-[34ch] text-[17px] leading-[1.5] muted">{withToolCount(s.subtitle, all.length)}</p>}
        <button onClick={() => openSearch()} onPointerEnter={warmSearch} onFocus={warmSearch} className="input mt-7 flex !h-14 max-w-[26rem] items-center gap-3 !rounded-full !px-5 text-left !text-[16px] text-[var(--muted)]"><IconSearch className="shrink-0" /><span className="truncate">{search.placeholder}</span></button>
      </div>
      <div>
        <ul className="border-t hairline">
          {list.map((t) => (
            <li key={t.slug} className="border-b hairline">
              <Link to={`/tools/${t.slug}`} className="group relative flex items-center gap-5 py-4 sm:py-5">
                <span aria-hidden className="absolute -inset-x-4 inset-y-0 -z-10 rounded-2xl bg-[var(--surface-2)] opacity-0 transition-opacity duration-200 group-hover:opacity-100 max-sm:hidden" />
                <span className="min-w-0 flex-1"><span className="block text-[clamp(1.2rem,1.7vw,1.45rem)] font-[590] tracking-[-0.03em]">{t.title}</span><span className="mt-1 block text-[15.5px] leading-snug muted">{t.description}</span></span>
                <IconArrow width={20} height={20} className="shrink-0 muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-[var(--fg)]" />
              </Link>
            </li>
          ))}
        </ul>
        <Link to="/tools" className={cn(more, 'mt-5')}>See all {all.length} tools <IconArrow className="transition-transform group-hover/more:translate-x-1" /></Link>
      </div>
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
    <section aria-label={s.title} className="wrap py-12 md:py-16">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 md:mb-10">
        <div><h2 className={TITLE}>{s.title}</h2>{s.subtitle && <p className="mt-3 max-w-xl text-[17px] muted">{s.subtitle}</p>}</div>
        <Link to="/studio" className={more}>All creative work <IconArrow className="transition-transform group-hover/more:translate-x-1" /></Link>
      </div>
      <div className="grid gap-x-6 gap-y-10 md:grid-cols-12">
        {pieces.map((c, i) => <Reveal key={c.id} className={pieces.length === 1 ? 'md:col-span-12' : i ? 'md:col-span-5' : 'md:col-span-7'}><Piece c={c} /></Reveal>)}
        {projects.map((p, i) => <Reveal key={p.id} className={projects.length === 1 ? 'md:col-span-12' : i ? 'md:col-span-7' : 'md:col-span-5'}><ProjectPiece p={p} /></Reveal>)}
      </div>
    </section>
  )
}

const shot = 'relative block ring-1 ring-[var(--line)] aspect-[4/3] overflow-hidden rounded-[20px] bg-[var(--surface-2)] md:aspect-auto md:h-[clamp(240px,30vw,420px)]'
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
const Caption = ({ title, text }: { title: string; text: string }) => <span className="mt-4 flex items-baseline justify-between gap-4"><span dir="auto" className="text-[18px] font-[580] leading-snug tracking-[-0.02em]">{title}</span><span className="shrink-0 text-[14px] muted">{text}</span></span>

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
    <section aria-label={s.title} className="wrap grid items-center gap-10 py-20 md:py-28 lg:grid-cols-[1fr_auto] lg:gap-20">
      <div>
        <h2 className="text-[17px] muted">{s.title}</h2>
        <p ref={ref} className="mt-4 max-w-[25ch] text-[clamp(1.7rem,3.9vw,3.4rem)] font-[600] leading-[1.1] tracking-[-0.042em]">
          <span className="sr-only">{text}</span><span aria-hidden>{words.map((w, i) => <Word key={i} p={p} at={[i / words.length, (i + 1) / words.length]} still={m.still}>{w}</Word>)}</span>
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-2">
          <Link to="/about" className={more}>More about me <IconArrow className="transition-transform group-hover/more:translate-x-1" /></Link>
          <Link to="/universe" className={cn(more, 'muted hover:text-[var(--fg)]')}><span aria-hidden className="planet" />Explore my universe</Link>
        </div>
      </div>
      {st.portrait_url && <img src={imageUrl(st.portrait_url, 800)!} alt={st.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="aspect-[4/5] w-[min(70vw,320px)] rounded-[24px] object-cover" />}
    </section>
  )
}
function Word({ children, p, at, still }: { children: string; p: MotionValue<number>; at: [number, number]; still: boolean }) {
  const opacity = useTransform(p, at, [0.55, 1])
  return <motion.span style={still ? undefined : { opacity }}>{children} </motion.span>
}

/** The one invitation to get in touch. It closes the homepage and flows straight into the footer. */
export function ClosingContact({ s }: { s: LayoutSection }) {
  const st = useSite().bundle.settings
  const m = useMotionLevel()
  const email = contactEmail(st)
  return (
    <section aria-label="Contact" className="relative -mb-24 overflow-hidden border-t hairline">
      {m.particles > 0 && <Starfield density={m.particles * 0.4} still={m.still} className="opacity-60" />}
      <div className="wrap relative pb-20 pt-20 md:pb-28 md:pt-28">
        <h2 className="max-w-[12ch] pb-2 text-[clamp(2.4rem,7.4vw,6.4rem)] font-[660] leading-[0.95] tracking-[-0.055em]"><span className="liquid-metal">{s.title}</span></h2>
        <p className="mt-5 max-w-md text-[17px] leading-[1.5] muted">{s.subtitle || st.collaboration_note}</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4"><Magnetic><Link to="/contact" className="btn btn-primary">Contact me</Link></Magnetic>{email && <CopyEmail email={email} />}</div>
      </div>
    </section>
  )
}
