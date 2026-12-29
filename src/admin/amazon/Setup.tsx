import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { PasswordField } from '@/components/PasswordField'
import { confirmDialog } from '@/lib/confirm'
import { db } from '../api'
import { parseMoney } from '../target/data'
import { Field, useToast } from '../ui'
import { ASIN, competitorName, dayName, daysOf, linkAsin, MAX_COMPETITORS, MAX_PRODUCTS, newYorkDay, parseCoupon, usd, type Book, type SalesRow, type Source } from './data'
import { ask, bestSellers, type Account, type Status } from './load'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const RESULT: Record<string, string> = {
  choose: 'Amazon Ads approved access. Now choose your advertising account below.',
  declined: 'Amazon Ads wasn’t connected, because access was declined.',
  expired: 'That sign-in ran out or was already used. Press Authorize to try again.',
  keys: 'Amazon didn’t accept the app. Check the client ID and secret, and that Amazon approved the app for the Ads API.',
  none: 'That login has no advertising account in the United States. Authorize with the login you use for Amazon Ads.',
  unavailable: 'Couldn’t reach Amazon. Try again in a few minutes.',
}
const Box = ({ title, children }: { title: string; children: ReactNode }) => <section className="tile grid gap-4 rounded-2xl p-4 sm:p-5"><h2 className="text-lg font-[620]">{title}</h2>{children}</section>
const Err = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="text-sm text-red-500">{children}</p> : null)

