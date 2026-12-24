import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { useMeta } from '@/lib/meta'
import { cn } from '@/lib/utils'
import { RevealText } from '@/components/motion'
import { IconSearch } from '@/components/Icons'
import { Design } from '@/simcha/Design'
import { Editor } from '@/simcha/Editor'
import { useSimcha } from '@/simcha/data'
import { useEdgeTone, withBrand } from '@/simcha/brand'
import { loadShare, ShareDesign, type Shared } from '@/simcha/share'
import { exportDesign, type Format } from '@/simcha/export'
import { useVisitor } from '@/lib/account'
import { createPortal } from 'react-dom'
import { LANG_LABELS, type FontDef, type Lang, type Template } from '@/simcha/types'
import NotFound from './NotFound'

/** Draws the design itself, scaled to the card, once it scrolls near the screen. */
export function TemplateThumb({ t, fonts, className }: { t: Template; fonts: FontDef[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [seen, setSeen] = useState(false)
  useEdgeTone(t.preview || t.background)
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
        ? <Design t={withBrand({ ...t, background: t.preview, layers: t.layers.filter((l) => l.type === 'text' && l.brand) })} fonts={fonts} scale={w / t.width} className="pointer-events-none" />
        : <Design t={withBrand(t)} fonts={fonts} scale={w / t.width} className="pointer-events-none" />)}
    </div>
  )
}

export default function Simcha() {
  const { slug, id } = useParams()
  if (id) return <SharedView id={id} />
  return slug ? <SimchaEditor slug={slug} /> : <Gallery />
}

function Gallery() {
  useMeta('Simcha Studio · Free Jewish invitations', 'Design beautiful Jewish invitations and announcements for free: weddings, bris, bar mitzvah, kiddush, vach nacht and more, in Hebrew, Yiddish or English. Free account, no watermark.')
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
        <p className="mb-4 flex flex-wrap gap-2 text-[13px]"><span className="chip !h-7">Free</span><span className="chip !h-7">Free account</span><span className="chip !h-7">Share with a link</span><span className="chip !h-7">No watermark</span></p>
        <RevealText as="h1" text="Simcha Studio" className="h1" />
        <p className="mt-3 text-[clamp(1.5rem,2.6vw,2.2rem)] font-[560] tracking-[-0.02em]" dir="rtl" lang="he" style={{ fontFamily: '"Frank Ruhl Libre Variable", serif' }}>סטודיו לשמחות</p>
        <p className="lede mt-4 max-w-2xl">Beautiful invitations and announcements for every simcha. Pick a design, change the wording, names and dates in Hebrew, Yiddish or English, then download it ready to print or share it with a link. Editing needs a free account.</p>
      </header>

      {/* Search and language scroll with the page; the simcha chips stay at the top, right under the top bar */}
      <div className="wrap mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block sm:w-72">
          <IconSearch className="absolute left-4 top-1/2 -translate-y-1/2 opacity-50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search designs" aria-label="Search designs" className="input !h-10 !rounded-full !pl-11" />
        </label>
        <div className="flex gap-1 self-start rounded-full bg-[var(--surface-2)] p-1" role="group" aria-label="Language">
          {(['all', 'he', 'yi', 'en'] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => set('l', l)} className={cn('rounded-full px-3.5 py-1.5 text-[13.5px] transition-colors', lang === l ? 'bg-[var(--bg)] font-[600] shadow-sm' : 'muted')}>{l === 'all' ? 'All' : LANG_LABELS[l]}</button>)}
        </div>
      </div>
      <div className="sticky z-20 mb-8 border-y hairline bg-[color-mix(in_srgb,var(--bg)_90%,transparent)] py-2.5 backdrop-blur-xl transition-[top] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ top: 'var(--nav-shown, 4.6rem)' }}>
        <div className="wrap">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]" role="group" aria-label="Simcha">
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
          Your design stays on your device unless you share it with a link. Downloads are free, high resolution and have no watermark.
        </p>
      </section>
    </>
  )
}

function SimchaEditor({ slug }: { slug: string }) {
  const { templates, fonts, categories, ready } = useSimcha()
  const { ready: authReady, user } = useVisitor()
  const [params, setParams] = useSearchParams()
  const from = params.get('from')
  const [copying, setCopying] = useState(!!from)
  const t = templates.find((x) => x.slug === slug)
  const draftKey = `simcha:draft:${slug}`
  useMeta(t ? `${t.title} · Simcha Studio` : 'Simcha Studio', 'Edit this invitation for free and download it as PNG, JPG or PDF, or share it with a link. Free account, no watermark.')

  // "Make my own copy" of a shared design: it becomes this person's starting point for the template
  useEffect(() => {
    if (!from || !user) return
    let on = true
    loadShare(from).then((s) => {
      if (!on) return
      if (s && s.template_slug === slug) { try { localStorage.setItem(draftKey, JSON.stringify({ layers: s.data.layers, background: s.data.background, at: Date.now() })) } catch { /* */ } }
      const p = new URLSearchParams(params); p.delete('from'); setParams(p, { replace: true })
      setCopying(false)
    })
    return () => { on = false }
  }, [from, user]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!t) return ready ? <NotFound /> : <div className="min-h-screen" />
  if (!authReady || (user && copying)) return <div className="grid min-h-screen place-items-center"><span className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50" /></div>
  if (!user) return <SignInToEdit t={t} fonts={fonts} />
  const cat = categories.find((c) => c.id === t.category)
  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 pb-10 pt-24 sm:px-5" data-clarity-mask="true">
      <Editor key={draftKey + String(copying)} template={t} fonts={fonts} categories={categories} draftKey={draftKey}
        share={(cur, renderPreview) => <ShareDesign t={cur} renderPreview={renderPreview} shareKey={`simcha:share:${slug}`} />}
        header={<>
          <Link to={`/simcha${cat ? `?c=${cat.id}` : ''}`} className="btn btn-ghost btn-sm" aria-label="Back to the designs">← <span className="hidden sm:inline">Designs</span></Link>
          <span dir="auto" className="min-w-0 truncate text-[14px] font-[600]">{t.title}</span>
        </>} />
    </div>
  )
}

