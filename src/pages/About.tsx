import { PageHeader } from '@/components/Blocks'
import { Reveal } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { sanitizeHtml } from '@/lib/sanitize'
import { useSite } from '@/lib/site'
import { Cover } from '@/components/Cover'

export default function About() {
  const { bundle } = useSite()
  const s = bundle.settings
  useMeta('About', s.intro)
  const lists: [string, string[]][] = [['What I do', s.skills], ['What I love', s.interests], ['Along the way', s.achievements]]
  return (
    <>
      <PageHeader title={`About ${s.name.split(' ')[0]}`} lede={s.intro} />
      <section className="wrap grid gap-16 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Reveal>
          <div className="aspect-[4/5] overflow-hidden rounded-[32px] md:sticky md:top-28">
            <Cover src={s.portrait_url} seed={s.name} alt={`Portrait of ${s.name}`} />
          </div>
        </Reveal>
        <div>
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
            {s.socials.length > 0 && (
              <Reveal>
                <h2 className="h3">Find me</h2>
                <ul className="mt-5 grid gap-1">
                  {s.socials.map((l) => <li key={l.url}><a className="group flex items-center justify-between border-b hairline py-4 text-lg" href={l.url} target={l.url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"><span>{l.label}</span><span className="muted transition-transform group-hover:translate-x-1">↗</span></a></li>)}
                </ul>
              </Reveal>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
