import { PageHeader } from '@/components/Blocks'
import { Reveal } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { useContentOf } from '@/lib/site'
import { formatDate } from '@/lib/utils'
import { sanitizeHtml } from '@/lib/sanitize'

const GROUPS: [string, string][] = [['building', 'Building'], ['exploring', 'Exploring'], ['learning', 'Learning'], ['planning', 'Planning']]

export default function Now() {
  const items = useContentOf('now')
  useMeta('Currently', 'What Shloimy is building, exploring, learning and planning right now.')
  const updated = items.map((i) => i.updated_at || i.published_at || '').sort().pop()
  return (
    <>
      <PageHeader art="notes" title="Currently" lede="What has my attention this season. If we haven’t talked in a while, start here." />
      <section className="wrap grid gap-x-12 gap-y-16 md:grid-cols-2">
        {GROUPS.map(([k, label]) => {
          const g = items.filter((i) => i.subtype === k)
          if (!g.length) return null
          return (
            <Reveal key={k}>
              <h2 className="text-sm muted">{label}</h2>
              <ul className="mt-4 grid gap-6">
                {g.map((i) => (
                  <li key={i.id} className="border-t hairline pt-5">
                    <p className="text-[clamp(1.4rem,2.4vw,1.9rem)] font-[570] leading-tight tracking-[-0.03em]">{i.title}</p>
                    {i.excerpt && <p className="mt-2 muted">{i.excerpt}</p>}
                    {i.body_html && <div className="prose-se mt-3 !text-base" dangerouslySetInnerHTML={{ __html: sanitizeHtml(i.body_html) }} />}
                  </li>
                ))}
              </ul>
            </Reveal>
          )
        })}
      </section>
      {updated && <p className="wrap mt-20 text-sm muted">Last updated {formatDate(updated)}.</p>}
    </>
  )
}
