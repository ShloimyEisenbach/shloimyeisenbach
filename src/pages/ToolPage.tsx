import { Component, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Comments } from '@/components/Engage'
import { StarButton, useFavorites } from '@/components/Favorite'
import { SaveBar } from '@/components/SaveBar'
import { logEvent, track } from '@/lib/analytics'
import { enabledTools } from '@/lib/catalog'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { recentTools, tab } from '@/lib/storage'
import { cn } from '@/lib/utils'
import NotFound from './NotFound'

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

export default function ToolPage() {
  const { slug = '' } = useParams()
  const { bundle } = useSite()
  const tool = enabledTools(bundle).find((t) => t.slug === slug)
  useMeta(tool ? `${tool.title} — free online tool` : 'Tool', tool?.description)
  const [blocked, setBlocked] = useState(false)
  const [favs, toggle] = useFavorites()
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
          <Link to="/tools" className="inline-block py-2 text-[15px] muted hover:text-[var(--fg)]">← Free Tools</Link>
          <div className="mt-1 flex items-center gap-2"><h1 className="text-[clamp(1.9rem,4vw,3.2rem)] font-[620] leading-none tracking-[-0.045em]">{tool.title}</h1><StarButton t={tool} on={favs.includes(tool.slug)} toggle={toggle} /></div>
          <p className="mt-3 max-w-2xl muted">{tool.description}</p>
        </div>
        <span className="text-sm muted">Free, no account needed</span>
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
