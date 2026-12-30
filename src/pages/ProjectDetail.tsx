import { Engagement } from '@/components/Engage'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { projectStatus } from '@/components/Blocks'
import { Cover } from '@/components/Cover'
import { Lightbox } from '@/components/Lightbox'
import { Reveal, RevealText } from '@/components/motion'
import { useMeta } from '@/lib/meta'
import { sanitizeHtml, toEmbedUrl } from '@/lib/sanitize'
import { useSite } from '@/lib/site'
import { formatDate } from '@/lib/utils'
import NotFound from './NotFound'
import { ShareBar } from '@/components/ShareBar'
import { imageUrl } from '@/lib/drive'
import { MediaPlayer } from '@/components/MediaPlayer'

export default function ProjectDetail() {
  const { slug } = useParams()
  const { bundle, ready } = useSite()
  const p = bundle.projects.find((x) => x.slug === slug)
  useMeta(p?.seo_title || p?.title, p?.seo_description || p?.summary, p?.cover_url)
  const [lb, setLb] = useState<number | null>(null)
  if (!p) return ready ? <NotFound /> : <div className="min-h-screen" />
  const video = toEmbedUrl(p.video_url)
  const facts: [string, string][] = [
    ['Status', projectStatus(p)],
    ...(p.launch_date ? [['Launched', formatDate(p.launch_date, { year: 'numeric', month: 'long' })] as [string, string]] : []),
    ...(p.technologies.length ? [['Built with', p.technologies.join(', ')] as [string, string]] : []),
  ]
  return (
    <article>
      <header className="wrap pb-12 pt-40">
        <Link to="/projects" className="inline-block py-2 text-[15px] muted hover:text-[var(--fg)]">Projects</Link>
        <RevealText as="h1" text={p.title} className="h1 mt-4 max-w-[18ch]" />
        <p className="lede mt-6 max-w-[48ch]">{p.summary}</p>
        <dl className="mt-10 grid gap-6 border-t hairline pt-6 sm:grid-cols-3">
          {facts.map(([k, v]) => <div key={k}><dt className="text-sm muted">{k}</dt><dd className="mt-1 font-medium">{v}</dd></div>)}
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          {p.external_url && <a href={p.external_url} target={p.external_url.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="btn btn-primary">Visit project ↗</a>}
          <ShareBar title={p.title} />
        </div>
      </header>
      <Reveal className="wrap"><div className="aspect-[16/8] overflow-hidden rounded-[32px]"><Cover src={p.cover_url} seed={p.slug} alt={p.title} /></div></Reveal>
      <div className="wrap mt-20 grid gap-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="prose-se" dangerouslySetInnerHTML={{ __html: sanitizeHtml(p.description_html) }} />
        {p.story && (
          <aside className="tile h-fit rounded-[28px] p-8 lg:sticky lg:top-28">
            <h2 className="h3">Behind the creation</h2>
            <p className="mt-4 font-serif text-lg leading-relaxed muted">{p.story}</p>
          </aside>
        )}
      </div>
      {video && <div className="wrap mt-20"><div className="-mx-[clamp(1.25rem,4vw,3rem)] sm:mx-0"><MediaPlayer embed={p.video_url} title={`${p.title} video`} aspect={p.media_aspect} /></div></div>}
      {p.gallery.length > 0 && (
        <div className="wrap mt-20 columns-1 gap-4 sm:columns-2 lg:columns-3">
          {p.gallery.map((g, i) => <button key={g} onClick={() => setLb(i)} className="mb-4 block w-full overflow-hidden rounded-[20px]"><img src={imageUrl(g, 1600)!} referrerPolicy="no-referrer" alt={`${p.title} image ${i + 1}`} loading="lazy" className="w-full transition-transform duration-700 hover:scale-[1.03]" /></button>)}
        </div>
      )}
      <div className="wrap mt-20 max-w-[920px]"><Engagement target={`project:${p.id}`} comments={bundle.settings.comments_enabled !== false} /></div>
      <Lightbox items={p.gallery.map((src) => ({ src, title: p.title, type: 'image' }))} index={lb} onIndex={setLb} />
    </article>
  )
}
