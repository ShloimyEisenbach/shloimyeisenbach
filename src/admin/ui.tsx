import { useDialog } from '@/lib/dialog'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { IconGrip, IconClose } from '@/components/Icons'
import { cn } from '@/lib/utils'

const ToastCtx = createContext<(msg: string, kind?: 'ok' | 'error') => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ id: number; msg: string; kind: 'ok' | 'error' }[]>([])
  const push = useCallback((msg: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random()
    setT((x) => [...x, { id, msg, kind }])
    setTimeout(() => setT((x) => x.filter((y) => y.id !== id)), kind === 'error' ? 7000 : 3000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed inset-x-4 bottom-24 z-[300] grid justify-items-center gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:justify-items-end" aria-live="polite">
        <AnimatePresence>{t.map((x) => (
          <motion.div key={x.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('max-w-sm rounded-2xl px-4 py-3 text-sm font-medium shadow-xl', x.kind === 'error' ? 'bg-red-600 text-white' : 'bg-[var(--fg)] text-[var(--bg)]')} role={x.kind === 'error' ? 'alert' : 'status'}>{x.msg}</motion.div>
        ))}</AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

/** Big title box that wraps onto more lines instead of running off a phone screen. */
export function TitleInput({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px` } }, [value])
  return <textarea ref={ref} rows={1} className="w-full resize-none overflow-hidden bg-transparent text-[clamp(1.6rem,7vw,2.2rem)] font-[640] leading-[1.15] tracking-[-0.04em] outline-none placeholder:text-[var(--faint)]" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} aria-label={label} />
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <label className={cn('field', className)}><span className="font-medium text-[var(--fg)]">{label}</span>{children}{hint && <span className="text-xs">{hint}</span>}</label>
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-center gap-3 text-sm">
      <span className={cn('relative h-6 w-10 rounded-full transition-colors', checked ? 'bg-[var(--fg)]' : 'bg-[var(--surface-2)]')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-[var(--bg)] shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>{label}
    </button>
  )
}

export function TagInput({ value, onChange, placeholder = 'Type and press Enter' }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('')
  const add = () => { const v = draft.trim(); if (v && !value.includes(v)) onChange([...value, v]); setDraft('') }
  return (
    <div className="input flex !h-auto min-h-[2.75rem] flex-wrap items-center gap-1.5 py-1.5">
      {value.map((t) => <span key={t} className="chip !h-7 gap-1 !text-[var(--fg)]">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}><IconClose width={12} height={12} /></button></span>)}
      <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1)) }} onBlur={add} placeholder={value.length ? '' : placeholder} className="min-w-[8rem] flex-1 bg-transparent outline-none" />
    </div>
  )
}

function SortRow({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('flex items-center gap-2', isDragging && 'relative z-10 opacity-80')}>
      <button type="button" {...attributes} {...listeners} className="cursor-grab touch-none rounded-lg p-2 muted hover:bg-[var(--surface-2)] active:cursor-grabbing" aria-label="Drag to reorder"><IconGrip /></button>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** Drag-and-drop (or keyboard: space, arrows, space) reordering. */
export function SortableList<T extends { id: string }>({ items, onReorder, render }: { items: T[]; onReorder: (items: T[]) => void; render: (item: T) => ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const end = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const from = items.findIndex((i) => i.id === e.active.id), to = items.findIndex((i) => i.id === e.over!.id)
    onReorder(arrayMove(items, from, to))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className="grid gap-1">{items.map((i) => <SortRow key={i.id} id={i.id}>{render(i)}</SortRow>)}</div>
      </SortableContext>
    </DndContext>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const dialog = useDialog<HTMLDivElement>(!!open, onClose)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[200] grid items-end p-0 sm:place-items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div ref={dialog} tabIndex={-1} role="dialog" aria-modal aria-label={title} className={cn('relative flex max-h-[92svh] w-full flex-col overflow-hidden rounded-t-[24px] bg-[var(--bg)] sm:rounded-[24px] shadow-2xl ring-1 ring-[var(--line)]', wide ? 'max-w-5xl' : 'max-w-lg')} initial={{ scale: 0.97, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97 }}>
            <div className="flex items-center justify-between border-b hairline px-6 py-4"><h2 className="font-[620] tracking-[-0.02em]">{title}</h2><button className="btn-icon" onClick={onClose} aria-label="Close"><IconClose /></button></div>
            <div className="overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6" data-lenis-prevent>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function confirmDelete(what: string) { return window.confirm(`Delete ${what}? This can’t be undone.`) }

export function StatusBadge({ status, at }: { status: string; at?: string | null }) {
  const future = status === 'scheduled' && at && new Date(at) > new Date()
  const label = status === 'draft' ? 'Draft' : future ? 'Scheduled' : 'Published'
  return <span className={cn('chip !h-6 !px-2.5 !text-xs', label === 'Published' && 'active')}>{label}</span>
}
