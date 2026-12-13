import { useRef } from 'react'
import '../fonts'
import { fontFamily } from '../fonts'
import { ExportButtons, Group, L, ResetButton, Seg, ToolLayout, useBusy, useToolState } from '../kit'
import { ProjectShelf } from '../projects'
import { exportNodePdf, exportNodePng, loadImage, readFileAsDataUrl } from '@/lib/download'
import { cn, uid } from '@/lib/utils'
import { IconPlus, IconTrash, IconUp, IconDown } from '@/components/Icons'

interface Entry { id: string; date: string; title: string; text: string; photo: string | null }
interface Cfg { title: string; subtitle: string; theme: 'paper' | 'night'; sort: 'manual' | 'date'; entries: Entry[] }
const e = (date: string, title: string, text: string): Entry => ({ id: uid(), date, title, text, photo: null })
const DEFAULTS: Cfg = { title: 'Our story', subtitle: 'Fifty years of memories', theme: 'paper', sort: 'date', entries: [e('1976-06-20', 'The wedding', 'A summer evening surrounded by family.'), e('1980-03-02', 'First home', 'A small apartment with a big kitchen table.'), e('1995-09-10', 'The whole family together', 'Every grandchild in one photo, finally.')] }

export default function MemoryTimeline() {
  const { state: c, set, reset, setState } = useToolState<Cfg>('memory-timeline', DEFAULTS)
  const ref = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const upd = (id: string, p: Partial<Entry>) => set('entries', c.entries.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const list = c.sort === 'date' ? [...c.entries].sort((a, b) => a.date.localeCompare(b.date)) : c.entries
  const photo = async (id: string, f?: File) => { if (!f) return; const img = await loadImage(await readFileAsDataUrl(f)); const s = Math.min(1, 1000 / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = img.width * s; cv.height = img.height * s; cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height); upd(id, { photo: cv.toDataURL('image/jpeg', 0.84) }) }
  const move = (i: number, d: number) => { const a = [...c.entries]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set('entries', a) }
  const night = c.theme === 'night'
  return (
    <ToolLayout
      wideControls
      actions={<><ExportButtons busy={busy} onPng={() => run(() => exportNodePng(ref.current!, 'memory-timeline.png', 2))} onPdf={() => run(() => exportNodePdf(ref.current!, 'memory-timeline.pdf', 2))} /><button className="btn btn-ghost btn-sm" onClick={() => print()}>Print</button><ResetButton onReset={reset} /></>}
      controls={<>
        <Group title="Timeline">
          <L label="Title"><input className="input" dir="auto" value={c.title} onChange={(ev) => set('title', ev.target.value)} /></L>
          <L label="Subtitle"><input className="input" dir="auto" value={c.subtitle} onChange={(ev) => set('subtitle', ev.target.value)} /></L>
          <Seg label="Theme" value={c.theme} onChange={(v) => set('theme', v)} options={[['paper', 'Paper'], ['night', 'Night']]} />
          <Seg label="Order" value={c.sort} onChange={(v) => set('sort', v)} options={[['date', 'By date'], ['manual', 'My order']]} />
        </Group>
        <Group title={`Memories (${c.entries.length})`}>
          {c.entries.map((x, i) => (
            <div key={x.id} className="grid gap-2 rounded-xl bg-[var(--surface-2)] p-3">
              <div className="flex gap-1.5"><input type="date" className="input !h-9 flex-1" value={x.date} onChange={(ev) => upd(x.id, { date: ev.target.value })} aria-label="Date" />{c.sort === 'manual' && <><button className="btn-icon !h-9 !w-9" onClick={() => move(i, -1)} aria-label="Move up"><IconUp /></button><button className="btn-icon !h-9 !w-9" onClick={() => move(i, 1)} aria-label="Move down"><IconDown /></button></>}<button className="btn-icon !h-9 !w-9" onClick={() => set('entries', c.entries.filter((y) => y.id !== x.id))} aria-label="Delete memory"><IconTrash /></button></div>
              <input className="input !h-9" dir="auto" placeholder="Title" value={x.title} onChange={(ev) => upd(x.id, { title: ev.target.value })} />
              <textarea className="input !text-sm" dir="auto" rows={2} placeholder="What happened" value={x.text} onChange={(ev) => upd(x.id, { text: ev.target.value })} />
              <div className="flex items-center gap-2"><label className="btn btn-ghost btn-sm cursor-pointer">{x.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" className="sr-only" onChange={(ev) => photo(x.id, ev.target.files?.[0])} /></label>{x.photo && <button className="text-xs underline" onClick={() => upd(x.id, { photo: null })}>Remove</button>}</div>
            </div>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => set('entries', [...c.entries, e(new Date().toISOString().slice(0, 10), '', '')])}><IconPlus width={16} />Add memory</button>
        </Group>
        <ProjectShelf tool="memory-timeline" current={c} onOpen={(d) => setState(d)} defaultName={c.title} />
      </>}
    >
      <div ref={ref} className={cn('print-area mx-auto max-w-[760px] px-[6%] py-14', night ? 'bg-[#0b0d14] text-[#eef0f5]' : 'bg-[#fbf8f2] text-[#2c2620]')} style={{ fontFamily: fontFamily('cormorant') }}>
        <h2 dir="auto" className="text-center text-5xl" style={{ fontFamily: fontFamily('playfair') }}>{c.title}</h2>
        {c.subtitle && <p dir="auto" className="mt-2 text-center text-xl italic opacity-70">{c.subtitle}</p>}
        <ol className="relative mt-12">
          <div aria-hidden className={cn('absolute bottom-0 left-1/2 top-0 w-px', night ? 'bg-white/20' : 'bg-black/20')} />
          {list.map((x, i) => (
            <li key={x.id} className={cn('relative mb-10 grid grid-cols-2 gap-10 break-inside-avoid')}>
              <span aria-hidden className={cn('absolute left-1/2 top-2 h-3 w-3 -translate-x-1/2 rounded-full border-2', night ? 'border-white bg-[#0b0d14]' : 'border-[#2c2620] bg-[#fbf8f2]')} />
              <div className={cn(i % 2 ? 'order-2' : 'text-right')}>
                <div className="text-sm tracking-[0.15em] opacity-60">{x.date ? new Date(x.date + 'T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase() : ''}</div>
                <div dir="auto" className="mt-1 text-2xl" style={{ fontFamily: fontFamily('playfair') }}>{x.title}</div>
                <p dir="auto" className="mt-1 text-lg leading-snug opacity-80">{x.text}</p>
              </div>
              <div className={cn(i % 2 ? 'order-1 text-right' : '')}>{x.photo && <img src={x.photo} alt="" className="inline-block max-h-48 rounded-lg object-cover shadow-md" />}</div>
            </li>
          ))}
        </ol>
      </div>
    </ToolLayout>
  )
}
