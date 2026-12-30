import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { IconSearch } from '@/components/Icons'
import { hasVisitorSession } from '@/lib/analytics'
import { useMeta } from '@/lib/meta'
import { buildIndex, searchIndex } from '@/lib/search'
import { OCCASIONS } from '@/lib/searchWords'
import { cn } from '@/lib/utils'
import { useSimcha } from '@/simcha/data'
import { Steps, TemplateThumb } from '@/simcha/Thumb'
import { LANG_LABELS, type FontDef, type Lang, type Template } from '@/simcha/types'

const SimchaEditor = lazy(() => import('@/simcha/Studio').then((m) => ({ default: m.SimchaEditor })))
const SharedView = lazy(() => import('@/simcha/Studio').then((m) => ({ default: m.SharedView })))
const HE = '"Frank Ruhl Libre Variable", serif'

export default function Simcha() {
  const { slug, id } = useParams()
  if (!slug && !id) return <Gallery />
  return <Suspense fallback={<div className="min-h-screen" />}>{id ? <SharedView id={id} /> : <SimchaEditor slug={slug!} />}</Suspense>
}

/** Designs this visitor started on this device, newest first. */
function useDrafts(templates: Template[]) {
  return useMemo(() => {
    const out: { t: Template; at: number }[] = []
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (!k?.startsWith('simcha:draft:')) continue
        const t = templates.find((x) => x.slug === k.slice(13)), d = JSON.parse(localStorage.getItem(k) || 'null')
        if (t && Array.isArray(d?.layers)) out.push({ t: { ...t, layers: d.layers, background: d.background ?? t.background, preview: null }, at: d.at ?? 0 })
      }
    } catch { /* */ }
    return out.sort((a, b) => b.at - a.at).slice(0, 4)
  }, [templates])
}

