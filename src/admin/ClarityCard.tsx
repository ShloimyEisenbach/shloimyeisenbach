import { useEffect, useState } from 'react'
import { db } from './api'
import { validClarityId, validGaId } from '@/lib/thirdParty'
import { pageName } from './Visitors'

interface Summary {
  configured: boolean; error?: string; stale?: boolean; reason?: string; fetched_at?: string
  days?: number; sessions?: number; bots?: number; users?: number; pages_per_session?: number; scroll_depth?: number; active_time?: number; total_time?: number
  signals?: { metric: string; count: number; sessions_pct: number }[]
  pages?: { url: string; sessions: number; rage: number; dead: number; quickback: number; scroll: number }[]
}

const SIGNAL: Record<string, [string, string]> = {
  RageClickCount: ['Rage clicks', 'Clicked the same spot again and again, usually out of frustration'],
  DeadClickCount: ['Dead clicks', 'Clicked something that did nothing'],
  QuickbackClick: ['Quick backs', 'Opened a page and came straight back'],
  ExcessiveScroll: ['Lost scrolling', 'Scrolled up and down looking for something'],
  ScriptErrorCount: ['Page errors', 'Something broke in the page’s code'],
  ErrorClickCount: ['Clicks on errors', 'Clicked right when something broke'],
}
const CACHE = 'se:clarity-summary'
const KEEP = 3 * 3600_000 // ask the server at most every 3 hours from this browser; the server keeps 6

const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`)
const clarityUrl = (id: string, page: string) => `https://clarity.microsoft.com/projects/view/${id}/${page}`

