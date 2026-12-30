import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useFavorites } from '@/components/Favorite'
import { IconSearch } from '@/components/Icons'
import { openSearch } from '@/components/SiteSearch'
import { Opening } from '@/components/mind/Opening'
import { ToolArt } from '@/components/ToolArt'
import { ToolTiles } from '@/components/ToolTiles'
import { enabledTools } from '@/lib/catalog'
import { useHome } from '@/lib/home'
import { useMeta } from '@/lib/meta'
import { buildIndex, searchIndex, siteDocs } from '@/lib/search'
import { useSite } from '@/lib/site'
import { recentTools } from '@/lib/storage'
import { CATEGORY_LABELS, type ToolCategory } from '@/tools/registry'

type Tool = ReturnType<typeof enabledTools>[number]

/** A short row of shortcuts above the full list: favorites, recent or popular. */
function Shortcuts({ title, items }: { title: string; items: Tool[] }) {
  if (!items.length) return null
  return (
    <div className="grid gap-x-6 gap-y-3 border-t hairline py-6 sm:grid-cols-[10rem_1fr] sm:items-baseline">
      <h2 className="text-[1.0625rem] font-[570]">{title}</h2>
      <ul className="-ml-3 flex flex-wrap gap-x-1">{items.map((t) => <li key={t.slug}><Link to={`/tools/${t.slug}`} className="inline-flex min-h-13 items-center gap-3 rounded-full px-3 text-[1.0625rem] transition-colors hover:bg-[var(--surface-2)]"><ToolArt slug={t.slug} glyph={t.glyph} small className="w-9" />{t.title}</Link></li>)}</ul>
    </div>
  )
}

export default function Tools() {
  const { bundle, ready } = useSite()
  const { search } = useHome()
  const tools = useMemo(() => enabledTools(bundle), [bundle])
  useMeta('Free Tools', 'Free online tools for events, creativity and productivity. No sign-up, no ads, and your files stay on your device.')
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [favs, toggle] = useFavorites()
  const [recent] = useState(recentTools.get)
  const cats = (Object.keys(CATEGORY_LABELS) as ToolCategory[]).filter((c) => tools.some((t) => t.category === c))
  const asked = params.get('c') as ToolCategory
  const cat = cats.includes(asked) ? asked : 'all'
  const setCat = (c: ToolCategory | 'all') => setParams(c === 'all' ? {} : { c }, { replace: true })
  const bySlug = (l: string[]) => l.map((s) => tools.find((t) => t.slug === s)).filter(Boolean) as Tool[]

  const index = useMemo(() => buildIndex(siteDocs(bundle).filter((d) => d.kind === 'Tool')), [bundle])
  const typed = q.trim().length > 0
  const found = typed ? bySlug(searchIndex(index, q, 40).map((d) => d.slug!)) : tools
  const list = found.filter((t) => cat === 'all' || t.category === cat)
  // Only shown once there is real usage to go by
  const used = bySlug(bundle.popular_tools ?? [])
  const popular = used.slice(0, 5)
  const groups = typed ? [{ key: 'found', title: list.length === 1 ? '1 match' : `${list.length} matches`, items: list }] : cats.filter((c) => cat === 'all' || c === cat).map((c) => ({ key: c as string, title: CATEGORY_LABELS[c], items: list.filter((t) => t.category === c) }))
  const known = ready || bundle.source !== 'seed'

  return (
    <>
      <Opening kind="tools">
        <h1 className="h1">Free Tools</h1>
        <p className="lede mt-3 md:mt-6">{known ? `${tools.length} tools` : 'Tools'} for everyday life, business and celebrations. No account needed.</p>
        <label className="relative mt-6 block max-w-[44rem] md:mt-9">
          <span className="sr-only">Search the tools</span>
          <IconSearch width={20} height={20} className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" dir="auto" enterKeyHint="search" autoComplete="off" placeholder={search.placeholder} className="input !h-14 !rounded-full !pl-13 !pr-4 !text-[16px] sm:!pl-14" />
        </label>
        <div className="swipe-row mt-4" role="group" aria-label="Categories">
          <button className="chip chip-lg" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All</button>
          {cats.map((c) => <button key={c} className="chip chip-lg" aria-pressed={cat === c} onClick={() => setCat(c)}>{CATEGORY_LABELS[c]}</button>)}
        </div>
      </Opening>

      {!typed && cat === 'all' && (
        <section aria-label="Shortcuts" className="wrap mt-8">
          <Shortcuts title="Favorites" items={bySlug(favs)} />
          <Shortcuts title="Recently used" items={bySlug(recent)} />
          <Shortcuts title="Popular" items={popular} />
        </section>
      )}

      <section aria-label="All tools" className="wrap mt-12 grid gap-24 md:mt-16 md:gap-36">
        <p className="sr-only" role="status">{typed ? `${list.length} tools found` : ''}</p>
        {groups.filter((g) => g.items.length).map((g) => (
          <ToolTiles key={g.key} title={g.title} items={g.items} favorites={favs} toggle={toggle} />
        ))}
        {!list.length && (
          <div className="border-t hairline py-12">
            <p className="text-xl font-[580]">{typed ? <>No tool matches <bdi data-clarity-mask="true">“{q.trim()}”</bdi>{cat !== 'all' && ` in ${CATEGORY_LABELS[cat]}`}.</> : 'No tools here yet.'}</p>
            <div className="mt-5 flex flex-wrap gap-3">{cat !== 'all' && <button className="btn btn-ghost" onClick={() => setCat('all')}>Look in all categories</button>}<button className="btn btn-ghost" onClick={() => openSearch(q)}>Search the whole site</button></div>
          </div>
        )}
      </section>

      <section className="wrap mt-28 md:mt-40">
        <Link to="/simcha" className="group grid items-center gap-x-10 overflow-hidden rounded-[32px] bg-[#13203b] text-[#f5ecd7] sm:grid-cols-[1fr_auto]">
          <span className="block px-8 py-12 sm:py-16 md:pl-14">
            <span className="block text-[clamp(2.2rem,3.8vw,3.4rem)] font-[520] leading-[1.02] tracking-[-0.048em]">Looking for an invitation?</span>
            <span className="mt-5 block max-w-[38ch] text-[1.125rem] leading-[1.5] text-[#d5d0c4]">Simcha Studio has finished designs in English, Hebrew and Yiddish. Browse them freely. You need a free account to edit one.</span>
            <span className="mt-9 inline-flex h-14 items-center rounded-full bg-[#f5ecd7] px-8 font-[570] text-[#13203b]">See the designs</span>
          </span>
          <span aria-hidden className="hidden h-[21rem] gap-5 self-end pr-14 sm:flex">{['wedding-2', 'baby-boy-1'].map((s) => <img key={s} src={`/simcha/thumb/${s}.webp`} alt="" loading="lazy" className="h-full w-auto translate-y-5 rounded-t-lg object-cover object-top shadow-2xl transition-transform duration-500 group-hover:translate-y-2 max-lg:last:hidden" />)}</span>
        </Link>
      </section>
    </>
  )
}
