import { useMemo, useState, type ChangeEvent } from 'react'
import { db } from '../api'
import { money, plural } from '../etsy/data'
import { Field, useToast } from '../ui'
import { iso, readReport, reportRows, toDate, type Columns, type Report } from './data'

const day = (d: string) => toDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const LABELS: [keyof Columns, string][] = [['day', 'Date'], ['spend', 'Ad spend'], ['sales', 'Sales from ads'], ['campaign', 'Campaign']]

/** Reads the file in the browser and shows what it understood before anything is saved. */
export function Import({ onDone }: { onDone: () => void }) {
  const toast = useToast()
  const [report, setReport] = useState<Report | null>(null)
  const [cols, setCols] = useState<Columns>({ day: -1, spend: -1, sales: -1, campaign: -1 })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    setReport(null); setErr('')
    if (!f) return
    if (/\.xlsx?$/i.test(f.name)) return setErr('This is an Excel file. Open it, save it as CSV, and choose that file.')
    if (f.size > 20_000_000) return setErr('This file is over 20 MB. Download a shorter period from Target.')
    const buf = new Uint8Array(await f.arrayBuffer())
    const r = readReport(new TextDecoder(buf[0] === 0xff && buf[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(buf))
    if (!r) return setErr('Couldn’t find a date, ad spend and sales in this file. Choose a CSV report that has a line for each day.')
    setReport(r); setCols(r.guess)
  }
  const ready = !!report && cols.day >= 0 && cols.spend >= 0 && cols.sales >= 0 && cols.spend !== cols.sales
  const read = useMemo(() => (ready ? reportRows(report!, cols, iso(new Date())) : null), [ready, report, cols])
  const days = read ? [...new Set(read.rows.map((r) => r.day))].sort() : []
  const sum = (k: 'spend' | 'sales') => money(read!.rows.reduce((n, r) => n + r[k], 0), 'USD')
  const campaigns = read && cols.campaign >= 0 ? new Set(read.rows.map((r) => r.campaign)).size : 0
  const save = async () => {
    if (!read?.rows.length) return
    setBusy(true); setErr('')
    const captured_at = new Date().toISOString()
    try {
      for (let i = 0; i < read.rows.length; i += 500) {
        const { error } = await db().from('target_ads').upsert(read.rows.slice(i, i + 500).map((r) => ({ ...r, captured_at })), { onConflict: 'day,campaign' })
        if (error) throw error
      }
      toast(`Imported ${plural(days.length, 'day')}`); onDone()
    } catch { setErr('Not everything was saved. Try again: importing the same report twice doesn’t count anything twice.') }
    setBusy(false)
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <p className="text-sm muted">In your Target ads account, download a campaign report as CSV with a line for each day. Include all campaigns, so the totals are right.</p>
      <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={pick} aria-label="Report file" className="w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[var(--surface-2)] file:px-4 file:py-2 file:font-medium file:text-[var(--fg)]" />
      {report && <>
        <div className="grid grid-cols-2 gap-4">{LABELS.map(([k, l]) => (
          <Field key={k} label={l}><select className="input" value={cols[k]} onChange={(e) => setCols({ ...cols, [k]: Number(e.target.value) })}>
            <option value={-1}>{k === 'campaign' ? 'None' : 'Choose a column'}</option>{report.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
          </select></Field>
        ))}</div>
        {!read ? <p className="text-sm muted">Choose the columns for the date, ad spend and sales.</p> : !read.rows.length ? <p role="alert" className="text-sm text-red-500">No line has a date and amounts that can be read. The report needs a line for each day, not one for the whole period.</p> : (
          <div className="grid gap-1 rounded-2xl bg-[var(--surface-2)] p-4 text-sm">
            <p className="font-[620]">{plural(days.length, 'day')}: {day(days[0])}{days.length > 1 && ` to ${day(days[days.length - 1])}`}</p>
            <p>{sum('spend')} ad spend, {sum('sales')} sales{campaigns > 0 && `, ${plural(campaigns, 'campaign')}`}</p>
            <p className="muted">Check that these match Target. Days you already have are replaced.</p>
            {read.bad > 0 && <p className="mt-1 text-amber-700 dark:text-amber-400">{plural(read.bad, 'line')} couldn’t be read and will be left out.</p>}
          </div>
        )}
      </>}
      {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
      <div className="flex justify-end"><button className="btn btn-primary" disabled={busy || !read?.rows.length} onClick={save}>{busy ? 'Saving…' : 'Import'}</button></div>
    </div>
  )
}
