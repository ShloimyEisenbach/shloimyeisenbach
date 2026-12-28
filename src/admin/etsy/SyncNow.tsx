import { useEffect, useRef, useState } from 'react'
import { syncOnce } from './load'
import { plural } from './data'

const BUSY_WAIT = 5000, BUSY_TRIES = 24 // two minutes
const MAX_ROUNDS = 100
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Note = { text: string; bad?: boolean }

/** Copies the shop from Etsy right now. A big shop takes several rounds; each one continues where the last stopped. */
export function SyncNow({ onSynced }: { onSynced: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note | null>(null)
  const here = useRef(true)
  useEffect(() => { here.current = true; return () => { here.current = false } }, [])

  const run = async (): Promise<Note> => {
    let orders = 0, listings = 0, busyTries = 0
    for (let round = 0; round < MAX_ROUNDS && here.current; round++) {
      const r = await syncOnce()
      if (r.error) return { text: r.error, bad: true }
      if (r.recent && round > 0) return { text: 'Up to date.' } // finished by the sync we waited for
      if (r.recent) return { text: `Already up to date. You can sync again in ${(r.wait ?? 0) > 60 ? `${Math.ceil(r.wait! / 60)} minutes` : 'a minute'}.` }
      if (r.busy) {
        if (++busyTries >= BUSY_TRIES) return { text: 'Another sync is still running. Try again in a few minutes.', bad: true }
        setNote({ text: 'Another sync is running. Waiting for it to finish…' })
        await wait(BUSY_WAIT)
        continue
      }
      orders += r.orders ?? 0; listings += r.listings ?? 0
      if (r.done) return { text: 'Up to date.' }
      setNote({ text: `Copying from Etsy… ${plural(orders, 'order')} and ${plural(listings, 'listing')} so far.` })
    }
    return { text: 'This is taking long. Press Sync now to continue.', bad: true }
  }
  const start = async () => {
    setBusy(true); setNote({ text: 'Copying from Etsy…' })
    const end = await run()
    if (!here.current) return
    await onSynced()
    setNote(end); setBusy(false)
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" className="btn btn-ghost btn-sm" onClick={start} disabled={busy}>{busy ? 'Syncing…' : 'Sync now'}</button>
      <span role="status" className={note?.bad ? 'text-sm text-red-500' : 'text-sm muted'}>{note?.text}</span>
    </div>
  )
}
