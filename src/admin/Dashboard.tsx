import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { db, fmtBytes } from './api'
import { toolBySlug } from '@/tools/registry'
import { cn, formatDate } from '@/lib/utils'

interface Stats { published: number; drafts: number; scheduled: number; messages_new: number; media_bytes: number; media_count: number; db_bytes: number; usage_30d: { key: string; kind: string; count: number }[]; usage_total_30d: number; activity: { id: number; action: string; entity: string; title: string | null; created_at: string }[] }

const FREE = { storage: 1024 ** 3, db: 500 * 1024 ** 2 }

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100)
  return (
    <div className="tile rounded-2xl p-5">
      <div className="flex justify-between text-sm"><span className="font-medium">{label}</span><span className="muted">{fmtBytes(used)} of {fmtBytes(limit)}</span></div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-2)]"><div className={cn('h-full rounded-full', pct > 85 ? 'bg-red-500' : pct > 65 ? 'bg-amber-500' : 'bg-[var(--fg)]')} style={{ width: `${Math.max(1, pct)}%` }} /></div>
    </div>
  )
}

export function Dashboard() {
  const [s, setS] = useState<Stats | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { db().rpc('admin_stats').then(({ data, error }) => (error ? setErr(error.message) : setS(data as Stats))) }, [])
  if (err) return <p role="alert" className="text-red-500">{err}</p>
  if (!s) return <p className="muted">Loading…</p>
  const warnings = [
    s.media_bytes / FREE.storage > 0.75 && `Media storage is ${Math.round((s.media_bytes / FREE.storage) * 100)}% of the free 1 GB. Delete unused files in Media or embed large files from elsewhere.`,
    s.db_bytes / FREE.db > 0.75 && `The database is ${Math.round((s.db_bytes / FREE.db) * 100)}% of the free 500 MB.`,
  ].filter(Boolean) as string[]
  const cards: [string, number, string][] = [['Published', s.published, '/admin/content/article'], ['Drafts', s.drafts, '/admin/content/article'], ['Scheduled', s.scheduled, '/admin/content/article'], ['New messages', s.messages_new, '/admin/inbox']]
  return (
    <div className="grid gap-8">
      <div><h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Dashboard</h1><p className="muted">Everything runs on free plans. The numbers below show how much room is left.</p></div>
      {warnings.map((w) => <div key={w} role="alert" className="rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]">{w}</div>)}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map(([l, n, to]) => <Link key={l} to={to} className="tile rounded-2xl p-4 hover:bg-[var(--surface-2)] sm:p-5"><div className="text-sm muted">{l}</div><div className="mt-1 text-3xl sm:text-4xl font-[640] tracking-[-0.04em] tabular-nums">{n}</div></Link>)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Meter label={`Media storage (${s.media_count} files)`} used={s.media_bytes} limit={FREE.storage} />
        <Meter label="Database" used={s.db_bytes} limit={FREE.db} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="tile rounded-2xl p-5">
          <h2 className="font-[620]">Most used, last 30 days</h2>
          <p className="text-sm muted">{s.usage_total_30d.toLocaleString()} anonymous visits counted. No personal data is stored.</p>
          <ul className="mt-4 grid gap-2">
            {s.usage_30d.length === 0 && <li className="text-sm muted">No visits counted yet. Counting starts once the site is live.</li>}
            {s.usage_30d.map((u) => {
              const max = s.usage_30d[0].count
              return <li key={u.kind + u.key} className="grid grid-cols-[110px_1fr_44px] items-center sm:grid-cols-[140px_1fr_50px] gap-3 text-sm"><span className="truncate">{u.kind === 'tool' ? toolBySlug(u.key)?.title || u.key : u.key}</span><span className="h-1.5 rounded-full bg-[var(--surface-2)]"><span className="block h-full rounded-full bg-[var(--fg)]" style={{ width: `${(u.count / max) * 100}%` }} /></span><span className="text-right tabular-nums muted">{u.count}</span></li>
            })}
          </ul>
        </section>
        <section className="tile rounded-2xl p-5">
          <h2 className="font-[620]">Recent activity</h2>
          <ul className="mt-4 grid gap-2.5 text-sm">
            {s.activity.length === 0 && <li className="muted">Nothing yet.</li>}
            {s.activity.map((a) => <li key={a.id} className="flex justify-between gap-4"><span className="truncate"><span className="capitalize">{a.action === 'insert' ? 'Created' : a.action === 'update' ? 'Updated' : 'Deleted'}</span> {a.entity.replace(/_/g, ' ').replace(/s$/, '')} <b className="font-medium">{a.title}</b></span><span className="shrink-0 muted">{formatDate(a.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></li>)}
          </ul>
        </section>
      </div>
    </div>
  )
}
