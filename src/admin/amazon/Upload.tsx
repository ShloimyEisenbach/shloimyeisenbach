import { useMemo, useState, type ChangeEvent } from 'react'
import { Seg } from '@/tools/kit'
import { db } from '../api'
import { Field, useToast } from '../ui'
import { dayName, newYorkDay, planDays, plusDays, rangeName, readAdsFile, readPriceFile, readSalesFile, type Book } from './data'

type Kind = 'sales' | 'ads' | 'prices'
const ABOUT: Record<Kind, string> = {
  sales: 'In Seller Central, open Business Reports, then “Detail Page Sales and Traffic by Child Item”. Choose one single day and download the CSV.',
  ads: 'In Amazon Ads, create a Sponsored Products “Advertised product” report with the time unit set to Daily, and download it as CSV.',
  prices: 'A CSV with the columns ASIN and Price. You can add Shipping, Coupon (10% or $5) and Date. Without a date, today is used.',
}
type Read = { kind: 'sales'; r: ReturnType<typeof readSalesFile> } | { kind: 'ads'; r: ReturnType<typeof readAdsFile> } | { kind: 'prices'; r: ReturnType<typeof readPriceFile> }
const list = (days: string[]) => (days.length > 3 ? `${days.length} days` : days.map((d) => dayName(d, true)).join(', '))

/** Reads the file in the browser and says what it will do before anything is saved. */
export function Upload({ b, onDone }: { b: Book; onDone: (chooseProducts: boolean) => void }) {
  const toast = useToast(), today = newYorkDay()
  const [kind, setKind] = useState<Kind>('sales')
  const [read, setRead] = useState<Read | null>(null)
  const [day, setDay] = useState(plusDays(today, -1))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const known = useMemo(() => new Set([...b.products, ...b.competitors].map((x) => x.asin)), [b])
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; setRead(null); setErr('')
    if (!f) return
    if (f.size > 20_000_000) return setErr('This file is over 20 MB. Download a shorter period.')
    const buf = new Uint8Array(await f.arrayBuffer())
    if ((buf[0] === 0x50 && buf[1] === 0x4b) || (buf[0] === 0xd0 && buf[1] === 0xcf)) return setErr('This is an Excel file. Open it, save it as CSV, and choose that file.')
    const text = new TextDecoder(buf[0] === 0xff && buf[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(buf)
    try { setRead(kind === 'sales' ? { kind, r: readSalesFile(text, today) } : kind === 'ads' ? { kind, r: readAdsFile(text, today) } : { kind, r: readPriceFile(text, known, today) }) } catch (x) { setErr((x as Error).message) }
  }
  const rows = read?.kind === 'sales' ? read.r.rows.map((r) => ({ ...r, day: r.day || day })) : read?.kind === 'ads' ? read.r.rows : []
  const plan = read && read.kind !== 'prices' ? planDays(rows, read.kind, b.days) : null
  const undated = read?.kind === 'sales' && !read.r.dated
  const dayOk = !undated || (!!day && day <= today)
  const wrongDay = undated && plan?.twin // the same numbers under another date: almost certainly the wrong date
  const change = plan ? [...plan.add, ...plan.replace] : []
  const notes: string[] = []
  if (read?.kind === 'prices') {
    notes.push(`${read.r.rows.length} ${read.r.rows.length === 1 ? 'price' : 'prices'} to save.`)
    if (read.r.unknown.length) notes.push(`Left out, because they aren’t in Setup: ${read.r.unknown.slice(0, 5).join(', ')}${read.r.unknown.length > 5 ? '…' : ''}.`)
    if (read.r.bad) notes.push(`${read.r.bad} ${read.r.bad === 1 ? 'line' : 'lines'} couldn’t be read and will be left out.`)
  } else if (read && plan) {
    if (read.kind === 'ads') { const d = rows.map((r) => r.day).sort(); notes.push(`${rangeName(d[0], d[d.length - 1])}, ${read.r.window}-day attribution.`) }
    if (plan.same.length) notes.push(`Already saved, so left alone: ${list(plan.same)}.`)
    if (plan.replace.length) notes.push(`Different numbers are saved for ${list(plan.replace)}. This replaces them.`)
    const missing = b.products.filter((p) => !rows.some((r) => r.asin === p.asin))
    if (missing.length) notes.push(`Not in this file, so unavailable: ${missing.map((p) => p.name).join(', ')}.`)
    if (read.r.bad) notes.push(`${read.r.bad} ${read.r.bad === 1 ? 'value' : 'values'} couldn’t be read and will be unavailable.`)
    if (read.kind === 'ads' && read.r.skipped) notes.push(`${read.r.skipped} lines from other ad types were left out.`)
  }
  const ready = read?.kind === 'prices' ? read.r.rows.length > 0 : dayOk && !wrongDay && change.length > 0
  const save = async () => {
    if (!read || !ready) return
    setBusy(true)
    const { error } = read.kind === 'prices'
      ? await db().from('amazon_prices').upsert(read.r.rows.map((r) => ({ ...r, source: 'upload', checked_at: new Date().toISOString() })), { onConflict: 'day,asin' })
      : await db().rpc('amazon_save', { p_kind: read.kind, p_days: change, p_rows: rows.filter((r) => change.includes(r.day)), p_source: 'upload', p_window: read.kind === 'ads' ? read.r.window : null, p_hashes: plan!.hashes })
    setBusy(false)
    if (error) return setErr('Nothing was saved. Try again in a minute.')
    toast('Uploaded'); onDone(read.kind === 'sales' && b.products.length === 0)
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <Seg label="Kind of report" value={kind} onChange={(k) => { setKind(k); setRead(null); setErr('') }} options={[['sales', 'Sales'], ['ads', 'Ads'], ['prices', 'Competitor prices']]} />
      <p className="text-sm muted">{ABOUT[kind]}</p>
      <input key={kind} type="file" accept=".csv,.tsv,.txt,text/csv" onChange={pick} aria-label="Report file" className="w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[var(--surface-2)] file:px-4 file:py-2 file:font-medium file:text-[var(--fg)]" />
      {undated && <Field label="Report date" hint="The file doesn’t say which day it is for. Choose the day you downloaded."><input className="input" type="date" max={today} value={day} onChange={(e) => setDay(e.target.value)} /></Field>}
      {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      {wrongDay && <p role="alert" className="text-sm text-red-500">This exact report is already saved for {dayName(plan!.twin!, true)}. Check the file and the date.</p>}
      {read && !wrongDay && dayOk && <div className="grid gap-1 rounded-2xl bg-[var(--surface-2)] p-4 text-sm">{notes.map((n) => <p key={n}>{n}</p>)}{plan && !change.length && <p className="font-[620]">There is nothing new to save.</p>}{!notes.length && <p>All your products are in this file.</p>}</div>}
      <button className="btn btn-primary" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : read?.kind === 'prices' || !change.length ? 'Save' : `Save ${list(change)}`}</button>
      <p className="text-xs muted">The daily sync replaces an upload when Amazon’s own numbers for that day come in, so nothing is counted twice.</p>
    </div>
  )
}
