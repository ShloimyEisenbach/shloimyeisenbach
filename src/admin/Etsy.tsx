import { useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Seg } from '@/tools/kit'
import { cn } from '@/lib/utils'
import { isEtsyHost } from '@/lib/etsyHost'
import { Bars, Card, ago, countryName, flag } from './Visitors'
import { Field, Modal, useToast } from './ui'
import { LOW_STOCK, MAX_TITLE, canEdit, checkDraft, isLate, isLow, listingsKnown, money, niceMax, ordersKnown, orderAmount, orderState, plural, rebaseDraft, summarize, syncNotes, toDraft, units, type Bucket, type EtsyListing, type EtsyOrder, type EtsySync, type ListingChanges, type ListingDraft, type OrderState, type Period } from './etsy/data'
import { Ads } from './etsy/Ads'
import { Printer } from './etsy/Printer'
import { Calendar } from './etsy/Calendar'
import { SyncNow } from './etsy/SyncNow'
import { AddTodo, TodoCard, Todos } from './etsy/Todos'
import { NotSetUp, loadOlderOrders, loadShop, saveListing, type SaveResult, type Saved, type Shop } from './etsy/load'

type SaveEdit = (l: EtsyListing, c: ListingChanges, confirmBigPrice: boolean) => Promise<SaveResult>
type View = 'overview' | 'orders' | 'listings' | 'ads' | 'todos' | 'printer'
const VIEWS: [View, string][] = [['overview', 'Overview'], ['orders', 'Orders'], ['listings', 'Listings'], ['ads', 'Ads'], ['todos', 'To-dos'], ['printer', 'Printer']]
const PERIOD: Record<Period, string> = { '7': '7 days', '30': '30 days', '84': '12 weeks', '365': '1 year' }
const day = (d: string | Date) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const LATER = 'Not available until the next sync.'

function Badge({ tone, children }: { tone?: 'warn' | 'bad'; children: ReactNode }) {
  return <span className={cn('inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium', tone === 'bad' ? 'bg-red-500/15' : tone === 'warn' ? 'bg-amber-500/20' : 'bg-[var(--surface-2)]')}>{children}</span>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="tile rounded-2xl p-8 text-center muted">{children}</p>
}

