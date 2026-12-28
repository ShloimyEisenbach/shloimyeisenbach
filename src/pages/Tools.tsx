import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { enabledTools } from '@/lib/catalog'
import { useMeta } from '@/lib/meta'
import { SaveBar } from '@/components/SaveBar'
import { Comments } from '@/components/Engage'
import { useSite } from '@/lib/site'
import { tab, recentTools } from '@/lib/storage'
import { logEvent, track } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { CATEGORY_LABELS, type ToolCategory } from '@/tools/registry'
import { RevealText, RiseIn, Tilt } from '@/components/motion'
import { IconSearch } from '@/components/Icons'
import NotFound from './NotFound'

export default function Tools() {
  const { bundle } = useSite()
  const tools = enabledTools(bundle)
  useMeta('Shloimy’s Toolbox', 'Free online tools for events, creativity and productivity. No sign-up, no ads, and your files stay on your device.')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ToolCategory | 'all'>('all')
  const recent = recentTools.get().map((s) => tools.find((t) => t.slug === s)).filter(Boolean) as typeof tools
  const list = useMemo(() => tools.filter((t) => (cat === 'all' || t.category === cat) && (!q || (t.title + ' ' + t.description + ' ' + t.keywords.join(' ')).toLowerCase().includes(q.toLowerCase()))), [tools, q, cat])
  const featured = tools.filter((t) => t.featured)
  return (
    <>
      <header className="wrap pb-12 pt-40 md:pt-48">
        <RevealText as="h1" text="Shloimy’s Toolbox" className="h1" />
        <p className="mt-5 text-[clamp(1.3rem,2.2vw,1.8rem)] font-[560] tracking-[-0.03em]">Created by Shloimy. Free for everyone.</p>
        <p className="lede mt-3">No sign-up and no ads. Everything runs in your browser, so your photos, guest lists and documents never leave your device.</p>
        <div className="mt-10 flex flex-col gap-4 md:flex-row md:items-center">
          <label className="relative block md:w-80">
            <IconSearch className="absolute left-4 top-1/2 -translate-y-1/2 opacity-50" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools" aria-label="Search tools" className="input !rounded-full !pl-11" />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Categories">
            <button className="chip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All</button>
            {(Object.keys(CATEGORY_LABELS) as ToolCategory[]).map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{CATEGORY_LABELS[c]}</button>)}
          </div>
        </div>
      </header>
      {!q && cat === 'all' && recent.length > 0 && (
        <section className="wrap mb-14">
          <h2 className="mb-4 text-sm muted">Recently used on this device</h2>
          <div className="flex flex-wrap gap-2">{recent.map((t) => <Link key={t.slug} to={`/tools/${t.slug}`} className="chip !h-10 !text-[15px] !text-[var(--fg)]">{t.glyph}&nbsp;&nbsp;{t.title}</Link>)}</div>
        </section>
      )}
      {!q && cat === 'all' && featured.length > 0 && (
        <section className="wrap mb-20 grid gap-4 md:grid-cols-2">
          {featured.slice(0, 2).map((t) => (
            <Tilt key={t.slug} max={4} className="rounded-[30px]">
              <Link to={`/tools/${t.slug}`} className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[30px] bg-[var(--fg)] p-8 text-[var(--bg)]">
                <span aria-hidden className="text-[7rem] leading-none opacity-90">{t.glyph}</span>
                <div><h2 className="h2">{t.title}</h2><p className="mt-2 max-w-md opacity-70">{t.description}</p></div>
              </Link>
            </Tilt>
          ))}
        </section>
      )}
      {!q && (cat === 'all' || cat === 'events') && (
        <section className="wrap mb-16">
          <Link to="/simcha" className="group relative flex flex-col gap-6 overflow-hidden rounded-[30px] bg-[#13203b] p-8 text-[#f5ecd7] sm:flex-row sm:items-center sm:justify-between md:p-10">
            <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-[#c9a45a]/25 blur-3xl transition-transform duration-700 group-hover:scale-125" />
            <span className="relative">
              <span className="text-[12px] uppercase tracking-[0.2em] text-[#d9bd73]">New · Free</span>
              <span className="mt-2 block text-[clamp(1.8rem,3.4vw,2.6rem)] font-[640] tracking-[-0.035em]">Simcha Studio</span>
              <span className="mt-2 block max-w-xl opacity-75">Beautiful Jewish invitations for weddings, bris, bar mitzvah, kiddush, vach nacht and more, in Hebrew, Yiddish or English. No watermark.</span>
            </span>
            <span className="relative btn shrink-0 !bg-[#d9bd73] !text-[#13203b]">Browse designs →</span>
          </Link>
        </section>
      )}
      <section className="wrap">
        {(cat === 'all' ? (Object.keys(CATEGORY_LABELS) as ToolCategory[]) : [cat]).map((c) => {
          const group = list.filter((t) => t.category === c)
          if (!group.length) return null
          return (
            <div key={c} className="mb-16">
              <h2 className="h3 mb-6">{CATEGORY_LABELS[c]}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.map((t, i) => (
                  <RiseIn key={t.slug} i={i}><motion.div layout>
                    <Link to={`/tools/${t.slug}`} className="tile group flex h-full gap-5 rounded-[22px] p-6 transition-colors hover:bg-[var(--surface-2)]">
                      <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--bg)] text-xl shadow-sm">{t.glyph}</span>
                      <span><span className="block text-[17px] font-[590] tracking-[-0.015em]">{t.title}</span><span className="mt-1 block text-[15px] leading-snug muted">{t.description}</span></span>
                    </Link>
                  </motion.div></RiseIn>
                ))}
              </div>
            </div>
          )
        })}
        {!list.length && <p className="py-20 text-center muted">No tool matches “{q}”. Try “pdf”, “wedding” or “qr”.</p>}
      </section>
    </>
  )
}

class ToolBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  render() {
    if (this.state.err) return (
      <div className="tile rounded-[24px] p-10 text-center">
        <h2 className="h3">This tool hit a problem</h2>
        <p className="mt-2 muted">{this.state.err.message}. Reload the page to start again — anything saved on this device is kept.</p>
        <button className="btn btn-primary mt-6" onClick={() => location.reload()}>Reload</button>
      </div>
    )
    return this.props.children
  }
}

function usageToday(slug: string) {
  const day = new Date().toISOString().slice(0, 10)
  const u = tab.get<{ day: string; n: number }>('use:' + slug, { day, n: 0 })
  return u.day === day ? u : { day, n: 0 }
}

export function ToolPage() {
  const { slug = '' } = useParams()
  const { bundle } = useSite()
  const tool = enabledTools(bundle).find((t) => t.slug === slug)
  useMeta(tool ? `${tool.title} — free online tool` : 'Tool', tool?.description)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    if (!tool) return
    recentTools.push(tool.slug)
    track('tool', tool.slug)
    logEvent('tool', tool.title)
    const u = usageToday(tool.slug)
    if (tool.dailyLimit && u.n >= tool.dailyLimit) setBlocked(true)
    else tab.set('use:' + tool.slug, { day: u.day, n: u.n + 1 })
  }, [tool?.slug])
  if (!tool) return <NotFound />
  const C = tool.component
  return (
    <div className="pb-10 pt-28 md:pt-32">
      <div className="wrap mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/tools" className="inline-block py-2 text-sm muted hover:text-[var(--fg)]">Shloimy’s Toolbox</Link>
          <h1 className="mt-2 text-[clamp(2rem,4vw,3.2rem)] font-[620] leading-none tracking-[-0.045em]">{tool.title}</h1>
          <p className="mt-3 max-w-2xl muted">{tool.description}</p>
        </div>
        <span className="text-sm muted">Free · runs on your device</span>
      </div>
      {bundle.settings.accounts_enabled && !blocked && <div className="wrap mb-4"><SaveBar slug={tool.slug} title={tool.title} /></div>}
      {tool.instructions && <div className="wrap mb-6"><p className="tile rounded-2xl px-5 py-3 text-[15px] muted">{tool.instructions}</p></div>}
      {/* data-clarity-mask: what visitors type or make in a tool never shows in Clarity recordings */}
      <div className={cn('wrap')} data-clarity-mask="true">
        {blocked ? (
          <div className="tile rounded-[24px] p-10 text-center"><h2 className="h3">Daily limit reached</h2><p className="mt-2 muted">This tool can be opened {tool.dailyLimit} times a day on each device. It resets tomorrow.</p></div>
        ) : (
          <ToolBoundary>
            <Suspense fallback={<div className="grid h-[60vh] place-items-center"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--fg)]" aria-label="Loading tool" /></div>}>
              <C />
            </Suspense>
          </ToolBoundary>
        )}
      </div>
      {bundle.settings.reviews_enabled !== false && !blocked && <div className="wrap mt-20"><div className="max-w-3xl"><Comments target={`tool:${tool.slug}`} kind="review" /></div></div>}
    </div>
  )
}
