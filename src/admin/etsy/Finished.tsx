import { useEffect, useState } from 'react'
import { Seg } from '@/tools/kit'
import { addDays, plural } from './data'
import type { Shop } from './load'
import { KEEP_DAYS, about, countFinished, loadFinished, nameOf, type Todo, type TodoData } from './todoData'

type Days = '7' | '30' | '90'
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Who finished what. For the owner: a manager's own Done list already shows theirs. */
export function Finished({ shop, data, onBack }: { shop: Shop; data: TodoData; onBack: () => void }) {
  const [days, setDays] = useState<Days>('7')
  const [got, setGot] = useState<{ days: Days; todos: Todo[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  /** 'all', a person, or 'auto' for those that ticked themselves off. */
  const [who, setWho] = useState('all')
  const [shown, setShown] = useState(50)
  useEffect(() => {
    let here = true
    setFailed(false)
    loadFinished(addDays(shop.now, 1 - Number(days))).then((todos) => here && setGot({ days, todos }), () => here && setFailed(true))
    return () => { here = false }
  }, [days, shop.now, tries])
  const name = (id: string | null) => { const n = id === null ? 'by itself' : nameOf(id, data, true); return n[0].toUpperCase() + n.slice(1) }
  const todos = got?.days === days ? got.todos : null
  const counts = todos ? countFinished(todos, data.team) : []
  const list = (todos ?? []).filter((t) => who === 'all' || (t.done_by ?? 'auto') === who)
  const pick = (v: string) => { setWho(v); setShown(50) }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>Back to to-dos</button>
        <div className="w-full sm:w-[20rem] [&_button]:whitespace-nowrap"><Seg label="Period" value={days} onChange={(d: Days) => { setDays(d); pick('all') }} options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} /></div>
      </div>
      <p className="text-sm muted">Only you can see this page. Finished to-dos are removed after {KEEP_DAYS} days.</p>
      {failed ? <p role="alert">Couldn’t load the finished to-dos. <button className="underline" onClick={() => setTries(tries + 1)}>Try again</button></p> : !todos ? <p className="muted">Loading…</p> : <>
        <div role="group" aria-label="Who" className="flex flex-wrap gap-2">
          <button type="button" className="chip" aria-pressed={who === 'all'} onClick={() => pick('all')}>Everyone · {todos.length}</button>
          {counts.map((c) => <button key={c.id ?? 'auto'} type="button" className="chip" aria-pressed={who === (c.id ?? 'auto')} onClick={() => pick(c.id ?? 'auto')}>{name(c.id)} · {c.n}</button>)}
        </div>
        {list.length === 0 ? <p className="tile rounded-2xl p-8 text-center muted">Nothing finished in this period.</p> : (
          <ul className="grid gap-2">{list.slice(0, shown).map((t) => {
            const link = about(t, shop.orders, shop.listings)
            return (
              <li key={t.id} className="tile flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-2xl px-4 py-3">
                <div className="min-w-0 flex-1 basis-60"><div className="break-words font-medium">{t.title}</div>{link && <div className="mt-0.5 break-words text-sm muted">{link.text}</div>}</div>
                <div className="text-sm sm:text-right"><div className="font-medium">{t.done_by ? name(t.done_by) : 'Ticked off by itself'}</div><div className="muted">{when(t.done_at!)}</div></div>
              </li>
            )
          })}</ul>
        )}
        {list.length > shown && <button className="btn btn-ghost justify-self-center" onClick={() => setShown(shown + 50)}>Show more</button>}
        <p className="sr-only" aria-live="polite">{plural(list.length, 'finished to-do')}</p>
      </>}
    </div>
  )
}
