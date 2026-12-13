import { useEffect, useRef, useState } from 'react'
import { Group, L, ResetButton, Seg, ToolLayout, useToolState } from '../kit'
import { downloadBlob, loadImage, readFileAsDataUrl } from '@/lib/download'
import { cn } from '@/lib/utils'

type Cell = [number, number, number, number]
const LAYOUTS: Record<string, Cell[]> = {
  'grid-2x2': [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]],
  'grid-3x3': Array.from({ length: 9 }, (_, i) => [(i % 3) / 3, Math.floor(i / 3) / 3, 1 / 3, 1 / 3] as Cell),
  'hero-2': [[0, 0, 1, .6], [0, .6, .5, .4], [.5, .6, .5, .4]],
  'hero-3': [[0, 0, .66, 1], [.66, 0, .34, 1 / 3], [.66, 1 / 3, .34, 1 / 3], [.66, 2 / 3, .34, 1 / 3]],
  'pair': [[0, 0, .5, 1], [.5, 0, .5, 1]],
  'strip-3': [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]],
  'mosaic': [[0, 0, .5, .62], [.5, 0, .5, .38], [.5, .38, .5, .62], [0, .62, .5, .38]],
}
const RATIOS: Record<string, number> = { '1:1': 1, '4:5': 4 / 5, '3:2': 3 / 2, '16:9': 16 / 9, '9:16': 9 / 16 }
interface Slot { src: string | null; zoom: number; ox: number; oy: number }
interface Cfg { layout: string; ratio: string; gap: number; radius: number; bg: string; format: 'jpeg' | 'png'; width: number }
const DEFAULTS: Cfg = { layout: 'hero-3', ratio: '4:5', gap: 12, radius: 8, bg: '#ffffff', format: 'jpeg', width: 3000 }

