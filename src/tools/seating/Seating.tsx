import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { useLayoutEffect, useRef, useState } from 'react'
import { Group, L, ResetButton, ToolLayout, useBusy, useToolState } from '../kit'
import { ProjectShelf } from '../projects'
import { exportNodePng, downloadText } from '@/lib/download'
import { cn, uid } from '@/lib/utils'
import { IconPlus, IconTrash } from '@/components/Icons'

interface Table { id: string; name: string; shape: 'round' | 'rect'; seats: number; x: number; y: number }
interface Guest { id: string; name: string; group: string; table: string | null }
interface Plan { title: string; tables: Table[]; guests: Guest[] }
const W = 1200, H = 760
const t = (n: number, shape: Table['shape'], x: number, y: number, seats = 10): Table => ({ id: uid(), name: `Table ${n}`, shape, seats, x, y })
const DEFAULTS: Plan = {
  title: 'Seating plan',
  tables: [t(1, 'rect', 600, 110, 12), t(2, 'round', 260, 330), t(3, 'round', 600, 360), t(4, 'round', 940, 330), t(5, 'round', 420, 590), t(6, 'round', 780, 590)],
  guests: ['Levi family', 'Cohen family', 'Rabbi Katz', 'Mrs. Katz', 'Yaakov', 'Rochel', 'Shimon', 'Malka', 'Aharon', 'Esther'].map((name) => ({ id: uid(), name, group: '', table: null })),
}
const size = (tb: Table) => (tb.shape === 'round' ? { w: 150 + tb.seats * 3, h: 150 + tb.seats * 3 } : { w: Math.max(200, tb.seats * 26), h: 110 })

function GuestChip({ g, compact }: { g: Guest; compact?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: 'guest:' + g.id })
  return (
    <span ref={setNodeRef} {...listeners} {...attributes} style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 } : undefined}
      className={cn('inline-flex cursor-grab touch-none select-none items-center rounded-full bg-[var(--bg)] font-medium shadow-sm ring-1 ring-[var(--line)] active:cursor-grabbing', compact ? 'h-6 px-2 text-[11px]' : 'h-8 px-3 text-sm', isDragging && 'opacity-70 shadow-xl')}>{g.name}</span>
  )
}

function TableView({ tb, guests, scale, onRemoveGuest }: { tb: Table; guests: Guest[]; scale: number; onRemoveGuest: (id: string) => void }) {
  const drag = useDraggable({ id: 'table:' + tb.id })
  const drop = useDroppable({ id: 'drop:' + tb.id })
  const s = size(tb), full = guests.length >= tb.seats
  const tr = drag.transform ? { x: drag.transform.x / scale, y: drag.transform.y / scale } : { x: 0, y: 0 }
  return (
    <div ref={drop.setNodeRef} className="absolute" style={{ left: tb.x - s.w / 2 + tr.x, top: tb.y - s.h / 2 + tr.y, width: s.w, height: s.h, zIndex: drag.isDragging ? 40 : 1 }}>
      <div className={cn('relative flex h-full w-full flex-col items-center justify-center border-2 bg-[var(--surface)] p-3 text-center transition-colors', tb.shape === 'round' ? 'rounded-full' : 'rounded-2xl', drop.isOver ? (full ? 'border-red-500' : 'border-[var(--fg)] bg-[var(--surface-2)]') : 'border-[var(--line)]')}>
        <button ref={drag.setNodeRef} {...drag.listeners} {...drag.attributes} className="mb-1 cursor-move touch-none rounded-md px-2 text-[13px] font-[650]" aria-label={`Move ${tb.name}`}>{tb.name} <span className={cn('font-normal', full ? 'text-red-500' : 'muted')}>{guests.length}/{tb.seats}</span></button>
        <div className="flex max-h-[70%] flex-wrap justify-center gap-1 overflow-hidden">{guests.map((g) => <span key={g.id} className="group relative"><GuestChip g={g} compact /><button className="absolute -right-1 -top-1 hidden h-4 w-4 rounded-full bg-[var(--fg)] text-[9px] leading-none text-[var(--bg)] group-hover:block" onClick={() => onRemoveGuest(g.id)} aria-label={`Unseat ${g.name}`}>×</button></span>)}</div>
      </div>
    </div>
  )
}