export function Setup({ b, result, reload }: { b: Book; result: string; reload: () => Promise<void> }) {
  const [s, setS] = useState<Status | null>(null), [err, setErr] = useState('')
  const load = useCallback(() => ask<Status>({ action: 'status' }).then((x) => { setS(x); setErr('') }, (e: Error) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  const refresh = async () => { await Promise.all([load(), reload()]) }
  return (
    <>
      {result === 'connected' ? <p role="status" className="text-emerald-600 dark:text-emerald-400">Amazon Ads is connected.</p> : <Err>{RESULT[result]}</Err>}
      <Err>{err}</Err>
      <Products b={b} reload={reload} />
      <CompetitorList b={b} reload={reload} />
      {s && <>
        <Seller s={s.seller} refresh={refresh} />
        <AdsAccount s={s.ads} callback={s.callback_url} refresh={refresh} />
        <Sources b={b} s={s} refresh={refresh} />
      </>}
    </>
  )
}

function Products({ b, reload }: { b: Book; reload: () => Promise<void> }) {
  const toast = useToast()
  const blank = () => Array.from({ length: MAX_PRODUCTS }, (_, i) => ({ name: b.products[i]?.name ?? '', asin: b.products[i]?.asin ?? '' }))
  const [rows, setRows] = useState(blank), [err, setErr] = useState(''), [best, setBest] = useState<SalesRow[]>([])
  const day = daysOf(b, 'sales')[0]
  useEffect(() => { if (day) bestSellers(day).then(setBest) }, [day])
  const set = (i: number, k: 'name' | 'asin', v: string) => setRows((r) => r.map((x, n) => (n === i ? { ...x, [k]: v } : x)))
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr('')
    const list = rows.map((r) => ({ asin: linkAsin(r.asin) ?? r.asin.trim().toUpperCase(), name: r.name.trim() })).filter((r) => r.asin || r.name)
    const bad = list.find((r) => !ASIN.test(r.asin)); if (bad) return setErr(`“${bad.asin || bad.name}” needs an ASIN of 10 letters and numbers.`)
    if (new Set(list.map((r) => r.asin)).size < list.length) return setErr('The same ASIN is there twice.')
    const gone = b.products.filter((p) => !list.some((r) => r.asin === p.asin) && b.competitors.some((c) => c.product === p.asin))
    if (gone.length && !(await confirmDialog({ title: `Remove ${gone.map((p) => p.name).join(', ')}?`, body: 'Its competitor list goes too. Sales, ads and price history stay saved.', action: 'Remove' }))) return
    const { error } = await db().rpc('amazon_set_products', { p_rows: list.map((r) => ({ ...r, name: r.name || r.asin, target_acos: b.products.find((p) => p.asin === r.asin)?.target_acos ?? null })) })
    if (error) return setErr('Couldn’t save the products. Try again.')
    toast('Products saved'); await reload()
  }
  const left = best.filter((x) => !rows.some((r) => r.asin === x.asin)).slice(0, 8)
  return (
    <Box title="Your products">
      <p className="text-sm muted">Up to five child ASINs, each with a short name you’ll recognize, such as “Queen white sheets”.</p>
      <form className="grid gap-3" onSubmit={save}>
        {rows.map((r, i) => <div key={i} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2"><input className="input" aria-label={`Name of product ${i + 1}`} placeholder={`Product ${i + 1}`} maxLength={60} value={r.name} onChange={(e) => set(i, 'name', e.target.value)} /><input className="input" aria-label={`ASIN of product ${i + 1}`} placeholder="Child ASIN" autoCapitalize="characters" spellCheck={false} value={r.asin} onChange={(e) => set(i, 'asin', e.target.value)} /></div>)}
        {left.length > 0 && rows.some((r) => !r.asin) && <div className="grid gap-2 text-sm"><span className="muted">Best sellers on {dayName(day!)}:</span><div className="flex flex-wrap gap-2">{left.map((x) => <button key={x.asin} type="button" className="btn btn-ghost btn-sm" onClick={() => { const i = rows.findIndex((r) => !r.asin); if (i >= 0) set(i, 'asin', x.asin) }}>{x.asin}{x.sales !== null && `, ${usd(x.sales)}`}</button>)}</div></div>}
        <Err>{err}</Err>
        <div><button className="btn btn-primary btn-sm">Save products</button></div>
      </form>
    </Box>
  )
}

function CompetitorList({ b, reload }: { b: Book; reload: () => Promise<void> }) {
  const toast = useToast(), [adding, setAdding] = useState('')
  const remove = async (id: string, name: string) => {
    if (!(await confirmDialog({ title: `Remove ${name}?`, body: 'Its price history stays saved.', action: 'Remove' }))) return
    const { error } = await db().from('amazon_competitors').delete().eq('id', id)
    if (error) return toast('Couldn’t remove it', 'error')
    await reload()
  }
  return (
    <Box title="Competitors">
      {b.products.length === 0 ? <p className="text-sm muted">Save your products first.</p> : b.products.map((p) => {
        const list = b.competitors.filter((c) => c.product === p.asin)
        return (
          <div key={p.asin} className="grid gap-2 border-t pt-3 hairline">
            <h3 className="font-medium">{p.name}</h3>
            {list.map((c) => <div key={c.id} className="flex items-center justify-between gap-3 text-sm"><span className="min-w-0">{competitorName(c, p)} <span className="muted">{c.asin}</span></span><button className="btn btn-ghost btn-sm" onClick={() => remove(c.id, competitorName(c, p))}>Remove</button></div>)}
            {adding === p.asin ? <AddCompetitor b={b} product={p.asin} onDone={() => { setAdding(''); reload() }} /> : list.length < MAX_COMPETITORS && <div><button className="btn btn-ghost btn-sm" onClick={() => setAdding(p.asin)}>Add competitor</button></div>}
          </div>
        )
      })}
    </Box>
  )
}

export function AddCompetitor({ b, product, onDone }: { b: Book; product: string; onDone: () => void }) {
  const [asin, setAsin] = useState(''), [name, setName] = useState(''), [err, setErr] = useState('')
  const p = b.products.find((x) => x.asin === product)!, list = b.competitors.filter((c) => c.product === product)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const a = linkAsin(asin) ?? asin.trim().toUpperCase()
    if (!ASIN.test(a)) return setErr('Paste the Amazon product link, or the 10-character ASIN.')
    if (b.products.some((x) => x.asin === a)) return setErr('That is one of your own products.')
    if (list.some((c) => c.asin === a)) return setErr('That competitor is already on the list.')
    const slot = [1, 2, 3].find((n) => !list.some((c) => c.slot === n)); if (!slot) return setErr('This product already has three competitors.')
    const { error } = await db().from('amazon_competitors').insert({ product, slot, asin: a, name: name.trim() })
    if (error) return setErr('Couldn’t save the competitor. Try again.')
    onDone()
  }
  return (
    <form className="grid gap-3" onSubmit={save}>
      <Field label={`Competing with ${p.name}`} hint="Use the link of the exact size and color, so it is the right child ASIN."><input className="input" placeholder="Product link or ASIN" value={asin} onChange={(e) => setAsin(e.target.value)} autoFocus /></Field>
      <Field label="Short name (optional)"><input className="input" maxLength={60} placeholder={`${p.name} competitor`} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Err>{err}</Err>
      <div><button className="btn btn-primary btn-sm">Save competitor</button></div>
    </form>
  )
}

export function TypePrice({ asin, name, onDone }: { asin: string; name: string; onDone: () => void }) {
  const today = newYorkDay()
  const [f, setF] = useState({ price: '', shipping: '', coupon: '', day: today }), [err, setErr] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const price = parseMoney(f.price), shipping = f.shipping.trim() ? (/^free$/i.test(f.shipping.trim()) ? 0 : parseMoney(f.shipping)) : null, coupon = parseCoupon(f.coupon, price)
    if (!price) return setErr('Enter the price, for example 37.99.')
    if (f.shipping.trim() && shipping === null) return setErr('Enter shipping as an amount, or 0 when it is free.')
    if (!coupon) return setErr('Enter the coupon as 10% or $5, less than the price.')
    if (!f.day || f.day > today) return setErr('Choose today or an earlier day.')
    const { data } = await db().from('amazon_prices').select('source').eq('day', f.day).eq('asin', asin).maybeSingle()
    if (data && !(await confirmDialog({ title: `Replace the ${dayName(f.day)} price?`, body: 'A price is already saved for that day.', action: 'Replace' }))) return
    const { error } = await db().from('amazon_prices').upsert({ day: f.day, asin, price, shipping, ...coupon, source: 'typed', checked_at: new Date().toISOString() }, { onConflict: 'day,asin' })
    if (error) return setErr('Couldn’t save the price. Try again.')
    onDone()
  }
  return (
    <form className="grid gap-4" onSubmit={save}>
      <p className="text-sm muted">{name}, {asin}</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price"><input className="input" inputMode="decimal" placeholder="37.99" value={f.price} onChange={set('price')} autoFocus /></Field>
        <Field label="Shipping" hint="Leave empty if you don’t know"><input className="input" inputMode="decimal" placeholder="0" value={f.shipping} onChange={set('shipping')} /></Field>
        <Field label="Coupon" hint="10% or $5"><input className="input" placeholder="None" value={f.coupon} onChange={set('coupon')} /></Field>
        <Field label="Day seen"><input className="input" type="date" max={today} value={f.day} onChange={set('day')} /></Field>
      </div>
      <Err>{err}</Err>
      <button className="btn btn-primary">Save price</button>
    </form>
  )
}

/** Runs something, shows what went wrong, and keeps the button from being pressed twice. */
function useRun() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await f() } catch (e) { setErr((e as Error).message) } setBusy(false) }
  return { busy, err, setErr, run }
}
const disconnect = async (kind: 'seller' | 'ads', name: string, refresh: () => Promise<void>) => {
  if (!(await confirmDialog({ title: `Disconnect ${name}?`, body: 'The keys are deleted and its daily sync stops. Results that are already saved stay.', action: 'Disconnect' }))) return
  await ask({ action: 'disconnect', kind }); await refresh()
}
const Step = ({ children }: { children: ReactNode }) => <li className="pl-1">{children}</li>

