import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { ArticleRow, SectionHead } from '@/components/Blocks'
import { Hero } from '@/components/Hero'
import { Magnetic, RevealText, RiseIn, ScrollScale } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { useContentOf, useSite } from '@/lib/site'
import type { HomeSection } from '@/lib/types'
import { TimelineScroll } from './Timeline'

// Everything below the hero loads in parallel after first paint; the 3D code itself loads only near its section
const AboutStatement = lazy(() => import('@/components/home/AboutStatement').then((m) => ({ default: m.AboutStatement })))
const StackedProjects = lazy(() => import('@/components/home/StackedProjects').then((m) => ({ default: m.StackedProjects })))
const ToolboxSection = lazy(() => import('@/components/home/ToolboxSection').then((m) => ({ default: m.ToolboxSection })))
const CreativeGallery = lazy(() => import('@/components/home/CreativeGallery').then((m) => ({ default: m.CreativeGallery })))
const LaptopShowcase = lazy(() => import('@/components/home/LaptopShowcase').then((m) => ({ default: m.LaptopShowcase })))
const UniverseSection = lazy(() => import('@/components/home/UniverseSection').then((m) => ({ default: m.UniverseSection })))

export default function Home() {
  const { bundle } = useSite()
  useMeta()
  const sections = [...bundle.sections].filter((s) => s.enabled).sort((a, b) => a.sort_order - b.sort_order)
  return <>{sections.map((s) => <Suspense key={s.id} fallback={<div className={s.key === 'universe' ? 'h-[100svh] bg-black' : 'min-h-[100svh]'} />}><HomeBlock s={s} /></Suspense>)}</>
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
      return <AboutStatement />
    case 'projects': {
      const ps = bundle.projects.filter((p) => p.featured && p.visibility !== 'unlisted').sort((a, b) => a.sort_order - b.sort_order)
      if (!ps.length) return null
      return <StackedProjects projects={ps} title={s.title} subtitle={s.subtitle} />
    }
    case 'laptop':
      return <LaptopShowcase />
    case 'tools':
      return <ToolboxSection title={s.title} subtitle={s.subtitle} />
    case 'creative':
      if (!creative.length) return null
      return <CreativeGallery items={creative.slice(0, 14)} title={s.title} subtitle={s.subtitle} />
    case 'universe':
      return <UniverseSection title={s.title} subtitle={s.subtitle} />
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
      if (!bundle.timeline.length) return null
      return (
        <section className="py-24">
          <div className="wrap"><SectionHead title={s.title} subtitle={s.subtitle} link="/timeline" linkLabel="Full timeline" /></div>
          <TimelineScroll limit={6} />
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
            <div className="mt-10 flex flex-wrap gap-3">
              <Magnetic><Link to="/contact" className="btn bg-[var(--bg)] text-[var(--fg)] hover:opacity-90">Start a conversation</Link></Magnetic>
              {st.email_public && <a href={`mailto:${st.email_public}`} className="btn border border-current/20">{st.email_public}</a>}
            </div>
          </ScrollScale>
        </section>
      )
    default:
      return null
  }
}
