import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Seg } from '@/tools/kit'
import { cn } from '@/lib/utils'
import { db } from './api'
import { Connect, loadKey, type KeyInfo } from './target/Connect'
import { Import } from './target/Import'
import { change, chartMax, roas, roasText, summarizeTarget, toDate, type Bucket, type Days, type TargetRow } from './target/data'
import { addDays, money, plural } from './etsy/data'
import { NotSetUp, all } from './etsy/load'
import { Modal } from './ui'
import { Card, ago } from './Visitors'

const PERIOD: Record<Days, string> = { '7': '7 days', '30': '30 days', '84': '12 weeks' }
const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
/** Same two colors as the Etsy ads chart, one for each measure everywhere on this page. */
const SALES = 'bg-[#257de0] dark:bg-[#338ced]', SPEND = 'bg-[#f47230] dark:bg-[#e76624]'
const usd = (n: number) => money(n, 'USD')
const Notice = ({ children }: { children: ReactNode }) => <div role="status" className="rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]">{children}</div>
const Key = ({ color, children }: { color: string; children: string }) => <span className="inline-flex items-center gap-2"><span aria-hidden className={cn('h-2.5 w-2.5 rounded-sm', color)} />{children}</span>

const loadRows = () => all<TargetRow>((a, b) => db().from('target_ads').select('day,campaign,spend,sales,captured_at').order('day', { ascending: false }).order('campaign').range(a, b))

