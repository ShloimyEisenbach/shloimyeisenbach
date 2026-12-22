import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { useMeta } from '@/lib/meta'
import { cn } from '@/lib/utils'
import { RevealText } from '@/components/motion'
import { IconSearch } from '@/components/Icons'
import { Design } from '@/simcha/Design'
import { Editor } from '@/simcha/Editor'
import { useSimcha } from '@/simcha/data'
import { LANG_LABELS, type FontDef, type Lang, type Template } from '@/simcha/types'
import NotFound from './NotFound'

/** Draws the design itself, scaled to the card, once it scrolls near the screen. */
export function TemplateThumb({ t, fonts, className }: { t: Template; fonts: FontDef[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el)
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '400px' }); io.observe(el)
    return () => { ro.disconnect(); io.disconnect() }
  }, [])
  return (
    <div ref={box} className={cn('relative overflow-hidden bg-[var(--surface-2)]', className)} style={{ aspectRatio: `${t.width} / ${t.height}` }}>
      {seen && w > 0 && (t.preview
        ? <img src={t.preview} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        : <Design t={t} fonts={fonts} scale={w / t.width} className="pointer-events-none" />)}
    </div>
  )
}

export default function Simcha() {
  const { slug } = useParams()
  return slug ? <SimchaEditor slug={slug} /> : <Gallery />
}

function Gallery() {
  useMeta('Simcha Studio · Free Jewish invitations', 'Design beautiful Jewish invitations and announcements for free: weddings, bris, bar mitzvah, kiddush, vach nacht and more, in Hebrew, Yiddish or English. No sign-up and no watermark.')
  const { categories, templates, fonts } = useSimcha()
  const [params, setParams] = useSearchParams()
  const cat = params.get('c') ?? 'all'
  const lang = (params.get('l') ?? 'all') as Lang | 'all'
  const [q, setQ] = useState('')
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v === 'all') p.delete(k); else p.set(k, v); setParams(p, { replace: true }) }
  const counts = useMemo(() => { const m = new Map<string, number>(); templates.forEach((t) => m.set(t.category, (m.get(t.category) ?? 0) + 1)); return m }, [templates])
  const catName = (id: string) => categories.find((c) => c.id === id)
  const list = templates.filter((t) => (cat === 'all' || t.category === cat) && (lang === 'all' || t.lang === lang)
    && (!q || `${t.title} ${catName(t.category)?.name ?? ''} ${catName(t.category)?.name_he ?? ''}`.toLowerCase().includes(q.toLowerCase())))
  const shownCats = categories.filter((c) => c.enabled && counts.get(c.id))

  return (
    <>
      <header className="wrap pb-10 pt-36 md:pt-44">
        <p className="mb-4 flex flex-wrap gap-2 text-[13px]"><span className="chip !h-7">Free</span><span className="chip !h-7">No sign-up</span><span className="chip !h-7">No watermark</span></p>
        <RevealText as="h1" text="Simcha Studio" className="h1" />
        <p className="mt-3 text-[clamp(1.5rem,2.6vw,2.2rem)] font-[560] tracking-[-0.02em]" dir="rtl" lang="he" style={{ fontFamily: '"Frank Ruhl Libre Variable", serif' }}>סטודיו לשמחות</p>
        <p className="lede mt-4 max-w-2xl">Beautiful invitations and announcements for every simcha. Pick a design, change the wording, names and dates in Hebrew, Yiddish or English, and download it ready to print or send.</p>
      </header>

      <div className="sticky top-[4.6rem] z-20 mb-8 border-y hairline bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] py-3 backdrop-blur-xl">
        <div className="wrap grid gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block sm:w-72">
              <IconSearch className="absolute left-4 top-1/2 -translate-y-1/2 opacity-50" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search designs" aria-label="Search designs" className="input !h-10 !rounded-full !pl-11" />
            </label>
            <div className="flex gap-1 rounded-full bg-[var(--surface-2)] p-1" role="group" aria-label="Language">
              {(['all', 'he', 'yi', 'en'] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => set('l', l)} className={cn('rounded-full px-3.5 py-1.5 text-[13.5px] transition-colors', lang === l ? 'bg-[var(--bg)] font-[600] shadow-sm' : 'muted')}>{l === 'all' ? 'All' : LANG_LABELS[l]}</button>)}
            </div>
          </div>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Simcha">
            <button className="chip shrink-0" aria-pressed={cat === 'all'} onClick={() => set('c', 'all')}>All simchas</button>
            {shownCats.map((c) => (
              <button key={c.id} className="chip shrink-0 gap-1.5" aria-pressed={cat === c.id} onClick={() => set('c', c.id)}>
                {c.name}<span dir="rtl" className="opacity-60" style={{ fontFamily: '"Frank Ruhl Libre Variable", serif' }}>{c.name_he}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="wrap pb-24">
        {list.length === 0
          ? <p className="py-20 text-center muted">No designs match yet. Try another simcha or language.</p>
          : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {list.map((t, i) => (
                <motion.div key={t.id} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.6, delay: (i % 4) * 0.05, ease: [0.16, 1, 0.3, 1] }}>
                  <Link to={`/simcha/${t.slug}`} className="group block">
                    <div className="overflow-hidden rounded-[14px] shadow-[0_14px_40px_-18px_rgb(0_0_0/0.45)] ring-1 ring-[var(--line)] transition-transform duration-500 group-hover:-translate-y-1.5 group-hover:shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]">
                      <TemplateThumb t={t} fonts={fonts} />
                    </div>
                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <span dir="auto" className="truncate text-[15px] font-[560]">{t.title}</span>
                      <span className="shrink-0 text-[12px] muted">{LANG_LABELS[t.lang]}</span>
                    </div>
                    <span className="text-[13px] muted">{catName(t.category)?.name}</span>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}
        <p className="mx-auto mt-20 max-w-2xl text-center text-[14px] muted">
          Everything happens in your browser: your names and details aren’t uploaded anywhere. Downloads are free, high resolution and have no watermark.
        </p>
      </section>
    </>
  )
}

function SimchaEditor({ slug }: { slug: string }) {
  const { templates, fonts, categories, ready } = useSimcha()
  const t = templates.find((x) => x.slug === slug)
  useMeta(t ? `${t.title} · Simcha Studio` : 'Simcha Studio', 'Edit this invitation for free and download it as PNG, JPG or PDF. No sign-up and no watermark.')
  if (!t) return ready ? <NotFound /> : <div className="min-h-screen" />
  const cat = categories.find((c) => c.id === t.category)
  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 pb-10 pt-24 sm:px-5" data-clarity-mask="true">
      <Editor template={t} fonts={fonts} categories={categories} draftKey={`simcha:draft:${t.slug}`}
        header={<>
          <Link to={`/simcha${cat ? `?c=${cat.id}` : ''}`} className="btn btn-ghost btn-sm" aria-label="Back to the designs">← <span className="hidden sm:inline">Designs</span></Link>
          <span dir="auto" className="min-w-0 truncate text-[14px] font-[600]">{t.title}</span>
        </>} />
    </div>
  )
}