/** Visitors who aren't signed in see the design and a free sign-in to start editing. */
function SignInToEdit({ t, fonts }: { t: Template; fonts: FontDef[] }) {
  const back = location.pathname + location.search
  return (
    <div className="wrap grid items-center gap-10 pb-20 pt-32 md:grid-cols-[minmax(0,420px)_1fr] md:pt-40">
      <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-[16px] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.5)] ring-1 ring-[var(--line)]"><TemplateThumb t={t} fonts={fonts} /></div>
      <div>
        <p className="text-[15px] muted"><bdi>{t.title}</bdi></p>
        <h1 className="h2 mt-2">Sign in to edit this design</h1>
        <p className="lede mt-4 max-w-xl">Editing is free with an account. Change every word, font and colour, download it with no watermark, and share it with a link.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="btn btn-primary" to={`/account?next=${encodeURIComponent(back)}`}>Sign in or create a free account</Link>
          <Link className="btn btn-ghost" to="/simcha">See all designs</Link>
        </div>
      </div>
    </div>
  )
}

/** A shared design: anyone with the link can view and download it, and make their own copy. */
function SharedView({ id }: { id: string }) {
  const { templates, fonts, ready } = useSimcha()
  const [s, setS] = useState<Shared | null | undefined>(undefined)
  const nav = useNavigate()
  useEdgeTone(s?.data.background ?? '')
  useEffect(() => { let on = true; loadShare(id).then((x) => on && setS(x)); return () => { on = false } }, [id])
  const base = s ? templates.find((x) => x.slug === s.template_slug) : undefined
  const t: Template | null = s ? withBrand({ ...(base ?? { id: s.id, slug: s.template_slug, category: '', lang: 'en', published: true, sort: 0, source: 'db', preview: null }), title: s.title || base?.title || 'Simcha Studio', width: s.data.width, height: s.data.height, background: s.data.background, layers: s.data.layers } as Template) : null
  useMeta(t ? `${t.title} · Simcha Studio` : 'Simcha Studio', 'A design made with Simcha Studio on shloimyeisenbach.com.')

  // Fit the design on screen
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect() }, [t !== null])
  const full = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState<Format | null>(null)
  const download = async (f: Format) => {
    if (!t) return
    setBusy(f)
    try { await new Promise((r) => setTimeout(r, 60)); await exportDesign(full.current!, t, f, 2, t.slug || 'simcha') }
    catch (e) { alert(`Sorry, the download didn’t work: ${(e as Error).message}`) } finally { setBusy(null) }
  }

  if (s === null) return <NotFound />
  if (!t || !ready) return <div className="grid min-h-screen place-items-center"><span className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50" /></div>
  const maxH = typeof window === 'undefined' ? 800 : window.innerHeight * 0.78
  const scale = w ? Math.min(w / t.width, maxH / t.height) : 0
  return (
    <div className="wrap grid gap-10 pb-20 pt-28 md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:pt-32" data-clarity-mask="true">
      <div ref={box} className="flex justify-center">
        {scale > 0 && <div className="overflow-hidden rounded-[10px] shadow-[0_30px_70px_-25px_rgb(0_0_0/0.55)] ring-1 ring-[var(--line)]"><Design t={t} fonts={fonts} scale={scale} /></div>}
      </div>
      <aside className="md:sticky md:top-28">
        <p className="text-[13px] muted">Shared from Simcha Studio</p>
        <h1 dir="auto" className="mt-2 text-[clamp(1.6rem,3vw,2.2rem)] font-[640] leading-tight tracking-[-0.02em]">{t.title}</h1>
        <div className="mt-6 grid gap-2">
          {([['png', 'Download PNG'], ['jpg', 'Download JPG'], ['pdf', 'Download PDF for printing']] as const).map(([f, l], i) => (
            <button key={f} className={i === 0 ? 'btn btn-primary' : 'btn btn-ghost'} disabled={!!busy} onClick={() => download(f)}>{busy === f ? 'Preparing…' : l}</button>
          ))}
        </div>
        {base && <button className="btn btn-ghost mt-6 w-full" onClick={() => nav(`/simcha/${base.slug}?from=${s!.id}`)}>Make my own copy</button>}
        <Link to="/simcha" className="mt-3 block text-center text-[14px] underline muted">Design your own invitation, free</Link>
      </aside>
      {busy && createPortal(<div aria-hidden style={{ position: 'fixed', left: -100000, top: 0, pointerEvents: 'none' }}><Design ref={full} t={t} fonts={fonts} /></div>, document.body)}
    </div>
  )
}