function Seller({ s, refresh }: { s: Account | null; refresh: () => Promise<void> }) {
  const { busy, err, setErr, run } = useRun(), [edit, setEdit] = useState(false), [f, setF] = useState({ client_id: '', client_secret: '', refresh_token: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = (e: FormEvent) => { e.preventDefault(); run(async () => { const r = await ask({ action: 'seller', ...f }); setF({ client_id: '', client_secret: '', refresh_token: '' }); setEdit(false); await refresh(); if (r.error) setErr(r.error) }) }
  return (
    <Box title="Seller Central">
      <p className="text-sm muted">Sales, traffic and competitor prices.</p>
      {s?.connected && !edit ? <>
        {s.needs_reconnect && <Err>Amazon no longer accepts this authorization. Enter the keys again.</Err>}
        <p className="text-sm">Keys saved, client ID ending in {s.client_id_end}. Seller Central makes you replace the client secret every 180 days. Enter the new one here when you do.</p>
        <div className="flex flex-wrap gap-2"><button className="btn btn-ghost btn-sm" onClick={() => setEdit(true)}>Enter new keys</button><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => disconnect('seller', 'Seller Central', refresh))}>Disconnect</button></div>
      </> : <>
        <ol className="grid list-decimal gap-1 pl-5 text-sm muted"><Step>Once Amazon approves you as a private developer, add an app with the roles <b>Brand Analytics</b> and <b>Pricing</b>.</Step><Step>Next to the app, open <b>LWA credentials</b> and copy the client ID and secret.</Step><Step>Press <b>Authorize app</b> and copy the refresh token.</Step></ol>
        <form className="grid gap-3" onSubmit={save} autoComplete="off">
          <Field label="Client ID"><input className="input" required value={f.client_id} onChange={set('client_id')} placeholder="amzn1.application-oa2-client…" spellCheck={false} autoComplete="off" /></Field>
          <PasswordField label="Client secret" value={f.client_secret} onChange={set('client_secret')} autoComplete="off" />
          <PasswordField label="Refresh token" value={f.refresh_token} onChange={set('refresh_token')} autoComplete="off" />
          <div className="flex gap-2"><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Asking Amazon…' : 'Save and check'}</button>{edit && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(false)}>Cancel</button>}</div>
        </form>
      </>}
      <Err>{err}</Err>
    </Box>
  )
}