type Unit = ReturnType<typeof summarize>['unit']
const monthOf = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
function RevenueChart({ buckets, unit, currency }: { buckets: Bucket[]; unit: Unit; currency: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const max = niceMax(Math.max(...buckets.map((b) => b.revenue)))
  const name = (b: Bucket) => {
    if (unit === 'day') return day(b.from)
    if (unit === 'month' && b.from.getDate() === 1 && b.to.getDate() === 1) return monthOf(b.from)
    const last = new Date(b.to.getTime() - 1)
    return `${day(b.from)} – ${day(last)}${unit === 'month' ? `, ${last.getFullYear()}` : ''}`
  }
  const at = picked !== null ? buckets[picked] : undefined
  const keys = (e: KeyboardEvent) => {
    const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!move) return
    e.preventDefault()
    setPicked((p) => (p === null ? buckets.length - 1 : Math.min(buckets.length - 1, Math.max(0, p + move))))
  }
  return (
    <Card title={`Revenue per ${unit}`}>
      <p className="mb-3 text-sm muted" aria-live="polite">{at ? <><b className="font-[620] text-[var(--fg)]">{money(at.revenue, currency)}</b> · {name(at)} · {plural(at.orders, 'order')}</> : 'Point at or tap a bar to see its amount.'}</p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div aria-hidden className="flex h-36 flex-col justify-between text-right text-xs tabular-nums muted"><span className="-mt-2">{money(max, currency, true)}</span><span>{money(max / 2, currency, true)}</span><span className="-mb-2">{money(0, currency, true)}</span></div>
        <div role="group" tabIndex={0} aria-label="Revenue bars. Use the left and right arrow keys to read each one." onKeyDown={keys} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }} className="relative h-36 rounded">
          {[0, 50, 100].map((y) => <span key={y} aria-hidden className="absolute inset-x-0 border-t hairline" style={{ top: `${y}%` }} />)}
          <div className="absolute inset-0 flex">
            {buckets.map((b, i) => (
              <div key={b.from.getTime()} className="flex h-full min-w-0 flex-1 items-end justify-center px-px" onPointerEnter={() => setPicked(i)} onPointerDown={() => setPicked(i)}>
                <div className={cn('w-full max-w-6 rounded-t bg-[var(--fg)] transition-opacity', picked === null || picked === i ? 'opacity-85' : 'opacity-40')} style={{ height: `${(b.revenue / max) * 100}%` }} />
              </div>
            ))}
          </div>
        </div>
        <div aria-hidden className="col-start-2 mt-2 flex justify-between text-xs muted"><span>{unit === 'month' ? monthOf(buckets[0].from) : day(buckets[0].from)}</span><span>{{ day: 'Today', week: 'This week', month: 'This month' }[unit]}</span></div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-1 muted">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto" data-lenis-prevent>
          <table className="w-full text-left tabular-nums">
            <thead><tr className="muted"><th className="py-1 font-medium">{{ day: 'Day', week: 'Week', month: 'Month' }[unit]}</th><th className="py-1 text-right font-medium">Orders</th><th className="py-1 text-right font-medium">Revenue</th></tr></thead>
            <tbody>{[...buckets].reverse().map((b) => <tr key={b.from.getTime()} className="border-t hairline"><td className="py-1.5">{name(b)}</td><td className="py-1.5 text-right">{b.orders}</td><td className="py-1.5 text-right">{money(b.revenue, currency)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </Card>
  )
}

function OrderRow({ o, now }: { o: EtsyOrder; now: Date }) {
  const late = isLate(o, now), state = orderState(o)
  return (
    <li className="tile flex items-start gap-3 rounded-2xl px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{o.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.title}` : i.title)).join(', ')}</div>
        <div className="mt-0.5 text-sm muted">#{o.receipt_id} · {day(o.ordered_at)}{o.ship_country && <> · {flag(o.ship_country)} {countryName(o.ship_country)}</>}{units(o) > 1 && ` · ${units(o)} items`}</div>
        {state === 'open' && <AddTodo order={o.receipt_id} name={`order ${o.receipt_id}`} />}
      </div>
      <div className="grid shrink-0 justify-items-end gap-1">
        <span className="font-medium tabular-nums">{money(orderAmount(o), o.currency)}</span>
        {state === 'open' ? <Badge tone={late ? 'bad' : 'warn'}>{late ? 'Late, was due' : 'Ship by'} {o.ship_by ? day(o.ship_by) : 'soon'}</Badge> : <Badge>{{ shipped: 'Shipped', canceled: o.status === 'canceled' ? 'Canceled' : 'Refunded', unpaid: 'Awaiting payment' }[state]}</Badge>}
      </div>
    </li>
  )
}

function StockBadge({ l }: { l: EtsyListing }) {
  if (l.state === 'draft' || l.state === 'inactive' || l.state === 'expired') return <Badge>{{ draft: 'Draft', inactive: 'Inactive', expired: 'Expired' }[l.state]}</Badge>
  if (l.state === 'sold_out') return <Badge tone="bad">Sold out</Badge>
  return <Badge tone={isLow(l) ? 'warn' : undefined}>{isLow(l) ? `Low: ${l.quantity} left` : `${l.quantity} in stock`}</Badge>
}

/** Two steps on purpose: fill in, then read the old and new values side by side before anything is saved. */
function EditListing({ listing, owner, onSave, onCancel }: { listing: EtsyListing; owner: boolean; onSave: SaveEdit; onCancel: () => void }) {
  // Stays as it was when the form opened, even if the page refreshes behind it: the server compares with it
  const [l, setL] = useState(listing)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState('')
  const [d, setD] = useState<ListingDraft>(() => toDraft(l))
  const [review, setReview] = useState(false)
  const [returned, setReturned] = useState(false)
  const [sure, setSure] = useState(false)
  const { errors, changes, changed, bigPrice } = checkDraft(l, d)
  if (bigPrice && !owner) errors.price = 'Managers can’t change a price by 30% or more within a day. Ask the owner.'
  const bad = Object.keys(errors).length > 0
  const set = (k: keyof ListingDraft, v: string) => { setD({ ...d, [k]: v }); setSure(false); setFailed('') }
  const field = (k: keyof ListingDraft) => ({ className: 'input', value: d[k], 'aria-invalid': !!errors[k], onChange: (e: { target: { value: string } }) => set(k, e.target.value) })
  const err = (k: keyof ListingDraft) => errors[k] && <span role="alert" className="text-red-500">{errors[k]}</span>

  const problem = failed && <p role="alert" className="rounded-xl bg-red-500/15 px-4 py-3 text-sm">{failed}</p>
  const save = async () => {
    setBusy(true)
    const r = await onSave(l, changes, sure)
    if (!r.error) return // saved, and the window has closed
    setBusy(false); setFailed(r.error); setSure(false)
    if (r.listing) { const fresh = { ...l, ...r.listing }; setD(rebaseDraft(l, d, fresh)); setL(fresh) }
    setReview(false); setReturned(true)
  }

  if (review) {
    const rows: [string, string, string][] = []
    if (changes.title !== undefined) rows.push(['Title', l.title, changes.title])
    if (changes.price !== undefined) rows.push(['Price', money(l.price, l.currency), money(changes.price, l.currency)])
    if (changes.quantity !== undefined) rows.push(['Stock', String(l.quantity), String(changes.quantity)])
    return (
      <div className="grid gap-4">
        <p className="text-sm muted">Check the changes to <b className="font-medium text-[var(--fg)]">{l.title}</b>.</p>
        <dl className="grid gap-2">{rows.map(([name, from, to]) => (
          <div key={name} className="rounded-xl bg-[var(--surface-2)] px-4 py-3">
            <dt className="text-sm muted">{name}</dt>
            <dd className="mt-1 break-words"><span className="muted">Now: </span>{from}</dd>
            <dd className="break-words font-[620]"><span className="font-normal muted">New: </span>{to}</dd>
          </div>
        ))}</dl>
        {bigPrice && <label className="flex items-start gap-3 rounded-xl bg-amber-500/15 px-4 py-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>This is a big price change. Yes, {money(changes.price!, l.currency)} is right.</span></label>}
        <p className="text-sm muted">Saving changes the listing in your live Etsy shop right away.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className="btn btn-ghost" disabled={busy} onClick={() => { setReview(false); setReturned(true) }}>Back</button>
          <button type="button" className="btn btn-primary" disabled={busy || (bigPrice && !sure)} onClick={save}>{busy ? 'Saving…' : 'Save to Etsy'}</button>
        </div>
      </div>
    )
  }
  return (
    <form className="grid gap-4" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (changed && !bad) setReview(true) }}>
      {problem}
      <Field label="Title" hint={err('title') || `${d.title.trim().length} of ${MAX_TITLE} characters`}><textarea rows={3} autoFocus={returned} {...field('title')} /></Field>
      <div className="grid grid-cols-2 items-start gap-4">
        <Field label={`Price (${l.currency})`} hint={err('price')}><input inputMode="decimal" autoComplete="off" {...field('price')} /></Field>
        <Field label="Stock" hint={err('quantity')}><input inputMode="numeric" autoComplete="off" {...field('quantity')} /></Field>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={!changed || bad}>Review changes</button>
      </div>
    </form>
  )
}