export function ClarityCard() {
  const [ids, setIds] = useState<{ clarity: string; ga: string } | null>(null)
  const [s, setS] = useState<Summary | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    db().from('site_settings').select('data').eq('id', 1).maybeSingle().then(({ data }) => {
      const a = ((data?.data as { analytics?: { clarity_id?: string; ga_id?: string } } | null)?.analytics) ?? {}
      setIds({ clarity: validClarityId(a.clarity_id) ? a.clarity_id!.trim() : '', ga: validGaId(a.ga_id) ? a.ga_id!.trim() : '' })
    })
  }, [])

  useEffect(() => {
    if (!ids?.clarity) return
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null') as { at: number; s: Summary } | null
      if (c && Date.now() - c.at < KEEP && c.s.configured && !c.s.error) { setS(c.s); return }
    } catch { /* ignore */ }
    ;(async () => {
      const { data } = await db().auth.getSession()
      const r = await fetch('/api/admin/clarity', { headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` } })
      const j = (await r.json().catch(() => ({}))) as Summary & { error?: string }
      if (!r.ok) { setErr(j.error || 'Couldn’t load Clarity numbers.'); return }
      setS(j)
      if (j.configured && !j.error) try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), s: j })) } catch { /* ignore */ }
    })().catch(() => setErr('Couldn’t load Clarity numbers.'))
  }, [ids?.clarity])

  if (!ids) return null
  if (!ids.clarity && !ids.ga) return (
    <section className="tile rounded-2xl p-4 sm:p-5">
      <h2 className="font-[620]">Recordings and heatmaps</h2>
      <p className="mt-1 text-sm muted">Add your Microsoft Clarity project ID (and Google Analytics, if you use it) in <a className="underline" href="/admin/settings">Site settings → Analytics</a> to see session recordings, heatmaps and where people get stuck.</p>
    </section>
  )

  const links = (
    <div className="flex flex-wrap gap-2">
      {ids.clarity && <a className="btn btn-primary btn-sm" href={clarityUrl(ids.clarity, 'impressions')} target="_blank" rel="noopener noreferrer">Watch recordings ↗</a>}
      {ids.clarity && <a className="btn btn-ghost btn-sm" href={clarityUrl(ids.clarity, 'heatmaps')} target="_blank" rel="noopener noreferrer">Heatmaps ↗</a>}
      {ids.clarity && <a className="btn btn-ghost btn-sm" href={clarityUrl(ids.clarity, 'dashboard')} target="_blank" rel="noopener noreferrer">Clarity dashboard ↗</a>}
      {ids.ga && <a className="btn btn-ghost btn-sm" href="https://analytics.google.com/analytics/web/" target="_blank" rel="noopener noreferrer">Google Analytics ↗</a>}
    </div>
  )

  const head = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-[620]">{ids.clarity ? 'Microsoft Clarity' : 'Google Analytics'}</h2>
        {ids.clarity && <p className="text-sm muted">Last 3 days, from Clarity{s?.fetched_at ? ` · updated ${new Date(s.fetched_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}. Refreshes a few times a day.</p>}
      </div>
      {links}
    </div>
  )

  if (!ids.clarity) return <section className="tile grid gap-3 rounded-2xl p-4 sm:p-5">{head}</section>

  let body: React.ReactNode
  if (err) body = <p role="alert" className="text-sm text-red-500">{err}</p>
  else if (!s) body = <p className="text-sm muted">Loading Clarity numbers…</p>
  else if (!s.configured) body = (
    <div className="rounded-xl bg-[var(--surface-2)] p-4 text-sm">
      <b className="font-[600]">One-time setup to show Clarity’s numbers here</b>
      <ol className="mt-2 list-decimal space-y-1 pl-5 muted">
        <li>In Clarity, open your project → <b>Settings</b> → <b>Data Export</b> → <b>Generate new API token</b>. Copy the token.</li>
        <li>In Cloudflare, open <b>Workers &amp; Pages</b> → <b>shloimyeisenbach</b> → <b>Settings</b> → <b>Variables and Secrets</b> → <b>Add</b>.</li>
        <li>Type <b>Secret</b>, name <code className="font-mono">CLARITY_API_TOKEN</code>, paste the token, and <b>Deploy</b>.</li>
      </ol>
      <p className="mt-2 muted">Until then, the buttons above open Clarity directly.</p>
    </div>
  )
  else if (s.error) body = <p role="alert" className="text-sm text-red-500">{s.error}</p>
  else {
    const issues = (s.pages ?? []).filter((p) => p.rage + p.dead + p.quickback + p.scroll > 0).sort((a, b) => (b.rage * 3 + b.dead + b.quickback + b.scroll) - (a.rage * 3 + a.dead + a.quickback + a.scroll)).slice(0, 6)
    body = (
      <>
        {s.stale && <p className="text-sm text-amber-600 dark:text-amber-400">Showing the last saved numbers. {s.reason}</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {([['Sessions', String(s.sessions ?? 0)], ['People', String(s.users ?? 0)], ['Pages per session', (s.pages_per_session ?? 0).toFixed(1)], ['Scrolled down the page', `${Math.round(s.scroll_depth ?? 0)}%`], ['Active time', dur(s.active_time ?? 0)]] as const).map(([l, v]) => (
            <div key={l} className="rounded-xl bg-[var(--surface-2)] p-3"><div className="text-sm muted">{l}</div><div className="mt-0.5 text-2xl font-[650] tabular-nums tracking-[-0.03em]">{v}</div></div>
          ))}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-[620]">Where people got stuck</h3>
            <ul className="grid gap-1.5">
              {(s.signals ?? []).map((g) => (
                <li key={g.metric} className="flex items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-sm" title={SIGNAL[g.metric]?.[1]}>
                  <span className="min-w-0 flex-1"><span className="block">{SIGNAL[g.metric]?.[0] ?? g.metric}</span><span className="block text-xs muted">{SIGNAL[g.metric]?.[1]}</span></span>
                  <span className="shrink-0 text-right tabular-nums"><b className="font-[620]">{g.count}</b><span className="block text-xs muted">{Math.round(g.sessions_pct)}% of sessions</span></span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-[620]">Pages with the most frustration</h3>
            {issues.length === 0 ? <p className="text-sm muted">No frustration spotted on any page. Nice.</p> : (
              <ul className="grid gap-1.5">
                {issues.map((p) => (
                  <li key={p.url} className="rounded-lg px-3 py-1.5 text-sm">
                    <span className="block truncate font-medium">{pageName(p.url)}</span>
                    <span className="block text-xs muted">{[p.rage && `${p.rage} rage`, p.dead && `${p.dead} dead clicks`, p.quickback && `${p.quickback} quick backs`, p.scroll && `${p.scroll} lost scrolling`].filter(Boolean).join(' · ')} · {p.sessions} sessions</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs muted">To see exactly what happened, open <b>Watch recordings</b> and filter by the page or by “Rage clicks”.</p>
          </div>
        </div>
      </>
    )
  }
  return <section className="tile grid gap-4 rounded-2xl p-4 sm:p-5">{head}{body}</section>
}
