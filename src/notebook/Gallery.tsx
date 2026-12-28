import { forwardRef } from 'react'
import { Link } from 'react-router-dom'
import { imageUrl } from '@/lib/drive'
import { safeHref } from '@/lib/utils'
import { countdownTo, type NotebookPage } from './data'

function Visual({ p }: { p: NotebookPage }) {
  if (p.style === 'sketch' && p.image) return <img src={imageUrl(p.image, 900) ?? p.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-full w-full object-contain p-4 mix-blend-multiply" />
  if (p.style === 'checklist') return (
    <ul className="grid w-full gap-2 p-5 text-[14px]">
      {p.tasks.slice(0, 4).map((t) => <li key={t.id} className="flex items-center gap-2.5"><span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${t.done ? 'border-emerald-500 bg-emerald-500' : 'border-neutral-300'}`} />{<span className={t.done ? 'text-neutral-400 line-through' : 'text-neutral-800'}>{t.text}</span>}</li>)}
    </ul>
  )
  if (p.style === 'countdown' && p.event_at) {
    const c = countdownTo(p.event_at, p.timezone)
    return c ? <p className="text-center text-neutral-800"><b className="block text-5xl font-[650] tracking-tight">{c.days}</b><span className="text-sm text-neutral-500">days to go</span></p> : null
  }
  return null
}

/** Ordinary project cards: after the notebook, and on their own when motion is reduced. */
export const NotebookGallery = forwardRef<HTMLElement, { pages: NotebookPage[]; stacked?: boolean; heading?: string }>(function NotebookGallery({ pages, stacked, heading = 'Projects from the notebook' }, ref) {
  return (
    <section ref={ref} id="notebook-projects" aria-labelledby="nb-gallery-h" className="wrap scroll-mt-28 py-20">
      <h2 id="nb-gallery-h" className="h2">{heading}</h2>
      <div className={stacked ? 'mt-10 grid max-w-xl gap-5' : 'mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3'}>
        {pages.map((p) => {
          const href = p.link ? safeHref(p.link) : ''
          return (
            <article key={p.id} className="tile flex flex-col overflow-hidden">
              <div className="grid aspect-[4/3] place-items-center bg-[#f7f4ed]"><Visual p={p} /></div>
              <div className="flex flex-1 flex-col p-6">
                {p.status && <span className="chip !h-7 w-fit">{p.status}</span>}
                <h3 className="mt-3 text-xl font-[640] tracking-[-0.02em]">{p.title}</h3>
                <p className="mt-2 muted" dir="auto">{p.question}</p>
                {p.description && <p className="mt-2 text-[15px] muted">{p.description}</p>}
                {href && <div className="mt-auto pt-5">{href.startsWith('/') ? <Link to={href} className="btn btn-ghost btn-sm">Open {p.title}</Link> : <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">Open {p.title}</a>}</div>}
              </div>
            </article>
          )
        })}
      </div>
      <Link to="/projects" className="link-u mt-10 inline-block py-2 font-medium">See all projects</Link>
    </section>
  )
})
