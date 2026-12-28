import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { Seg } from '@/tools/kit'
import { cn } from '@/lib/utils'
import { db } from '../api'
import { Card, ago } from '../Visitors'
import { summarizeAds, type AdBucket, type AdCharge } from './adsData'
import { money, niceMax, orderAmount, type EtsyOrder, type Period as AnyPeriod } from './data'
import { NotSetUp, all } from './load'

/** No year: ad costs are kept for 180 days. */
type Period = Exclude<AnyPeriod, '365'>
const PERIOD: Record<Period, string> = { '7': '7 days', '30': '30 days', '84': '12 weeks' }
const day = (d: string | Date) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
/** The two kinds of ads keep these colors everywhere on the page. */
const ETSY = 'bg-[#257de0] dark:bg-[#338ced]', OFFSITE = 'bg-[#f47230] dark:bg-[#e76624]'
const NOTICE = 'rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]'

const loadAds = async () => {
  const [sync, charges] = await Promise.all([
    all<{ checked_at: string | null }>((a, b) => db().from('etsy_ads_sync').select('checked_at').range(a, b)),
    all<AdCharge>((a, b) => db().from('etsy_ad_charges').select('entry_id,kind,cost,currency,reference_id,charged_at').order('entry_id').range(a, b)),
  ])
  return { checkedAt: sync[0]?.checked_at ?? null, charges }
}

const Key = ({ color, children }: { color: string; children: string }) => <span className="inline-flex items-center gap-2"><span aria-hidden className={cn('h-2.5 w-2.5 rounded-sm', color)} />{children}</span>

