import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { PDFDocument, degrees } from 'pdf-lib'
import { useState } from 'react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Group, L, Seg, ToolLayout } from '../kit'
import { downloadBlob } from '@/lib/download'
import { cn, uid } from '@/lib/utils'
import { IconTrash } from '@/components/Icons'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

interface SrcFile { id: string; name: string; kind: 'pdf' | 'image'; bytes: ArrayBuffer; mime: string }
interface Page { id: string; fileId: string; index: number; rotation: number; thumb: string; selected: boolean; label: string }
const MAX_TOTAL = 300 * 1024 * 1024

async function renderThumbs(file: SrcFile): Promise<Page[]> {
  if (file.kind === 'image') {
    const url = URL.createObjectURL(new Blob([file.bytes], { type: file.mime }))
    return [{ id: uid(), fileId: file.id, index: 0, rotation: 0, thumb: url, selected: false, label: file.name }]
  }
  const doc = await pdfjs.getDocument({ data: file.bytes.slice(0) }).promise
  const pages: Page[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i)
    const vp = p.getViewport({ scale: 1 })
    const scale = 220 / vp.width
    const v = p.getViewport({ scale })
    const cv = document.createElement('canvas'); cv.width = v.width; cv.height = v.height
    await p.render({ canvasContext: cv.getContext('2d')!, viewport: v, canvas: cv } as never).promise
    pages.push({ id: uid(), fileId: file.id, index: i - 1, rotation: 0, thumb: cv.toDataURL('image/jpeg', 0.7), selected: false, label: `${file.name} · ${i}` })
  }
  await doc.cleanup?.()
  return pages
}

async function build(pages: Page[], files: SrcFile[], pageSize: 'fit' | 'a4' | 'letter'): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  const cache = new Map<string, PDFDocument>()
  for (const pg of pages) {
    const f = files.find((x) => x.id === pg.fileId)!
    if (f.kind === 'pdf') {
      let src = cache.get(f.id)
      if (!src) { src = await PDFDocument.load(f.bytes, { ignoreEncryption: true }); cache.set(f.id, src) }
      const [copied] = await out.copyPages(src, [pg.index])
      copied.setRotation(degrees((copied.getRotation().angle + pg.rotation) % 360))
      out.addPage(copied)
    } else {
      const img = f.mime === 'image/png' ? await out.embedPng(f.bytes) : await out.embedJpg(await toJpeg(f))
      const [pw, ph] = pageSize === 'a4' ? [595.28, 841.89] : pageSize === 'letter' ? [612, 792] : [img.width * 0.75, img.height * 0.75]
      const page = out.addPage([pw, ph])
      const s = Math.min((pw - (pageSize === 'fit' ? 0 : 36)) / img.width, (ph - (pageSize === 'fit' ? 0 : 36)) / img.height)
      page.drawImage(img, { x: (pw - img.width * s) / 2, y: (ph - img.height * s) / 2, width: img.width * s, height: img.height * s })
      if (pg.rotation) page.setRotation(degrees(pg.rotation))
    }
  }
  return out.save()
}
async function toJpeg(f: SrcFile): Promise<ArrayBuffer> {
  if (f.mime === 'image/jpeg') return f.bytes
  const bmp = await createImageBitmap(new Blob([f.bytes], { type: f.mime }))
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height
  const ctx = cv.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(bmp, 0, 0)
  return (await new Promise<Blob>((r) => cv.toBlob((b) => r(b!), 'image/jpeg', 0.92))).arrayBuffer()
}
const save = (bytes: Uint8Array, name: string) => downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name)

function Thumb({ p, n, onToggle, onRotate, onDelete }: { p: Page; n: number; onToggle: () => void; onRotate: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('group relative rounded-xl p-2 transition-colors', p.selected ? 'bg-[var(--fg)]/10 ring-2 ring-[var(--fg)]' : 'hover:bg-[var(--surface-2)]', isDragging && 'z-10 opacity-80')}>
      <div {...attributes} {...listeners} className="cursor-grab touch-none active:cursor-grabbing" aria-label={`Page ${n}, drag to reorder`}>
        <div className="grid aspect-[3/4] place-items-center overflow-hidden rounded-md bg-white shadow-sm"><img src={p.thumb} alt="" className="max-h-full max-w-full transition-transform" style={{ transform: `rotate(${p.rotation}deg)` }} draggable={false} /></div>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-1">
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={p.selected} onChange={onToggle} />{n}</label>
        <span className="flex gap-0.5 opacity-60 group-hover:opacity-100"><button className="h-7 w-7 rounded-md text-sm hover:bg-[var(--surface-2)]" onClick={onRotate} aria-label={`Rotate page ${n}`}>⟳</button><button className="grid h-7 w-7 place-items-center rounded-md hover:bg-[var(--surface-2)]" onClick={onDelete} aria-label={`Remove page ${n}`}><IconTrash width={14} /></button></span>
      </div>
    </div>
  )
}

