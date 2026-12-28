import { useCallback, useEffect, useState } from 'react'
import { db } from './api'
import { money } from './etsy/data'

interface Edit {
  id: number; at: string; email: string; by_owner: boolean; listing_id: number; listing_title: string; currency: string
  title_from: string | null; title_to: string | null; price_from: number | null; price_to: number | null; quantity_from: number | null; quantity_to: number | null
  outcome: 'sent' | 'saved' | 'partly' | 'failed' | 'unclear'
}
const OUTCOME: Record<Edit['outcome'], string> = { saved: '', partly: 'Price and stock saved, title not saved', failed: 'Not saved', unclear: 'Etsy didn’t confirm this. Check the listing.', sent: 'Result not recorded. Check the listing.' }
const STEP = 20

function changes(e: Edit) {
  const list: string[] = []
  if (e.price_to !== null) list.push(`Price ${money(e.price_from!, e.currency)} to ${money(e.price_to, e.currency)}`)
  if (e.quantity_to !== null) list.push(`Stock ${e.quantity_from} to ${e.quantity_to}`)
  if (e.title_to !== null) list.push(`Title to “${e.title_to}”`)
  return list
}

/** Every listing edit sent to Etsy from this site (migration 0020). Only the owner can read it. */
export function EtsyEdits() {
  const [rows, setRows] = useState<Edit[] | null>(null)
  const [shown, setShown] = useState(STEP)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await db().from('etsy_edits').select('*').order('at', { ascending: false }).order('id', { ascending: false }).limit(shown + 1)
    if (error) return setErr(error.code === 'PGRST205' || error.code === '42P01' ? 'Run supabase/migrations/0020_etsy_edit_log.sql in the Supabase SQL Editor to start keeping this list.' : 'Couldn’t load the edits.')
    setErr(''); setRows(data as Edit[])
  }, [shown])
  useEffect(() => { load() }, [load])

  return (
    <section id="etsy-edits" className="tile grid gap-4 rounded-2xl p-5">
      <div>
        <h2 className="text-lg font-[620]">Listing edits</h2>
        <p className="mt-1 text-sm muted">Every change made to your Etsy listings from this site, newest first. Changes made on Etsy itself aren’t listed. Kept for a year.</p>
      </div>
      {err ? <p role="alert" className="text-sm">{err} <button className="underline" onClick={load}>Try again</button></p> : !rows ? <p className="text-sm muted">Loading…</p> : rows.length === 0 ? <p className="text-sm muted">No edits yet.</p> : (
        <ul className="divide-y divide-[var(--line)]">
          {rows.slice(0, shown).map((e) => (
            <li key={e.id} className="grid gap-1 py-3 text-sm">
              <span className="break-words font-medium">{e.listing_title}</span>
              {changes(e).map((c) => <span key={c} className="break-words">{c}</span>)}
              {OUTCOME[e.outcome] && <span className="text-red-500">{OUTCOME[e.outcome]}</span>}
              <span className="break-words muted">{e.by_owner ? 'You' : e.email || 'A manager'} · {new Date(e.at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
            </li>
          ))}
        </ul>
      )}
      {!err && rows && rows.length > shown && <button className="btn btn-ghost btn-sm w-fit" onClick={() => setShown(shown + STEP)}>Show more</button>}
    </section>
  )
}
