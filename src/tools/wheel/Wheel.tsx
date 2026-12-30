import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FullscreenButton, Group, L, ResetButton, ToolLayout, useFullscreen, useToolState } from '../kit'
import { Confetti } from '@/components/Confetti'
import { cn, prefersReducedMotion, randInt } from '@/lib/utils'

interface Cfg { text: string; eliminate: boolean; duration: number; palette: 'silver' | 'color'; title: string }
const DEFAULTS: Cfg = { title: 'Who wins?', text: 'Rivka\nMoshe\nChana\nYossi\nLeah\nDovid\nMiriam\nShmuel', eliminate: false, duration: 5, palette: 'silver' }
const SILVER = ['#f5f5f7', '#c9ccd1', '#8e9198', '#3a3c41', '#e2e4e8', '#a6aab1', '#5d6067', '#1d1e21']
const COLOR = ['#e8c547', '#e07a5f', '#3d405b', '#81b29a', '#f2cc8f', '#6d597a', '#b56576', '#355070']
const ink = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150 ? '#000' : '#fff' }

export default function Wheel() {
  const { state: c, set, reset } = useToolState<Cfg>('wheel', DEFAULTS)
  const [removed, setRemoved] = useState<string[]>([])
  const names = c.text.split('\n').map((s) => s.trim()).filter(Boolean).filter((n) => !removed.includes(n))
  const [angle, setAngle] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState<string | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const fs = useFullscreen<HTMLDivElement>()
  const colors = c.palette === 'silver' ? SILVER : COLOR

  useEffect(() => {
    const cv = canvas.current!, ctx = cv.getContext('2d')!
    const size = cv.clientWidth, dpr = Math.min(2, devicePixelRatio)
    cv.width = cv.height = size * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const r = size / 2, n = Math.max(1, names.length), seg = (Math.PI * 2) / n
    ctx.clearRect(0, 0, size, size)
    ctx.save(); ctx.translate(r, r); ctx.rotate(angle)
    names.forEach((name, i) => {
      const col = colors[i % colors.length]
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r - 4, i * seg, (i + 1) * seg); ctx.closePath(); ctx.fillStyle = col; ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 1; ctx.stroke()
      ctx.save(); ctx.rotate(i * seg + seg / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink(col)
      const fsz = Math.max(11, Math.min(26, (r * seg) / 2.2, 300 / Math.max(6, name.length)))
      ctx.font = `600 ${fsz}px "Inter Variable", system-ui, sans-serif`
      ctx.fillText(name.length > 22 ? name.slice(0, 21) + '…' : name, r - 22, 0); ctx.restore()
    })
    if (!names.length) { ctx.beginPath(); ctx.arc(0, 0, r - 4, 0, Math.PI * 2); ctx.fillStyle = '#88888822'; ctx.fill() }
    ctx.restore()
    ctx.beginPath(); ctx.arc(r, r, r * 0.11, 0, Math.PI * 2); ctx.fillStyle = '#000'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke()
  }, [names.join('|'), angle, c.palette, fs.on])

  const spin = () => {
    if (spinning || names.length < 2) return
    setWinner(null); setSpinning(true)
    const n = names.length, seg = (Math.PI * 2) / n
    const pickI = randInt(n)
    // pointer is at the top (-90°). Land the middle of segment pickI under it, with jitter inside the segment.
    const jitter = (Math.random() - 0.5) * seg * 0.7
    const targetMod = (-Math.PI / 2 - (pickI * seg + seg / 2) - jitter) % (Math.PI * 2)
    const cur = angle % (Math.PI * 2)
    let delta = targetMod - cur; while (delta < 0) delta += Math.PI * 2
    const total = delta + Math.PI * 2 * (prefersReducedMotion() ? 1 : 6 + randInt(3))
    const start = angle, dur = prefersReducedMotion() ? 600 : c.duration * 1000, t0 = performance.now()
    const ease = (t: number) => 1 - Math.pow(1 - t, 4)
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur)
      setAngle(start + total * ease(t))
      if (t < 1) requestAnimationFrame(step)
      else { setSpinning(false); const w = names[pickI]; setWinner(w); setHistory((h) => [w, ...h].slice(0, 20)); if (c.eliminate) setTimeout(() => setRemoved((r) => [...r, w]), 1800) }
    }
    requestAnimationFrame(step)
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === ' ' && fs.on) { e.preventDefault(); spin() } }
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on)
  })

  const stage = (
    <div ref={fs.ref} className={cn('relative flex flex-col items-center justify-center overflow-hidden', fs.on ? 'fixed inset-0 z-[150] bg-black text-white' : 'tile rounded-[28px] py-10')}>
      <Confetti fire={!!winner} />
      <h2 className="mb-6 text-center text-[clamp(1.4rem,3vw,2.4rem)] font-[640] tracking-[-0.03em]">{c.title}</h2>
      <div className="relative" style={{ width: fs.on ? 'min(78vh, 86vw)' : 'min(520px, 82vw)' }}>
        <div aria-hidden className="absolute left-1/2 top-[-6px] z-10 h-0 w-0 -translate-x-1/2 border-x-[16px] border-t-[28px] border-x-transparent border-t-[var(--fg)]" style={fs.on ? { borderTopColor: '#fff' } : undefined} />
        <canvas ref={canvas} className="aspect-square w-full cursor-pointer rounded-full shadow-[0_30px_80px_-20px_rgb(0_0_0/0.5)]" onClick={spin} role="img" aria-label={`Wheel with ${names.length} entries`} />
      </div>
      <div className="mt-8 h-16 text-center" aria-live="polite">
        <AnimatePresence mode="wait">
          {winner ? <motion.div key={winner + history.length} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-[clamp(1.8rem,4vw,3.2rem)] font-[680] tracking-[-0.03em]">{winner}</motion.div>
            : <button className="btn btn-primary" onClick={spin} disabled={spinning || names.length < 2}>{spinning ? 'Spinning…' : names.length < 2 ? 'Add at least two names' : 'Spin'}</button>}
        </AnimatePresence>
      </div>
      {winner && !spinning && <button className="btn btn-ghost btn-sm" onClick={spin}>Spin again</button>}
      {fs.on && <button className="fixed right-4 top-4 rounded-full bg-white/10 px-4 py-2 text-sm" onClick={fs.toggle}>Exit full screen</button>}
    </div>
  )
  return (
    <ToolLayout
      actions={<><FullscreenButton onClick={fs.toggle} /><ResetButton onReset={() => { reset(); setRemoved([]); setHistory([]); setWinner(null) }} /></>}
      controls={<>
        <Group title="Wheel">
          <L label="Title"><input className="input" value={c.title} onChange={(e) => set('title', e.target.value)} /></L>
          <L label={`Entries, one per line (${names.length} on the wheel)`}><textarea className="input" rows={10} dir="auto" value={c.text} onChange={(e) => set('text', e.target.value)} /></L>
          <div className="flex flex-wrap gap-2"><button className="btn btn-ghost btn-sm" onClick={() => set('text', c.text.split('\n').sort(() => Math.random() - 0.5).join('\n'))}>Shuffle</button><button className="btn btn-ghost btn-sm" onClick={() => set('text', [...new Set(c.text.split('\n').map((s) => s.trim()).filter(Boolean))].sort().join('\n'))}>Sort & remove duplicates</button></div>
        </Group>
        <Group title="Options">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.eliminate} onChange={(e) => set('eliminate', e.target.checked)} />Elimination mode — remove each winner</label>
          {removed.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setRemoved([])}>Put {removed.length} removed back</button>}
          <L label={`Spin length: ${c.duration}s`}><input type="range" min={2} max={12} value={c.duration} onChange={(e) => set('duration', Number(e.target.value))} /></L>
          <L label="Colors"><select className="input" value={c.palette} onChange={(e) => set('palette', e.target.value as Cfg['palette'])}><option value="silver">Silver</option><option value="color">Colorful</option></select></L>
        </Group>
        {history.length > 0 && <Group title="Results"><ol className="grid gap-1 text-sm">{history.map((h, i) => <li key={i} className="flex justify-between"><span>{h}</span><span className="muted">#{history.length - i}</span></li>)}</ol></Group>}
        <p className="text-xs muted">Winners are picked with your browser’s cryptographic random number generator.</p>
      </>}
    >{stage}</ToolLayout>
  )
}
