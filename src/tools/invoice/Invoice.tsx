import { useEffect, useRef, useState } from 'react'
import { ExportButtons, Group, L, ResetButton, Seg, ToolLayout, useBusy, useToolState } from '../kit'
import { IconPlus, IconTrash } from '@/components/Icons'
import { exportNodePdf, exportNodePng, readFileAsDataUrl } from '@/lib/download'
import { cn, uid } from '@/lib/utils'

type Kind = 'invoice' | 'receipt' | 'quote'
interface Line { id: string; desc: string; qty: number; rate: number }
interface Cfg {
  kind: Kind; number: string; issued: string; due: string; currency: string
  fromName: string; fromDetails: string; logo: string
  toName: string; toDetails: string
  lines: Line[]; taxRate: number; discount: number; shipping: number; paid: number
  notes: string; accent: string
}
const today = () => new Date().toISOString().slice(0, 10)
const plus = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10)
const DEFAULTS: Cfg = {
  kind: 'invoice', number: 'INV-1001', issued: today(), due: plus(14), currency: 'USD',
  fromName: 'Your Business', fromDetails: '123 Main Street\nLakewood, NJ 08701\nhello@yourbusiness.com', logo: '',
  toName: 'Client Name', toDetails: 'Client address\nclient@email.com',
  lines: [{ id: uid(), desc: 'Design work', qty: 10, rate: 75 }, { id: uid(), desc: 'Printing', qty: 1, rate: 120 }],
  taxRate: 6.625, discount: 0, shipping: 0, paid: 0,
  notes: 'Thank you for your business! Payment is due within 14 days.', accent: '#111111',
}
const TITLES: Record<Kind, string> = { invoice: 'Invoice', receipt: 'Receipt', quote: 'Quote' }

