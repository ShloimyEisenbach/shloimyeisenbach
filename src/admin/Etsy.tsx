import { useMemo, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Seg } from '@/tools/kit'
import { cn } from '@/lib/utils'
import { Bars, Card, countryName, flag } from './Visitors'
import { Field, Modal, useToast } from './ui'
import { LOW_STOCK, MAX_TITLE, canEdit, checkDraft, isLate, isLow, money, niceMax, orderAmount, orderState, sampleShop, summarize, toDraft, units, type Bucket, type EtsyListing, type EtsyOrder, type ListingChanges, type ListingDraft, type OrderState, type Period } from './etsy/data'

type View = 'overview' | 'orders' | 'listings'
const VIEWS: [View, string][] = [['overview', 'Overview'], ['orders', 'Orders'], ['listings', 'Listings']]
const PERIOD: Record<Period, string> = { '7': '7 days', '30': '30 days', '84': '12 weeks' }
const day = (d: string | Date) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

function Badge({ tone, children }: { tone?: 'warn' | 'bad'; children: ReactNode }) {
  return <span className={cn('inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium', tone === 'bad' ? 'bg-red-500/15' : tone === 'warn' ? 'bg-amber-500/20' : 'bg-[var(--surface-2)]')}>{children}</span>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="tile rounded-2xl p-8 text-center muted">{children}</p>
}