function CostChart({ buckets, currency }: { buckets: AdBucket[]; currency: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const weekly = buckets[0].to.getTime() - buckets[0].from.getTime() > 2 * 86_400_000
  const name = (b: AdBucket) => (weekly ? `${day(b.from)} – ${day(new Date(b.to.getTime() - 1))}` : day(b.from))
  // A day on which Etsy gave back more than it charged has no bar; its amount is in the text and the table
  const max = niceMax(Math.max(...buckets.map((b) => Math.max(0, b.etsy) + Math.max(0, b.offsite))))
  const at = picked === null ? undefined : buckets[picked]
  const keys = (e: KeyboardEvent) => {
    const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!move) return
    e.preventDefault()
    setPicked((p) => (p === null ? buckets.length - 1 : Math.min(buckets.length - 1, Math.max(0, p + move))))
  }
  return (
    <Card title={weekly ? 'Ad costs per week' : 'Ad costs per day'}>
      <p className="mb-2 text-sm muted" aria-live="polite">{at ? <><b className="font-[620] text-[var(--fg)]">{money(at.etsy + at.offsite, currency)}</b> · {name(at)} · Etsy Ads {money(at.etsy, currency)}, Offsite Ads {money(at.offsite, currency)}</> : 'Point at or tap a bar to see its amounts.'}</p>
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm"><Key color={ETSY}>Etsy Ads</Key><Key color={OFFSITE}>Offsite Ads</Key></div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div aria-hidden className="flex h-36 flex-col justify-between text-right text-xs tabular-nums muted"><span className="-mt-2">{money(max, currency)}</span><span>{money(max / 2, currency)}</span><span className="-mb-2">{money(0, currency)}</span></div>
        <div role="group" tabIndex={0} aria-label="Ad cost bars. Use the left and right arrow keys to read each one." onKeyDown={keys} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }} className="relative h-36 rounded">
          {[0, 50, 100].map((y) => <span key={y} aria-hidden className="absolute inset-x-0 border-t hairline" style={{ top: `${y}%` }} />)}
          <div className="absolute inset-0 flex">
            {buckets.map((b, i) => {
              const parts = ([[b.offsite, OFFSITE], [b.etsy, ETSY]] as const).filter(([n]) => n > 0)
              return (
                <div key={b.from.getTime()} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end px-px" onPointerEnter={() => setPicked(i)} onPointerDown={() => setPicked(i)}>
                  {parts.map(([n, color], j) => <div key={color} className={cn('w-full max-w-6 transition-opacity', color, j === 0 ? 'rounded-t' : 'border-t-2 border-[var(--bg)]', picked === null || picked === i ? '' : 'opacity-40')} style={{ height: `${(n / max) * 100}%` }} />)}
                </div>
              )
            })}
          </div>
        </div>
        <div aria-hidden className="col-start-2 mt-2 flex justify-between text-xs muted"><span>{day(buckets[0].from)}</span><span>{weekly ? 'This week' : 'Today'}</span></div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-1 muted">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto" data-lenis-prevent>
          <table className="w-full text-left tabular-nums">
            <thead><tr className="muted"><th className="py-1 font-medium">{weekly ? 'Week' : 'Day'}</th><th className="py-1 text-right font-medium">Etsy Ads</th><th className="py-1 text-right font-medium">Offsite Ads</th></tr></thead>
            <tbody>{[...buckets].reverse().map((b) => <tr key={b.from.getTime()} className="border-t hairline"><td className="py-1.5">{name(b)}</td><td className="py-1.5 text-right">{money(b.etsy, currency)}</td><td className="py-1.5 text-right">{money(b.offsite, currency)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </Card>
  )
}

/** What the shop pays for ads. `orders` is what the dashboard already loaded, and `ordersKnown` whether it can be trusted to be there. */
export function Ads({ orders, ordersKnown, now }: { orders: EtsyOrder[]; ordersKnown: boolean; now: Date }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadAds>> | null>(null)
  const [err, setErr] = useState<'' | 'setup' | 'failed'>('')
  const [period, setPeriod] = useState<Period>('30')
  const load = useCallback(() => loadAds().then((d) => { setData(d); setErr('') }, (e) => setErr(e instanceof NotSetUp ? 'setup' : 'failed')), [])
  // `now` changes whenever the dashboard reloads the shop, for example after "Sync now"
  useEffect(() => { load() }, [load, now])
  const s = useMemo(() => data && summarizeAds(data.charges, orders, Number(period), now), [data, orders, period, now])

  if (err === 'setup') return <p role="status" className={NOTICE}>Run <b className="font-[620]">supabase/migrations/0022_etsy_ads.sql</b> in the Supabase SQL Editor, then press Sync now.</p>
  if (err && !data) return <p role="status" className={NOTICE}>Couldn’t load your ad costs. <button className="underline" onClick={load}>Try again</button></p>
  if (!data || !s) return <p className="muted">Loading…</p>
  const { charges, checkedAt } = data
  const stale = !!checkedAt && now.getTime() - new Date(checkedAt).getTime() > 24 * 3_600_000
  const note = !checkedAt ? 'The first copy of your ad costs isn’t finished, so amounts may be missing.' : stale ? 'Ad costs haven’t synced for over 24 hours. Etsy doesn’t allow showing older data, so some or all of them are hidden until the next sync.' : ''
  const currency = charges[0]?.currency || orders[0]?.currency || 'USD'
  const tiles: [string, string, string][] = [
    ['Spent on ads', money(s.total, currency), s.change === null ? 'No earlier period to compare' : `${s.change > 0 ? 'Up ' : s.change < 0 ? 'Down ' : ''}${Math.abs(s.change)}%${s.change === 0 ? ' change' : ''} vs previous ${PERIOD[period]}`],
    ['Etsy Ads', money(s.etsy, currency), 'Your ads inside Etsy'],
    ['Offsite Ads', money(s.offsite, currency), 'Fees on sales from ads elsewhere'],
    ['Share of revenue', ordersKnown && s.share !== null ? `${s.share}%` : '–', 'All ad costs, out of all revenue'],
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {(note || err) && <p role="status" className={NOTICE}>{err ? 'Couldn’t refresh your ad costs, so this may be out of date.' : note}</p>}
      {(charges.length > 0 || (checkedAt && !stale)) && <>
        <div className="w-full sm:w-[20rem] [&_button]:whitespace-nowrap"><Seg label="Period" value={period} onChange={setPeriod} options={Object.entries(PERIOD) as [Period, string][]} /></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([l, n, about]) => <div key={l} className="tile rounded-2xl p-4"><div className="text-sm muted">{l}</div><div className="mt-1 text-2xl font-[650] tracking-[-0.03em] sm:text-3xl">{n}</div><div className="mt-1 text-xs muted">{about}</div></div>)}
        </div>
        {charges.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">Etsy lists no ad charges in the last 180 days.</p> : <CostChart key={period} buckets={s.buckets} currency={currency} />}
        {s.offsiteOrders.length > 0 && (
          <Card title={`Orders from Offsite Ads · ${s.offsiteOrders.length}`}>
            <p className="mb-2 text-sm muted">{money(s.offsiteSales, currency)} in sales, without canceled or refunded orders.</p>
            <ul className="grid max-h-96 overflow-y-auto text-sm" data-lenis-prevent>{s.offsiteOrders.map(({ order: o, fee }) => (
              <li key={o.receipt_id} className="flex justify-between gap-3 border-t py-2 hairline first:border-0">
                <span className="min-w-0"><span className="block truncate">{o.items.map((i) => i.title).join(', ')}</span><span className="muted">#{o.receipt_id} · {day(o.ordered_at)}</span></span>
                <span className="shrink-0 text-right tabular-nums">{money(orderAmount(o), o.currency)}<span className="block muted">{money(fee, currency)} fee</span></span>
              </li>
            ))}</ul>
          </Card>
        )}
      </>}
      <Card title="Views, clicks and sales from Etsy Ads">
        <p className="text-sm muted">Etsy doesn’t give these numbers to other apps, so they can’t be shown here. You can see them on Etsy, for the whole shop and for each listing.</p>
        <a href="https://www.etsy.com/your/shops/me/advertising" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm mt-3">Open Etsy Ads</a>
      </Card>
      <p className="text-sm muted">{checkedAt && `Ad costs synced ${ago(checkedAt)}. `}These are the ad charges in your Etsy payment account, minus what Etsy gave back. Any VAT Etsy adds to its fees isn’t included.</p>
    </div>
  )
}
