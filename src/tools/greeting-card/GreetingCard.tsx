import { useRef } from 'react'
import '../fonts'
import { FONTS, fontFamily } from '../fonts'
import { CopySettings, ExportButtons, Group, L, ResetButton, Seg, ShareLink, TemplatePicker, ToolLayout, useBusy, useToolState } from '../kit'
import { useToolTemplates } from '../templates'
import { exportNodePdf, exportNodePng, loadImage, readFileAsDataUrl } from '@/lib/download'
import { cn } from '@/lib/utils'

type Motif = 'confetti' | 'stars' | 'leaves' | 'rings' | 'candles' | 'none'
interface Cfg { occasion: string; front: string; sub: string; inside: string; from: string; motif: Motif; bg: string; fg: string; accent: string; font: string; bodyFont: string; photo: string | null; side: 'front' | 'inside' }
const OCC: Record<string, Partial<Cfg>> = {
  Birthday: { front: 'Happy Birthday', sub: 'Wishing you a wonderful year', motif: 'confetti', bg: '#101014', fg: '#ffffff', accent: '#d4b06a' },
  'Mazel Tov': { front: 'Mazel Tov!', sub: 'On your simcha', motif: 'stars', bg: '#13213d', fg: '#f4ecdc', accent: '#d1ad66' },
  Wedding: { front: 'Congratulations', sub: 'On your wedding', motif: 'rings', bg: '#f7f2e8', fg: '#3b2f22', accent: '#a88445' },
  'Shana Tova': { front: 'Shana Tova', sub: 'A sweet new year', motif: 'leaves', bg: '#f4ead8', fg: '#4a2f1a', accent: '#b0532c' },
  Chanukah: { front: 'Happy Chanukah', sub: 'Light and joy', motif: 'candles', bg: '#0e1a33', fg: '#ffffff', accent: '#8fb3ff' },
  'Thank you': { front: 'Thank you', sub: '', motif: 'none', bg: '#ffffff', fg: '#111111', accent: '#8e8e93' },
}
const DEFAULTS: Cfg = { occasion: 'Birthday', front: 'Happy Birthday', sub: 'Wishing you a wonderful year', inside: 'May this year bring you health, happiness and everything you’ve been hoping for.', from: 'With love,\nThe whole family', motif: 'confetti', bg: '#101014', fg: '#ffffff', accent: '#d4b06a', font: 'playfair', bodyFont: 'cormorant', photo: null, side: 'front' }

function Motifs({ m, accent }: { m: Motif; accent: string }) {
  if (m === 'none') return null
  const rnd = (i: number, k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice">
      {m === 'confetti' && Array.from({ length: 46 }, (_, i) => <rect key={i} x={rnd(i, 1) * 100} y={rnd(i, 2) * 140} width={1.4} height={3} rx={0.4} fill={accent} opacity={0.35 + rnd(i, 3) * 0.6} transform={`rotate(${rnd(i, 4) * 180} ${rnd(i, 1) * 100} ${rnd(i, 2) * 140})`} />)}
      {m === 'stars' && Array.from({ length: 30 }, (_, i) => <circle key={i} cx={rnd(i, 1) * 100} cy={rnd(i, 2) * 140} r={0.25 + rnd(i, 3) * 0.7} fill={accent} opacity={0.4 + rnd(i, 4) * 0.6} />)}
      {m === 'rings' && <><circle cx="44" cy="30" r="11" fill="none" stroke={accent} strokeWidth="0.8" /><circle cx="56" cy="30" r="11" fill="none" stroke={accent} strokeWidth="0.8" /></>}
      {m === 'leaves' && Array.from({ length: 9 }, (_, i) => <ellipse key={i} cx={10 + i * 10} cy={i % 2 ? 128 : 12} rx="3" ry="7" fill={accent} opacity="0.5" transform={`rotate(${i * 40 - 60} ${10 + i * 10} ${i % 2 ? 128 : 12})`} />)}
      {m === 'candles' && Array.from({ length: 9 }, (_, i) => <g key={i}><rect x={18 + i * 8} y={i === 4 ? 14 : 20} width="2.4" height={i === 4 ? 20 : 14} fill={accent} opacity="0.8" /><ellipse cx={19.2 + i * 8} cy={i === 4 ? 11.5 : 17.5} rx="1" ry="2" fill="#ffd27a" /></g>)}
    </svg>
  )
}

function Face({ c, side }: { c: Cfg; side: 'front' | 'inside' }) {
  return (
    <div className="relative aspect-[5/7] w-full overflow-hidden [container-type:inline-size]" style={{ background: c.bg, color: c.fg }}>
      {side === 'front' ? <>
        <Motifs m={c.motif} accent={c.accent} />
        {c.photo && <img src={c.photo} alt="" className="absolute left-[12%] top-[10%] h-[44%] w-[76%] rounded-[3cqw] object-cover" />}
        <div className={cn('absolute inset-x-[8%] text-center', c.photo ? 'bottom-[10%]' : 'top-1/2 -translate-y-1/2')}>
          <div dir="auto" className={cn('leading-[1.02]', c.font === 'script' ? 'text-[15cqw]' : 'text-[12cqw]')} style={{ fontFamily: fontFamily(c.font) }}>{c.front}</div>
          {c.sub && <div dir="auto" className="mt-[3cqw] text-[4.2cqw] italic opacity-85" style={{ fontFamily: fontFamily(c.bodyFont), color: c.accent }}>{c.sub}</div>}
        </div>
      </> : (
        <div className="flex h-full flex-col justify-center px-[12%] text-center" style={{ fontFamily: fontFamily(c.bodyFont) }}>
          <div dir="auto" className="whitespace-pre-line text-[5.4cqw] leading-relaxed">{c.inside}</div>
          <div aria-hidden className="mx-auto my-[6cqw] h-px w-[16%]" style={{ background: c.accent }} />
          <div dir="auto" className="whitespace-pre-line text-[4.6cqw] italic" style={{ color: c.accent }}>{c.from}</div>
        </div>
      )}
    </div>
  )
}

