import { ArticleRow, SectionHead } from '@/components/Blocks'
import { RiseIn } from '@/components/motion'
import type { LayoutSection } from '@/lib/home'
import { useContentOf, useSite } from '@/lib/site'
import { TimelineScroll } from '@/pages/Timeline'
import { AboutStatement } from './AboutStatement'
import { CreativeGallery } from './CreativeGallery'
import { LaptopShowcase } from './LaptopShowcase'
import { StackedProjects } from './StackedProjects'
import { ToolboxSection } from './ToolboxSection'
import { UniverseSection } from './UniverseSection'

/** The earlier homepage's scroll scenes. Each can be switched back on in Admin → Homepage & menu. */
const TITLES: Partial<Record<LayoutSection['key'], string>> = { projects: 'Selected projects', toolbox: 'Free tools', creative: 'Creative studio', now: 'Right now', timeline: 'The story so far', articles: 'Ideas & thoughts' }

export default function ExtraSection({ s }: { s: LayoutSection }) {
  const { bundle } = useSite()
  const creative = useContentOf('creative'), articles = useContentOf('article'), now = useContentOf('now')
  const old = bundle.sections.find((x) => x.key === (s.key === 'toolbox' ? 'tools' : s.key))
  const title = s.title || old?.title || TITLES[s.key] || '', subtitle = s.subtitle || old?.subtitle || ''
  switch (s.key) {
    case 'intro': return <AboutStatement />
    case 'projects': {
      const ps = bundle.projects.filter((p) => p.featured && p.visibility !== 'unlisted').sort((a, b) => a.sort_order - b.sort_order)
      return ps.length ? <StackedProjects projects={ps} title={title} subtitle={subtitle} /> : null
    }
    case 'laptop': return <LaptopShowcase />
    case 'toolbox': return <ToolboxSection title={title} subtitle={subtitle} />
    case 'creative': return creative.length ? <CreativeGallery items={creative.slice(0, 14)} title={title} subtitle={subtitle} /> : null
    case 'universe': return <UniverseSection title={title} subtitle={subtitle} />
    case 'now': return now.length ? (
      <section className="wrap py-24">
        <SectionHead title={title} subtitle={subtitle} link="/now" linkLabel="What I’m doing now" />
        <div className="grid gap-px overflow-hidden rounded-[28px] border hairline bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-4">
          {now.slice(0, 4).map((n, i) => <RiseIn key={n.id} i={i} className="bg-[var(--bg)] p-7"><div className="text-sm capitalize muted">{n.subtype}</div><p className="mt-3 text-xl font-[560] leading-snug tracking-[-0.02em]">{n.title}</p></RiseIn>)}
        </div>
      </section>
    ) : null
    case 'timeline': return bundle.timeline.length ? <section className="py-24"><div className="wrap"><SectionHead title={title} subtitle={subtitle} link="/timeline" linkLabel="Full timeline" /></div><TimelineScroll limit={6} /></section> : null
    case 'articles': {
      const list = [...articles].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 4)
      return list.length ? <section className="wrap py-24"><SectionHead title={title} subtitle={subtitle} link="/ideas" linkLabel="All writing" /><div className="border-b hairline">{list.map((a, i) => <RiseIn key={a.id} i={i}><ArticleRow a={a} /></RiseIn>)}</div></section> : null
    }
    default: return null
  }
}
