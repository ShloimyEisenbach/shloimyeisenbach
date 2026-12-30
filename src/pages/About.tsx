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
      <PageHeader title={`About ${s.name.split(' ')[0]}`} lede={s.intro} />
      <section className={`wrap ${s.portrait_url ? 'grid gap-16 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : ''}`}>
        {s.portrait_url && <Reveal>
          <div className="aspect-[4/5] overflow-hidden rounded-[32px] md:sticky md:top-28">
            <Cover src={s.portrait_url} seed={s.name} alt={`Portrait of ${s.name}`} />
          </div>
        </Reveal>}
        <div className="max-w-3xl">
          <div className="prose-se" dangerouslySetInnerHTML={{ __html: sanitizeHtml(s.bio_html) }} />
          {s.location && <p className="mt-8 muted">Based in {s.location}.</p>}
          <div className="mt-16 grid gap-12">
            {lists.filter(([, l]) => l.length).map(([title, list]) => (
              <Reveal key={title}>
                <h2 className="h3">{title}</h2>
                {title === 'Along the way'
                  ? <ul className="mt-5 grid gap-3">{list.map((x) => <li key={x} className="flex gap-3 text-[16px] leading-snug"><span aria-hidden className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fg)]" />{x}</li>)}</ul>
                  : <ul className="mt-5 flex flex-wrap gap-2">{list.map((x) => <li key={x} className="chip !h-auto min-h-9 !py-1.5 !text-[15px] !text-[var(--fg)]">{x}</li>)}</ul>}
              </Reveal>
            ))}
            {numbers.length > 0 && (
              <Reveal>
                <h2 className="h3">On this site today</h2>
                <ul className="mt-5 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">{numbers.map(([n, label, to]) => <li key={to}><Link to={to} className="group block"><span className="block text-[clamp(2.2rem,4vw,3.2rem)] font-[620] leading-none tracking-[-0.05em] tabular-nums">{n}</span><span className="mt-2 block text-[15px] muted group-hover:text-[var(--fg)]">{label}</span></Link></li>)}</ul>
              </Reveal>
            )}
            <Reveal>
              <h2 className="h3">Keep reading</h2>
              <ul className="mt-4">{[['The whole timeline', '/timeline'], ['What I’m doing right now', '/now'], ['Explore my universe', '/universe']].map(([l, to]) => <li key={to}><Link to={to} className="group flex min-h-14 items-center justify-between border-b hairline text-lg">{l}<IconArrow className="muted transition-transform group-hover:translate-x-1" /></Link></li>)}</ul>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  )
}
