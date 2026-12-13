import { useEffect, useMemo, useRef, useState } from 'react'
import { Group, L, ResetButton, Seg, ToolLayout, useToolState } from '../kit'
import { downloadBlob, loadImage } from '@/lib/download'
import { fmtBytes } from './bytes'
import { cn } from '@/lib/utils'

type Fmt = 'jpeg' | 'png' | 'webp'
type Pos = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br' | 'tile'
interface Cfg { rotate: 0 | 90 | 180 | 270; flipH: boolean; flipV: boolean; resizeMode: 'none' | 'max' | 'exact' | 'percent'; w: number; h: number; lock: boolean; pct: number; format: Fmt; quality: number; text: string; textSize: number; textColor: string; textOpacity: number; pos: Pos; aspect: string }
const DEFAULTS: Cfg = { rotate: 0, flipH: false, flipV: false, resizeMode: 'max', w: 1920, h: 1920, lock: true, pct: 50, format: 'webp', quality: 82, text: '', textSize: 5, textColor: '#ffffff', textOpacity: 70, pos: 'br', aspect: 'free' }
interface Src { name: string; size: number; img: HTMLImageElement; url: string }
type Crop = { x: number; y: number; w: number; h: number } | null
const ASPECTS: Record<string, number | null> = { free: null, '1:1': 1, '4:5': 0.8, '3:2': 1.5, '16:9': 16 / 9, '9:16': 9 / 16 }

async function process(src: Src, c: Cfg, crop: Crop): Promise<Blob> {
  const img = src.img
  const cr = crop ? { x: crop.x * img.width, y: crop.y * img.height, w: crop.w * img.width, h: crop.h * img.height } : { x: 0, y: 0, w: img.width, h: img.height }
  const rot = c.rotate % 180 !== 0
  let ow = rot ? cr.h : cr.w, oh = rot ? cr.w : cr.h
  if (c.resizeMode === 'max') { const s = Math.min(1, c.w / ow, c.h / oh); ow *= s; oh *= s }
  else if (c.resizeMode === 'percent') { ow *= c.pct / 100; oh *= c.pct / 100 }
  else if (c.resizeMode === 'exact') { if (c.lock) { const s = c.w / ow; ow = c.w; oh *= s } else { ow = c.w; oh = c.h } }
  ow = Math.max(1, Math.round(ow)); oh = Math.max(1, Math.round(oh))
  const cv = document.createElement('canvas'); cv.width = ow; cv.height = oh
  const ctx = cv.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  if (c.format === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ow, oh) }
  ctx.save(); ctx.translate(ow / 2, oh / 2); ctx.rotate((c.rotate * Math.PI) / 180); ctx.scale(c.flipH ? -1 : 1, c.flipV ? -1 : 1)
  const dw = rot ? oh : ow, dh = rot ? ow : oh
  ctx.drawImage(img, cr.x, cr.y, cr.w, cr.h, -dw / 2, -dh / 2, dw, dh); ctx.restore()
  if (c.text) {
    const fs = Math.max(10, (Math.min(ow, oh) * c.textSize) / 100)
    ctx.font = `600 ${fs}px "Inter Variable", system-ui, sans-serif`; ctx.fillStyle = c.textColor; ctx.globalAlpha = c.textOpacity / 100
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = fs / 6
    if (c.pos === 'tile') {
      ctx.save(); ctx.translate(ow / 2, oh / 2); ctx.rotate(-Math.PI / 6); ctx.textAlign = 'center'
      const tw = ctx.measureText(c.text).width + fs * 3
      for (let y = -oh; y < oh; y += fs * 4) for (let x = -ow; x < ow; x += tw) ctx.fillText(c.text, x + ((y / (fs * 4)) % 2) * tw / 2, y)
      ctx.restore()
    } else {
      const m = fs * 0.8, [v, hz] = [c.pos[0], c.pos[1]]
      ctx.textAlign = hz === 'l' ? 'left' : hz === 'r' ? 'right' : 'center'; ctx.textBaseline = v === 't' ? 'top' : v === 'b' ? 'bottom' : 'middle'
      ctx.fillText(c.text, hz === 'l' ? m : hz === 'r' ? ow - m : ow / 2, v === 't' ? m : v === 'b' ? oh - m : oh / 2)
    }
    ctx.globalAlpha = 1
  }
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Your browser could not encode this format'))), `image/${c.format}`, c.quality / 100))
}