export default function Seating() {
  const { state: p, set, reset, setState } = useToolState<Plan>('seating', DEFAULTS)
  const floor = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [paste, setPaste] = useState('')
  const [warn, setWarn] = useState('')
  const { busy, run } = useBusy()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }))
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => setScale(Math.min(1, (wrap.current?.clientWidth || W) / W)))
    ro.observe(wrap.current!); return () => ro.disconnect()
  }, [])
  const unassigned = useDroppable({ id: 'drop:none' })
  const end = (e: DragEndEvent) => {
    const [kind, id] = String(e.active.id).split(':')
    if (kind === 'table') {
      set('tables', p.tables.map((tb) => (tb.id === id ? { ...tb, x: Math.max(60, Math.min(W - 60, tb.x + e.delta.x / scale)), y: Math.max(60, Math.min(H - 60, tb.y + e.delta.y / scale)) } : tb)))
    } else if (kind === 'guest' && e.over) {
      const target = String(e.over.id).slice(5)
      if (target === 'none') return set('guests', p.guests.map((g) => (g.id === id ? { ...g, table: null } : g)))
      const tb = p.tables.find((x) => x.id === target)!
      const count = p.guests.filter((g) => g.table === target && g.id !== id).length
      if (count >= tb.seats) { setWarn(`${tb.name} is full (${tb.seats} seats).`); setTimeout(() => setWarn(''), 2500); return }
      set('guests', p.guests.map((g) => (g.id === id ? { ...g, table: target } : g)))
    }
  }
  const addGuests = (text: string) => {
    const rows = text.split(/\r?\n/).map((l) => l.split(/[,\t]/).map((s) => s.trim().replace(/^"|"$/g, ''))).filter((r) => r[0] && !/^name$/i.test(r[0]))
    set('guests', [...p.guests, ...rows.map(([name, group]) => ({ id: uid(), name, group: group || '', table: null }))]); setPaste('')
  }
  const free = p.guests.filter((g) => !g.table)
  const seated = p.guests.length - free.length
  const csv = () => downloadText(['Table,Guest,Group', ...p.tables.flatMap((tb) => p.guests.filter((g) => g.table === tb.id).map((g) => [tb.name, g.name, g.group].map((v) => JSON.stringify(v)).join(','))), ...free.map((g) => ['Unseated', g.name, g.group].map((v) => JSON.stringify(v)).join(','))].join('\n'), 'seating.csv', 'text/csv')
  return (
    <DndContext sensors={sensors} onDragEnd={end}>
      <ToolLayout
        actions={<>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => exportNodePng(floor.current!, 'seating-chart.png', 2))}>Download chart</button>
          <button className="btn btn-ghost btn-sm" onClick={csv}>Export CSV</button>
          <button className="btn btn-ghost btn-sm" onClick={() => print()}>Print list</button>
          <ResetButton onReset={reset} />
        </>}
        controls={<>
          <L label="Plan name"><input className="input" value={p.title} onChange={(e) => set('title', e.target.value)} /></L>
          <Group title={`Tables (${p.tables.length})`}>
            {p.tables.map((tb) => (
              <div key={tb.id} className="grid grid-cols-[1fr_84px_64px_auto] items-center gap-1.5">
                <input className="input !h-9" value={tb.name} onChange={(e) => set('tables', p.tables.map((x) => (x.id === tb.id ? { ...x, name: e.target.value } : x)))} aria-label="Table name" />
                <select className="input !h-9 !px-2" value={tb.shape} onChange={(e) => set('tables', p.tables.map((x) => (x.id === tb.id ? { ...x, shape: e.target.value as Table['shape'] } : x)))} aria-label="Shape"><option value="round">Round</option><option value="rect">Long</option></select>
                <input type="number" min={1} max={40} className="input !h-9 !px-2" value={tb.seats} onChange={(e) => set('tables', p.tables.map((x) => (x.id === tb.id ? { ...x, seats: Math.max(1, Math.min(40, Number(e.target.value))) } : x)))} aria-label="Seats" />
                <button className="btn-icon !h-8 !w-8" aria-label={`Delete ${tb.name}`} onClick={() => setState({ ...p, tables: p.tables.filter((x) => x.id !== tb.id), guests: p.guests.map((g) => (g.table === tb.id ? { ...g, table: null } : g)) })}><IconTrash /></button>
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" onClick={() => set('tables', [...p.tables, t(p.tables.length + 1, 'round', W / 2, H / 2)])}><IconPlus width={16} />Add table</button>
          </Group>
          <Group title="Add guests">
            <textarea className="input" rows={3} placeholder={'One per line, or “Name, Group”'} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <div className="flex gap-2"><button className="btn btn-ghost btn-sm flex-1" disabled={!paste.trim()} onClick={() => addGuests(paste)}>Add</button><label className="btn btn-ghost btn-sm cursor-pointer">Import CSV<input type="file" accept=".csv,.txt" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) addGuests(await f.text()) }} /></label></div>
          </Group>
          <ProjectShelf tool="seating" current={p} onOpen={(d) => setState(d)} defaultName={p.title} />
        </>}
      >
        <div className="grid gap-4">
          <div ref={unassigned.setNodeRef} className={cn('tile min-h-[72px] rounded-[20px] p-4 transition-colors', unassigned.isOver && 'bg-[var(--surface-2)]')}>
            <div className="mb-2 flex justify-between text-sm"><span className="font-medium">Not seated yet ({free.length})</span><span className="muted">{seated} of {p.guests.length} seated · drag names onto tables</span></div>
            <div className="flex flex-wrap gap-1.5">{free.map((g) => <span key={g.id} className="group relative"><GuestChip g={g} /><button className="absolute -right-1 -top-1 hidden h-4 w-4 rounded-full bg-red-500 text-[9px] text-white group-hover:block" aria-label={`Remove ${g.name}`} onClick={() => set('guests', p.guests.filter((x) => x.id !== g.id))}>×</button></span>)}{!free.length && <span className="text-sm muted">Everyone has a seat.</span>}</div>
          </div>
          {warn && <p role="alert" className="text-sm text-red-500">{warn}</p>}
          <div ref={wrap} className="w-full overflow-hidden rounded-[24px] border hairline" style={{ height: H * scale }}>
            <div ref={floor} className="relative origin-top-left bg-[var(--bg)]" style={{ width: W, height: H, transform: `scale(${scale})`, backgroundImage: 'radial-gradient(var(--line) 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
              <div className="absolute left-5 top-4 text-sm font-[620]">{p.title}</div>
              {p.tables.map((tb) => <TableView key={tb.id} tb={tb} guests={p.guests.filter((g) => g.table === tb.id)} scale={scale} onRemoveGuest={(id) => set('guests', p.guests.map((g) => (g.id === id ? { ...g, table: null } : g)))} />)}
            </div>
          </div>
          <div className="hidden print:block">
            <h2 className="mb-4 text-2xl font-bold">{p.title}</h2>
            <div className="columns-2 gap-8">{p.tables.map((tb) => <div key={tb.id} className="mb-5 break-inside-avoid"><h3 className="font-bold">{tb.name}</h3><ul>{p.guests.filter((g) => g.table === tb.id).map((g) => <li key={g.id}>{g.name}</li>)}</ul></div>)}</div>
          </div>
        </div>
      </ToolLayout>
    </DndContext>
  )
}
