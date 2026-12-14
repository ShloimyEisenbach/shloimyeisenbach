import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { ArticleRow, HorizontalGallery, ProjectCard, ScrollParagraph, SectionHead } from '@/components/Blocks'
import { Cover } from '@/components/Cover'
import { Hero } from '@/components/Hero'
import { Magnetic, ParallaxMedia, Reveal, RevealText, RiseIn, ScrollScale, Tilt, VelocityMarquee } from '@/components/motion'
import { DiscoveryButton } from '@/components/Discovery'
import { enabledTools } from '@/lib/catalog'
import { useMeta } from '@/lib/meta'
import { useContentOf, useSite } from '@/lib/site'
import type { HomeSection } from '@/lib/types'
import { cn } from '@/lib/utils'
import { CATEGORY_LABELS } from '@/tools/registry'
import { TimelineStrip } from './Timeline'

export default function Home() {
  const { bundle } = useSite()
  useMeta()
  const sections = [...bundle.sections].filter((s) => s.enabled).sort((a, b) => a.sort_order - b.sort_order)
  return <>{sections.map((s) => <HomeBlock key={s.id} s={s} />)}</>
}

function HomeBlock({ s }: { s: HomeSection }) {
  const { bundle } = useSite()
  const st = bundle.settings
  const creative = useContentOf('creative')
  const articles = useContentOf('article')
  const now = useContentOf('now')
  switch (s.key) {
    case 'hero':
      return <Hero name={s.title || st.name} tagline={s.subtitle || st.tagline} />
    case 'intro':
      return (
        <section className="wrap py-[16vh]">
          <ScrollParagraph text={st.intro} className="max-w-[26ch] text-[clamp(1.9rem,4.4vw,4rem)] font-[580] leading-[1.08] tracking-[-0.04em]" />
          <Reveal className="mt-12 flex flex-wrap gap-3"><Link to="/about" className="btn btn-ghost">More about me</Link><DiscoveryButton variant="button" /></Reveal>
          {[...st.skills, ...st.interests].length > 0 && <VelocityMarquee words={[...st.skills, ...st.interests]} textClassName="chrome-text" className="relative left-1/2 mt-[12vh] w-screen -translate-x-1/2 text-[clamp(2.4rem,7vw,6rem)] font-[640] leading-[1.1] tracking-[-0.045em]" />}
        </section>
      )
    case 'projects': {
      const ps = bundle.projects.filter((p) => p.featured && p.visibility !== 'unlisted').sort((a, b) => a.sort_order - b.sort_order)
      if (!ps.length) return null
      return (
        <section className="py-16">
          <div className="wrap"><SectionHead title={s.title} subtitle={s.subtitle} link="/projects" linkLabel="All projects" /></div>
          <HorizontalGallery>
            {ps.map((p) => <div key={p.id} className="w-[82vw] shrink-0 snap-start sm:w-[58vw] md:w-[44vw] lg:w-[520px]"><ProjectCard p={p} large /></div>)}
          </HorizontalGallery>
        </section>
      )
    }
    case 'tools': {
      const tools = enabledTools(bundle)
      const featured = [...tools.filter((t) => t.featured), ...tools.filter((t) => !t.featured)].slice(0, 5)
      const others = tools.filter((t) => !featured.includes(t)).slice(0, 6)
      return (
        <section className="wrap py-24">
          <SectionHead title={s.title} subtitle={s.subtitle} link="/tools" linkLabel={`All ${tools.length} tools`} />
          <div className="grid auto-rows-[minmax(180px,auto)] gap-4 md:grid-cols-4">
            {featured.map((t, i) => (
              <RiseIn key={t.slug} i={i} className={cn(i === 0 && 'md:col-span-2 md:row-span-2')}><Tilt max={4} className="h-full rounded-[28px]">
                <Link to={`/tools/${t.slug}`} className="tile group relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] p-7">
                  <span aria-hidden className={cn('chrome-text font-[650] leading-none', i === 0 ? 'text-[9rem]' : 'text-[4rem]')}>{t.glyph}</span>
                  <div>
                    <h3 className={cn(i === 0 ? 'h2' : 'h3')}>{t.title}</h3>
                    <p className={cn('mt-2 muted', i !== 0 && 'line-clamp-2 text-[15px]')}>{t.description}</p>
                  </div>
                </Link>
              </Tilt></RiseIn>
            ))}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((t, i) => (
              <RiseIn key={t.slug} i={i}><Link to={`/tools/${t.slug}`} className="group flex items-center gap-4 rounded-2xl px-4 py-3 transition-colors hover:bg-[var(--surface-2)]">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--surface-2)] text-lg">{t.glyph}</span>
                <span><span className="block font-medium">{t.title}</span><span className="text-sm muted">{CATEGORY_LABELS[t.category]}</span></span>
              </Link></RiseIn>
            ))}
          </div>
        </section>
      )
    }
    case 'creative': {
      const items = creative.slice(0, 5)
      if (!items.length) return null
      return (
        <section className="wrap py-24">
          <SectionHead title={s.title} subtitle={s.subtitle} link="/studio" linkLabel="Open the studio" />
          <div className="grid gap-4 md:grid-cols-6">
            {items.map((c, i) => (
              <RiseIn key={c.id} i={i} className={cn(i === 0 ? 'md:col-span-4 md:row-span-2' : 'md:col-span-2')}>
                <Link to={`/studio/${c.slug}`} className="group relative block h-full min-h-[220px] overflow-hidden rounded-[24px]">
                  <div className="absolute inset-0 transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-105"><ParallaxMedia amount={8}><Cover src={c.cover_url || c.media_url} seed={c.slug} alt={c.title} /></ParallaxMedia></div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5 pt-16 text-white">
                    <div className="text-[13px] text-white/70">{c.category}</div>
                    <div className="text-lg font-[590] tracking-[-0.02em]">{c.title}</div>
                  </div>
                </Link>
              </RiseIn>
            ))}
          </div>
        </section>
      )
    }
    case 'now': {
      if (!now.length) return null
      return (
        <section className="wrap py-24">
          <SectionHead title={s.title} subtitle={s.subtitle} link="/now" linkLabel="What I’m doing now" />
          <div className="grid gap-px overflow-hidden rounded-[28px] border hairline bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4">
            {now.slice(0, 4).map((n, i) => (
              <RiseIn key={n.id} i={i} className="bg-[var(--bg)] p-7">
                <div className="text-sm capitalize muted">{n.subtype}</div>
                <p className="mt-3 text-xl font-[560] leading-snug tracking-[-0.02em]">{n.title}</p>
              </RiseIn>
            ))}
          </div>
        </section>
      )
    }
    case 'timeline':
      return (
        <section className="py-24">
          <div className="wrap"><SectionHead title={s.title} subtitle={s.subtitle} link="/timeline" linkLabel="Full timeline" /></div>
          <TimelineStrip />
        </section>
      )
    case 'articles': {
      const list = [...articles].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 4)
      if (!list.length) return null
      return (
        <section className="wrap py-24">
          <SectionHead title={s.title} subtitle={s.subtitle} link="/ideas" linkLabel="All writing" />
          <div className="border-b hairline">{list.map((a, i) => <RiseIn key={a.id} i={i}><ArticleRow a={a} /></RiseIn>)}</div>
        </section>
      )
    }
    case 'contact':
      return (
        <section className="wrap py-[14vh]">
          <ScrollScale className="relative overflow-hidden rounded-[36px] bg-[var(--fg)] px-8 py-20 text-[var(--bg)] md:px-16 md:py-28">
            <RevealText text={s.title} className="max-w-[14ch] text-[clamp(2.6rem,7vw,6rem)] font-[640] leading-[0.95] tracking-[-0.05em]" />
            <p className="mt-6 max-w-md text-lg opacity-70">{st.collaboration_note}</p>
            <motion.div className="mt-10 flex flex-wrap gap-3">
              <Magnetic><Link to="/contact" className="btn bg-[var(--bg)] text-[var(--fg)] hover:opacity-90">Start a conversation</Link></Magnetic>
              {st.email_public && <a href={`mailto:${st.email_public}`} className="btn border border-current/20">{st.email_public}</a>}
            </motion.div>
          </ScrollScale>
        </section>
      )
    default:
      return null
  }
}