export default function GreetingCard() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('greeting-card', DEFAULTS, { fromHash: true })
  const front = useRef<HTMLDivElement>(null), inside = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const templates = useToolTemplates<Cfg>('greeting-card')
  const upload = async (f?: File) => {
    if (!f) return
    const img = await loadImage(await readFileAsDataUrl(f)); const s = Math.min(1, 1400 / Math.max(img.width, img.height))
    const cv = document.createElement('canvas'); cv.width = img.width * s; cv.height = img.height * s; cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height)
    set('photo', cv.toDataURL('image/jpeg', 0.86))
  }
  const { photo: _p, ...shareable } = c
  const pdfBoth = async () => {
    const { PDFDocument } = await import('pdf-lib')
    const { nodeToPng } = await import('@/lib/download')
    const pdf = await PDFDocument.create()
    for (const n of [front.current!, inside.current!]) { const img = await pdf.embedPng(await nodeToPng(n, 3)); const w = 360, h = 504; pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h }) }
    const { downloadBlob } = await import('@/lib/download'); downloadBlob(new Blob([await pdf.save() as BlobPart], { type: 'application/pdf' }), 'greeting-card.pdf')
  }
  return (
    <ToolLayout
      actions={<>
        <ShareLink path="/tools/greeting-card" data={shareable} title={c.front} label="Send as link" description="A card for you. Tap to open it." preview={<div className="flex h-full w-full items-center justify-center" style={{ background: `linear-gradient(135deg, ${c.bg}, ${c.accent}33)` }}><div className="w-[420px] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)]"><Face c={{ ...c, photo: null }} side="front" /></div></div>} />
        <ExportButtons busy={busy} onPng={() => run(() => exportNodePng((c.side === 'front' ? front : inside).current!, `card-${c.side}.png`, 3))} onPdf={() => run(pdfBoth)} />
        <ResetButton onReset={reset} />
        <span className="flex-1" />
        <Seg label="Side" value={c.side} onChange={(v) => set('side', v)} options={[['front', 'Front'], ['inside', 'Inside']]} />
      </>}
      controls={<>
        <TemplatePicker templates={templates} onPick={(t) => patch(t)} />
        <Group title="Occasion"><div className="flex flex-wrap gap-1.5">{Object.keys(OCC).map((o) => <button key={o} className="chip" aria-pressed={c.occasion === o} onClick={() => patch({ occasion: o, ...OCC[o] })}>{o}</button>)}</div></Group>
        <Group title="Front">
          <L label="Headline"><input className="input" dir="auto" value={c.front} onChange={(e) => patch({ front: e.target.value, side: 'front' })} /></L>
          <L label="Subtitle"><input className="input" dir="auto" value={c.sub} onChange={(e) => patch({ sub: e.target.value, side: 'front' })} /></L>
          <L label="Photo (stays on your device)"><input type="file" accept="image/*" className="input !py-2" onChange={(e) => upload(e.target.files?.[0])} /></L>
          {c.photo && <button className="btn btn-ghost btn-sm" onClick={() => set('photo', null)}>Remove photo</button>}
          <L label="Decoration"><select className="input" value={c.motif} onChange={(e) => set('motif', e.target.value as Motif)}>{['confetti', 'stars', 'leaves', 'rings', 'candles', 'none'].map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}</select></L>
        </Group>
        <Group title="Inside">
          <L label="Message"><textarea className="input" dir="auto" rows={4} value={c.inside} onChange={(e) => patch({ inside: e.target.value, side: 'inside' })} /></L>
          <L label="Signed"><textarea className="input" dir="auto" rows={2} value={c.from} onChange={(e) => patch({ from: e.target.value, side: 'inside' })} /></L>
        </Group>
        <Group title="Style">
          <div className="grid grid-cols-3 gap-2"><L label="Paper"><input type="color" className="input" value={c.bg} onChange={(e) => set('bg', e.target.value)} /></L><L label="Text"><input type="color" className="input" value={c.fg} onChange={(e) => set('fg', e.target.value)} /></L><L label="Accent"><input type="color" className="input" value={c.accent} onChange={(e) => set('accent', e.target.value)} /></L></div>
          <L label="Headline font"><select className="input" value={c.font} onChange={(e) => set('font', e.target.value)}>{FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></L>
          <L label="Message font"><select className="input" value={c.bodyFont} onChange={(e) => set('bodyFont', e.target.value)}>{FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></L>
        </Group>
        <CopySettings data={shareable} />
      </>}
    >
      <div className="mx-auto max-w-[480px] [perspective:1600px]">
        <div className="relative transition-transform duration-700 [transform-style:preserve-3d]" style={{ transform: `rotateY(${c.side === 'inside' ? 180 : 0}deg)` }}>
          <div ref={front} className="shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)] [backface-visibility:hidden]"><Face c={c} side="front" /></div>
          <div ref={inside} className="absolute inset-0 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)] [backface-visibility:hidden] [transform:rotateY(180deg)]"><Face c={c} side="inside" /></div>
        </div>
      </div>
    </ToolLayout>
  )
}