function Chart({ buckets, weekly }: { buckets: Bucket[]; weekly: boolean }) {
  const [picked, setPicked] = useState<number | null>(null)
  const name = (b: Bucket) => (weekly ? `${day(toDate(b.from))} – ${day(addDays(toDate(b.to), -1))}` : day(toDate(b.from)))
  const max = chartMax(buckets), at = picked === null ? undefined : buckets[picked]
  const keys = (e: KeyboardEvent) => {
    const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!move) return
    e.preventDefault()
    setPicked((p) => (p === null ? buckets.length - 1 : Math.min(buckets.length - 1, Math.max(0, p + move))))
  }
  return (
    <Card title={weekly ? 'Sales and spend per week' : 'Sales and spend per day'}>
      <p className="mb-2 min-h-10 text-sm muted sm:min-h-5" aria-live="polite">{at ? <><b className="font-[620] text-[var(--fg)]">{name(at)}</b> · Sales {usd(at.sales)} · Spend {usd(at.spend)} · ROAS {roasText(at)}</> : 'Point at or tap a bar to see its amounts.'}</p>
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm"><Key color={SALES}>Sales from ads</Key><Key color={SPEND}>Ad spend</Key></div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div aria-hidden className="flex h-44 flex-col justify-between text-right text-xs tabular-nums muted"><span className="-mt-2">{money(max, 'USD', true)}</span><span>{money(max / 2, 'USD', true)}</span><span className="-mb-2">$0</span></div>
        <div role="group" tabIndex={0} aria-label="Sales and spend bars. Use the left and right arrow keys to read each one." onKeyDown={keys} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }} className="relative h-44 rounded">
          {[0, 50, 100].map((y) => <span key={y} aria-hidden className="absolute inset-x-0 border-t hairline" style={{ top: `${y}%` }} />)}
          <div className="absolute inset-0 flex">
            {buckets.map((b, i) => (
              <div key={b.from} className={cn('flex h-full min-w-0 flex-1 items-end justify-center gap-px transition-opacity', buckets.length > 20 ? 'px-px' : 'px-0.5 sm:px-2', picked !== null && picked !== i && 'opacity-40')} onPointerEnter={() => setPicked(i)} onPointerDown={() => setPicked(i)}>
                <div className={cn('w-full max-w-5 rounded-t-[3px]', SALES)} style={{ height: `${(b.sales / max) * 100}%` }} />
                <div className={cn('w-full max-w-5 rounded-t-[3px]', SPEND)} style={{ height: `${(b.spend / max) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div aria-hidden className="col-start-2 mt-2 flex justify-between text-xs muted"><span>{day(toDate(buckets[0].from))}</span><span>Yesterday</span></div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-1 muted">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto" data-lenis-prevent>
          <table className="w-full text-left tabular-nums">
            <thead><tr className="muted"><th className="py-1 font-medium">{weekly ? 'Week' : 'Day'}</th><th className="py-1 text-right font-medium">Sales</th><th className="py-1 text-right font-medium">Spend</th><th className="py-1 text-right font-medium">ROAS</th></tr></thead>
            <tbody>{[...buckets].reverse().map((b) => <tr key={b.from} className="border-t hairline"><td className="py-1.5">{name(b)}</td><td className="py-1.5 text-right">{usd(b.sales)}</td><td className="py-1.5 text-right">{usd(b.spend)}</td><td className="py-1.5 text-right">{roasText(b)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </Card>
  )
}

function Campaigns({ list }: { list: ReturnType<typeof summarizeTarget>['campaigns'] }) {
  const [all, setAll] = useState(false)
  const most = Math.max(1, ...list.map((c) => c.spend))
  return (
    <Card title={`Campaigns · ${list.length}`}>
      <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-3 pb-2 text-xs muted sm:grid-cols-[minmax(0,1fr)_7rem_7rem_4.5rem]"><span>Highest spend first</span><span className="hidden text-right sm:block">Spend</span><span className="hidden text-right sm:block">Sales</span><span className="text-right">ROAS</span></div>
      <ul className="grid text-sm">{(all ? list : list.slice(0, 10)).map((c) => (
        <li key={c.campaign} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-x-3 gap-y-1 border-t py-2.5 tabular-nums hairline sm:grid-cols-[minmax(0,1fr)_7rem_7rem_4.5rem]">
          <span className="min-w-0"><span className="block truncate font-medium" title={c.campaign}>{c.campaign}</span><span className="block text-xs muted sm:hidden">{usd(c.spend)} spend · {usd(c.sales)} sales</span><span aria-hidden className="mt-1.5 block h-1 rounded-full bg-[var(--surface-2)]"><span className={cn('block h-1 rounded-full', SPEND)} style={{ width: `${(c.spend / most) * 100}%` }} /></span></span>
          <span className="hidden text-right sm:block"><span className="sr-only">Spend </span>{usd(c.spend)}</span><span className="hidden text-right sm:block"><span className="sr-only">Sales </span>{usd(c.sales)}</span>
          <span className="text-right font-[620]"><span className="sr-only">ROAS </span>{roasText(c)}</span>
        </li>
      ))}</ul>
      {list.length > 10 && <button className="btn btn-ghost btn-sm mt-3" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </Card>
  )
}

/** What Target ads cost and what they sold. The owner only: the database refuses everybody else (0027_target_ads.sql). */
export function TargetAdmin() {
  const [data, setData] = useState<{ rows: TargetRow[]; key: KeyInfo | null; now: Date } | null>(null)
  const [err, setErr] = useState<'' | 'setup' | 'failed'>('')
  const [period, setPeriod] = useState<Days>('30')
  const [open, setOpen] = useState<'' | 'import' | 'connect'>('')
  const load = useCallback(async () => {
    try { const [rows, key] = await Promise.all([loadRows(), loadKey()]); setData({ rows, key, now: new Date() }); setErr('') } catch (e) { setErr(e instanceof NotSetUp ? 'setup' : 'failed') }
  }, [])
  useEffect(() => { load() }, [load])
  const s = useMemo(() => data && summarizeTarget(data.rows, Number(period), data.now), [data, period])
  const latest = data?.rows.reduce((t, r) => (Date.parse(r.captured_at) > t ? Date.parse(r.captured_at) : t), 0)
  const versus = (now: number, before: number | null | undefined) => {
    const c = change(now, before)
    return c === null ? 'No full earlier period to compare' : c === 0 ? `Same as the previous ${PERIOD[period]}` : `${c > 0 ? 'Up' : 'Down'} ${Math.abs(c)}% vs previous ${PERIOD[period]}`
  }
  const tiles: [string, string, string][] = !s ? [] : [
    ['Sales from ads', usd(s.total.sales), versus(s.total.sales, s.previous?.sales)],
    ['Ad spend', usd(s.total.spend), versus(s.total.spend, s.previous?.spend)],
    ['ROAS', roasText(s.total), s.previous && roas(s.previous) !== null ? `Was ${roasText(s.previous)} in the previous ${PERIOD[period]}` : 'Sales for each $1 of ads'],
    ['Cost of sales', s.total.sales ? `${Math.round((s.total.spend / s.total.sales) * 1000) / 10}%` : '–', 'Ad spend, out of sales from ads'],
  ]
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Target</h1>
          <p className="text-sm muted">{latest ? `Last updated ${ago(new Date(latest).toISOString())}.` : 'What your Target ads cost, and what they sold.'}</p>
        </div>
        {data && <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen('connect')}>Chrome extension</button>
          <button className="btn btn-primary btn-sm" onClick={() => setOpen('import')}>Import a report</button>
        </div>}
      </div>
      {err === 'setup' ? <Notice>Run <b className="font-[620]">supabase/migrations/0027_target_ads.sql</b> in the Supabase SQL Editor, then refresh this page.</Notice>
        : err === 'failed' ? <Notice>Couldn’t load your Target numbers{data && ', so this may be out of date'}. <button className="underline" onClick={load}>Try again</button></Notice> : null}
      {!data || !s ? !err && <p className="muted">Loading…</p> : data.rows.length === 0 ? (
        <div className="tile grid justify-items-center gap-3 rounded-2xl p-8 text-center">
          <h2 className="font-[620]">No Target numbers yet</h2>
          <p className="max-w-md text-sm muted">Import a report from Target to fill in past days and see each campaign. The Chrome extension can then add yesterday’s total every day.</p>
          <button className="btn btn-primary btn-sm" onClick={() => setOpen('import')}>Import a report</button>
        </div>
      ) : <>
        <div className="w-full sm:w-[20rem] [&_button]:whitespace-nowrap"><Seg label="Period" value={period} onChange={setPeriod} options={Object.entries(PERIOD) as [Days, string][]} /></div>
        {s.have === 0 ? <p className="tile rounded-2xl p-8 text-center muted">Nothing saved for the last {PERIOD[period]}. Import a newer report, or choose a longer period.</p> : <>
          {s.missing > 0 && <Notice>{plural(s.missing, 'day')} of the last {PERIOD[period]} {s.missing === 1 ? 'has' : 'have'} no numbers yet, so these totals are incomplete.</Notice>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map(([l, n, about]) => <div key={l} className="tile rounded-2xl p-4"><div className="text-sm muted">{l}</div><div className="mt-1 text-[1.35rem] font-[650] tracking-[-0.03em] sm:text-3xl lg:text-2xl xl:text-3xl">{n}</div><div className="mt-1 text-xs muted">{about}</div></div>)}
          </div>
          <Chart key={period} buckets={s.buckets} weekly={s.step === 7} />
          {s.campaigns.length > 0 ? <Campaigns list={s.campaigns} /> : <Card title="Campaigns"><p className="text-sm muted">To see each campaign, import a report that has a campaign column.</p></Card>}
        </>}
      </>}
      {data && data.rows.length > 0 && <p className="text-sm muted">Full days only, so today isn’t included. Target can add sales to past days, so import a fresh report now and then. ROAS is sales from ads divided by ad spend.</p>}
      <Modal open={open === 'import'} onClose={() => setOpen('')} title="Import a report from Target"><Import onDone={() => { setOpen(''); load() }} /></Modal>
      <Modal open={open === 'connect'} onClose={() => setOpen('')} title="Chrome extension"><Connect info={data?.key ?? null} onChange={load} /></Modal>
    </div>
  )
}
