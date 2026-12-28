import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { isLate, orderState, plural, type EtsyOrder } from './data'
import { Due, useTodos } from './Todos'
import { WEEKDAYS, byDay, dayKey, monthDays, nameOf, orderName, type CalendarDay } from './todoData'

const NONE: CalendarDay = { orders: [], todos: [] }
const count = (d: CalendarDay) => [d.orders.length && plural(d.orders.length, 'order'), d.todos.length && plural(d.todos.length, 'to-do')].filter(Boolean).join(', ')

/** Ship-by dates of the orders still to ship, with the to-dos this person may see on their due dates. Works without to-dos too. */
export function Calendar({ orders, now, owner, known }: { orders: EtsyOrder[]; now: Date; owner: boolean; /** False when "no orders" may just mean they aren't copied yet */ known: boolean }) {
  const { data, err } = useTodos(now)
  const today = dayKey(now)
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const [picked, setPicked] = useState(today)
  const days = useMemo(() => byDay(orders, data?.todos ?? []), [orders, data])
  const late = orders.filter((o) => isLate(o, now)), undated = orders.filter((o) => orderState(o) === 'open' && !o.ship_by).length
  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const jump = (d: Date) => { setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setPicked(dayKey(d)) }
  const at = days.get(picked) ?? NONE, [y, m, d] = picked.split('-').map(Number)
  const firstLate = late.map((o) => new Date(o.ship_by!)).sort((a, b) => a.getTime() - b.getTime())[0]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-[620]" aria-live="polite">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <div className="flex gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => move(-1)}>Previous</button>
          <button className="btn btn-ghost btn-sm" onClick={() => jump(now)}>Today</button>
          <button className="btn btn-ghost btn-sm" onClick={() => move(1)}>Next</button>
        </div>
      </div>
      {firstLate && <p className="text-sm">{plural(late.length, 'order')} should have shipped already. <button className="underline" onClick={() => jump(firstLate)}>Go to the oldest</button></p>}
      <div className="tile overflow-hidden rounded-2xl">
        <div aria-hidden className="grid grid-cols-7 text-center text-xs muted">{[WEEKDAYS[6], ...WEEKDAYS.slice(0, 6)].map((w) => <div key={w} className="py-2">{w}</div>)}</div>
        <div className="grid grid-cols-7">
          {monthDays(month).map((date) => {
            const k = dayKey(date), here = days.get(k) ?? NONE, on = k === picked
            return (
              <button key={k} type="button" aria-pressed={on} aria-current={k === today ? 'date' : undefined} aria-label={`${date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}: ${count(here) || 'nothing'}`} onClick={() => setPicked(k)}
                className={cn('grid min-h-16 min-w-0 content-start justify-items-start gap-1 border-t p-1.5 text-left text-xs hairline sm:min-h-20 sm:p-2', on && 'bg-[var(--surface-2)] ring-2 ring-inset ring-[var(--fg)]', date.getMonth() !== month.getMonth() && 'opacity-45')}>
                <span className={cn('grid h-6 min-w-6 place-items-center rounded-full px-1 text-sm tabular-nums', k === today && 'bg-[var(--fg)] font-medium text-[var(--bg)]')}>{date.getDate()}</span>
                {here.orders.length > 0 && <span className={cn('max-w-full rounded-full px-1.5 py-0.5 font-medium sm:px-2', here.orders.some((o) => isLate(o, now)) ? 'bg-red-500/15' : 'bg-amber-500/20')}>{here.orders.length}<span className="max-sm:hidden"> to ship</span></span>}
                {here.todos.length > 0 && <span className="max-w-full rounded-full border px-1.5 py-0.5 font-medium hairline sm:px-2">{here.todos.length}<span className="max-sm:hidden"> to-do{here.todos.length > 1 && 's'}</span></span>}
              </button>
            )
          })}
        </div>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs muted">
        <span><span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-amber-500/60" />Orders to ship</span>
        <span><span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-red-500/60" />Late orders</span>
        {!err && <span><span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full border border-[var(--fg)]" />{owner ? 'Everyone’s to-dos' : 'Your to-dos'}</span>}
      </p>
      <section aria-live="polite" className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <h3 className="font-[620]">{new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        {!at.orders.length && !at.todos.length && <p className="text-sm muted">{known ? 'Nothing due on this day.' : 'Orders aren’t available until the next sync.'}</p>}
        <ul className="grid gap-2">
          {at.orders.map((o) => <li key={o.receipt_id} className="tile rounded-2xl px-4 py-3"><div className="break-words font-medium">{orderName(o)}</div><div className="mt-0.5 text-sm muted">{isLate(o, now) ? 'Late, not shipped yet' : 'Has to ship by this day'}</div></li>)}
          {at.todos.map((t) => <li key={t.id} className="tile flex items-start justify-between gap-3 rounded-2xl px-4 py-3"><div className="min-w-0"><div className="break-words font-medium">{t.title}</div><div className="mt-0.5 text-sm muted">To-do{owner && data && (t.assigned_to ? ` for ${nameOf(t.assigned_to, data, owner)}` : ' for no one yet')}</div></div><Due due={t.due_on!} now={now} /></li>)}
        </ul>
        {at.todos.length > 0 && <Link className="justify-self-start text-sm underline" to="?view=todos">Open to-dos</Link>}
      </section>
      {err === 'failed' && <p role="alert" className="text-sm">Couldn’t load the to-dos, so only orders are shown.</p>}
      {undated > 0 && <p className="text-sm muted">{plural(undated, 'open order')} {undated === 1 ? 'has' : 'have'} no ship-by date yet and {undated === 1 ? 'isn’t' : 'aren’t'} shown here.</p>}
    </div>
  )
}
