import { Engagement } from '@/components/Engage'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion, useScroll, useSpring } from 'motion/react'
import { ArticleRow, Empty, PageHeader } from '@/components/Blocks'
import { RiseIn } from '@/components/motion'
import { Cover } from '@/components/Cover'
import { ShareBar } from '@/components/ShareBar'
import { useMeta } from '@/lib/meta'
import { sanitizeHtml } from '@/lib/sanitize'
import { useContentOf, useSite } from '@/lib/site'
import { formatDate, readingTime } from '@/lib/utils'
import NotFound from './NotFound'

export default function Ideas() {
  const items = useContentOf('article')
  useMeta('Ideas & Thoughts', 'Articles, opinions, discoveries and announcements by Shloimy Eisenbach.')
  const [tag, setTag] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const tags = useMemo(() => [...new Set(items.flatMap((i) => i.tags))].sort(), [items])
  const list = items
    .filter((i) => !tag || i.tags.includes(tag))
    .filter((i) => !q || (i.title + ' ' + i.excerpt).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.published_at || '').localeCompare(a.published_at || ''))
  return (
    <>
      <PageHeader art="notes" title="Ideas & thoughts" lede="Notes on building, working and paying attention.">
        <div className="flex flex-wrap items-center gap-2">
          <input className="input !h-9 !w-56 !rounded-full" placeholder="Search writing" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search articles" />
          <button className="chip" aria-pressed={!tag} onClick={() => setTag(null)}>All topics</button>
          {tags.map((t) => <button key={t} className="chip" aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
        </div>
      </PageHeader>
      <section className="wrap">
        {list.length ? <div className="border-b hairline">{list.map((a, i) => <RiseIn key={a.id} i={i}><ArticleRow a={a} /></RiseIn>)}</div> : <Empty title="No articles match" body="Clear the search or pick another topic." />}
      </section>
    </>
  )
}

export function Article() {
  const { slug } = useParams()
  const { bundle, ready } = useSite()
  const a = bundle.content.find((x) => x.type === 'article' && x.slug === slug)
  useMeta(a?.seo_title || a?.title, a?.seo_description || a?.excerpt, a?.cover_url)
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })
  if (!a) return ready ? <NotFound /> : <div className="min-h-screen" />
  const related = bundle.content.filter((x) => x.type === 'article' && x.id !== a.id && x.tags.some((t) => a.tags.includes(t))).slice(0, 2)
  return (
    <article>
      <motion.div className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-[var(--accent)]" style={{ scaleX }} aria-hidden />
      <header className="wrap max-w-[920px] pb-12 pt-40">
        <Link to="/ideas" className="inline-block py-2 text-[15px] muted hover:text-[var(--fg)]">Ideas & thoughts</Link>
        <h1 className="h1 mt-5 !text-[clamp(2.4rem,5.4vw,4.6rem)]">{a.title}</h1>
        {a.excerpt && <p className="lede mt-6 !max-w-[46ch]">{a.excerpt}</p>}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t hairline pt-5 text-sm muted">
          <span>{formatDate(a.published_at)} · {readingTime(a.body_html)} min read{a.category ? ` · ${a.category}` : ''}</span>
          <ShareBar title={a.title} compact />
        </div>
      </header>
      {a.cover_url && <div className="wrap max-w-[1100px]"><div className="aspect-[16/9] overflow-hidden rounded-[28px]"><Cover src={a.cover_url} seed={a.slug} alt="" /></div></div>}
      <div className="wrap mt-14 flex max-w-[920px] justify-start">
        <div className="prose-se" dangerouslySetInnerHTML={{ __html: sanitizeHtml(a.body_html) }} />
      </div>
      {a.tags.length > 0 && <div className="wrap mt-12 max-w-[920px]"><ul className="flex flex-wrap gap-2">{a.tags.map((t) => <li key={t} className="chip">{t}</li>)}</ul></div>}
      <div className="wrap mt-16 max-w-[920px]"><Engagement target={`article:${a.id}`} comments={bundle.settings.comments_enabled !== false} /></div>
      {related.length > 0 && (
        <aside className="wrap mt-24 max-w-[920px]"><h2 className="h3 mb-2">Keep reading</h2><div className="border-b hairline">{related.map((r) => <ArticleRow key={r.id} a={r} />)}</div></aside>
      )}
    </article>
  )
}