function ListingRow({ l, sold, onEdit }: { l: EtsyListing; sold: number; onEdit?: () => void }) {
  return (
    <li className="tile flex items-start gap-3 rounded-2xl px-4 py-3">
      {l.image_url && <img src={l.image_url} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
      <div className="min-w-0 flex-1">
        <div className="font-medium">{l.url ? <a href={l.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">{l.title}</a> : l.title}</div>
        <div className="mt-0.5 text-sm muted">{sold} sold in 30 days · {plural(l.views, 'view')} · {plural(l.favorites, 'favorite')}</div>
        <div className="flex flex-wrap gap-2">
          {onEdit && canEdit(l) && <button className="btn btn-ghost btn-sm mt-2" onClick={onEdit} aria-label={`Edit ${l.title}`}>Edit</button>}
          <AddTodo listing={l.listing_id} name={l.title} />
        </div>
      </div>
      <div className="grid shrink-0 justify-items-end gap-1"><span className="font-medium tabular-nums">{money(l.price, l.currency)}</span><StockBadge l={l} /></div>
    </li>
  )
}

function Filter<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, string, number][]; label: string }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map(([v, l, n]) => <button key={v} type="button" className="chip" aria-pressed={value === v} onClick={() => onChange(v)}>{l} · {n}</button>)}</div>
}