export default function PdfStudio() {
  const [files, setFiles] = useState<SrcFile[]>([])
  const [pages, setPages] = useState<Page[]>([])
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [ranges, setRanges] = useState('')
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('fit')
  const [name, setName] = useState('document')
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const add = async (list: FileList) => {
    setErr('')
    const total = files.reduce((s, f) => s + f.bytes.byteLength, 0) + Array.from(list).reduce((s, f) => s + f.size, 0)
    if (total > MAX_TOTAL) return setErr('That’s more than 300 MB in total — your browser may run out of memory. Work in smaller batches.')
    for (const f of Array.from(list)) {
      const kind = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') ? 'pdf' : f.type.startsWith('image/') ? 'image' : null
      if (!kind) { setErr(`${f.name} isn’t a PDF or image.`); continue }
      setBusy(`Reading ${f.name}…`)
      const file: SrcFile = { id: uid(), name: f.name.replace(/\.[^.]+$/, ''), kind, bytes: await f.arrayBuffer(), mime: f.type || 'application/pdf' }
      try { const ps = await renderThumbs(file); setFiles((x) => [...x, file]); setPages((x) => [...x, ...ps]); if (!files.length) setName(file.name) }
      catch (e) { setErr(`${f.name}: ${(e as Error).message.includes('password') ? 'this PDF is password-protected.' : 'couldn’t be read.'}`) }
    }
    setBusy('')
  }
  const run = async (label: string, fn: () => Promise<void>) => { setBusy(label); setErr(''); try { await fn() } catch (e) { setErr((e as Error).message) } finally { setBusy('') } }
  const selected = pages.filter((p) => p.selected)
  const end = (e: DragEndEvent) => { if (e.over && e.active.id !== e.over.id) setPages((ps) => arrayMove(ps, ps.findIndex((p) => p.id === e.active.id), ps.findIndex((p) => p.id === e.over!.id))) }
  const parseRanges = (s: string) => s.split(',').map((r) => r.trim()).filter(Boolean).map((r) => { const [a, b] = r.split('-').map((x) => parseInt(x)); return [a, b || a] as [number, number] }).filter(([a, b]) => a >= 1 && b >= a && b <= pages.length)
  return (
    <ToolLayout
      actions={<>
        <label className="btn btn-primary btn-sm cursor-pointer">Add PDFs or images<input type="file" accept="application/pdf,image/*" multiple className="sr-only" onChange={(e) => { e.target.files && add(e.target.files); e.target.value = '' }} /></label>
        {pages.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => { setFiles([]); setPages([]) }}>Clear all</button>}
        {busy && <span className="text-sm muted" role="status">{busy}</span>}
      </>}
      controls={<>
        <Group title="Selection">
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => setPages((p) => p.map((x) => ({ ...x, selected: true })))}>Select all</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setPages((p) => p.map((x) => ({ ...x, selected: false })))}>Select none</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost btn-sm" disabled={!selected.length} onClick={() => setPages((p) => p.map((x) => (x.selected ? { ...x, rotation: (x.rotation + 90) % 360 } : x)))}>Rotate selected</button>
            <button className="btn btn-ghost btn-sm" disabled={!selected.length} onClick={() => setPages((p) => p.filter((x) => !x.selected))}>Remove selected</button>
          </div>
          <p className="text-xs muted">{pages.length} pages · {selected.length} selected. Drag pages to reorder.</p>
        </Group>
        <Group title="Save">
          <L label="File name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></L>
          <L label="Image page size"><Seg label="Page size" value={pageSize} onChange={setPageSize} options={[['fit', 'Fit image'], ['a4', 'A4'], ['letter', 'Letter']]} /></L>
          <button className="btn btn-primary" disabled={!pages.length || !!busy} onClick={() => run('Building PDF…', async () => save(await build(pages, files, pageSize), `${name || 'document'}.pdf`))}>{files.length > 1 ? 'Merge & download' : 'Download PDF'}</button>
          <button className="btn btn-ghost" disabled={!selected.length || !!busy} onClick={() => run('Extracting…', async () => save(await build(selected, files, pageSize), `${name}-pages.pdf`))}>Extract selected pages</button>
        </Group>
        <Group title="Split">
          <button className="btn btn-ghost btn-sm" disabled={!pages.length || !!busy} onClick={() => run('Splitting…', async () => { for (let i = 0; i < pages.length; i++) { save(await build([pages[i]], files, pageSize), `${name}-page-${i + 1}.pdf`); await new Promise((r) => setTimeout(r, 300)) } })}>Every page as its own PDF</button>
          <L label="Or by ranges, e.g. 1-3, 4-6, 7"><input className="input" value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="1-3, 4-6" /></L>
          <button className="btn btn-ghost btn-sm" disabled={!parseRanges(ranges).length || !!busy} onClick={() => run('Splitting…', async () => { for (const [a, b] of parseRanges(ranges)) { save(await build(pages.slice(a - 1, b), files, pageSize), `${name}-${a}-${b}.pdf`); await new Promise((r) => setTimeout(r, 300)) } })}>Split by ranges</button>
        </Group>
        <p className="text-xs muted">Your documents are processed entirely in this browser and never uploaded.</p>
      </>}
    >
      {err && <p role="alert" className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-500">{err}</p>}
      {!pages.length ? (
        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }} className="tile grid min-h-[420px] cursor-pointer place-items-center rounded-[28px] border-2 border-dashed hairline p-8 text-center">
          <input type="file" accept="application/pdf,image/*" multiple className="sr-only" onChange={(e) => e.target.files && add(e.target.files)} />
          <div><div className="text-5xl">⎘</div><p className="mt-4 text-lg">Drop PDFs or images here</p><p className="muted">Merge, split, reorder, rotate and extract — or turn photos into a PDF.</p></div>
        </label>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
          <SortableContext items={pages.map((p) => p.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
              {pages.map((p, i) => <Thumb key={p.id} p={p} n={i + 1} onToggle={() => setPages((ps) => ps.map((x) => (x.id === p.id ? { ...x, selected: !x.selected } : x)))} onRotate={() => setPages((ps) => ps.map((x) => (x.id === p.id ? { ...x, rotation: (x.rotation + 90) % 360 } : x)))} onDelete={() => setPages((ps) => ps.filter((x) => x.id !== p.id))} />)}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </ToolLayout>
  )
}
