import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { IconSearch } from '@/components/Icons'
import { hasVisitorSession } from '@/lib/analytics'
import { useMeta } from '@/lib/meta'
import { buildIndex, searchIndex } from '@/lib/search'
import { OCCASIONS } from '@/lib/searchWords'
import { Opening } from '@/components/mind/Opening'
import { cn } from '@/lib/utils'
import { oneEach, useSimcha } from '@/simcha/data'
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
  useMeta(picked ? `${picked.name}${picked.id === 'sympathy' ? '' : ' invitations'} · Simcha Studio` : 'Simcha Studio · Free Jewish invitations', 'Design beautiful Jewish invitations and announcements for free: weddings, bris, bar mitzvah, kiddush, vach nacht and more, in Hebrew, Yiddish or English. Free account, no watermark.')
  const to = (c: string | null, l: string) => { const p = new URLSearchParams(); if (c) p.set('c', c); if (l !== 'all') p.set('l', l); return `/simcha${p.size ? `?${p}` : ''}` }

  // Same search as the rest of the site, so "bris" and "ברית" and a typo all work
  const index = useMemo(() => buildIndex(templates.map((t) => { const c = categories.find((x) => x.id === t.category); return { id: t.id, kind: 'Invitation' as const, title: t.title, text: '', path: '', words: [c?.name, c?.name_he, OCCASIONS[t.category], LANG_LABELS[t.lang]].filter(Boolean).join(',') } })), [templates, categories])
  const found = q.trim() ? searchIndex(index, q, 60).map((d) => templates.find((t) => t.id === d.id)!) : templates
  const list = oneEach(found.filter((t) => (!picked || t.category === picked.id) && (lang === 'all' || t.lang === lang)))

  const words = (
    <>
      <Steps at={choosing ? 0 : 1} />
      <h1 className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <span className="h1">{picked ? picked.name : 'Simcha Studio'}</span>
        <span dir="rtl" lang="he" className="text-[clamp(1.35rem,2.6vw,2.4rem)] font-[400] leading-tight muted" style={{ fontFamily: HE }}>{picked ? picked.name_he : 'סטודיו לשמחות'}</span>
      </h1>
      {choosing && <p className="lede mt-3 md:mt-6">Beautiful invitations in English, Hebrew and Yiddish, ready for your own words.</p>}
      {!user && choosing && <p className="mt-2 max-w-[40ch] text-[.9375rem] leading-[1.5] muted">Look around freely. You need a free account only to edit a design.</p>}
      <div className="mt-6 flex flex-col gap-3 md:mt-9 md:flex-row md:flex-wrap md:items-center">
        <label className="relative block w-full md:max-w-[24rem]">
          <span className="sr-only">Search designs</span>
          <IconSearch className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" dir="auto" enterKeyHint="search" autoComplete="off" placeholder="Search designs" className="input !h-14 !rounded-full !pl-[3.4rem] !text-[16px]" />
        </label>
        <div className="flex self-start rounded-full bg-[var(--surface-2)] p-1" role="group" aria-label="Language of the design">
          {(['all', 'en', 'he', 'yi'] as const).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => setParams(l === 'all' ? (cat ? { c: cat } : {}) : { ...(cat ? { c: cat } : {}), l }, { replace: true })} className={cn('min-h-12 rounded-full px-5 text-[1rem] transition-colors max-[359px]:px-3', lang === l ? 'bg-[var(--bg)] font-[600] shadow-sm' : 'muted hover:text-[var(--fg)]')}>{l === 'all' ? 'All' : LANG_LABELS[l]}</button>)}
        </div>
      </div>
    </>
  )
  return (
    <>
      {choosing ? <Opening kind="simcha">{words}</Opening> : <header className="wrap pb-8 pt-28 md:pt-40">{words}</header>}

      {choosing ? (
        <section aria-label="Occasions" className="wrap pb-10">
          {drafts.length > 0 && (
            <div className="mb-20" data-clarity-mask="true">
              <h2 className="h3 mb-6">Continue where you left off</h2>
              <ul className="flex gap-4 overflow-x-auto pb-4 [scrollbar-width:none]">{drafts.map(({ t }) => <li key={t.id} className="w-36 shrink-0 sm:w-44"><DesignLink t={t} fonts={fonts} live /></li>)}</ul>
            </div>
          )}
          <h2 className="sr-only">What are you celebrating?</h2>
          <ul className="arrive-grid grid grid-cols-2 gap-x-5 gap-y-12 sm:gap-x-8 md:gap-y-20 lg:grid-cols-4 lg:gap-x-12">
            {shownCats.map((c) => {
              const a = byCat.get(c.id)![0]
              return (
                <li key={c.id} className="-mx-5 -my-4 px-5 py-4 [contain-intrinsic-size:auto_22rem] [content-visibility:auto]">
                  <Link to={to(c.id, 'all')} className="arrive group block px-1 pb-2 pt-3">
                    <span aria-hidden className="block overflow-hidden rounded-[10px] shadow-[0_26px_50px_-22px_rgb(0_0_0/0.5),0_2px_6px_rgb(0_0_0/0.08)] transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-2 group-hover:rotate-[-1.2deg]"><TemplateThumb t={a} fonts={fonts} /></span>
                    <span className="mt-6 block text-center text-[1.1875rem] font-[560] leading-tight tracking-[-0.03em] sm:text-[1.375rem]">{c.name}</span>
                    <span dir="rtl" lang="he" className="mt-1.5 block text-center text-[1.125rem] leading-tight muted" style={{ fontFamily: HE }}>{c.name_he}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
          <p className="mt-16 md:mt-24"><Link to={to('all', 'all')} className="btn btn-ghost btn-lg max-sm:w-full">See all {oneEach(templates).length} designs</Link></p>
        </section>
      ) : (
        <>
          <div className="sticky z-20 mb-8 border-y hairline bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] py-2 backdrop-blur-xl" style={{ top: 'var(--nav-shown)' }}>
            <div className="wrap">
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]" role="group" aria-label="Occasion">
                <button className="chip chip-lg shrink-0" aria-pressed={!picked} onClick={() => nav(to('all', lang), { replace: true })}>All</button>
                {shownCats.map((c) => <button key={c.id} className="chip chip-lg shrink-0" aria-pressed={cat === c.id} onClick={() => nav(to(c.id, lang), { replace: true })}>{c.name}</button>)}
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
              <ul className="grid grid-cols-2 gap-x-5 gap-y-12 md:gap-x-10 md:gap-y-20 lg:grid-cols-3">
                {list.map((t) => <li key={t.id} className="arrive"><DesignLink t={t} fonts={fonts} note={picked ? undefined : catOf(t.category)?.name} langs={lang === 'all' && t.design ? templates.filter((x) => x.design === t.design).map((x) => x.lang) : undefined} /></li>)}
              </ul>
            )}
          </section>
        </>
      )}
      <div className="wrap"><p className="mt-10 max-w-[56ch] text-[1.0625rem] leading-relaxed muted">Your design stays on your device unless you share it with a link. Downloads are free, high resolution and have no watermark.</p></div>
    </>
  )
}

function DesignLink({ t, fonts, note, live, langs }: { t: Template; fonts: FontDef[]; note?: string; live?: boolean; langs?: Lang[] }) {
  return (
    <Link to={`/simcha/${t.slug}`} className="group block">
      <span className="block overflow-hidden rounded-[12px] shadow-[0_18px_44px_-20px_rgb(0_0_0/0.5)] ring-1 ring-[var(--line)] transition-transform duration-500 group-hover:-translate-y-1.5"><TemplateThumb t={t} fonts={fonts} live={live} /></span>
      <span className="mt-3 flex items-baseline justify-between gap-3"><span dir="auto" className="text-[15.5px] font-[570] leading-snug sm:text-[17px]">{t.title}</span><span className="shrink-0 text-[14px] muted">{langs && langs.length > 1 ? `${langs.length} languages` : LANG_LABELS[t.lang]}</span></span>
      {note && <span className="block text-[14.5px] muted">{note}</span>}
    </Link>
  )
}