export default function ImageStudio() {
  const { state: c, set, reset } = useToolState<Cfg>('image-studio', DEFAULTS)
  const [srcs, setSrcs] = useState<Src[]>([])
  const [sel, setSel] = useState(0)
  const [crop, setCrop] = useState<Crop>(null)
  const [out, setOut] = useState<{ url: string; size: number; w: number; h: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const dragStart = useRef<{ x: number; y: number } | null>(null)
  const src = srcs[sel]
  const add = async (files: FileList) => {
    const loaded: Src[] = []
    for (const f of Array.from(files)) { if (!f.type.startsWith('image/')) continue; const url = URL.createObjectURL(f); try { loaded.push({ name: f.name, size: f.size, img: await loadImage(url), url }) } catch { /* unsupported */ } }
    setSrcs((s) => [...s, ...loaded]); setCrop(null)
  }
  useEffect(() => {
    if (!src) { setOut(null); return }
    let live = true
    const t = setTimeout(async () => {
      try { const b = await process(src, c, crop); if (!live) return; const url = URL.createObjectURL(b); const im = await loadImage(url); setOut((o) => { if (o) URL.revokeObjectURL(o.url); return { url, size: b.size, w: im.width, h: im.height } }) } catch { /* */ }
    }, 180)
    return () => { live = false; clearTimeout(t) }
  }, [src, c, crop])
  const ext = c.format === 'jpeg' ? 'jpg' : c.format
  const base = (n: string) => n.replace(/\.[^.]+$/, '')
  const downloadAll = async () => {
    setBusy(true)
    for (const s of srcs) { downloadBlob(await process(s, c, s === src ? crop : null), `${base(s.name)}-edited.${ext}`); await new Promise((r) => setTimeout(r, 350)) }
    setBusy(false)
  }
  const pt = (e: React.PointerEvent) => { const r = stage.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) } }
  const aspect = ASPECTS[c.aspect]
  const applyAspect = useMemo(() => (a: { x: number; y: number }, b: { x: number; y: number }) => {
    let w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y)
    if (aspect && src) { const ratio = aspect * (src.img.height / src.img.width); if (w / h > ratio) w = h * ratio; else h = w / ratio }
    return { x: b.x < a.x ? a.x - w : a.x, y: b.y < a.y ? a.y - h : a.y, w, h }
  }, [aspect, src])
  return (
    <ToolLayout
      actions={<>
        <label className="btn btn-primary btn-sm cursor-pointer">Add images<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files && add(e.target.files)} /></label>
        <button className="btn btn-ghost btn-sm" disabled={!out} onClick={async () => src && downloadBlob(await process(src, c, crop), `${base(src.name)}-edited.${ext}`)}>Download</button>
        {srcs.length > 1 && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={downloadAll}>{busy ? 'Processing…' : `Download all ${srcs.length}`}</button>}
        <ResetButton onReset={() => { reset(); setCrop(null) }} />
      </>}
      controls={<>
        <Group title="Crop & rotate">
          <Seg label="Crop shape" value={c.aspect} onChange={(v) => { set('aspect', v); setCrop(null) }} options={Object.keys(ASPECTS).map((k) => [k, k === 'free' ? 'Free' : k]) as [string, string][]} />
          <p className="text-xs muted">Drag across the image to crop. {crop && <button className="underline" onClick={() => setCrop(null)}>Clear crop</button>}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost btn-sm" onClick={() => set('rotate', ((c.rotate + 270) % 360) as Cfg['rotate'])}>⟲ Left</button>
            <button className="btn btn-ghost btn-sm" onClick={() => set('rotate', ((c.rotate + 90) % 360) as Cfg['rotate'])}>⟳ Right</button>
            <button className="btn btn-ghost btn-sm" aria-pressed={c.flipH} onClick={() => set('flipH', !c.flipH)}>Flip ↔</button>
            <button className="btn btn-ghost btn-sm" aria-pressed={c.flipV} onClick={() => set('flipV', !c.flipV)}>Flip ↕</button>
          </div>
        </Group>
        <Group title="Resize">
          <select className="input" value={c.resizeMode} onChange={(e) => set('resizeMode', e.target.value as Cfg['resizeMode'])} aria-label="Resize mode"><option value="none">Keep original size</option><option value="max">Fit within a box</option><option value="exact">Exact size</option><option value="percent">Percentage</option></select>
          {(c.resizeMode === 'max' || c.resizeMode === 'exact') && <div className="grid grid-cols-2 gap-2"><L label="Width"><input type="number" min={1} max={12000} className="input" value={c.w} onChange={(e) => set('w', Math.max(1, Number(e.target.value)))} /></L><L label="Height"><input type="number" min={1} max={12000} className="input" disabled={c.resizeMode === 'exact' && c.lock} value={c.h} onChange={(e) => set('h', Math.max(1, Number(e.target.value)))} /></L></div>}
          {c.resizeMode === 'exact' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.lock} onChange={(e) => set('lock', e.target.checked)} />Keep proportions</label>}
          {c.resizeMode === 'percent' && <L label={`${c.pct}%`}><input type="range" min={5} max={200} value={c.pct} onChange={(e) => set('pct', Number(e.target.value))} /></L>}
        </Group>
        <Group title="Format & compression">
          <Seg label="Format" value={c.format} onChange={(v) => set('format', v)} options={[['webp', 'WebP'], ['jpeg', 'JPEG'], ['png', 'PNG']]} />
          {c.format !== 'png' && <L label={`Quality: ${c.quality}`}><input type="range" min={30} max={100} value={c.quality} onChange={(e) => set('quality', Number(e.target.value))} /></L>}
        </Group>
        <Group title="Text & watermark">
          <input className="input" placeholder="e.g. © Shloimy Eisenbach" value={c.text} onChange={(e) => set('text', e.target.value)} aria-label="Watermark text" />
          {c.text && <>
            <div className="grid grid-cols-3 gap-1">{(['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'] as Pos[]).map((p) => <button key={p} className={cn('h-8 rounded-lg text-xs', c.pos === p ? 'bg-[var(--fg)] text-[var(--bg)]' : 'bg-[var(--surface-2)]')} onClick={() => set('pos', p)} aria-label={`Position ${p}`}>●</button>)}</div>
            <button className={cn('btn btn-sm', c.pos === 'tile' ? 'btn-primary' : 'btn-ghost')} onClick={() => set('pos', 'tile')}>Repeat across image</button>
            <L label={`Size: ${c.textSize}%`}><input type="range" min={1} max={20} value={c.textSize} onChange={(e) => set('textSize', Number(e.target.value))} /></L>
            <L label={`Opacity: ${c.textOpacity}%`}><input type="range" min={10} max={100} value={c.textOpacity} onChange={(e) => set('textOpacity', Number(e.target.value))} /></L>
            <L label="Color"><input type="color" className="input" value={c.textColor} onChange={(e) => set('textColor', e.target.value)} /></L>
          </>}
        </Group>
      </>}
    >
      {!src ? (
        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }} className="tile grid min-h-[420px] cursor-pointer place-items-center rounded-[28px] border-2 border-dashed hairline p-8 text-center">
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => e.target.files && add(e.target.files)} />
          <div><div className="text-5xl">◩</div><p className="mt-4 text-lg">Drop images here or click to choose</p><p className="muted">JPEG, PNG, WebP, GIF, HEIC where your browser supports it. Nothing is uploaded.</p></div>
        </label>
      ) : (
        <div className="grid gap-4">
          {srcs.length > 1 && <div className="flex gap-2 overflow-x-auto pb-1">{srcs.map((s, i) => <button key={s.url} onClick={() => { setSel(i); setCrop(null) }} className={cn('h-16 w-16 shrink-0 overflow-hidden rounded-lg ring-2', i === sel ? 'ring-[var(--fg)]' : 'ring-transparent')}><img src={s.url} alt={s.name} className="h-full w-full object-cover" /></button>)}</div>}
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <div className="mb-2 flex justify-between text-sm"><span className="font-medium">Original</span><span className="muted">{src.img.width}×{src.img.height} · {fmtBytes(src.size)}</span></div>
              <div ref={stage} className="relative touch-none select-none overflow-hidden rounded-xl" style={{ cursor: 'crosshair' }}
                onPointerDown={(e) => { dragStart.current = pt(e); (e.target as Element).setPointerCapture(e.pointerId) }}
                onPointerMove={(e) => { if (dragStart.current) { const r = applyAspect(dragStart.current, pt(e)); if (r.w > 0.01 && r.h > 0.01) setCrop(r) } }}
                onPointerUp={() => { dragStart.current = null }}>
                <img src={src.url} alt="Original" draggable={false} className="block w-full" />
                {crop && <div className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0/0.5)]" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />}
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-between text-sm"><span className="font-medium">Result</span>{out && <span className={cn(out.size < src.size ? 'text-green-600' : 'muted')}>{out.w}×{out.h} · {fmtBytes(out.size)}{out.size < src.size && ` (−${Math.round((1 - out.size / src.size) * 100)}%)`}</span>}</div>
              <div className="overflow-hidden rounded-xl bg-[repeating-conic-gradient(var(--surface-2)_0_25%,transparent_0_50%)] bg-[length:20px_20px]">{out && <img src={out.url} alt="Result preview" className="block w-full" />}</div>
            </div>
          </div>
        </div>
      )}
    </ToolLayout>
  )
}
