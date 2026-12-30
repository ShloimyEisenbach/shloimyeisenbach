import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/Blocks'
import { Cover } from '@/components/Cover'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { formatDate } from '@/lib/utils'
import { TOOLS } from '@/tools/registry'

interface Entry { key: string; kind: string; title: string; text: string; href: string; date: string; cover?: string | null; seed: string }

const SEEN = 'se:new-seen'

/** Everything recently added, newest first, with a "New" badge since the visitor's last look. */
export default function WhatsNew() {
  const { bundle } = useSite()
  useMeta('What’s new', 'The latest articles, projects, creative work and tools.')
  const lastSeen = (() => { try { return Number(localStorage.getItem(SEEN) || 0) } catch { return 0 } })()
  // Remember this visit (only a timestamp; nothing personal)
  try { localStorage.setItem(SEEN, String(Date.now())) } catch { /* */ }

  const kinds: Record<string, [string, string]> = { article: ['Article', '/ideas/'], creative: ['Creative work', '/studio/'], lab: ['Lab', '/lab/'] }
  const entries: Entry[] = [
    ...bundle.content.filter((c) => kinds[c.type] && c.published_at).map((c) => ({ key: c.id, kind: kinds[c.type][0], title: c.title, text: c.excerpt, href: kinds[c.type][1] + c.slug, date: c.published_at!, cover: c.cover_url, seed: c.slug })),
    ...bundle.projects.filter((p) => p.published_at).map((p) => ({ key: p.id, kind: 'Project', title: p.title, text: p.summary, href: `/projects/${p.slug}`, date: p.published_at!, cover: p.cover_url, seed: p.slug })),
    ...TOOLS.filter((t) => t.added).map((t) => ({ key: t.slug, kind: 'New tool', title: t.title, text: t.description, href: `/tools/${t.slug}`, date: t.added!, seed: t.slug })),
  ].filter((e) => new Date(e.date).getTime() <= Date.now()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40)

  return (
    <>
      <PageHeader art="notes" title="What’s new" lede="The latest articles, projects, creative work and free tools, newest first." />
      <section className="wrap pb-24"><div className="max-w-[920px]">
        {entries.length === 0 ? <p className="muted">Nothing new yet.</p> : (
          <ol className="relative grid gap-4 border-l hairline pl-6">
            {entries.map((e) => {
              const fresh = lastSeen > 0 && new Date(e.date).getTime() > lastSeen
              return (
                <li key={e.key} className="relative">
                  <span aria-hidden className="absolute -left-[29px] top-6 h-2.5 w-2.5 rounded-full bg-[var(--fg)]" />
                  <Link to={e.href} className="tile group flex gap-4 rounded-[22px] p-4 transition-transform hover:-translate-y-0.5">
                    <div className="hidden h-24 w-32 shrink-0 overflow-hidden rounded-2xl sm:block"><Cover src={e.cover} seed={e.seed} alt="" /></div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs muted">
                        <span>{e.kind}</span><span>·</span><time dateTime={e.date}>{formatDate(e.date, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
                        {fresh && <span className="rounded-full bg-[var(--fg)] px-2 py-0.5 font-medium text-[var(--bg)]">New</span>}
                      </div>
                      <h2 className="mt-1 text-lg font-[620] tracking-[-0.02em] group-hover:underline">{e.title}</h2>
                      {e.text && <p className="mt-1 line-clamp-2 text-[15px] muted">{e.text}</p>}
                    </div>
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </div></section>
    </>
  )
}
