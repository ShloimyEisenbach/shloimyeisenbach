import { Engagement } from '@/components/Engage'
import { motion, AnimatePresence } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Empty, PageHeader, SectionHead } from '@/components/Blocks'
import { coverOf, isVertical, isVideo, projectCover } from '@/components/home/media'
import { Cover } from '@/components/Cover'
import { Lightbox } from '@/components/Lightbox'
import { useMeta } from '@/lib/meta'
import { useContentOf, useSite } from '@/lib/site'
import { IconExpand } from '@/components/Icons'
import { sanitizeHtml, toEmbedUrl } from '@/lib/sanitize'
import { cn, formatDate } from '@/lib/utils'
import { ShareBar } from '@/components/ShareBar'
import NotFound from './NotFound'
import { isDrive } from '@/lib/drive'
import { MediaPlayer } from '@/components/MediaPlayer'
import { IconPlay } from '@/components/Icons'

export { CREATIVE_LABELS as CREATIVE_TYPES } from '@/components/home/labels'
import { CREATIVE_LABELS as CREATIVE_TYPES } from '@/components/home/labels'
const ASPECTS = ['aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-[4/3]', 'aspect-[2/3]']

export default function Studio() {
  const items = useContentOf('creative')
  useMeta('Creative Work', 'Photography, AI artwork, design, video and music by Shloimy Eisenbach.')
  const [filter, setFilter] = useState('all')
  const [lb, setLb] = useState<number | null>(null)
  const types = Object.entries(CREATIVE_TYPES).filter(([k]) => items.some((i) => i.subtype === k))
  const list = useMemo(() => items.filter((i) => filter === 'all' || i.subtype === filter), [items, filter])
  return (
    <>
      <PageHeader art="work" title="Creative Work" lede="Videos, designs and digital projects, made for clients, for simchas and for the joy of it.">
        <div className="swipe-row" role="group" aria-label="Filter by medium">
          <button className="chip chip-lg shrink-0" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All work</button>
          {types.map(([k, v]) => <button key={k} className="chip chip-lg shrink-0" aria-pressed={filter === k} onClick={() => setFilter(k)}>{v}</button>)}
        </div>
      </PageHeader>
      <section className="wrap">
        {!list.length ? <Empty title="The studio is quiet" body="Nothing in this medium yet." /> : (
          <motion.div layout className="columns-1 gap-8 sm:columns-2 xl:gap-12">
            <AnimatePresence>
              {list.map((c, i) => (
                <motion.figure layout key={c.id} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, margin: '0px 0px -6% 0px' }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: (i % 3) * 0.06 }} className="group relative mb-14 break-inside-avoid md:mb-20">
                  <Link to={`/studio/${c.slug}`} className="arrive arrive-tall block">
                    <div className={cn('relative overflow-hidden rounded-[26px] md:rounded-[32px]', isVertical(c) ? 'aspect-[9/16]' : isVideo(c) ? 'aspect-video' : coverOf(c) ? 'min-h-48' : ASPECTS[i % ASPECTS.length])}><Cover eager={i < 3} src={coverOf(c)} seed={c.slug} alt={c.title} className="transition-transform duration-[1.2s] group-hover:scale-[1.04]" />{isVideo(c) && <span aria-hidden className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md ring-1 ring-white/30 transition-transform duration-500 group-hover:scale-110"><IconPlay width={24} height={24} /></span>}</div>
                    <figcaption className="pt-5">
                      <div dir="auto" className="text-left text-[1.375rem] font-[540] leading-[1.25] tracking-[-0.03em]">{c.title}</div>
                      <div className="mt-1.5 text-[1rem] muted">{CREATIVE_TYPES[c.subtype || 'other']}</div>
                    </figcaption>
                  </Link>
                  <button onClick={() => setLb(list.indexOf(c))} className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/50 text-white backdrop-blur transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" aria-label={`View ${c.title} full screen`}><IconExpand /></button>
                </motion.figure>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </section>
      <DigitalProjects />
      <Lightbox items={list.map((c) => ({ src: c.media_url || c.cover_url, embed: c.embed_url, title: c.title, caption: c.excerpt, type: c.subtype || undefined, aspect: c.media_aspect }))} index={lb} onIndex={setLb} />
    </>
  )
}

/** The websites and apps, under the videos and designs. */
function DigitalProjects() {
  const { bundle } = useSite()
  const ps = bundle.projects.filter((p) => p.visibility !== 'unlisted').sort((a, b) => Number(b.featured) - Number(a.featured) || a.sort_order - b.sort_order).slice(0, 4)
  if (!ps.length) return null
  return (
    <section className="wrap mt-20 md:mt-28">
      <SectionHead title="Digital projects" link="/projects" linkLabel="All projects" />
      <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2">{ps.map((p) => (
        <Link key={p.id} to={`/projects/${p.slug}`} className="arrive group block">
          <span className="block aspect-[16/10] overflow-hidden rounded-[20px] ring-1 ring-[var(--line)] bg-[var(--surface-2)]"><Cover src={projectCover(p)} seed={p.slug} className="object-left-top transition-transform duration-700 group-hover:scale-[1.03]" /></span>
          <span className="mt-4 block text-[19px] font-[590] tracking-[-0.02em]">{p.title}</span><span className="mt-1 block max-w-[52ch] text-[16px] leading-snug muted">{p.summary}</span>
        </Link>))}</div>
    </section>
  )
}

