import { useCallback, useEffect, useState } from 'react'
import { db } from './api'
import { Seg } from '@/tools/kit'
import { Toggle } from './ui'
import { isNoTrack, setNoTrack } from '@/lib/analytics'
import { cn } from '@/lib/utils'
import { ClarityCard } from './ClarityCard'

interface Ev { at: string; kind: string; path: string | null; label: string | null }
interface Visit { user_email?: string | null; id: string; started_at: string; last_seen: string; country: string | null; region: string | null; city: string | null; source: string | null; device: string | null; browser: string | null; os: string | null; landing: string | null; pages: number; actions: number; events: Ev[] }
interface Report {
  live: number; live_pages: { path: string; n: number }[]; visits: number; pageviews: number; downloads: number; avg_pages: number | null
  by_day: { d: string; n: number }[]; pages: { path: string; n: number; visitors: number }[]; countries: { country: string; n: number }[]
  cities: { city: string; region: string | null; country: string; n: number }[]; sources: { source: string; n: number }[]; devices: { device: string; n: number }[]
  actions: { kind: string; what: string; n: number }[]; exits: { path: string; n: number }[]; recent: Visit[]
}

export const flag = (cc?: string | null) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐')
export const countryName = (cc: string) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(cc) || cc } catch { return cc } }
export const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}
export const pageName = (p: string | null) => {
  if (!p || p === '/') return 'Home'
  const [, a, b] = p.split('/')
  const names: Record<string, string> = { tools: 'Tools', projects: 'Projects', studio: 'Studio', ideas: 'Ideas', lab: 'Lab', about: 'About', contact: 'Contact', now: 'Now', timeline: 'Timeline', universe: 'Universe', links: 'Links page', card: 'Contact card', privacy: 'Privacy' }
  return b ? `${names[a] ?? a} › ${decodeURIComponent(b).replace(/-/g, ' ')}` : names[a] ?? p
}
export const ACTION: Record<string, string> = { save: 'Saved to account', tool: 'Opened tool', download: 'Downloaded', share: 'Shared', play: 'Played video', link: 'Tapped link', contact: 'Sent a message', search: 'Searched' }
export const DEVICE: Record<string, string> = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Computer' }

export function Bars({ rows, label, value, max }: { rows: unknown[]; label: (r: never) => React.ReactNode; value: (r: never) => number; max?: number }) {
  const m = max ?? Math.max(1, ...rows.map((r) => value(r as never)))
  return (
    <ul className="grid gap-2">
      {rows.length === 0 && <li className="text-sm muted">No data yet.</li>}
      {rows.map((r, i) => (
        <li key={i} className="relative overflow-hidden rounded-lg px-3 py-1.5 text-sm">
          <span aria-hidden className="absolute inset-y-0 left-0 rounded-lg bg-[var(--surface-2)]" style={{ width: `${(value(r as never) / m) * 100}%` }} />
          <span className="relative flex justify-between gap-3"><span className="min-w-0 truncate">{label(r as never)}</span><span className="tabular-nums muted">{value(r as never)}</span></span>
        </li>
      ))}
    </ul>
  )
}