function RevenueChart({ buckets, currency }: { buckets: Bucket[]; currency: string }) {
  const [picked, setPicked] = useState<number | null>(null)
  const max = niceMax(Math.max(...buckets.map((b) => b.revenue)))
  const weekly = buckets.length > 1 && buckets[0].to.getTime() - buckets[0].from.getTime() > 2 * 86_400_000
  const name = (b: Bucket) => (weekly ? `${day(b.from)} – ${day(new Date(b.to.getTime() - 1))}` : day(b.from))
  const at = picked !== null ? buckets[picked] : undefined
  const keys = (e: KeyboardEvent) => {
    const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!move) return
    e.preventDefault()
    setPicked((p) => (p === null ? buckets.length - 1 : Math.min(buckets.length - 1, Math.max(0, p + move))))
  }
  return (
    <Card title={weekly ? 'Revenue per week' : 'Revenue per day'}>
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
        <div aria-hidden className="col-start-2 mt-2 flex justify-between text-xs muted"><span>{day(buckets[0].from)}</span><span>{weekly ? 'This week' : 'Today'}</span></div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-1 muted">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto" data-lenis-prevent>
          <table className="w-full text-left tabular-nums">
            <thead><tr className="muted"><th className="py-1 font-medium">{weekly ? 'Week' : 'Day'}</th><th className="py-1 text-right font-medium">Orders</th><th className="py-1 text-right font-medium">Revenue</th></tr></thead>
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
      </div>
      <div className="grid shrink-0 justify-items-end gap-1">
        <span className="font-medium tabular-nums">{money(orderAmount(o), o.currency)}</span>
        {state === 'open' ? <Badge tone={late ? 'bad' : 'warn'}>{late ? 'Late, was due' : 'Ship by'} {o.ship_by ? day(o.ship_by) : 'soon'}</Badge> : <Badge>{{ shipped: 'Shipped', canceled: 'Canceled', unpaid: 'Awaiting payment' }[state]}</Badge>}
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
function EditListing({ l, onSave, onCancel }: { l: EtsyListing; onSave: (c: ListingChanges) => void; onCancel: () => void }) {
  const [d, setD] = useState<ListingDraft>(() => toDraft(l))
  const [review, setReview] = useState(false)
  const [returned, setReturned] = useState(false)
  const [sure, setSure] = useState(false)
  const { errors, changes, changed, bigPrice } = checkDraft(l, d)
  const bad = Object.keys(errors).length > 0
  const set = (k: keyof ListingDraft, v: string) => { setD({ ...d, [k]: v }); setSure(false) }
  const field = (k: keyof ListingDraft) => ({ className: 'input', value: d[k], 'aria-invalid': !!errors[k], onChange: (e: { target: { value: string } }) => set(k, e.target.value) })
  const err = (k: keyof ListingDraft) => errors[k] && <span role="alert" className="text-red-500">{errors[k]}</span>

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
        <p className="text-sm muted">This changes the sample data on this page only. Nothing is sent to Etsy.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className="btn btn-ghost" onClick={() => { setReview(false); setReturned(true) }}>Back</button>
          <button type="button" className="btn btn-primary" disabled={bigPrice && !sure} onClick={() => onSave(changes)}>Save to sample data</button>
        </div>
      </div>
    )
  }
  return (
    <form className="grid gap-4" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (changed && !bad) setReview(true) }}>
      <Field label="Title" hint={err('title') || `${d.title.trim().length} of ${MAX_TITLE} characters`}><textarea rows={3} autoFocus={returned} {...field('title')} /></Field>
      <div className="grid grid-cols-2 gap-4">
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
      <div className="min-w-0 flex-1">
        <div className="font-medium">{l.url ? <a href={l.url} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">{l.title}</a> : l.title}</div>
        <div className="mt-0.5 text-sm muted">{sold} sold in 30 days · {plural(l.views, 'view')} · {plural(l.favorites, 'favorite')}</div>
        {onEdit && canEdit(l) && <button className="btn btn-ghost btn-sm mt-2" onClick={onEdit} aria-label={`Edit ${l.title}`}>Edit</button>}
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
function Listings({ listings, sold, onSave }: { listings: EtsyListing[]; sold: Map<number, number>; onSave?: (id: number, c: ListingChanges) => void }) {
  const toast = useToast()
  const [edit, setEdit] = useState<EtsyListing | null>(null)
  const [f, setF] = useState<ListingFilter>('all')
  const pick: Record<ListingFilter, EtsyListing[]> = { all: listings, low: listings.filter(isLow), sold_out: listings.filter((l) => l.state === 'sold_out'), draft: listings.filter((l) => l.state === 'draft') }
  const list = [...pick[f]].sort((a, b) => (sold.get(b.listing_id) ?? 0) - (sold.get(a.listing_id) ?? 0))
  return (
    <div className="grid gap-4">
      <Filter label="Filter listings" value={f} onChange={setF} options={[['all', 'All', pick.all.length], ['low', 'Low stock', pick.low.length], ['sold_out', 'Sold out', pick.sold_out.length], ['draft', 'Drafts', pick.draft.length]]} />
      {list.length === 0 ? <Empty>No listings here.</Empty> : <ul className="grid gap-2">{list.map((l) => <ListingRow key={l.listing_id} l={l} sold={sold.get(l.listing_id) ?? 0} onEdit={onSave && (() => setEdit(l))} />)}</ul>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit listing">{edit && onSave && <EditListing key={edit.listing_id} l={edit} onCancel={() => setEdit(null)} onSave={(c) => { onSave(edit.listing_id, c); setEdit(null); toast('Sample listing changed') }} />}</Modal>
    </div>
  )
}

function Overview({ orders, listings, now, go }: { orders: EtsyOrder[]; listings: EtsyListing[]; now: Date; go: (v: View) => void }) {
  const [period, setPeriod] = useState<Period>('30')
  const s = useMemo(() => summarize(orders, Number(period), now), [orders, period, now])
  const currency = orders[0]?.currency ?? 'USD'
  const open = orders.filter((o) => orderState(o) === 'open').sort((a, b) => (a.ship_by ?? '').localeCompare(b.ship_by ?? ''))
  const late = open.filter((o) => isLate(o, now)).length
  const low = listings.filter((l) => isLow(l) || l.state === 'sold_out').sort((a, b) => a.quantity - b.quantity)
  const tiles: [string, string, string][] = [
    ['Revenue', money(s.revenue, currency), s.change === null ? 'No earlier period to compare' : `${s.change > 0 ? 'Up ' : s.change < 0 ? 'Down ' : ''}${Math.abs(s.change)}%${s.change === 0 ? ' change' : ''} vs previous ${PERIOD[period]}`],
    ['Orders', String(s.orders), 'Without canceled orders'],
    ['Average order', money(s.average, currency), 'Including shipping'],
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title={`To ship · ${open.length}`}>
          {late > 0 && <p className="mb-2 text-sm"><Badge tone="bad">{late} late</Badge></p>}
          {open.length === 0 ? <p className="text-sm muted">Nothing to ship right now.</p> : <ul className="grid text-sm">{open.slice(0, 4).map((o) => <li key={o.receipt_id} className="flex justify-between gap-3 border-t py-2 hairline first:border-0"><span className="min-w-0 truncate">{o.items.map((i) => i.title).join(', ')}</span><span className="shrink-0 muted">{o.ship_by ? `by ${day(o.ship_by)}` : ''}</span></li>)}</ul>}
          <button className="btn btn-ghost btn-sm mt-3" onClick={() => go('orders')}>See orders</button>
        </Card>
        <Card title={`Low or sold out · ${low.length}`}>
          {low.length === 0 ? <p className="text-sm muted">Every listing has more than {LOW_STOCK} left.</p> : <ul className="grid text-sm">{low.slice(0, 4).map((l) => <li key={l.listing_id} className="flex items-center justify-between gap-3 border-t py-1.5 hairline first:border-0"><span className="min-w-0 truncate">{l.title}</span><StockBadge l={l} /></li>)}</ul>}
          <button className="btn btn-ghost btn-sm mt-3" onClick={() => go('listings')}>See listings</button>
        </Card>
      </div>
      <div className="w-full sm:w-[20rem] [&_button]:whitespace-nowrap"><Seg label="Period" value={period} onChange={setPeriod} options={Object.entries(PERIOD) as [Period, string][]} /></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map(([l, n, note], i) => <div key={l} className={cn('tile rounded-2xl p-4', i === 0 && 'col-span-2 lg:col-span-1')}><div className="text-sm muted">{l}</div><div className="mt-1 text-3xl font-[650] tracking-[-0.03em]">{n}</div><div className="mt-1 text-xs muted">{note}</div></div>)}
      </div>
      <RevenueChart key={period} buckets={s.buckets} currency={currency} />
      <Card title="Best sellers, by items sold"><Bars rows={s.sold.slice(0, 5)} label={(r: (typeof s.sold)[number]) => r.title} value={(r: (typeof s.sold)[number]) => r.n} /></Card>
      <p className="text-sm muted">Revenue is items plus shipping, without sales tax and canceled orders. Etsy’s fees and refunds are not taken off. “Low” means {LOW_STOCK} or fewer left.</p>
    </div>
  )
}

/** `editable` is false for managers who may only look. The server refuses their edits too. */
export function EtsyAdmin({ editable = true }: { editable?: boolean }) {
  const [params, setParams] = useSearchParams()
  const view = VIEWS.find(([v]) => v === params.get('view'))?.[0] ?? 'overview'
  const go = (v: View) => { setParams(v === 'overview' ? {} : { view: v }); window.scrollTo(0, 0) }
  const [now] = useState(() => new Date())
  const [{ orders, listings }, setShop] = useState(() => sampleShop(now))
  const save = (id: number, c: ListingChanges) => setShop((s) => ({ ...s, listings: s.listings.map((l) => (l.listing_id === id ? { ...l, ...c } : l)) }))
  const sold = useMemo(() => new Map(summarize(orders, 30, now).sold.map((s) => [s.listing_id, s.n])), [orders, now])
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="hidden text-3xl font-[640] tracking-[-0.04em] md:block">Etsy</h1><p className="text-sm muted">Orders, stock and revenue in one place.</p></div>
        <div className="w-full sm:w-[22rem]"><Seg label="View" value={view} onChange={go} options={VIEWS} /></div>
      </div>
      <p role="note" className="rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]"><b className="font-[620]">Sample data.</b> Every order, listing and amount here is invented. Your Etsy shop isn’t connected yet, so edits stay on this page and disappear when you leave it.</p>
      {view === 'overview' && <Overview orders={orders} listings={listings} now={now} go={go} />}
      {view === 'orders' && <Orders orders={orders} now={now} />}
      {view === 'listings' && <Listings listings={listings} sold={sold} onSave={editable ? save : undefined} />}
    </div>
  )
}