export function StudioItem() {
  const { slug } = useParams()
  const { bundle, ready } = useSite()
  const c = bundle.content.find((x) => x.type === 'creative' && x.slug === slug)
  useMeta(c?.seo_title || c?.title, c?.seo_description || c?.excerpt, c?.cover_url)
  const [lb, setLb] = useState<number | null>(null)
  const [shape, setShape] = useState(16 / 9)
  if (!c) return ready ? <NotFound /> : <div className="min-h-screen" />
  const imageType = ['photo', 'ai-art', 'design'].includes(c.subtype || '')
  const playable = !!toEmbedUrl(c.embed_url) || (!imageType && isDrive(c.media_url)) || /\.(mp4|webm|mov)(\?|$)/i.test(c.media_url || '')
  const isAudio = c.media_url && /\.(mp3|wav|ogg|m4a)/i.test(c.media_url)
  const isDoc = c.media_url && /\.pdf/i.test(c.media_url)
  return (
    <article className="wrap pt-36">
      <Link to="/studio" className="inline-block py-2 text-[15px] muted hover:text-[var(--fg)]">Creative Work</Link>
      <div className={`mt-6 grid gap-12 ${playable && shape < 0.9 ? 'lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-16' : 'lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]'}`}>
        <div className={playable ? `-mx-[clamp(1.25rem,4vw,3rem)] sm:mx-0 ${shape < 0.9 ? 'lg:w-[var(--mw)]' : ''}` : 'overflow-hidden rounded-[28px]'} style={{ '--mw': `calc(82svh * ${shape})` } as React.CSSProperties}>
          {playable ? <MediaPlayer media={c.media_url} embed={c.embed_url} title={c.title} kind={c.subtype} aspect={c.media_aspect} onShape={setShape} />
            : isDoc && !isDrive(c.media_url) ? <iframe src={c.media_url!} title={c.title} className="h-[80vh] w-full bg-white" />
            : <button className="block w-full" onClick={() => setLb(0)} aria-label="View full screen"><Cover src={c.media_url || c.cover_url} seed={c.slug} alt={c.title} className="max-h-[85vh] object-contain" /></button>}
          {isAudio && <audio src={c.media_url!} controls className="mt-4 w-full" />}
        </div>
        <div className="lg:sticky lg:top-28 lg:h-fit">
          <div className="text-sm muted">{CREATIVE_TYPES[c.subtype || 'other']} · {formatDate(c.published_at)}</div>
          <h1 className="h2 mt-3">{c.title}</h1>
          {c.excerpt && <p className="mt-4 text-lg muted">{c.excerpt}</p>}
          {c.body_html && <div className="prose-se mt-6 !text-[1.05rem]" dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.body_html) }} />}
          {c.story && <div className="tile mt-8 rounded-[22px] p-6"><h2 className="font-[600]">Behind the creation</h2><p className="mt-2 font-serif leading-relaxed muted">{c.story}</p></div>}
          {c.tags.length > 0 && <ul className="mt-6 flex flex-wrap gap-2">{c.tags.map((t) => <li key={t} className="chip">{t}</li>)}</ul>}
          <div className="mt-8"><ShareBar title={c.title} /></div>
        </div>
      </div>
      <div className="mx-auto mt-16 max-w-[920px]"><Engagement target={`creative:${c.id}`} comments={bundle.settings.comments_enabled !== false} /></div>
      <Lightbox items={[{ src: imageType ? c.media_url || c.cover_url : c.cover_url, title: c.title, type: 'image' }]} index={lb} onIndex={setLb} />
    </article>
  )
}
