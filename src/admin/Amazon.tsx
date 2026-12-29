import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Seg } from '@/tools/kit'
import { confirmDialog } from '@/lib/confirm'
import { cn } from '@/lib/utils'
import { db } from './api'
import { adsOf, adsPeriod, afterCoupon, change, competitorName, dayName, daysOf, lastMove, link, newYorkDay, pct, plusDays, pricesOf, rangeName, RULES, salesOn, tasks, usd, type Book, type Competitor, type Price, type Source, type Sync, type Task } from './amazon/data'
import { loadBook, priceHistory } from './amazon/load'
import { AddCompetitor, Setup, TypePrice } from './amazon/Setup'
import { Upload } from './amazon/Upload'
import { NotSetUp } from './etsy/load'
import { Modal, useToast } from './ui'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const Notice = ({ children }: { children: ReactNode }) => <div role="status" className="rounded-2xl bg-amber-500/15 px-5 py-4 text-[15px]">{children}</div>
const None = ({ children = 'Unavailable' }: { children?: ReactNode }) => <span className="text-sm muted">{children}</span>
const Bad = ({ children }: { children: ReactNode }) => <span className="block text-sm font-medium text-red-600 dark:text-red-400">{children}</span>
const NAMES: Record<Source, string> = { sales: 'Sales', ads: 'Ads', prices: 'Competitor prices' }

function Section({ title, about, tools, children }: { title: string; about?: ReactNode; tools?: ReactNode; children: ReactNode }) {
  return (
    <section className="tile rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-[620]">{title}</h2>{about && <p className="text-sm muted">{about}</p>}</div>{tools}</div>
      {children}
    </section>
  )
}
/** A table on a computer, and a card per product on a phone. */
function Grid({ heads, rows }: { heads: string[]; rows: { key: string; name: string; asin: string; cells: ReactNode[] }[] }) {
  return (
    <table className="block w-full text-left tabular-nums sm:table">
      <thead className="sr-only sm:not-sr-only sm:table-header-group"><tr className="text-sm muted"><th className="pb-2 font-medium">Product</th>{heads.map((h) => <th key={h} className="pb-2 pl-3 text-right font-medium">{h}</th>)}</tr></thead>
      <tbody className="block sm:table-row-group">{rows.map((r) => (
        <tr key={r.key} className="grid grid-cols-2 gap-x-4 gap-y-3 border-t py-4 hairline sm:table-row">
          <th scope="row" className="col-span-2 font-normal sm:py-3 sm:align-top"><span className="block font-[620]">{r.name}</span><span className="block text-xs muted">{r.asin}</span></th>
          {r.cells.map((c, i) => <td key={heads[i]} className="sm:py-3 sm:pl-3 sm:text-right sm:align-top"><span aria-hidden className="block text-xs muted sm:hidden">{heads[i]}</span>{c}</td>)}
        </tr>
      ))}</tbody>
    </table>
  )
}

/** What a source last managed to do, in one line. Uploads count as updates too. */
function freshness(b: Book, source: Source) {
  const sync = b.sync.find((s) => s.source === source)
  const saved = source === 'prices' ? b.prices.filter((p) => p.source !== 'sync').map((p) => p.checked_at) : b.days.filter((d) => d.kind === source && d.source === 'upload').map((d) => d.saved_at)
  const upload = saved.sort((x, y) => Date.parse(x) - Date.parse(y)).at(-1)
  return [sync?.last_success_at && `Last sync ${when(sync.last_success_at)}`, upload && `${source === 'prices' ? 'Last entered by you' : 'Last upload'} ${when(upload)}`].filter(Boolean).join('. ') || 'Nothing saved yet'
}