function draw(ctx: CanvasRenderingContext2D, W: number, H: number, c: Cfg, slots: Slot[], imgs: (HTMLImageElement | null)[], sel: number | null, scale: number) {
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, W, H)
  const g = c.gap * scale, r = c.radius * scale
  LAYOUTS[c.layout].forEach(([x, y, w, h], i) => {
    let cx = x * W + g / 2, cy = y * H + g / 2, cw = w * W - g, ch = h * H - g
    if (x < 0.001) { cx += g / 2; cw -= g / 2 }
    if (x + w > 0.999) cw -= g / 2
    if (y < 0.001) { cy += g / 2; ch -= g / 2 }
    if (y + h > 0.999) ch -= g / 2
    ctx.save(); ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.clip()
    const s = slots[i], img = imgs[i]
    if (img && s) {
      const base = Math.max(cw / img.width, ch / img.height) * s.zoom
      const iw = img.width * base, ih = img.height * base
      const maxX = (iw - cw) / 2, maxY = (ih - ch) / 2
      ctx.drawImage(img, cx + (cw - iw) / 2 + s.ox * maxX, cy + (ch - ih) / 2 + s.oy * maxY, iw, ih)
    } else { ctx.fillStyle = 'rgba(128,128,128,0.15)'; ctx.fillRect(cx, cy, cw, ch); ctx.fillStyle = 'rgba(128,128,128,0.8)'; ctx.font = `${14 * scale}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('Add photo', cx + cw / 2, cy + ch / 2) }
    ctx.restore()
    if (sel === i) { ctx.strokeStyle = '#0a84ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.stroke() }
  })
}

export default function Collage() {
  const { state: c, set, reset } = useToolState<Cfg>('collage', DEFAULTS)
  const [slots, setSlots] = useState<Slot[]>([])
  const [imgs, setImgs] = useState<(HTMLImageElement | null)[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const pending = useRef<number>(0)
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const cells = LAYOUTS[c.layout]
  const ratio = RATIOS[c.ratio]
  useEffect(() => { Promise.all(slots.map((s) => (s?.src ? loadImage(s.src) : Promise.resolve(null)))).then(setImgs) }, [slots.map((s) => s?.src).join('|')])
  useEffect(() => {
    const el = cv.current!; const W = el.clientWidth, H = W / ratio, dpr = Math.min(2, devicePixelRatio)
    el.width = W * dpr; el.height = H * dpr; el.style.height = H + 'px'
    const ctx = el.getContext('2d')!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    draw(ctx, W, H, c, slots, imgs, sel, W / 1000)
  })
  const hit = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
    return cells.findIndex(([x, y, w, h]) => px >= x && px <= x + w && py >= y && py <= y + h)
  }
  const addFiles = async (files: FileList, start: number) => {
    const next = [...slots]
    let i = start
    for (const f of Array.from(files)) {
      while (i < cells.length && next[i]?.src && i !== start) i++
      if (i >= cells.length) break
      const img = await loadImage(await readFileAsDataUrl(f)); const s = Math.min(1, 2400 / Math.max(img.width, img.height))
      const k = document.createElement('canvas'); k.width = img.width * s; k.height = img.height * s; k.getContext('2d')!.drawImage(img, 0, 0, k.width, k.height)
      next[i] = { src: k.toDataURL('image/jpeg', 0.9), zoom: 1, ox: 0, oy: 0 }; i++
    }
    setSlots(next)
  }
  const exportImg = async () => {
    const W = c.width, H = Math.round(W / ratio)
    const k = document.createElement('canvas'); k.width = W; k.height = H
    draw(k.getContext('2d')!, W, H, c, slots, imgs, null, W / 1000)
    k.toBlob((b) => b && downloadBlob(b, `collage.${c.format === 'jpeg' ? 'jpg' : 'png'}`), `image/${c.format}`, 0.92)
  }
  const s = sel !== null ? slots[sel] : null
  const updSel = (p: Partial<Slot>) => setSlots((x) => x.map((y, i) => (i === sel ? { ...y, ...p } : y)))
  return (
    <ToolLayout
      actions={<><button className="btn btn-primary btn-sm" onClick={exportImg} disabled={!slots.some((x) => x?.src)}>Download {c.width}px {c.format.toUpperCase()}</button><button className="btn btn-ghost btn-sm" onClick={() => { pending.current = 0; file.current?.click() }}>Add photos</button><ResetButton onReset={() => { reset(); setSlots([]); setSel(null) }} /></>}
      controls={<>
        <Group title="Layout"><div className="grid grid-cols-4 gap-2">{Object.entries(LAYOUTS).map(([k, cs]) => (
          <button key={k} onClick={() => set('layout', k)} aria-label={`Layout ${k}`} aria-pressed={c.layout === k} className={cn('relative aspect-square rounded-lg bg-[var(--surface-2)] ring-1', c.layout === k ? 'ring-2 ring-[var(--fg)]' : 'ring-transparent')}>
            {cs.map(([x, y, w, h], i) => <span key={i} className="absolute rounded-[2px] bg-[var(--faint)]" style={{ left: `${x * 100 + 4}%`, top: `${y * 100 + 4}%`, width: `${w * 100 - 8}%`, height: `${h * 100 - 8}%` }} />)}
          </button>))}</div>
          <L label="Shape"><Seg label="Aspect ratio" value={c.ratio} onChange={(v) => set('ratio', v)} options={Object.keys(RATIOS).map((k) => [k, k]) as [string, string][]} /></L>
        </Group>
        <Group title="Style">
          <L label={`Spacing: ${c.gap}`}><input type="range" min={0} max={40} value={c.gap} onChange={(e) => set('gap', Number(e.target.value))} /></L>
          <L label={`Rounded corners: ${c.radius}`}><input type="range" min={0} max={60} value={c.radius} onChange={(e) => set('radius', Number(e.target.value))} /></L>
          <L label="Background"><input type="color" className="input" value={c.bg} onChange={(e) => set('bg', e.target.value)} /></L>
        </Group>
        {s?.src && <Group title="Selected photo">
          <L label={`Zoom: ${s.zoom.toFixed(2)}×`}><input type="range" min={1} max={3} step={0.01} value={s.zoom} onChange={(e) => updSel({ zoom: Number(e.target.value) })} /></L>
          <p className="text-xs muted">Drag the photo to choose which part shows.</p>
          <div className="flex gap-2"><button className="btn btn-ghost btn-sm" onClick={() => { pending.current = sel!; file.current?.click() }}>Replace</button><button className="btn btn-ghost btn-sm" onClick={() => updSel({ src: null })}>Remove</button></div>
        </Group>}
        <Group title="Export"><Seg label="Format" value={c.format} onChange={(v) => set('format', v)} options={[['jpeg', 'JPEG'], ['png', 'PNG']]} /><L label="Width"><select className="input" value={c.width} onChange={(e) => set('width', Number(e.target.value))}><option value={1080}>1080 px (social)</option><option value={2000}>2000 px</option><option value={3000}>3000 px (print)</option><option value={4500}>4500 px</option></select></L></Group>
        <p className="text-xs muted">Photos are processed in your browser and never uploaded.</p>
      </>}
    >
      <input ref={file} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files, pending.current); e.target.value = '' }} />
      <canvas ref={cv} className="w-full touch-none rounded-xl shadow-[0_30px_80px_-30px_rgb(0_0_0/0.4)]" style={{ cursor: s?.src ? 'grab' : 'pointer' }}
        onPointerDown={(e) => { const i = hit(e); if (i < 0) return; setSel(i); if (!slots[i]?.src) { pending.current = i; file.current?.click(); return } drag.current = { x: e.clientX, y: e.clientY, ox: slots[i].ox, oy: slots[i].oy }; (e.target as Element).setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (!drag.current || sel === null) return; const r = cv.current!.getBoundingClientRect(); const [, , w, h] = cells[sel]; const dx = (e.clientX - drag.current.x) / (r.width * w) * 2, dy = (e.clientY - drag.current.y) / (r.height * h) * 2; updSel({ ox: Math.max(-1, Math.min(1, drag.current.ox + dx)), oy: Math.max(-1, Math.min(1, drag.current.oy + dy)) }) }}
        onPointerUp={() => { drag.current = null }} role="img" aria-label="Collage preview. Click a frame to add a photo." />
    </ToolLayout>
  )
}
