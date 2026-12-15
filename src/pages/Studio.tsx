import { Engagement } from '@/components/Engage'
import { motion, AnimatePresence } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Empty, PageHeader } from '@/components/Blocks'
import { Cover } from '@/components/Cover'
import { Lightbox } from '@/components/Lightbox'
import { useMeta } from '@/lib/meta'
import { useContentOf, useSite } from '@/lib/site'
import { IconExpand } from '@/components/Icons'
import { sanitizeHtml, toEmbedUrl } from '@/lib/sanitize'
import { formatDate } from '@/lib/utils'
import { ShareBar } from '@/components/ShareBar'
import NotFound from './NotFound'
import { isDrive } from '@/lib/drive'
import { MediaPlayer } from '@/components/MediaPlayer'
import { IconPlay } from '@/components/Icons'

export const CREATIVE_TYPES: Record<string, string> = { photo: 'Photography', 'ai-art': 'AI artwork', design: 'Graphic design', video: 'Video', music: 'Music', document: 'Documents', other: 'Other' }
const ASPECTS = ['aspect-[4/5]', 'aspect-square', 'aspect-[3/4]', 'aspect-[4/3]', 'aspect-[2/3]']

export default function Studio() {
  const items = useContentOf('creative')
  useMeta('Creative Studio', 'Photography, AI artwork, design, video and music by Shloimy Eisenbach.')
  const [filter, setFilter] = useState('all')
  const [lb, setLb] = useState<number | null>(null)
  const types = Object.entries(CREATIVE_TYPES).filter(([k]) => items.some((i) => i.subtype === k))
  const list = useMemo(() => items.filter((i) => filter === 'all' || i.subtype === filter), [items, filter])
  return (
    <>
      <PageHeader title="Creative Studio" lede="Photographs, artwork, design and sound — made for the joy of making.">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by medium">
          <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All work</button>
          {types.map(([k, v]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{v}</button>)}
        </div>
      </PageHeader>
      <section className="wrap">
        {!list.length ? <Empty title="The studio is quiet" body="Nothing in this medium yet." /> : (
          <motion.div layout className="columns-1 gap-4 sm:columns-2 lg:columns-3">
            <AnimatePresence>
              {list.map((c, i) => (
                <motion.figure layout key={c.id} initial={{ opacity: 0, y: 40, scale: 0.96, filter: 'blur(8px)' }} whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} viewport={{ once: true, margin: '0px 0px -6% 0px' }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: (i % 3) * 0.06 }} className="group relative mb-4 break-inside-avoid overflow-hidden rounded-[22px]">
                  <Link to={`/studio/${c.slug}`} className="block">
                    <div className={c.cover_url || isDrive(c.media_url) || isDrive(c.embed_url) ? '' : ASPECTS[i % ASPECTS.length]}><Cover src={c.cover_url || (c.subtype === 'photo' || c.subtype === 'ai-art' || c.subtype === 'design' || isDrive(c.media_url) ? c.media_url : isDrive(c.embed_url) ? c.embed_url : null)} seed={c.slug} alt={c.title} className="transition-transform duration-[1.2s] group-hover:scale-[1.04]" /></div>
                    {(c.subtype === 'video' || /youtu|vimeo|drive\.google/.test(c.embed_url || '')) && <span aria-hidden className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md ring-1 ring-white/30 transition-transform duration-500 group-hover:scale-110"><IconPlay width={22} height={22} /></span>}
                    <figcaption className="absolute inset-x-0 bottom-0 translate-y-2 bg-gradient-to-t from-black/75 to-transparent p-5 pt-14 text-white opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:opacity-100">
                      <div className="text-[13px] text-white/70">{CREATIVE_TYPES[c.subtype || 'other']}</div>
                      <div className="font-[590]">{c.title}</div>
                    </figcaption>
                  </Link>
                  <button onClick={() => setLb(list.indexOf(c))} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/50 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 focus:opacity-100" aria-label={`View ${c.title} full screen`}><IconExpand /></button>
                </motion.figure>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </section>
      <Lightbox items={list.map((c) => ({ src: c.media_url || c.cover_url, embed: c.embed_url, title: c.title, caption: c.excerpt, type: c.subtype || undefined, aspect: c.media_aspect }))} index={lb} onIndex={setLb} />
    </>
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
      <Link to="/studio" className="text-sm muted hover:text-[var(--fg)]">Creative Studio</Link>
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