function AdsAccount({ s, callback, refresh }: { s: Account | null; callback: string; refresh: () => Promise<void> }) {
  const { busy, err, run } = useRun(), [edit, setEdit] = useState(false), [f, setF] = useState({ client_id: '', client_secret: '' })
  const [profiles, setProfiles] = useState<{ id: string; name: string }[] | null>(null)
  const choose = !!s?.connected && !s.has_account
  useEffect(() => { if (choose) ask<{ profiles: { id: string; name: string }[] }>({ action: 'profiles' }).then((r) => setProfiles(r.profiles), () => setProfiles([])) }, [choose])
  const authorize = () => run(async () => { window.location.assign((await ask<{ url: string }>({ action: 'ads', ...f })).url) })
  return (
    <Box title="Amazon Ads">
      <p className="text-sm muted">Sponsored Products spend and attributed sales.</p>
      {s && !edit ? <>
        {s.needs_reconnect && <Err>Amazon no longer accepts this authorization. Authorize again.</Err>}
        <p className="text-sm">{s.connected ? <>{s.account ? <b className="font-[620]">{s.account}</b> : 'Authorized, but no account chosen yet'}{s.expires_at && <span className="muted">. Amazon asks you to authorize again by {new Date(s.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.</span>}</> : 'Keys saved. Authorize to finish.'}</p>
        {choose && (profiles === null ? <p className="text-sm muted">Loading your accounts…</p> : profiles.length === 0 ? <Err>Couldn’t load your advertising accounts. Authorize again with the login you use for Amazon Ads.</Err> : <div className="grid gap-2">{profiles.map((p) => <button key={p.id} className="btn btn-ghost btn-sm justify-self-start" disabled={busy} onClick={() => run(async () => { await ask({ action: 'profile', id: p.id }); await ask({ action: 'check', source: 'ads' }); await refresh() })}>Use {p.name}</button>)}</div>)}
        <div className="flex flex-wrap gap-2"><button className={`btn btn-sm ${s.connected && !s.needs_reconnect ? 'btn-ghost' : 'btn-primary'}`} disabled={busy} onClick={authorize}>{s.connected ? 'Authorize again' : 'Authorize'}</button><button className="btn btn-ghost btn-sm" onClick={() => setEdit(true)}>Enter new keys</button><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => disconnect('ads', 'Amazon Ads', refresh))}>Disconnect</button></div>
      </> : <>
        <ol className="grid list-decimal gap-1 pl-5 text-sm muted"><Step>In the security profile’s <b>Web Settings</b>, add this return URL: <code className="break-all font-mono text-[var(--fg)]">{callback}</code></Step><Step>Copy the profile’s client ID and secret here, once Amazon has approved it for the Ads API.</Step><Step>Press <b>Authorize</b> and sign in with the login you use for Amazon Ads.</Step></ol>
        <form className="grid gap-3" autoComplete="off" onSubmit={(e) => { e.preventDefault(); authorize() }}>
          <Field label="Client ID"><input className="input" required value={f.client_id} onChange={(e) => setF({ ...f, client_id: e.target.value })} placeholder="amzn1.application-oa2-client…" spellCheck={false} autoComplete="off" /></Field>
          <PasswordField label="Client secret" value={f.client_secret} onChange={(e) => setF({ ...f, client_secret: e.target.value })} autoComplete="off" />
          <div className="flex gap-2"><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Opening Amazon…' : 'Save and authorize'}</button>{edit && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(false)}>Cancel</button>}</div>
        </form>
      </>}
      <Err>{err}</Err>
    </Box>
  )
}

