import { PageHeader } from '@/components/Blocks'
import { Reveal } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { sanitizeHtml } from '@/lib/sanitize'
import { useContentOf, useSite } from '@/lib/site'
import { enabledTools } from '@/lib/catalog'
import { Link } from 'react-router-dom'
import { IconArrow } from '@/components/Icons'
import { Cover } from '@/components/Cover'

export default function About() {
  const { bundle } = useSite()
  const s = bundle.settings
  useMeta('About', s.intro)
  const creative = useContentOf('creative').length, articles = useContentOf('article').length, projects = bundle.projects.filter((p) => p.visibility !== 'unlisted').length
  const numbers = ([[enabledTools(bundle).length, 'free tools', '/tools'], [projects, projects === 1 ? 'project' : 'projects', '/projects'], [creative, creative === 1 ? 'creative piece' : 'creative pieces', '/studio'], [articles, articles === 1 ? 'article' : 'articles', '/ideas']] as [number, string, string][]).filter(([n]) => n > 0)
  const lists: [string, string[]][] = [['What I do', s.skills], ['What I love', s.interests], ['Along the way', s.achievements]]
  return (
    <>
      <PageHeader art="about" title={`About ${s.name.split(' ')[0]}`} lede={s.intro} />
      <section className={`wrap ${s.portrait_url ? 'grid gap-16 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : ''}`}>
        {s.portrait_url && <Reveal>
          <div className="aspect-[4/5] overflow-hidden rounded-[32px] md:sticky md:top-28">
            <Cover src={s.portrait_url} seed={s.name} alt={`Portrait of ${s.name}`} />
          </div>
        </Reveal>}
        <div className="max-w-3xl">
          <div className="prose-se !font-sans !text-[1.0625rem] !leading-[1.6] !tracking-[-0.015em] md:!text-[1.25rem]" dangerouslySetInnerHTML={{ __html: sanitizeHtml(s.bio_html) }} />
          {s.location && <p className="mt-10 text-[1.0625rem] muted">Based in {s.location}.</p>}
          <div className="mt-16 grid gap-20 md:mt-24 md:gap-28">
            {lists.filter(([, l]) => l.length).map(([title, list]) => (
              <Reveal key={title}>
                <h2 className="h2 arrive-word">{title}</h2>
                {title === 'Along the way'
                  ? <ul className="mt-9 grid gap-9">{list.map((x) => <li key={x} className="arrive max-w-[34ch] text-[clamp(1.2rem,1.8vw,1.5rem)] font-[500] leading-[1.3] tracking-[-0.03em]">{x}</li>)}</ul>
                  : <ul className="mt-7 sm:columns-2 sm:gap-12">{list.map((x) => <li key={x} className="arrive break-inside-avoid border-b hairline py-5 text-[1.25rem] tracking-[-0.02em]">{x}</li>)}</ul>}
              </Reveal>
            ))}
            {numbers.length > 0 && (
              <Reveal>
                <h2 className="h2 arrive-word">On this site today</h2>
                <ul className="mt-9 grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">{numbers.map(([n, label, to]) => <li key={to}><Link to={to} className="group block"><span className="block text-[clamp(3rem,5.4vw,4.6rem)] font-[480] leading-none tracking-[-0.065em] tabular-nums">{n}</span><span className="mt-3 block text-[1.0625rem] muted group-hover:text-[var(--fg)]">{label}</span></Link></li>)}</ul>
              </Reveal>
            )}
            <Reveal>
              <h2 className="h2 arrive-word">Keep reading</h2>
              <ul className="mt-6">{[['The whole timeline', '/timeline'], ['What I’m doing right now', '/now'], ['Explore my universe', '/universe']].map(([l, to]) => <li key={to}><Link to={to} className="group flex min-h-[4.75rem] items-center justify-between border-b hairline text-[1.25rem] tracking-[-0.02em]">{l}<IconArrow className="muted transition-transform group-hover:translate-x-1" /></Link></li>)}</ul>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  )
}