function Gallery() {
  const { categories, templates, fonts } = useSimcha()
  const [user] = useState(hasVisitorSession)
  const [params, setParams] = useSearchParams()
  const cat = params.get('c')
  const lang = (params.get('l') ?? 'all') as Lang | 'all'
  const [q, setQ] = useState('')
  const nav = useNavigate()
  const drafts = useDrafts(templates)
  const byCat = useMemo(() => { const m = new Map<string, Template[]>(); templates.forEach((t) => m.set(t.category, [...(m.get(t.category) ?? []), t])); return m }, [templates])
  const catOf = (id: string) => categories.find((c) => c.id === id)
  const shownCats = categories.filter((c) => c.enabled && byCat.get(c.id)?.length)
  const picked = cat && cat !== 'all' ? catOf(cat) : undefined
  // Step 1 is the plain address. Picking an occasion, a language or typing moves on to the designs.
  const choosing = !cat && lang === 'all' && !q.trim()
  useMeta(picked ? `${picked.name} invitations · Simcha Studio` : 'Simcha Studio · Free Jewish invitations', 'Design beautiful Jewish invitations and announcements for free: weddings, bris, bar mitzvah, kiddush, vach nacht and more, in Hebrew, Yiddish or English. Free account, no watermark.')
  const to = (c: string | null, l: string) => { const p = new URLSearchParams(); if (c) p.set('c', c); if (l !== 'all') p.set('l', l); return `/simcha${p.size ? `?${p}` : ''}` }

  // Same search as the rest of the site, so "bris" and "ברית" and a typo all work
  const index = useMemo(() => buildIndex(templates.map((t) => { const c = categories.find((x) => x.id === t.category); return { id: t.id, kind: 'Invitation' as const, title: t.title, text: '', path: '', words: [c?.name, c?.name_he, OCCASIONS[t.category], LANG_LABELS[t.lang]].filter(Boolean).join(',') } })), [templates, categories])
  const found = q.trim() ? searchIndex(index, q, 60).map((d) => templates.find((t) => t.id === d.id)!) : templates
  const list = found.filter((t) => (!picked || t.category === picked.id) && (lang === 'all' || t.lang === lang))

  return (
    <>
      <header className="wrap pb-8 pt-28 md:pt-36">
        <Steps at={choosing ? 0 : 1} />
        <h1 className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span className="h1">{picked ? picked.name : 'Simcha Studio'}</span>
          <span dir="rtl" lang="he" className="text-[clamp(1.6rem,3.6vw,3rem)] font-[500] leading-tight muted" style={{ fontFamily: HE }}>{picked ? picked.name_he : 'סטודיו לשמחות'}</span>
        </h1>
        {choosing && <p className="lede mt-4 !max-w-[46ch]">Beautiful invitations in English, Hebrew and Yiddish. Choose a design, put in your own words, then download it or share a link.</p>}
        {!user && <p className="mt-3 max-w-[56ch] text-[16.5px] leading-[1.5]">Look around freely. You need a free account only when you start editing a design.</p>}
        <div className="mt-7 flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative block w-full md:max-w-[24rem]">
            <span className="sr-only">Search designs</span>
            <IconSearch className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} type="search" dir="auto" enterKeyHint="search" autoComplete="off" placeholder="Search designs" className="input !h-[3.25rem] !rounded-full !pl-[3.2rem] !text-[17px]" />
          </label>
          <div className="flex self-start rounded-full bg-[var(--surface-2)] p-1" role="group" aria-label="Language of the design">
            {(['all', 'en', 'he', 'yi'] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => setParams(l === 'all' ? (cat ? { c: cat } : {}) : { ...(cat ? { c: cat } : {}), l }, { replace: true })} className={cn('min-h-11 rounded-full px-4 text-[15px] transition-colors max-[359px]:px-3', lang === l ? 'bg-[var(--bg)] font-[600] shadow-sm' : 'muted hover:text-[var(--fg)]')}>{l === 'all' ? 'All' : LANG_LABELS[l]}</button>)}
          </div>
        </div>
      </header>

      {choosing ? (
        <section aria-label="Occasions" className="wrap pb-10">
          {drafts.length > 0 && (
            <div className="mb-14" data-clarity-mask="true">
              <h2 className="mb-5 text-[clamp(1.4rem,2.2vw,1.75rem)] font-[610] tracking-[-0.03em]">Continue where you left off</h2>
              <ul className="flex gap-4 overflow-x-auto pb-4 [scrollbar-width:none]">{drafts.map(({ t }) => <li key={t.id} className="w-36 shrink-0 sm:w-44"><DesignLink t={t} fonts={fonts} live /></li>)}</ul>
            </div>
          )}
          <h2 className="sr-only">What are you celebrating?</h2>
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {shownCats.map((c) => {
              const designs = byCat.get(c.id)!, [a, b] = [designs[0], designs[1]]
              return (
                <li key={c.id} className="[contain-intrinsic-size:auto_18rem] [content-visibility:auto]">
                  <Link to={to(c.id, 'all')} className="group block h-full overflow-hidden rounded-[22px] bg-[var(--surface-2)]">
                    <span aria-hidden className="relative block aspect-[1/1] overflow-hidden">
                      {b && <span className="absolute left-1/2 max-md:hidden top-[13%] block w-[62%] origin-bottom translate-x-[-30%] rotate-[8deg] overflow-hidden rounded-md shadow-lg transition-transform duration-500 group-hover:translate-x-[-18%] group-hover:rotate-[12deg]"><TemplateThumb t={b} fonts={fonts} /></span>}
                      <span className="absolute left-1/2 top-[11%] block w-[66%] -translate-x-[58%] overflow-hidden rounded-md shadow-[0_18px_40px_-14px_rgb(0_0_0/0.55)] transition-transform duration-500 group-hover:-translate-y-2"><TemplateThumb t={a} fonts={fonts} /></span>
                    </span>
                    <span className="relative block bg-[var(--surface-2)] p-4 sm:p-5">
                      <span className="block text-[17px] font-[600] leading-tight tracking-[-0.02em] sm:text-[19px]">{c.name}</span>
                      <span dir="rtl" lang="he" className="mt-1 block text-left text-[17px] leading-tight muted" style={{ fontFamily: HE }}>{c.name_he}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <p className="mt-10"><Link to={to('all', 'all')} className="btn btn-ghost">See all {templates.length} designs</Link></p>
        </section>
      ) : (
        <>
          <div className="sticky z-20 mb-8 border-y hairline bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] py-2 backdrop-blur-xl" style={{ top: 'var(--nav-shown)' }}>
            <div className="wrap">
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]" role="group" aria-label="Occasion">
                <button className="chip !h-11 shrink-0 !px-4 !text-[15px]" aria-pressed={!picked} onClick={() => nav(to('all', lang), { replace: true })}>All</button>
                {shownCats.map((c) => <button key={c.id} className="chip !h-11 shrink-0 !px-4 !text-[15px]" aria-pressed={cat === c.id} onClick={() => nav(to(c.id, lang), { replace: true })}>{c.name}</button>)}
              </div>
            </div>
          </div>
          <section aria-label="Designs" className="wrap pb-10">
            <p className="sr-only" role="status">{list.length} designs</p>
            {list.length === 0 ? (
              <div className="py-12">
                <p className="text-xl font-[580]">No designs match{q.trim() ? <> <bdi data-clarity-mask="true">“{q.trim()}”</bdi></> : ''} here yet.</p>
                <button className="btn btn-ghost mt-5" onClick={() => { setQ(''); nav(to('all', 'all'), { replace: true }) }}>See all designs</button>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:gap-x-7 md:gap-y-12 lg:grid-cols-3">
                {list.map((t) => <li key={t.id}><DesignLink t={t} fonts={fonts} note={picked ? undefined : catOf(t.category)?.name} /></li>)}
              </ul>
            )}
          </section>
        </>
      )}
      <div className="wrap"><p className="max-w-[60ch] text-[15px] leading-relaxed muted">Your design stays on your device unless you share it with a link. Downloads are free, high resolution and have no watermark.</p></div>
    </>
  )
}

function DesignLink({ t, fonts, note, live }: { t: Template; fonts: FontDef[]; note?: string; live?: boolean }) {
  return (
    <Link to={`/simcha/${t.slug}`} className="group block">
      <span className="block overflow-hidden rounded-[12px] shadow-[0_18px_44px_-20px_rgb(0_0_0/0.5)] ring-1 ring-[var(--line)] transition-transform duration-500 group-hover:-translate-y-1.5"><TemplateThumb t={t} fonts={fonts} live={live} /></span>
      <span className="mt-3 flex items-baseline justify-between gap-3"><span dir="auto" className="text-[15.5px] font-[570] leading-snug sm:text-[17px]">{t.title}</span><span className="shrink-0 text-[14px] muted">{LANG_LABELS[t.lang]}</span></span>
      {note && <span className="block text-[14.5px] muted">{note}</span>}
    </Link>
  )
}