const SOURCES: [Source, string][] = [['sales', 'Sales and traffic'], ['ads', 'Sponsored Products'], ['prices', 'Competitor prices']]
function Sources({ b, s, refresh }: { b: Book; s: Status; refresh: () => Promise<void> }) {
  const { busy, err, run } = useRun()
  const ready = (x: Source) => (x === 'ads' ? !!s.ads?.connected && s.ads.has_account : !!s.seller?.connected && (x === 'sales' || b.products.length > 0))
  // While something started here is still being made by Amazon, keep asking. The morning timer does this on its own.
  const working = b.sync.filter((x) => x.state === 'working' && ready(x.source) && !(Date.parse(x.next_try_at || '') > Date.now())).map((x) => x.source).join()
  useEffect(() => {
    if (!working) return
    const t = setInterval(async () => { for (const x of working.split(',')) await ask({ action: 'step', source: x as Source }).catch(() => {}); await refresh() }, 60_000)
    return () => clearInterval(t)
  }, [working]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Box title="Daily sync">
      <p className="text-sm muted">Every day at 7:00 a.m. New York time, on the server. Each source runs and retries on its own until 1:00 p.m. Ads results for the last 30 days are read again each time, because Amazon keeps crediting sales to earlier clicks.</p>
      <ul className="grid">{SOURCES.map(([x, name]) => {
        const y = b.sync.find((z) => z.source === x)
        return (
          <li key={x} className="grid gap-2 border-t py-3 hairline sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="text-sm"><b className="text-[15px] font-[620]">{name}</b>
              <span className="block">{!ready(x) ? (x === 'prices' && s.seller?.connected ? 'Add your products first' : 'Not connected') : y?.verified_at ? `Amazon last answered ${when(y.verified_at)}` : 'Not verified: no request has worked yet'}</span>
              <span className="block muted">{y?.last_success_at ? `Last successful sync ${when(y.last_success_at)}` : 'Never synced'}{y?.state === 'working' && ready(x) ? '. Working on it now' : ''}</span>
              {ready(x) && y?.last_error && <Err>{y.last_error}</Err>}{y?.note && <span className="block muted">{y.note}</span>}
            </div>
            {ready(x) && <div className="flex gap-2"><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(async () => { try { await ask({ action: 'check', source: x }) } finally { await refresh() } })}>Check connection</button><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(async () => { try { await ask({ action: 'sync', source: x }) } finally { await refresh() } })}>Sync now</button></div>}
          </li>
        )
      })}</ul>
      <Err>{err}</Err>
      <p className="text-xs muted">Reports take Amazon a few minutes, and sometimes hours. Keep this page open after “Sync now”, or leave the rest to the next morning.</p>
    </Box>
  )
}
