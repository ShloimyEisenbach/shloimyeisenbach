import { Group, L, ResetButton, ToolLayout, useToolState } from '../kit'
import { IconPlus, IconTrash } from '@/components/Icons'
import { cn, uid } from '@/lib/utils'
import { downloadText } from '@/lib/download'

interface Item { id: string; cat: string; name: string; vendor: string; est: number; actual: number; paid: number; due: string }
interface Cfg { title: string; total: number; currency: string; items: Item[] }
const it = (cat: string, name: string, est: number): Item => ({ id: uid(), cat, name, vendor: '', est, actual: 0, paid: 0, due: '' })
const DEFAULTS: Cfg = { title: 'Wedding budget', total: 40000, currency: 'USD', items: [it('Venue', 'Hall rental', 12000), it('Food', 'Catering', 15000), it('Music', 'Band', 5000), it('Photography', 'Photographer', 4000), it('Attire', 'Gown & suit', 2500), it('Flowers', 'Centerpieces', 1500)] }

export default function Budget() {
  const { state: c, set, reset } = useToolState<Cfg>('budget', DEFAULTS)
  const fmt = (n: number) => { try { return n.toLocaleString('en-US', { style: 'currency', currency: c.currency, maximumFractionDigits: 0 }) } catch { return n.toFixed(0) } }
  const upd = (id: string, p: Partial<Item>) => set('items', c.items.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const cost = (x: Item) => x.actual || x.est
  const est = c.items.reduce((s, x) => s + x.est, 0), act = c.items.reduce((s, x) => s + cost(x), 0), paid = c.items.reduce((s, x) => s + x.paid, 0)
  const remaining = c.total - act, owed = act - paid
  const cats = [...new Set(c.items.map((x) => x.cat))]
  const csv = () => downloadText(['Category,Item,Vendor,Estimated,Actual,Paid,Balance,Due', ...c.items.map((x) => [x.cat, x.name, x.vendor, x.est, x.actual, x.paid, cost(x) - x.paid, x.due].map((v) => JSON.stringify(v)).join(','))].join('\n'), 'budget.csv', 'text/csv')
  const num = (v: string) => Math.max(0, Number(v.replace(/[^\d.]/g, '')) || 0)
  return (
    <ToolLayout
      actions={<><button className="btn btn-ghost btn-sm" onClick={() => print()}>Print report</button><button className="btn btn-ghost btn-sm" onClick={csv}>Export CSV</button><ResetButton onReset={reset} /></>}
      controls={<>
        <Group title="Budget">
          <L label="Name"><input className="input" value={c.title} onChange={(e) => set('title', e.target.value)} /></L>
          <div className="grid grid-cols-[1fr_100px] gap-3">
            <L label="Total budget"><input className="input" inputMode="decimal" value={c.total} onChange={(e) => set('total', num(e.target.value))} /></L>
            <L label="Currency"><select className="input" value={c.currency} onChange={(e) => set('currency', e.target.value)}>{['USD', 'CAD', 'GBP', 'EUR', 'ILS', 'AUD', 'ZAR'].map((x) => <option key={x}>{x}</option>)}</select></L>
          </div>
        </Group>
        <div className="grid gap-2 text-sm">
          {cats.map((cat) => { const items = c.items.filter((x) => x.cat === cat); const s = items.reduce((a, x) => a + cost(x), 0); return <div key={cat} className="flex justify-between"><span>{cat}</span><span className="tabular-nums muted">{fmt(s)} · {act ? Math.round((s / act) * 100) : 0}%</span></div> })}
        </div>
        <p className="text-xs muted">Kept while this tab is open, then erased. Nothing is saved on the device or sent anywhere. Cost uses the actual amount when you’ve entered one, otherwise the estimate.</p>
      </>}
    >
      <div className="print-area grid gap-5">
        <h2 className="hidden text-2xl font-bold print:block">{c.title}</h2>
        <div className="grid gap-3 sm:grid-cols-4">
          {([['Budget', c.total], ['Planned cost', act], ['Paid so far', paid], [remaining >= 0 ? 'Left to spend' : 'Over budget', Math.abs(remaining)]] as const).map(([l, v], i) => (
            <div key={l} className={cn('rounded-2xl p-5', i === 3 && remaining < 0 ? 'bg-red-600 text-white' : 'tile')}><div className="text-sm opacity-70">{l}</div><div className="mt-1 text-2xl font-[640] tabular-nums tracking-[-0.03em]">{fmt(v)}</div></div>
          ))}
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-[var(--surface-2)]" aria-label="Spent of budget"><div className="flex h-full"><div className="bg-[var(--fg)]" style={{ width: `${Math.min(100, (paid / Math.max(1, c.total)) * 100)}%` }} /><div className="bg-[var(--fg)] opacity-40" style={{ width: `${Math.min(100, (owed / Math.max(1, c.total)) * 100)}%` }} /></div></div>
        <p className="text-sm muted">{fmt(owed)} still owed to vendors · estimates total {fmt(est)}</p>
        <div className="tile overflow-x-auto rounded-[22px]">
          {/* Phones: one card per expense, every field full width */}
          <ul className="grid gap-3 p-3 md:hidden">
            {c.items.map((x) => (
              <li key={x.id} className="grid grid-cols-2 gap-2 rounded-2xl border hairline p-3">
                <label className="field col-span-2 text-xs">Category<div className="flex gap-2"><input className="input !h-10 min-w-0 flex-1" list="cats" value={x.cat} onChange={(e) => upd(x.id, { cat: e.target.value })} /><button className="btn-icon shrink-0 no-print" aria-label="Delete expense" onClick={() => set('items', c.items.filter((y) => y.id !== x.id))}><IconTrash /></button></div></label>
                <label className="field text-xs">Item<input className="input !h-10" value={x.name} onChange={(e) => upd(x.id, { name: e.target.value })} /></label>
                <label className="field text-xs">Vendor<input className="input !h-10" value={x.vendor} onChange={(e) => upd(x.id, { vendor: e.target.value })} /></label>
                {([['est', 'Estimated'], ['actual', 'Actual'], ['paid', 'Paid']] as const).map(([k, l]) => <label key={k} className="field text-xs">{l}<input className="input !h-10 tabular-nums" inputMode="decimal" value={x[k] || ''} placeholder="0" onChange={(e) => upd(x.id, { [k]: num(e.target.value) })} /></label>)}
                <label className="field text-xs">Due date<input type="date" className="input !h-10" value={x.due} onChange={(e) => upd(x.id, { due: e.target.value })} /></label>
              </li>
            ))}
          </ul>
          <table className="hidden w-full min-w-[820px] text-sm md:table">
            <thead><tr className="text-left muted">{['Category', 'Item', 'Vendor', 'Estimated', 'Actual', 'Paid', 'Due date', ''].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {c.items.map((x) => (
                <tr key={x.id} className="border-t hairline">
                  <td className="p-1.5"><input className="input !h-9" list="cats" value={x.cat} onChange={(e) => upd(x.id, { cat: e.target.value })} aria-label="Category" /></td>
                  <td className="p-1.5"><input className="input !h-9" value={x.name} onChange={(e) => upd(x.id, { name: e.target.value })} aria-label="Item" /></td>
                  <td className="p-1.5"><input className="input !h-9" value={x.vendor} onChange={(e) => upd(x.id, { vendor: e.target.value })} aria-label="Vendor" /></td>
                  {(['est', 'actual', 'paid'] as const).map((k) => <td key={k} className="p-1.5"><input className="input !h-9 !w-28 tabular-nums" inputMode="decimal" value={x[k] || ''} placeholder="0" onChange={(e) => upd(x.id, { [k]: num(e.target.value) })} aria-label={k} /></td>)}
                  <td className="p-1.5"><input type="date" className="input !h-9" value={x.due} onChange={(e) => upd(x.id, { due: e.target.value })} aria-label="Due date" /></td>
                  <td className="p-1.5 no-print"><button className="btn-icon" aria-label="Delete row" onClick={() => set('items', c.items.filter((y) => y.id !== x.id))}><IconTrash /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="cats">{['Venue', 'Food', 'Music', 'Photography', 'Attire', 'Flowers', 'Invitations', 'Transport', 'Decor', 'Gifts', 'Other', ...cats].filter((v, i, a) => a.indexOf(v) === i).map((x) => <option key={x} value={x} />)}</datalist>
          <div className="no-print p-3"><button className="btn btn-ghost btn-sm" onClick={() => set('items', [...c.items, it('Other', '', 0)])}><IconPlus width={16} />Add expense</button></div>
        </div>
      </div>
    </ToolLayout>
  )
}
