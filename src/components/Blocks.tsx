import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { ContentItem, Project } from '@/lib/types'
import { cn, formatDate, readingTime } from '@/lib/utils'
import { Cover } from './Cover'
import { projectCover } from './home/media'
import { Opening } from './mind/Opening'
import type { Kind } from './mind/pages'
import { ParallaxMedia, RevealText, Tilt } from './motion'

export function PageHeader({ title, lede, children, art }: { title: string; lede?: string; children?: ReactNode; art?: Kind }) {
  if (art) return <Opening kind={art}><h1 className="h1">{title}</h1>{lede && <p className="lede mt-3 md:mt-6">{lede}</p>}{children && <div className="mt-6 md:mt-9">{children}</div>}</Opening>
  return (
    <header className="wrap pb-14 pt-36 md:pb-20 md:pt-52">
      <h1 className="h1 max-w-[16ch]">{title}</h1>
      {lede && <p className="lede mt-7 md:mt-9">{lede}</p>}
      {children && <div className="mt-11">{children}</div>}
    </header>
  )
}

export function SectionHead({ title, subtitle, link, linkLabel }: { title: string; subtitle?: string; link?: string; linkLabel?: string }) {
  return (
    <div className="mb-11 flex flex-wrap items-end justify-between gap-6 md:mb-16">
      <div>
        <RevealText text={title} className="h2" />
        {subtitle && <p className="mt-3 max-w-xl muted text-[1.05rem]">{subtitle}</p>}
      </div>
      {link && <Link to={link} className="btn btn-ghost btn-sm">{linkLabel || 'View all'}</Link>}
    </div>
  )
}

const STATUS: Record<Project['status_label'], string> = { idea: 'Idea', 'in-progress': 'In progress', live: 'Live', paused: 'Paused', archived: 'Archived' }
export const projectStatus = (p: Project) => STATUS[p.status_label]

export function ProjectCard({ p, large }: { p: Project; large?: boolean }) {
  return (
    <Tilt max={5} className="h-full rounded-[28px]">
      <Link to={`/projects/${p.slug}`} className="group tile flex h-full flex-col overflow-hidden rounded-[28px]">
        <div className={cn('overflow-hidden', large ? 'aspect-[16/10]' : 'aspect-[4/3]')}>
          <div className="h-full transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]"><ParallaxMedia amount={7}><Cover src={projectCover(p)} seed={p.slug} alt={p.title} /></ParallaxMedia></div>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-6">
          <div className="flex items-center gap-2 text-[13px] muted">
            <span className={cn('h-1.5 w-1.5 rounded-full', p.status_label === 'live' ? 'bg-[var(--fg)]' : 'bg-[var(--faint)]')} />
            {projectStatus(p)}{p.launch_date && <span>· {formatDate(p.launch_date, { year: 'numeric', month: 'short' })}</span>}
          </div>
          <h3 className="h3">{p.title}</h3>
          <p className="muted line-clamp-2">{p.summary}</p>
        </div>
      </Link>
    </Tilt>
  )
}

export function ArticleRow({ a }: { a: ContentItem }) {
  return (
    <Link to={`/ideas/${a.slug}`} className="arrive group grid gap-2 border-t hairline py-8 md:grid-cols-[180px_1fr_auto] md:items-baseline md:gap-10">
      <span className="text-sm muted">{formatDate(a.published_at, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
      <div>
        <h3 className="h3 transition-transform duration-500 group-hover:translate-x-1.5">{a.title}</h3>
        <p className="mt-2 muted max-w-2xl">{a.excerpt}</p>
      </div>
      <span className="text-sm muted">{readingTime(a.body_html)} min read</span>
    </Link>
  )
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="tile grid place-items-center rounded-[28px] px-6 py-20 text-center">
      <div><h3 className="h3">{title}</h3><p className="mx-auto mt-2 max-w-md muted">{body}</p>{action && <div className="mt-6">{action}</div>}</div>
    </div>
  )
}