export default function Invoice() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('invoice', DEFAULTS)
  const page = useRef<HTMLDivElement>(null)
  // Shrink the letter-size page to fit narrow screens (the download stays full size)
  const fit = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = fit.current; if (!el) return
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / 816)))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const { busy, run } = useBusy()
  const money = (n: number) => { try { return n.toLocaleString('en-US', { style: 'currency', currency: c.currency }) } catch { return n.toFixed(2) } }
  const num = (v: string) => Math.max(0, Number(v.replace(/[^\d.]/g, '')) || 0)
  const upd = (id: string, p: Partial<Line>) => set('lines', c.lines.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const subtotal = c.lines.reduce((s, x) => s + x.qty * x.rate, 0)
  const taxable = Math.max(0, subtotal - c.discount)
  const tax = Math.round(taxable * c.taxRate) / 100
  const total = taxable + tax + c.shipping
  const balance = c.kind === 'receipt' ? 0 : Math.max(0, total - c.paid)
  const file = `${TITLES[c.kind].toLowerCase()}-${c.number || 'draft'}`.replace(/[^\w-]+/g, '-')
  const fmtDate = (d: string) => (d ? new Date(d + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '')

  return (
    <ToolLayout
      actions={<>
        <ExportButtons busy={busy} onPdf={() => run(() => exportNodePdf(page.current!, `${file}.pdf`, 3, [612, 792]))} onPng={() => run(() => exportNodePng(page.current!, `${file}.png`, 3))} />
        <button className="btn btn-ghost btn-sm" onClick={() => print()}>Print</button>
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <Seg label="Type" value={c.kind} onChange={(v) => patch({ kind: v, number: c.number.replace(/^(INV|RCPT|QUO)/, v === 'invoice' ? 'INV' : v === 'receipt' ? 'RCPT' : 'QUO') })} options={[['invoice', 'Invoice'], ['receipt', 'Receipt'], ['quote', 'Quote']]} />
        <Group title="Details">
          <div className="grid grid-cols-2 gap-3 [&_input]:min-w-0 [&_select]:min-w-0">
            <L label="Number"><input className="input" value={c.number} onChange={(e) => set('number', e.target.value)} /></L>
            <L label="Currency"><select className="input" value={c.currency} onChange={(e) => set('currency', e.target.value)}>{['USD', 'CAD', 'GBP', 'EUR', 'ILS', 'AUD'].map((x) => <option key={x}>{x}</option>)}</select></L>
            <L label="Date"><input type="date" className="input" value={c.issued} onChange={(e) => set('issued', e.target.value)} /></L>
            {c.kind !== 'receipt' && <L label={c.kind === 'quote' ? 'Valid until' : 'Due date'}><input type="date" className="input" value={c.due} onChange={(e) => set('due', e.target.value)} /></L>}
          </div>
        </Group>
        <Group title="From">
          <L label="Business name"><input className="input" value={c.fromName} onChange={(e) => set('fromName', e.target.value)} /></L>
          <L label="Address, phone, email"><textarea className="input min-h-20 py-2" value={c.fromDetails} onChange={(e) => set('fromDetails', e.target.value)} /></L>
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn btn-ghost btn-sm cursor-pointer">{c.logo ? 'Change logo' : 'Add logo'}<input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set('logo', await readFileAsDataUrl(f)) }} /></label>
            {c.logo && <button className="btn btn-ghost btn-sm" onClick={() => set('logo', '')}>Remove logo</button>}
            <label className="ml-auto flex items-center gap-2 text-sm muted">Color<input type="color" className="h-11 w-12 cursor-pointer rounded" aria-label="Accent colour" value={c.accent} onChange={(e) => set('accent', e.target.value)} /></label>
          </div>
        </Group>
        <Group title={c.kind === 'receipt' ? 'Received from' : 'Bill to'}>
          <L label="Name"><input className="input" value={c.toName} onChange={(e) => set('toName', e.target.value)} /></L>
          <L label="Address, email"><textarea className="input min-h-16 py-2" value={c.toDetails} onChange={(e) => set('toDetails', e.target.value)} /></L>
        </Group>
        <Group title="Items">
          {c.lines.map((x) => (
            <div key={x.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl border hairline p-2">
              <input className="input !h-9" value={x.desc} placeholder="Description" onChange={(e) => upd(x.id, { desc: e.target.value })} aria-label="Description" />
              <button className="btn-icon" aria-label="Remove item" onClick={() => set('lines', c.lines.filter((y) => y.id !== x.id))}><IconTrash /></button>
              <div className="col-span-2 grid grid-cols-2 gap-2">
                <L label="Qty"><input className="input !h-9 tabular-nums" inputMode="decimal" value={x.qty || ''} placeholder="0" onChange={(e) => upd(x.id, { qty: num(e.target.value) })} /></L>
                <L label="Price"><input className="input !h-9 tabular-nums" inputMode="decimal" value={x.rate || ''} placeholder="0.00" onChange={(e) => upd(x.id, { rate: num(e.target.value) })} /></L>
              </div>
            </div>
          ))}
          <button className="btn btn-ghost btn-sm w-fit" onClick={() => set('lines', [...c.lines, { id: uid(), desc: '', qty: 1, rate: 0 }])}><IconPlus width={16} />Add item</button>
        </Group>
        <Group title="Totals">
          <div className="grid grid-cols-2 gap-3">
            <L label="Tax %"><input className="input tabular-nums" inputMode="decimal" value={c.taxRate || ''} placeholder="0" onChange={(e) => set('taxRate', num(e.target.value))} /></L>
            <L label="Discount"><input className="input tabular-nums" inputMode="decimal" value={c.discount || ''} placeholder="0" onChange={(e) => set('discount', num(e.target.value))} /></L>
            <L label="Shipping"><input className="input tabular-nums" inputMode="decimal" value={c.shipping || ''} placeholder="0" onChange={(e) => set('shipping', num(e.target.value))} /></L>
            {c.kind === 'invoice' && <L label="Already paid"><input className="input tabular-nums" inputMode="decimal" value={c.paid || ''} placeholder="0" onChange={(e) => set('paid', num(e.target.value))} /></L>}
          </div>
        </Group>
        <L label="Notes / payment terms"><textarea className="input min-h-20 py-2" value={c.notes} onChange={(e) => set('notes', e.target.value)} /></L>
        <p className="text-xs muted">Made on your device. Nothing is sent anywhere.</p>
      </>}
    >
      <div ref={fit} className="w-full" style={{ height: 1056 * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: 816 }} className={scale === 1 ? 'mx-auto' : ''}>
        <div ref={page} className="print-area relative mx-auto flex h-[1056px] w-[816px] shrink-0 flex-col bg-white p-14 text-[13px] leading-relaxed text-neutral-800 shadow-[0_20px_60px_-20px_rgb(0_0_0/0.3)]" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
          <div className="flex items-start justify-between gap-8">
            <div>
              {c.logo ? <img src={c.logo} alt="" className="mb-3 max-h-16 max-w-[220px] object-contain" /> : null}
              <div className="text-lg font-bold text-neutral-900">{c.fromName}</div>
              <div className="whitespace-pre-line text-neutral-500">{c.fromDetails}</div>
            </div>
            <div className="text-right">
              <div className="text-4xl font-bold tracking-tight" style={{ color: c.accent }}>{TITLES[c.kind]}</div>
              <div className="mt-2 text-neutral-500">No. <span className="font-medium text-neutral-800">{c.number}</span></div>
              <div className="text-neutral-500">Date: <span className="text-neutral-800">{fmtDate(c.issued)}</span></div>
              {c.kind !== 'receipt' && c.due && <div className="text-neutral-500">{c.kind === 'quote' ? 'Valid until' : 'Due'}: <span className="text-neutral-800">{fmtDate(c.due)}</span></div>}
            </div>
          </div>

          <div className="mt-10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{c.kind === 'receipt' ? 'Received from' : c.kind === 'quote' ? 'Prepared for' : 'Bill to'}</div>
            <div className="mt-1 font-semibold text-neutral-900">{c.toName}</div>
            <div className="whitespace-pre-line text-neutral-500">{c.toDetails}</div>
          </div>

          <table className="mt-8 w-full border-collapse">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-white" style={{ background: c.accent }}><th className="px-3 py-2 font-semibold">Description</th><th className="px-3 py-2 text-right font-semibold">Qty</th><th className="px-3 py-2 text-right font-semibold">Price</th><th className="px-3 py-2 text-right font-semibold">Amount</th></tr></thead>
            <tbody>
              {c.lines.map((x) => <tr key={x.id} className="border-b border-neutral-200"><td className="px-3 py-2.5">{x.desc}</td><td className="px-3 py-2.5 text-right tabular-nums">{x.qty}</td><td className="px-3 py-2.5 text-right tabular-nums">{money(x.rate)}</td><td className="px-3 py-2.5 text-right tabular-nums">{money(x.qty * x.rate)}</td></tr>)}
            </tbody>
          </table>

          <div className="mt-6 ml-auto w-72 grid gap-1.5 tabular-nums">
            <div className="flex justify-between"><span className="text-neutral-500">Subtotal</span><span>{money(subtotal)}</span></div>
            {c.discount > 0 && <div className="flex justify-between"><span className="text-neutral-500">Discount</span><span>−{money(c.discount)}</span></div>}
            {c.taxRate > 0 && <div className="flex justify-between"><span className="text-neutral-500">Tax ({c.taxRate}%)</span><span>{money(tax)}</span></div>}
            {c.shipping > 0 && <div className="flex justify-between"><span className="text-neutral-500">Shipping</span><span>{money(c.shipping)}</span></div>}
            <div className="mt-1 flex justify-between border-t-2 pt-2 text-base font-bold" style={{ borderColor: c.accent }}><span>{c.kind === 'receipt' ? 'Total paid' : 'Total'}</span><span>{money(total)}</span></div>
            {c.kind === 'invoice' && c.paid > 0 && <div className="flex justify-between"><span className="text-neutral-500">Paid</span><span>−{money(c.paid)}</span></div>}
            {c.kind === 'invoice' && <div className={cn('mt-1 flex justify-between rounded-lg px-3 py-2 font-bold text-white')} style={{ background: c.accent }}><span>Balance due</span><span>{money(balance)}</span></div>}
          </div>

          {c.kind === 'receipt' && <div className="pointer-events-none absolute right-16 top-[300px] rotate-[-12deg] rounded-xl border-4 px-5 py-1 text-4xl font-black tracking-widest opacity-25" style={{ borderColor: c.accent, color: c.accent }}>PAID</div>}

          {c.notes && <div className="mt-auto border-t border-neutral-200 pt-4"><div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Notes</div><div className="mt-1 whitespace-pre-line text-neutral-600">{c.notes}</div></div>}
        </div>
        </div>
      </div>
    </ToolLayout>
  )
}
