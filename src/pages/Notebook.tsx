import { useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import '@fontsource/caveat/500.css'
import '@fontsource/caveat/600.css'
import '@fontsource/caveat/700.css'
import { useMeta } from '@/lib/meta'
import { useNotebook } from '@/notebook/data'
import { NotebookScene } from '@/notebook/Scene'
import { NotebookGallery } from '@/notebook/Gallery'

/** /notebook — an interactive idea notebook (prototype; not linked from the homepage). */
export default function Notebook() {
  const data = useNotebook()
  const reduce = useReducedMotion()
  const gallery = useRef<HTMLElement>(null)
  useMeta('Idea notebook', 'How my projects start: a question I can’t leave alone, sketched out in a notebook.')

  const toProjects = () => {
    const g = gallery.current
    if (!g) return
    window.scrollTo({ top: g.getBoundingClientRect().top + window.scrollY - 84, behavior: reduce ? 'auto' : 'smooth' })
    g.focus?.({ preventScroll: true })
  }

  if (!data) return <div className="min-h-[100svh]" aria-busy="true" />
  if (reduce) return (
    <>
      <header className="wrap pb-2 pt-36">
        <p className="text-[13px] uppercase tracking-[0.2em] muted">{data.settings.cover_title} · Notebook</p>
        <h1 className="h2 mt-3 max-w-2xl">{data.settings.opening_line}</h1>
      </header>
      <NotebookGallery ref={gallery} pages={data.pages} stacked heading="Projects" />
    </>
  )
  return (
    <>
      <h1 className="sr-only">{data.settings.cover_title}: idea notebook</h1>
      {data.pages.length > 0
        ? <NotebookScene data={data} onViewProjects={toProjects} />
        : <p className="wrap pt-40 text-center muted">The notebook is empty for now.</p>}
      <NotebookGallery ref={gallery} pages={data.pages} />
    </>
  )
}