type OrderFilter = 'all' | OrderState
function Orders({ orders, now }: { orders: EtsyOrder[]; now: Date }) {
  const [f, setF] = useState<OrderFilter>('open')
  const [shown, setShown] = useState(25)
  const count = (s: OrderState) => orders.filter((o) => orderState(o) === s).length
  const list = f === 'all' ? orders : orders.filter((o) => orderState(o) === f)
  if (f === 'open') list.sort((a, b) => (a.ship_by ?? '').localeCompare(b.ship_by ?? ''))
  return (
    <div className="grid gap-4">
      <Filter label="Filter orders" value={f} onChange={(v) => { setF(v); setShown(25) }} options={[['open', 'To ship', count('open')], ['shipped', 'Shipped', count('shipped')], ['canceled', 'Canceled', count('canceled')], ['all', 'All', orders.length]]} />
      {list.length === 0 ? <Empty>{f === 'open' ? 'Nothing to ship right now.' : 'No orders here.'}</Empty> : <ul className="grid gap-2">{list.slice(0, shown).map((o) => <OrderRow key={o.receipt_id} o={o} now={now} />)}</ul>}
      {list.length > shown && <button className="btn btn-ghost justify-self-center" onClick={() => setShown(shown + 25)}>Show more</button>}
    </div>
  )
}

