import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { StarButton, useFavorites } from '@/components/Favorite'
import { IconSearch } from '@/components/Icons'
import { openSearch } from '@/components/SiteSearch'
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
    <div className="grid gap-x-6 gap-y-2 border-t hairline py-4 sm:grid-cols-[8.5rem_1fr] sm:items-baseline">
      <h2 className="text-[15px] font-[570]">{title}</h2>
      <ul className="-ml-3 flex flex-wrap gap-x-1">{items.map((t) => <li key={t.slug}><Link to={`/tools/${t.slug}`} className="inline-flex min-h-11 items-center gap-2.5 rounded-full px-3 text-[16px] transition-colors hover:bg-[var(--surface-2)]"><span aria-hidden className="muted">{t.glyph}</span>{t.title}</Link></li>)}</ul>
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
  // Real usage when the site has it; otherwise the tools marked Featured in the admin
  const used = bySlug(bundle.popular_tools ?? [])
  const popular = (used.length ? used : tools.filter((t) => t.featured)).slice(0, 5)
  const groups = typed ? [{ key: 'found', title: list.length === 1 ? '1 match' : `${list.length} matches`, items: list }] : cats.filter((c) => cat === 'all' || c === cat).map((c) => ({ key: c as string, title: CATEGORY_LABELS[c], items: list.filter((t) => t.category === c) }))
  const known = ready || bundle.source !== 'seed'

  return (
    <>
      <header className="wrap pb-8 pt-28 md:pt-36">
        <h1 className="h1">Free Tools</h1>
        <p className="lede mt-4 !max-w-[46ch]">{known ? `${tools.length} tools` : 'Tools'} for everyday life, business and celebrations. No account needed for any of them, and what you make stays on your device.</p>
        <label className="relative mt-8 block max-w-[44rem]">
          <span className="sr-only">Search the tools</span>
          <IconSearch width={20} height={20} className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" dir="auto" enterKeyHint="search" autoComplete="off" placeholder={search.placeholder} className="input !h-[3.75rem] !rounded-full !pl-13 !pr-4 !text-[16.5px] sm:!pl-14 sm:!text-[18px]" />
        </label>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Categories">
          <button className="chip !h-11 !px-5 !text-[15px]" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All</button>
          {cats.map((c) => <button key={c} className="chip !h-11 !px-5 !text-[15px]" aria-pressed={cat === c} onClick={() => setCat(c)}>{CATEGORY_LABELS[c]}</button>)}
        </div>
      </header>

      {!typed && cat === 'all' && (
        <section aria-label="Shortcuts" className="wrap mt-4">
          <Shortcuts title="Favorites" items={bySlug(favs)} />
          <Shortcuts title="Recently used" items={bySlug(recent)} />
          <Shortcuts title={used.length ? 'Popular' : 'Featured'} items={popular} />
        </section>
      )}

      <section aria-label="All tools" className="wrap mt-8">
        <p className="sr-only" role="status">{typed ? `${list.length} tools found` : ''}</p>
        {groups.filter((g) => g.items.length).map((g) => (
          <div key={g.key} className="mb-14">
            <h2 className="mb-2 text-[clamp(1.4rem,2.2vw,1.75rem)] font-[610] tracking-[-0.03em]">{g.title}</h2>
            <ul className="grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
              {g.items.map((t) => (
                <li key={t.slug} className="group relative flex items-start gap-4 border-t hairline py-5">
                  <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[var(--surface-2)] text-xl transition-colors duration-200 group-hover:bg-[var(--fg)] group-hover:text-[var(--bg)]">{t.glyph}</span>
                  {/* The link covers the row; the star sits above it */}
                  <span className="min-w-0 flex-1"><Link to={`/tools/${t.slug}`} className="text-[17.5px] font-[590] tracking-[-0.02em] after:absolute after:inset-0 after:rounded-xl">{t.title}</Link><span className="mt-0.5 block text-[15.5px] leading-snug muted">{t.description}</span></span>
                  <StarButton t={t} on={favs.includes(t.slug)} toggle={toggle} className="relative z-10 -mr-2 -mt-1" />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!list.length && (
          <div className="border-t hairline py-12">
            <p className="text-xl font-[580]">{typed ? <>No tool matches <bdi data-clarity-mask="true">“{q.trim()}”</bdi>{cat !== 'all' && ` in ${CATEGORY_LABELS[cat]}`}.</> : 'No tools here yet.'}</p>
            <div className="mt-5 flex flex-wrap gap-3">{cat !== 'all' && <button className="btn btn-ghost" onClick={() => setCat('all')}>Look in all categories</button>}<button className="btn btn-ghost" onClick={() => openSearch(q)}>Search the whole site</button></div>
          </div>
        )}
      </section>

      <section className="wrap mt-4">
        <Link to="/simcha" className="group grid items-center gap-x-10 overflow-hidden rounded-[26px] bg-[#13203b] text-[#f5ecd7] sm:grid-cols-[1fr_auto]">
          <span className="block p-7 sm:py-10 md:pl-10">
            <span className="block text-[clamp(1.6rem,2.8vw,2.2rem)] font-[620] tracking-[-0.035em]">Looking for an invitation?</span>
            <span className="mt-2 block max-w-[46ch] text-[16.5px] leading-[1.5] text-[#d5d0c4]">Simcha Studio has finished designs in English, Hebrew and Yiddish. Browse them freely. You need a free account to edit one.</span>
            <span className="mt-5 inline-flex h-12 items-center rounded-full bg-[#f5ecd7] px-6 font-[570] text-[#13203b]">See the designs</span>
          </span>
          <span aria-hidden className="hidden h-[15.5rem] gap-4 self-end pr-10 sm:flex">{['wedding-2', 'baby-boy-1'].map((s) => <img key={s} src={`/simcha/thumb/${s}.webp`} alt="" loading="lazy" className="h-full w-auto translate-y-5 rounded-t-lg object-cover object-top shadow-2xl transition-transform duration-500 group-hover:translate-y-2 max-lg:last:hidden" />)}</span>
        </Link>
      </section>
    </>
  )
}