function TaskList({ list, onDone }: { list: Task[]; onDone: (t: Task) => void }) {
  return (
    <ul className="grid">{list.map((t, i) => (
      <li key={t.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-t py-4 hairline first:border-0 first:pt-0">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--fg)]" checked={t.done} onChange={() => onDone(t)} aria-label={`Done: ${t.name}, ${t.text}`} />
        <div className={cn('min-w-0', t.done && 'opacity-60')}>
          <p className={cn('leading-snug', i === 0 && !t.done && 'text-lg')}><b className="font-[640]">{t.name}:</b> {t.text}</p>
          {t.facts && <p className="mt-1 text-[15px] muted">{t.facts}</p>}
          <p className="mt-1 text-[15px] font-medium">{t.action}</p>
          <p className="mt-1 text-xs muted">{t.asin} · {t.kind} · {t.when}</p>
        </div>
      </li>
    ))}</ul>
  )
}

function Today({ b, onDone }: { b: Book; onDone: (t: Task) => void }) {
  const list = useMemo(() => tasks(b), [b]), open = list.filter((t) => !t.done), done = list.filter((t) => t.done)
  const day = daysOf(b, 'sales')[0], compared = day && b.days.some((d) => d.kind === 'sales' && d.day === plusDays(day, -7))
  return (
    <Section title={open.length ? `Start with ${open[0].name}` : 'Today’s tasks'} about={open.length ? `${open.length} ${open.length === 1 ? 'task' : 'tasks'} today, the biggest dollar difference first` : undefined}>
      {open.length > 0 ? <TaskList list={open} onDone={onDone} /> : <p className="muted">{!day && !b.ads.length && !b.prices.length ? 'Tasks appear here once there are results to compare.' : done.length ? 'Everything is done.' : day && !compared ? `Nothing yet. To compare sales, ${dayName(plusDays(day, -7), true)} is needed too.` : 'Nothing needs attention.'}</p>}
      {done.length > 0 && <details className="mt-3"><summary className="cursor-pointer py-2 text-sm muted">Done ({done.length})</summary><div className="pt-3"><TaskList list={done} onDone={onDone} /></div></details>}
      <details className="mt-2 text-sm muted"><summary className="cursor-pointer py-2">How tasks are chosen</summary><p className="max-w-prose">Sales: unit session percentage, sessions or sales fell {RULES.drop}% or more against the same weekday last week, with at least {RULES.minSessions} sessions a day, or {RULES.minUnits} units for sales. Sessions within {RULES.flat}% count as flat. Ads: the last {RULES.adDays} days are above your target ACoS, or had spend with no attributed sales. Competitors: a price moved in the last {RULES.priceDays} days.</p></details>
    </Section>
  )
}

function Sales({ b }: { b: Book }) {
  const days = daysOf(b, 'sales'), [picked, setPicked] = useState(''), day = days.includes(picked) ? picked : days[0]
  if (!day) return <Section title="Sales" about={freshness(b, 'sales')}><None>Unavailable. No sales report has come in yet.</None></Section>
  const before = plusDays(day, -7), have = days.includes(before), newest = day === days[0] && stillSettling(day)
  const cell = (n: number | null | undefined, w: number | null | undefined, f: (x: number) => string, points = false) => {
    if (n == null) return <None />
    const c = points ? (w == null ? null : n - w) : change(n, w)
    return <><span className="font-[620]">{f(n)}</span>{have && <span className={cn('block text-xs', c !== null && c < -0.05 ? 'text-red-600 dark:text-red-400' : 'muted')}>{w == null ? 'Last week unavailable' : `${c === null ? '' : Math.abs(c) < 0.05 ? 'Same, ' : `${c > 0 ? 'Up' : 'Down'} ${points ? `${+Math.abs(c).toFixed(2)} points` : pct(Math.abs(c))}, `}was ${f(w)}`}</span>}</>
  }
  return (
    <Section title="Sales" about={freshness(b, 'sales')} tools={<label className="flex items-center gap-2 text-sm muted">Report date<select className="input !h-10 !w-auto !text-[var(--fg)]" value={day} onChange={(e) => setPicked(e.target.value)}>{days.map((d) => <option key={d} value={d}>{dayName(d, true)}</option>)}</select></label>}>
      <p className="mb-3 text-sm muted">{have ? `Compared with ${dayName(before, true)}.` : `${dayName(before, true)} isn’t in yet, so there is nothing to compare with.`}{newest && ' Amazon can still correct the last few days.'}</p>
      <Grid heads={['Sales', 'Units', 'Sessions', 'Unit session %']} rows={b.products.map((p) => {
        const n = salesOn(b, p.asin, day), w = salesOn(b, p.asin, before), whole = (x: number) => x.toLocaleString('en-US')
        return { key: p.asin, name: p.name, asin: p.asin, cells: [cell(n?.sales, w?.sales, usd), cell(n?.units, w?.units, whole), cell(n?.sessions, w?.sessions, whole), cell(n?.usp, w?.usp, (x) => `${+x.toFixed(2)}%`, true)] }
      })} />
    </Section>
  )
}
const stillSettling = (day: string) => day >= plusDays(newYorkDay(), -3)

function Target({ asin, value, onSave }: { asin: string; value: number | null; onSave: (asin: string, v: number | null) => Promise<boolean> }) {
  const [t, setT] = useState(value?.toString() ?? '')
  useEffect(() => { setT(value?.toString() ?? '') }, [value])
  const save = async () => {
    const v = t.trim() ? Number(t.replace('%', '')) : null
    if (v === value) return
    if (!(await onSave(asin, v))) setT(value?.toString() ?? '')
  }
  return <span className="inline-flex items-center gap-1"><input className="input !h-10 !w-20 text-right" inputMode="decimal" placeholder="Set" aria-label="Target ACoS, percent" value={t} onChange={(e) => setT(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />%</span>
}
function Ads({ b, onTarget }: { b: Book; onTarget: (asin: string, v: number | null) => Promise<boolean> }) {
  const [n, setN] = useState<'7' | '14' | '30'>('7'), p = adsPeriod(b, Number(n))
  if (!p) return <Section title="Ads" about={freshness(b, 'ads')}><None>Unavailable. No ads report has come in yet.</None></Section>
  return (
    <Section title="Ads" about={freshness(b, 'ads')} tools={<div className="w-full sm:w-64"><Seg label="Period" value={n} onChange={setN} options={[['7', '7 days'], ['14', '14 days'], ['30', '30 days']]} /></div>}>
      <p className="mb-3 text-sm muted">Sponsored Products, {rangeName(p.from, p.to)}. {p.window ? `Attribution window: sales within ${p.window} days of a click, so recent days can still rise.` : 'These days have different attribution windows.'}{p.have < p.days && ` ${p.days - p.have} of these ${p.days} days ${p.days - p.have === 1 ? 'is' : 'are'} unavailable, so totals are incomplete.`}</p>
      <Grid heads={['Spend', 'Attributed sales', 'ACoS', 'Target ACoS', 'ROAS']} rows={b.products.map((x) => {
        const a = adsOf(b, x, p), v = (y: number | null | undefined, f: (z: number) => string) => (y == null ? <None /> : <span className="font-[620]">{f(y)}</span>)
        return { key: x.asin, name: x.name, asin: x.asin, cells: !a ? [<None key="a">No ad activity reported</None>, <None key="b" />, <None key="c" />, <Target key="t" asin={x.asin} value={x.target_acos} onSave={onTarget} />, <None key="d" />] : [
          v(a.spend, usd), v(a.sales, usd), <>{a.noSales ? <Bad>Spend with no attributed sales</Bad> : v(a.acos, pct)}{a.over && <Bad>Above target</Bad>}</>, <Target asin={x.asin} value={x.target_acos} onSave={onTarget} />, v(a.roas, (r) => r.toFixed(2))] }
      })} />
    </Section>
  )
}

const shippingText = (p: Price) => (p.shipping === null ? 'shipping unavailable' : p.shipping === 0 ? 'free shipping' : `${usd(p.shipping)} shipping`)
const couponText = (p: Price) => (p.coupon === null ? '' : `, ${p.coupon_type === 'percent' ? `${p.coupon}%` : usd(p.coupon * 100)} coupon makes it ${usd(afterCoupon(p)!)}`)
const SOURCE: Record<Price['source'], string> = { sync: 'synced', upload: 'uploaded', typed: 'typed in' }
function History({ asin, onChange }: { asin: string; onChange: () => void }) {
  const [rows, setRows] = useState<Price[] | null>(null), toast = useToast()
  const load = useCallback(() => { priceHistory(asin).then(setRows, () => toast('Couldn’t load the history', 'error')) }, [asin, toast])
  useEffect(load, [load])
  const remove = async (p: Price) => {
    if (!(await confirmDialog({ title: `Delete the ${dayName(p.day)} price?`, body: 'It is removed from the history.', action: 'Delete' }))) return
    const { error } = await db().from('amazon_prices').delete().eq('day', p.day).eq('asin', asin)
    if (error) return toast('Couldn’t delete it', 'error')
    load(); onChange()
  }
  if (!rows) return <p className="muted">Loading…</p>
  return rows.length === 0 ? <p className="muted">No prices yet.</p> : <ul className="grid text-sm">{rows.map((p) => (
    <li key={p.day} className="flex items-center justify-between gap-3 border-t py-2.5 hairline first:border-0"><span className="w-24 shrink-0">{dayName(p.day)}</span><span className="min-w-0 flex-1">{p.price === null ? 'No Featured Offer' : <><b className="font-[620]">{usd(p.price)}</b>, {shippingText(p)}{couponText(p)}</>}<span className="block text-xs muted">{SOURCE[p.source]}</span></span>
      {p.source !== 'sync' && <button className="btn btn-ghost btn-sm" onClick={() => remove(p)}>Delete</button>}</li>
  ))}</ul>
}

function Competitors({ b, open }: { b: Book; open: (o: Open) => void }) {
  return (
    <Section title="Competitors" about={freshness(b, 'prices')}>
      <div className="grid gap-6">{b.products.map((p) => {
        const list = b.competitors.filter((c) => c.product === p.asin), own = pricesOf(b, p.asin).at(-1)
        return (
          <div key={p.asin} className="border-t pt-4 hairline">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-[620]">{p.name}{own?.price ? <span className="ml-2 text-sm font-normal muted">Featured Offer on your listing {usd(own.price)}, {dayName(own.day)}</span> : null}</h3>{list.length < 3 && <button className="btn btn-ghost btn-sm" onClick={() => open({ kind: 'competitor', product: p.asin })}>Add competitor</button>}</div>
            {list.length === 0 ? <p className="mt-2 text-sm muted">No competitors yet.</p> : <ul>{list.map((c) => {
              const prices = pricesOf(b, c.asin), last = prices.at(-1), move = lastMove(prices)
              return (
                <li key={c.id} className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[1.2fr_1.6fr_auto] sm:items-center">
                  <div className="min-w-0"><a className="font-medium underline underline-offset-4" href={link(c.asin)} target="_blank" rel="noopener noreferrer">{competitorName(c, p)}</a><span className="block text-xs muted">{c.asin}</span></div>
                  <div className="tabular-nums">{!last ? <None>Price unavailable</None> : <>{last.price === null ? <span className="font-[620]">No Featured Offer</span> : <><b className="font-[620]">{usd(last.price)}</b><span className="text-sm muted">, {shippingText(last)}{couponText(last)}</span></>}<span className="block text-xs muted">{dayName(last.day)}, {SOURCE[last.source]}</span>
                    {move && <span className="block text-sm">{move.to < move.from ? 'Dropped' : 'Went up'} from {usd(move.from)} to {usd(move.to)} on {dayName(move.day)}{move.extras && ` (${move.extras})`}</span>}</>}</div>
                  <div className="flex gap-2"><button className="btn btn-ghost btn-sm" onClick={() => open({ kind: 'price', competitor: c })}>Enter price</button><button className="btn btn-ghost btn-sm" onClick={() => open({ kind: 'history', competitor: c })}>History</button></div>
                </li>
              )
            })}</ul>}
          </div>
        )
      })}</div>
    </Section>
  )
}

function Problems({ sync, onSetup }: { sync: Sync[]; onSetup: () => void }) {
  const shown = sync.filter((s) => (s.last_error && s.last_success_at) || s.note)
  if (!shown.length) return null
  return <Notice>{shown.map((s) => <p key={s.source}><b className="font-[620]">{NAMES[s.source]}:</b> {s.last_error ? `${s.last_error} You’re seeing the results from ${when(s.last_success_at!)}.${s.next_try_at ? ` Next try around ${new Date(s.next_try_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}, or tomorrow at 7:00 a.m. New York time.` : ''}` : s.note}</p>)}<button className="mt-1 underline" onClick={onSetup}>Open Setup</button></Notice>
}

type Open = { kind: 'upload' } | { kind: 'competitor'; product: string } | { kind: 'price' | 'history'; competitor: Competitor }
/** The Nestl Amazon dashboard. The owner only: the database refuses everybody else (0028_amazon.sql). */
export function AmazonAdmin() {
  const toast = useToast()
  const [params, setParams] = useSearchParams(), setup = params.has('setup')
  const [b, setB] = useState<Book | null>(null)
  const [err, setErr] = useState<'' | 'setup' | 'failed'>('')
  const [open, setOpen] = useState<Open | null>(null)
  const load = useCallback(async () => { try { setB(await loadBook()); setErr('') } catch (e) { setErr(e instanceof NotSetUp ? 'setup' : 'failed') } }, [])
  useEffect(() => { load() }, [load])
  // The page may stay open overnight: look again when it comes back into view
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') load() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [load])
  const go = (v: 'dashboard' | 'setup') => { setParams(v === 'setup' ? { shop: 'amazon', setup: '' } : { shop: 'amazon' }, { replace: true }); window.scrollTo(0, 0) }
  const close = () => setOpen(null), saved = () => { close(); load() }

  const done = async (t: Task) => {
    const { error } = t.done ? await db().from('amazon_done').delete().eq('task', t.id) : await db().from('amazon_done').upsert({ task: t.id })
    if (error) return toast('Couldn’t save that. Try again.', 'error')
    setB((x) => x && { ...x, done: t.done ? x.done.filter((d) => d !== t.id) : [...x.done, t.id] })
  }
  const target = async (asin: string, v: number | null) => {
    if (v !== null && !(v > 0 && v <= 1000)) { toast('Enter the target as a percent, for example 25', 'error'); return false }
    const { error } = await db().from('amazon_products').update({ target_acos: v }).eq('asin', asin)
    if (error) { toast('Couldn’t save the target', 'error'); return false }
    setB((x) => x && { ...x, products: x.products.map((p) => (p.asin === asin ? { ...p, target_acos: v } : p)) }); return true
  }
  const owner = open && 'competitor' in open ? b?.products.find((p) => p.asin === open.competitor.product) : null
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-[640] tracking-[-0.03em] sm:text-3xl">Nestl on Amazon</h1>
        <div className="flex flex-wrap gap-2">
          {b && <button className="btn btn-ghost btn-sm" onClick={() => setOpen({ kind: 'upload' })}>Upload a report</button>}
          {b && <button className="btn btn-ghost btn-sm" onClick={() => go(setup ? 'dashboard' : 'setup')}>{setup ? 'Back to dashboard' : 'Setup'}</button>}
        </div>
      </div>
      {err === 'setup' ? <Notice>Run <b className="font-[620]">supabase/migrations/0028_amazon.sql</b> in the Supabase SQL Editor, then refresh this page.</Notice>
        : err === 'failed' ? <Notice>Couldn’t load your numbers{b && ', so this may be out of date'}. <button className="underline" onClick={load}>Try again</button></Notice> : null}
      {!b ? !err && <p className="muted">Loading…</p> : setup ? <Setup b={b} result={params.get('setup') || ''} reload={load} /> : b.products.length === 0 ? (
        <div className="tile grid justify-items-center gap-3 rounded-2xl p-8 text-center">
          <h2 className="text-lg font-[620]">Choose your five products</h2>
          <p className="max-w-md text-sm muted">Upload a sales report to pick them from your best sellers, or type their ASINs in Setup. That is also where you connect Amazon for the daily sync.</p>
          <div className="flex flex-wrap justify-center gap-2"><button className="btn btn-primary btn-sm" onClick={() => setOpen({ kind: 'upload' })}>Upload a report</button><button className="btn btn-ghost btn-sm" onClick={() => go('setup')}>Open Setup</button></div>
        </div>
      ) : <>
        <Problems sync={b.sync} onSetup={() => go('setup')} />
        <Today b={b} onDone={done} /><Sales b={b} /><Ads b={b} onTarget={target} /><Competitors b={b} open={setOpen} />
      </>}
      {b && <>
        <Modal open={open?.kind === 'upload'} onClose={close} title="Upload a report"><Upload b={b} onDone={(first) => { saved(); if (first) go('setup') }} /></Modal>
        <Modal open={open?.kind === 'competitor'} onClose={close} title="Add competitor">{open?.kind === 'competitor' && <AddCompetitor b={b} product={open.product} onDone={saved} />}</Modal>
        <Modal open={open?.kind === 'price'} onClose={close} title="Enter a price">{open?.kind === 'price' && owner && <TypePrice asin={open.competitor.asin} name={competitorName(open.competitor, owner)} onDone={saved} />}</Modal>
        <Modal open={open?.kind === 'history'} onClose={close} title={open?.kind === 'history' && owner ? competitorName(open.competitor, owner) : 'History'}>{open?.kind === 'history' && <History asin={open.competitor.asin} onChange={load} />}</Modal>
      </>}
    </div>
  )
}
