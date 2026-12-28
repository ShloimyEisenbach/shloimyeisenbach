import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { imageUrl } from '@/lib/drive'
import { safeHref } from '@/lib/utils'
import { countdownTo, type NotebookPage, type Task } from './data'

/** A small hand-drawn box, slightly wobbly, drawn in pencil. */
const PencilBox = ({ checked }: { checked: boolean }) => (
  <svg viewBox="0 0 24 24" className="p" aria-hidden>
    <path d="M3.2 4.1 C8 3.4 15 3.8 20.6 3.3 C21 8.6 20.4 14.8 20.9 20.4 C14.6 20.9 8.8 20.2 3.4 20.8 C3.9 15.2 2.8 9.4 3.2 4.1 Z" fill="none" stroke="#3a3a3e" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
    {checked && <path d="M6 12.5 L10.4 17 L19.5 5" fill="none" stroke="#3a3a3e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
  </svg>
)

/** Rows stay in the same place while the penciled list turns into a phone list (driven by --m, 0 → 1). */
function Checklist({ page, live, inert }: { page: NotebookPage; live: boolean; inert?: boolean }) {
  const [done, setDone] = useState<Record<string, boolean>>(() => Object.fromEntries(page.tasks.map((t) => [t.id, t.done])))
  useEffect(() => { setDone(Object.fromEntries(page.tasks.map((t) => [t.id, t.done]))) }, [page.tasks])
  const left = page.tasks.filter((t) => !done[t.id]).length
  return (
    <div className="nb-list" data-live={live ? '1' : '0'}>
      <div className="nb-sketchbox" />
      <div className="nb-phone" />
      <div className="nb-phone-title" aria-hidden>{page.title || 'Checklist'}</div>
      <ul aria-label={`${page.title || 'Checklist'}: ${left} of ${page.tasks.length} left`}>
        {page.tasks.map((t: Task) => (
          <li key={t.id} className={`nb-row${done[t.id] ? ' done' : ''}`}>
            <span className="nb-box"><PencilBox checked={!!done[t.id]} /><span className="u"><svg viewBox="0 0 24 24" aria-hidden><path d="M5 12.5 L10 17.5 L19 6.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></span></span>
            <span className="nb-txt"><span className="p" aria-hidden>{t.text}</span><span className="u">{t.text}</span></span>
            {!inert && <button type="button" className="nb-row-btn" role="checkbox" aria-checked={!!done[t.id]} aria-label={t.text} tabIndex={live ? 0 : -1} onClick={() => setDone((d) => ({ ...d, [t.id]: !d[t.id] }))} />}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Countdown({ page }: { page: NotebookPage }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [])
  const c = page.event_at ? countdownTo(page.event_at, page.timezone, now) : null
  if (!c) return <p className="nb-when" style={{ margin: 'auto' }}>Pick a date in the admin</p>
  const when = new Intl.DateTimeFormat('en-US', { timeZone: page.timezone, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(c.at))
  return (
    <>
      <div className="nb-count" role="timer" aria-label={c.done ? 'It’s here' : `${c.days} days, ${c.hours} hours and ${c.minutes} minutes to go`}>
        {([['days', c.days], ['hours', c.hours], ['min', c.minutes], ['sec', c.seconds]] as const).map(([l, v]) => <div key={l}><b>{String(v).padStart(l === 'days' ? 1 : 2, '0')}</b><span>{l}</span></div>)}
      </div>
      <p className="nb-when">{c.done ? 'It’s here!' : when}</p>
    </>
  )
}

/**
 * What's written on one page. Real HTML, so it's readable, selectable and tappable.
 * `live` lets the checklist be tapped; `inert` drops controls (for the copies used while a page turns).
 */
export function PageContent({ page, index, live = true, inert = false }: { page: NotebookPage; index: number; live?: boolean; inert?: boolean }) {
  const href = page.link ? safeHref(page.link) : ''
  const internal = href.startsWith('/')
  return (
    <div className="nb-page">
      <div className="nb-meta"><span>No. {index + 1}</span>{page.status && <span className="nb-tag">{page.status}</span>}</div>
      <h2 className="nb-q" dir="auto">{page.question || page.title}</h2>
      {page.description && page.style !== 'checklist' && <p className="nb-desc" dir="auto">{page.description}</p>}
      {page.style === 'checklist' && <Checklist page={page} live={live} inert={inert} />}
      {page.style === 'countdown' && <Countdown page={page} />}
      {page.style === 'sketch' && <div className="nb-sketch">{page.image ? <img src={imageUrl(page.image, 1400) ?? page.image} alt={`Sketch: ${page.title}`} referrerPolicy="no-referrer" draggable={false} /> : <span className="nb-hand" style={{ opacity: .5 }}>(sketch goes here)</span>}</div>}
      <div className="nb-foot">
        <span className="nb-title">{page.title}</span>
        {href && !inert && (internal ? <Link to={href} className="nb-link">Open →</Link> : <a href={href} target="_blank" rel="noopener noreferrer" className="nb-link">Open →</a>)}
      </div>
    </div>
  )
}

/** A page on its own sheet of paper, e.g. for the gallery or when motion is reduced. */
export function PaperCard({ page, index, width }: { page: NotebookPage; index: number; width: number }) {
  return (
    <div className="nb relative" style={{ '--pw': `${width}px`, '--m': 1, width, height: width * 1.36 } as React.CSSProperties}>
      <div className="nb-paper" style={{ borderRadius: 12, boxShadow: '0 24px 50px -24px rgb(0 0 0 / .45)' }}><PageContent page={page} index={index} /></div>
    </div>
  )
}
