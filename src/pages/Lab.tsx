import { Engagement } from '@/components/Engage'
import { Link, useParams } from 'react-router-dom'
import { Empty, PageHeader } from '@/components/Blocks'
import { Cover } from '@/components/Cover'
import { RiseIn, Tilt } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { sanitizeHtml, toEmbedUrl } from '@/lib/sanitize'
import { useContentOf, useSite } from '@/lib/site'
import { cn } from '@/lib/utils'
import NotFound from './NotFound'

const STATE: Record<string, string> = { live: 'Try it', experiment: 'Experiment', upcoming: 'Coming soon' }

export default function Lab() {
  const items = useContentOf('lab')
  useMeta('The Lab', 'Experiments, interactive demos and ideas in progress.')
  return (
    <>
      <PageHeader art="notes" title="The Lab" lede="Experiments, interactive demos and ideas that are not ready yet — on purpose." />
      <section className="wrap">
        {!items.length ? <Empty title="The lab is empty" body="New experiments will show up here." /> : (
          <div className="grid gap-5 md:grid-cols-3">
            {items.map((c, i) => (
              <RiseIn key={c.id} i={i % 3} className={cn(i === 0 && 'md:col-span-2')}>
                <Tilt max={4} className="h-full rounded-[26px]">
                  <Link to={c.embed_url?.startsWith('/') ? c.embed_url : `/lab/${c.slug}`} className="tile group flex h-full flex-col overflow-hidden rounded-[26px]">
                    <div className={cn('overflow-hidden', i === 0 ? 'aspect-[2/1]' : 'aspect-[4/3]')}><Cover src={c.cover_url} seed={c.slug} alt={c.title} className="transition-transform duration-700 group-hover:scale-105" /></div>
                    <div className="p-6">
                      <span className={cn('chip !h-7', c.subtype === 'upcoming' ? '' : 'active')}>{STATE[c.subtype || 'experiment'] || 'Experiment'}</span>
                      <h2 className="h3 mt-4">{c.title}</h2>
                      <p className="mt-2 muted">{c.excerpt}</p>
                    </div>
                  </Link>
                </Tilt>
              </RiseIn>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

export function LabItem() {
  const { slug } = useParams()
  const { bundle, ready } = useSite()
  const c = bundle.content.find((x) => x.type === 'lab' && x.slug === slug)
  useMeta(c?.title, c?.excerpt, c?.cover_url)
  if (!c) return ready ? <NotFound /> : <div className="min-h-screen" />
  const embed = toEmbedUrl(c.embed_url)
  return (
    <article className="wrap max-w-[1000px] pt-40">
      <Link to="/lab" className="inline-block py-2 text-[15px] muted hover:text-[var(--fg)]">The Lab</Link>
      <h1 className="h1 mt-4">{c.title}</h1>
      <p className="lede mt-5">{c.excerpt}</p>
      {embed && <iframe src={embed} title={c.title} className="mt-12 aspect-video w-full rounded-[28px]" allow="fullscreen" loading="lazy" />}
      {c.body_html && <div className="prose-se mt-12" dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.body_html) }} />}
      {c.story && <div className="tile mt-12 rounded-[22px] p-7"><h2 className="h3">Behind the creation</h2><p className="mt-3 font-serif leading-relaxed muted">{c.story}</p></div>}
      <div className="mt-16"><Engagement target={`lab:${c.id}`} comments={bundle.settings.comments_enabled !== false} /></div>
    </article>
  )
}