type ListingFilter = 'all' | 'low' | 'sold_out' | 'draft'
function Listings({ listings, sold, owner, onSave }: { listings: EtsyListing[]; owner: boolean; sold: Map<number | null, number>; onSave?: SaveEdit }) {
  const toast = useToast()
  const [edit, setEdit] = useState<EtsyListing | null>(null)
  const [f, setF] = useState<ListingFilter>('all')
  const pick: Record<ListingFilter, EtsyListing[]> = { all: listings, low: listings.filter(isLow), sold_out: listings.filter((l) => l.state === 'sold_out'), draft: listings.filter((l) => l.state === 'draft') }
  const list = [...pick[f]].sort((a, b) => (sold.get(b.listing_id) ?? 0) - (sold.get(a.listing_id) ?? 0))
  return (
    <div className="grid gap-4">
      <Filter label="Filter listings" value={f} onChange={setF} options={[['all', 'All', pick.all.length], ['low', 'Low stock', pick.low.length], ['sold_out', 'Sold out', pick.sold_out.length], ['draft', 'Drafts', pick.draft.length]]} />
      {list.length === 0 ? <Empty>No listings here.</Empty> : <ul className="grid gap-2">{list.map((l) => <ListingRow key={l.listing_id} l={l} sold={sold.get(l.listing_id) ?? 0} onEdit={onSave && (() => setEdit(l))} />)}</ul>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit listing">{edit && onSave && <EditListing key={edit.listing_id} listing={edit} owner={owner} onCancel={() => setEdit(null)} onSave={async (l, c, sure) => { const r = await onSave(l, c, sure); if (!r.error) { setEdit(null); toast('Saved to Etsy') } return r }} />}</Modal>
    </div>
  )
}

/** Orders from before the ones the page always loads. Read when `on`, and again after a sync or an hour, so old copies don't linger. */
function useOlderOrders(on: boolean, now: Date, sync: EtsySync) {
  const [got, setGot] = useState<{ rows: EtsyOrder[]; now: Date } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const key = `${now.toDateString()} ${now.getHours()} ${sync.history_until} ${sync.orders_checked_at}`
  useEffect(() => {
    if (!on) return
    let here = true
    setFailed(false)
    loadOlderOrders(now).then((rows) => here && setGot({ rows, now }), () => { if (here) { setGot(null); setFailed(true) } })
    return () => { here = false }
    // `now` changes with every refresh of the page; `key` says when that matters here
  }, [on, key, tries]) // eslint-disable-line react-hooks/exhaustive-deps
  return { older: got?.rows ?? null, failed, retry: () => setTries((t) => t + 1) }
}

function Overview({ orders, listings, known, now, go, sync }: { sync: EtsySync; known: { orders: boolean; listings: boolean }; orders: EtsyOrder[]; listings: EtsyListing[]; now: Date; go: (v: View) => void }) {
  const [period, setPeriod] = useState<Period>('30')
  const year = period === '365'
  const { older, failed, retry } = useOlderOrders(year, now, sync)
  const s = useMemo(() => {
    if (!year) return summarize(orders, Number(period), now)
    const seen = new Set(orders.map((o) => o.receipt_id)) // the two lists can overlap by a day around midnight
    return summarize([...orders, ...(older ?? []).filter((o) => !seen.has(o.receipt_id))], Number(period), now)
  }, [orders, older, year, period, now])
  const currency = (orders[0] ?? (year ? older?.[0] : undefined))?.currency ?? 'USD'
  const open = orders.filter((o) => orderState(o) === 'open').sort((a, b) => (a.ship_by ?? '').localeCompare(b.ship_by ?? ''))
  const late = open.filter((o) => isLate(o, now)).length
  const low = listings.filter((l) => isLow(l) || l.state === 'sold_out').sort((a, b) => a.quantity - b.quantity)
  const tiles: [string, string, string][] = [
    ['Revenue', money(s.revenue, currency), year ? 'In the last 12 months' : s.change === null ? 'No earlier period to compare' : `${s.change > 0 ? 'Up ' : s.change < 0 ? 'Down ' : ''}${Math.abs(s.change)}%${s.change === 0 ? ' change' : ''} vs previous ${PERIOD[period]}`],
    ['Orders', String(s.orders), 'Without canceled or refunded'],
    ['Average order', money(s.average, currency), 'Including shipping'],
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title={known.orders ? `To ship · ${open.length}` : 'To ship'}>
          {late > 0 && <p className="mb-2 text-sm"><Badge tone="bad">{late} late</Badge></p>}
          {open.length === 0 ? <p className="text-sm muted">{known.orders ? 'Nothing to ship right now.' : LATER}</p> : <ul className="grid text-sm">{open.slice(0, 4).map((o) => <li key={o.receipt_id} className="flex justify-between gap-3 border-t py-2 hairline first:border-0"><span className="min-w-0 truncate">{o.items.map((i) => i.title).join(', ')}</span><span className="shrink-0 muted">{o.ship_by ? `by ${day(o.ship_by)}` : ''}</span></li>)}</ul>}
          <button className="btn btn-ghost btn-sm mt-3" onClick={() => go('orders')}>See orders</button>
        </Card>
        <Card title={known.listings ? `Low or sold out · ${low.length}` : 'Low or sold out'}>
          {low.length === 0 ? <p className="text-sm muted">{known.listings ? `Every listing has more than ${LOW_STOCK} left.` : LATER}</p> : <ul className="grid text-sm">{low.slice(0, 4).map((l) => <li key={l.listing_id} className="flex items-center justify-between gap-3 border-t py-1.5 hairline first:border-0"><span className="min-w-0 truncate">{l.title}</span><StockBadge l={l} /></li>)}</ul>}
          <button className="btn btn-ghost btn-sm mt-3" onClick={() => go('listings')}>See listings</button>
        </Card>
      </div>
      {known.orders && <>
      <div className="w-full sm:w-[24rem] [&_button]:whitespace-nowrap"><Seg label="Period" value={period} onChange={setPeriod} options={Object.entries(PERIOD) as [Period, string][]} /></div>
      {year && !older ? <p role="status" className="text-sm muted">{failed ? <>Couldn’t load the older sales. <button className="underline" onClick={retry}>Try again</button></> : 'Loading the older sales…'}</p> : <>
      {year && sync.history_until !== null && <Notice>{sync.history_until === undefined
        ? <span>Older sales aren’t copied yet, so this isn’t a full year. Run <b className="font-[620]">supabase/migrations/0021_etsy_year.sql</b> in the Supabase SQL Editor.</span>
        : <span>Older sales are still being copied, so this isn’t a full year yet. So far it goes back to {new Date(sync.history_until * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.</span>}</Notice>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map(([l, n, note], i) => <div key={l} className={cn('tile rounded-2xl p-4', i === 0 && 'col-span-2 lg:col-span-1')}><div className="text-sm muted">{l}</div><div className="mt-1 text-3xl font-[650] tracking-[-0.03em]">{n}</div><div className="mt-1 text-xs muted">{note}</div></div>)}
      </div>
      <RevenueChart key={period} buckets={s.buckets} unit={s.unit} currency={currency} />
      <Card title="Best sellers, by items sold"><Bars rows={s.sold.slice(0, 5)} label={(r: (typeof s.sold)[number]) => r.title} value={(r: (typeof s.sold)[number]) => r.n} /></Card>
      <p className="text-sm muted">Revenue is items plus shipping, without sales tax. Canceled and fully refunded orders are left out. Etsy’s fees and partial refunds are not taken off. “Low” means {LOW_STOCK} or fewer left.</p>
      </>}
      </>}
    </div>
  )
}

const Notice = ({ children }: { children: ReactNode }) => <div role="status" className="grid gap-1 rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]">{children}</div>

/** `editable` is false for managers who may only look, and `owner` is false for all managers: only the owner can start a sync or confirm a big price change. The server checks all of this too. */
export function EtsyAdmin({ editable = true, owner = true }: { editable?: boolean; owner?: boolean }) {
  const [params, setParams] = useSearchParams()
  const views = owner ? VIEWS : VIEWS.filter(([v]) => v !== 'printer')
  const view = views.find(([v]) => v === params.get('view'))?.[0] ?? 'overview'
  const go = (v: View) => { setParams(v === 'overview' ? {} : { view: v }); window.scrollTo(0, 0) }
  const [shop, setShop] = useState<Shop | null>(null)
  const [err, setErr] = useState<'' | 'setup' | 'failed'>('')
  const [loading, setLoading] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    try { setShop(await loadShop()); setErr('') } catch (e) { setErr(e instanceof NotSetUp ? 'setup' : 'failed') } finally { setLoading(false) }
  }, [])
  // Also read again while the page stays open, so rows past Etsy's age limits don't linger on screen
  useEffect(() => { load(); const t = setInterval(load, 10 * 60_000); return () => clearInterval(t) }, [load])
  const put = (n: Saved) => setShop((s) => s && { ...s, listings: s.listings.map((l) => (l.listing_id === n.listing_id ? { ...l, ...n } : l)) })
  const save: SaveEdit = async (l, c, sure) => {
    const r = await saveListing(l, c, sure)
    if (r.listing) put(r.listing)
    return r
  }
  const sold = useMemo(() => new Map((shop ? summarize(shop.orders, 30, shop.now).sold : []).map((s) => [s.listing_id, s.n])), [shop])
  const haveOrders = !!shop?.sync && ordersKnown(shop.sync, shop.orders.length, shop.now), haveListings = !!shop?.sync && listingsKnown(shop.sync, shop.listings.length, shop.now)
  const notes = shop?.sync ? syncNotes(shop.sync, shop.now) : []
  // Site settings, where Etsy gets connected, only exist on the main address
  const settings = isEtsyHost(window.location.hostname) ? 'in Site settings on the main site' : <Link to="/admin/settings" className="underline">in Site settings</Link>
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Etsy</h1>
          <p className="text-sm muted">
            {shop?.sync ? <>Synced from Etsy: orders {shop.sync.orders_checked_at ? ago(shop.sync.orders_checked_at) : 'not yet'}, listings {shop.sync.listings_checked_at ? ago(shop.sync.listings_checked_at) : 'not yet'}. </> : 'Orders, stock and revenue in one place. '}
            {shop && !owner && <button className="underline" onClick={load} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button>}
          </p>
          {owner && shop && <SyncNow onSynced={load} />}
        </div>
        {shop?.sync && <div className="w-full sm:w-[32rem] [&_button]:whitespace-nowrap max-sm:[&_button]:basis-[30%]"><Seg label="View" value={view} onChange={go} options={views} /></div>}
      </div>
      {err === 'setup' ? <Notice>Run <b className="font-[620]">supabase/migrations/0018_etsy_sync.sql</b> in the Supabase SQL Editor, then refresh this page.</Notice>
        : err === 'failed' ? <Notice><span>Couldn’t load your shop{shop && ', so this may be out of date'}. <button className="underline" onClick={load}>Try again</button></span></Notice> : null}
      {!shop ? !err && <p className="muted">Loading…</p> : !shop.sync ? <Notice><span>Nothing has been copied from Etsy yet. Check that your shop is connected {settings}, then {owner ? 'press Sync now' : 'wait for the next sync'}.</span></Notice> : (
        <>
          {notes.length > 0 && <Notice>{notes.map((n) => <p key={n}>{n}</p>)}</Notice>}
          {view === 'overview' && <TodoCard now={shop.now} />}
          {view === 'overview' && <Overview known={{ orders: haveOrders, listings: haveListings }} orders={shop.orders} listings={shop.listings} now={shop.now} go={go} sync={shop.sync} />}
          {view === 'orders' && <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
            <div className="w-full sm:w-60"><Seg label="Show orders as" value={params.get('show') === 'calendar' ? 'calendar' : 'list'} onChange={(v: 'list' | 'calendar') => setParams({ view: 'orders', ...(v === 'calendar' ? { show: v } : {}) }, { replace: true })} options={[['list', 'List'], ['calendar', 'Calendar']]} /></div>
            {params.get('show') === 'calendar' ? <Calendar orders={shop.orders} now={shop.now} owner={owner} known={haveOrders} /> : haveOrders ? <Orders orders={shop.orders} now={shop.now} /> : <Empty>{LATER}</Empty>}
          </div>}
          {view === 'listings' && (haveListings ? <Listings listings={shop.listings} sold={sold} owner={owner} onSave={editable ? save : undefined} /> : <Empty>{LATER}</Empty>)}
          {view === 'ads' && <Ads orders={shop.orders} ordersKnown={haveOrders} now={shop.now} />}
          {view === 'todos' && <Todos shop={shop} owner={owner} />}
          {view === 'printer' && <Printer orders={shop.orders} />}
        </>
      )}
      <p className="text-xs muted">The term “Etsy” is a trademark of Etsy, Inc. This application uses the Etsy API but is not endorsed or certified by Etsy, Inc.</p>
    </div>
  )
}
