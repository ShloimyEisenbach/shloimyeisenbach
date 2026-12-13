import { useMemo, useState } from 'react'
import { Empty, PageHeader, ProjectCard } from '@/components/Blocks'
import { Reveal } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import type { Project } from '@/lib/types'

const KINDS: { k: Project['kind'] | 'all'; label: string }[] = [
  { k: 'all', label: 'Everything' }, { k: 'app', label: 'Apps' }, { k: 'website', label: 'Websites' }, { k: 'business', label: 'Businesses' }, { k: 'experiment', label: 'Experiments' }, { k: 'technology', label: 'Technology' },
]

export default function Projects() {
  const { bundle } = useSite()
  useMeta('Projects', 'Applications, websites, businesses and experiments by Shloimy Eisenbach.')
  const [kind, setKind] = useState<(typeof KINDS)[number]['k']>('all')
  const list = useMemo(() => bundle.projects.filter((p) => p.visibility !== 'unlisted' && (kind === 'all' || p.kind === kind)).sort((a, b) => Number(b.featured) - Number(a.featured) || a.sort_order - b.sort_order), [bundle.projects, kind])
  const kinds = KINDS.filter((k) => k.k === 'all' || bundle.projects.some((p) => p.kind === k.k))
  return (
    <>
      <PageHeader title="Projects" lede="Things I have built, launched, or am still figuring out.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter projects">
          {kinds.map((k) => <button key={k.k} className="chip" aria-pressed={kind === k.k} onClick={() => setKind(k.k)}>{k.label}</button>)}
        </div>
      </PageHeader>
      <section className="wrap">
        {list.length ? (
          <div className="grid gap-5 md:grid-cols-2">
            {list.map((p, i) => <Reveal key={p.id} delay={(i % 2) * 0.08}><ProjectCard p={p} large={i === 0} /></Reveal>)}
          </div>
        ) : <Empty title="Nothing here yet" body="No projects in this category. Try another filter." />}
      </section>
    </>
  )
}