export function Card({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return <section className={cn('tile rounded-2xl p-4 sm:p-5', className)}><h2 className="mb-3 font-[620]">{title}</h2>{children}</section>
}

export function Visitors() {
  const [days, setDays] = useState<'1' | '7' | '30' | '90'>('7')
  const [r, setR] = useState<Report | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [noTrack, setNT] = useState(isNoTrack())
  const load = useCallback(() => {
    db().rpc('admin_visitors', { p_days: Number(days) }).then(({ data, error }) => {
      if (error) setErr(error.message.includes('admin_visitors') || error.code === 'PGRST202' ? 'setup' : error.message)
      else { setErr(''); setR(data as Report) }
    })
  }, [days])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])

  if (err === 'setup') return (
    <div className="tile max-w-xl rounded-2xl p-6">
      <h1 className="text-2xl font-[640] tracking-[-0.03em]">One-time setup</h1>
      <p className="mt-2 muted">Run <b>supabase/migrations/0003_visitors.sql</b> in the Supabase SQL Editor, then refresh this page. Visits start being counted after that.</p>
    </div>
  )
  if (err) return <p role="alert" className="text-red-500">{err}</p>
  if (!r) return <p className="muted">Loading…</p>
  const maxDay = Math.max(1, ...r.by_day.map((d) => d.n))
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Visitors</h1><p className="text-sm muted">Anonymous visits. Location is approximate (from the visitor’s internet connection). Updates every 30 seconds.</p></div>
        <div className="w-full sm:w-[24rem] [&_button]:whitespace-nowrap"><Seg label="Period" value={days} onChange={setDays} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} /></div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl bg-[var(--fg)] p-4 text-[var(--bg)]"><div className="flex items-center gap-2 text-sm opacity-70"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" /></span>On the site now</div><div className="mt-1 text-3xl font-[650] tabular-nums">{r.live}</div></div>
        {([['Visits', r.visits], ['Pages viewed', r.pageviews], ['Pages per visit', r.avg_pages ?? 0], ['Downloads', r.downloads]] as const).map(([l, n]) => (
          <div key={l} className="tile rounded-2xl p-4"><div className="text-sm muted">{l}</div><div className="mt-1 text-3xl font-[650] tabular-nums tracking-[-0.03em]">{n}</div></div>
        ))}
      </div>

      {r.live > 0 && r.live_pages.length > 0 && (
        <Card title="Right now, people are on"><div className="flex flex-wrap gap-2">{r.live_pages.map((p) => <span key={p.path} className="chip !h-8 !text-[var(--fg)]">{pageName(p.path)} · {p.n}</span>)}</div></Card>
      )}

      {r.by_day.length > 1 && (
        <Card title="Visits per day">
          <div className="flex h-32 items-end gap-1">
            {r.by_day.map((d) => <div key={d.d} className="group relative flex-1"><div className="w-full rounded-t-md bg-[var(--fg)] opacity-80 transition-opacity group-hover:opacity-100" style={{ height: `${Math.max(4, (d.n / maxDay) * 120)}px` }} /><span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-[var(--fg)] px-1.5 py-0.5 text-[11px] text-[var(--bg)] group-hover:block">{new Date(d.d + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: {d.n}</span></div>)}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
        <Card title="Countries"><Bars rows={r.countries} label={(c: Report['countries'][number]) => <>{flag(c.country)} {countryName(c.country)}</>} value={(c: Report['countries'][number]) => c.n} /></Card>
        <Card title="Cities"><Bars rows={r.cities} label={(c: Report['cities'][number]) => <>{flag(c.country)} {c.city}{c.region ? `, ${c.region}` : ''}</>} value={(c: Report['cities'][number]) => c.n} /></Card>
        <Card title="How they found you"><Bars rows={r.sources} label={(s: Report['sources'][number]) => s.source} value={(s: Report['sources'][number]) => s.n} /></Card>
        <Card title="Most viewed pages"><Bars rows={r.pages} label={(p: Report['pages'][number]) => pageName(p.path)} value={(p: Report['pages'][number]) => p.n} /></Card>
        <Card title="What they did"><Bars rows={r.actions} label={(a: Report['actions'][number]) => <><span className="muted">{ACTION[a.kind] ?? a.kind}:</span> {a.what}</>} value={(a: Report['actions'][number]) => a.n} /></Card>
        <Card title="Where they left"><Bars rows={r.exits} label={(p: Report['exits'][number]) => pageName(p.path)} value={(p: Report['exits'][number]) => p.n} /></Card>
        <Card title="Devices" className="lg:col-span-3"><div className="flex flex-wrap gap-2">{r.devices.map((d) => <span key={d.device} className="chip !h-9 !text-[15px] !text-[var(--fg)]">{DEVICE[d.device] ?? d.device} · {r.visits ? Math.round((d.n / r.visits) * 100) : 0}%</span>)}</div></Card>
      </div>

      <ClarityCard />

      <section className="min-w-0">
        <h2 className="mb-3 text-xl font-[620]">Visits</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {r.recent.length === 0 && <p className="tile rounded-2xl p-8 text-center muted">No visits yet in this period.</p>}
          {r.recent.map((v) => {
            const live = Date.now() - new Date(v.last_seen).getTime() < 5 * 60_000
            const mins = Math.max(1, Math.round((new Date(v.last_seen).getTime() - new Date(v.started_at).getTime()) / 60000))
            return (
              <div key={v.id} className="tile rounded-2xl">
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === v.id ? null : v.id)} aria-expanded={open === v.id}>
                  <span className="text-2xl leading-none">{flag(v.country)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{v.user_email && <span className="mr-1.5 rounded-full bg-[var(--fg)] px-2 py-0.5 text-xs text-[var(--bg)]">{v.user_email}</span>}{[v.city, v.region, v.country && countryName(v.country)].filter(Boolean).join(', ') || 'Unknown location'}</span>
                    <span className="block truncate text-sm muted">{DEVICE[v.device ?? ''] ?? 'Device'} · {v.browser} on {v.os} · from {v.source || 'Direct'} · {v.pages} page{v.pages === 1 ? '' : 's'}{v.actions ? ` · ${v.actions} action${v.actions === 1 ? '' : 's'}` : ''}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm muted">{live ? <span className="font-medium text-green-500">● Here now</span> : ago(v.last_seen)}<span className="block text-xs">{mins} min</span></span>
                </button>
                {open === v.id && (
                  <ol className="relative mx-4 mb-4 ml-9 border-l hairline">
                    {v.events.map((e, i) => (
                      <li key={i} className="relative pb-3 pl-4">
                        <span aria-hidden className={cn('absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full', e.kind === 'page' ? 'bg-[var(--faint)]' : 'bg-[var(--fg)]')} />
                        <div className="text-[15px]">{e.kind === 'page' ? pageName(e.path) : <><b className="font-[600]">{ACTION[e.kind] ?? e.kind}</b>{e.label ? `: ${e.label}` : ''}</>}</div>
                        <div className="text-xs muted">{new Date(e.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}{e.kind !== 'page' && e.path ? ` · on ${pageName(e.path)}` : ''}</div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <div className="tile grid gap-2 rounded-2xl p-4 text-sm">
        <Toggle checked={noTrack} onChange={(v) => { setNoTrack(v); setNT(v) }} label="Don’t count my own visits on this device" />
        <p className="muted">Turned on automatically when you sign in here. Turn it on in each browser you use to visit your own site. Visitors with “Do Not Track” or Global Privacy Control enabled are never counted. Visits older than 90 days are deleted automatically.</p>
      </div>
    </div>
  )
}
