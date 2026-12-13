import { useEffect, useRef, useState } from 'react'
import { FullscreenButton, Group, L, ResetButton, ToolLayout, useFullscreen, useToolState } from '../kit'
import { cn } from '@/lib/utils'

interface Cfg { text: string; speed: number; size: number; mirror: boolean; flipV: boolean; lineHeight: number; margin: number; guide: boolean; countdown: number; dark: boolean }
const DEFAULTS: Cfg = { text: 'Welcome, everyone.\n\nThank you for being here tonight. Paste your script here — the prompter scrolls it smoothly at the speed you choose.\n\nPress Space to start or pause. Use the up and down arrows to change the speed while you read.', speed: 40, size: 56, mirror: false, flipV: false, lineHeight: 1.45, margin: 12, guide: true, countdown: 3, dark: true }

export default function Teleprompter() {
  const { state: c, set, reset } = useToolState<Cfg>('teleprompter', DEFAULTS)
  const fs = useFullscreen<HTMLDivElement>()
  const box = useRef<HTMLDivElement>(null)
  const [running, setRunning] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [progress, setProgress] = useState(0)
  const speed = useRef(c.speed); speed.current = c.speed
  useEffect(() => {
    if (!running) return
    let raf = 0, last = performance.now(), acc = box.current!.scrollTop
    const step = (t: number) => {
      const el = box.current!; acc += (speed.current * (t - last)) / 1000 * (c.size / 40); last = t
      el.scrollTop = acc
      setProgress(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight))
      if (el.scrollTop >= el.scrollHeight - el.clientHeight - 1) { setRunning(false); return }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [running, c.size])
  const start = () => {
    if (running) return setRunning(false)
    if (!c.countdown) return setRunning(true)
    let n = c.countdown; setCount(n)
    const i = setInterval(() => { n--; if (n <= 0) { clearInterval(i); setCount(null); setRunning(true) } else setCount(n) }, 1000)
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (['TEXTAREA', 'INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
      if (e.key === ' ') { e.preventDefault(); start() }
      if (e.key === 'ArrowUp') { e.preventDefault(); set('speed', Math.min(200, c.speed + 5)) }
      if (e.key === 'ArrowDown') { e.preventDefault(); set('speed', Math.max(5, c.speed - 5)) }
      if (e.key === 'Home') { box.current!.scrollTop = 0; setProgress(0) }
    }
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on)
  })
  return (
    <ToolLayout
      actions={<>
        <button className="btn btn-primary btn-sm" onClick={start}>{running ? 'Pause' : count ? 'Starting…' : 'Start'}</button>
        <button className="btn btn-ghost btn-sm" onClick={() => { setRunning(false); box.current!.scrollTop = 0; setProgress(0) }}>Back to top</button>
        <FullscreenButton onClick={fs.toggle} />
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <L label="Script"><textarea className="input" rows={9} dir="auto" value={c.text} onChange={(e) => set('text', e.target.value)} /></L>
        <Group title="Reading">
          <L label={`Speed: ${c.speed}`}><input type="range" min={5} max={200} value={c.speed} onChange={(e) => set('speed', Number(e.target.value))} /></L>
          <L label={`Text size: ${c.size}px`}><input type="range" min={24} max={140} value={c.size} onChange={(e) => set('size', Number(e.target.value))} /></L>
          <L label={`Line spacing: ${c.lineHeight}`}><input type="range" min={1.1} max={2.2} step={0.05} value={c.lineHeight} onChange={(e) => set('lineHeight', Number(e.target.value))} /></L>
          <L label={`Side margins: ${c.margin}%`}><input type="range" min={0} max={30} value={c.margin} onChange={(e) => set('margin', Number(e.target.value))} /></L>
          <L label="Countdown before starting"><select className="input" value={c.countdown} onChange={(e) => set('countdown', Number(e.target.value))}><option value={0}>None</option><option value={3}>3 seconds</option><option value={5}>5 seconds</option></select></L>
        </Group>
        <Group title="Display">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.mirror} onChange={(e) => set('mirror', e.target.checked)} />Mirror horizontally (for prompter glass)</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.flipV} onChange={(e) => set('flipV', e.target.checked)} />Flip vertically</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.guide} onChange={(e) => set('guide', e.target.checked)} />Reading guide line</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.dark} onChange={(e) => set('dark', e.target.checked)} />White text on black</label>
        </Group>
        <p className="text-xs muted">Keyboard: Space start/pause · ↑↓ speed · Home back to top.</p>
      </>}
    >
      <div ref={fs.ref} className={cn('relative overflow-hidden', c.dark ? 'bg-black text-white' : 'bg-white text-black', fs.on ? 'fixed inset-0 z-[150]' : 'h-[70vh] rounded-[28px]')} onDoubleClick={start}>
        <div ref={box} className="h-full overflow-y-auto [scrollbar-width:none]" data-lenis-prevent style={{ transform: `scale(${c.mirror ? -1 : 1}, ${c.flipV ? -1 : 1})` }}>
          <div className="whitespace-pre-wrap py-[45vh] font-[560]" dir="auto" style={{ fontSize: c.size, lineHeight: c.lineHeight, paddingInline: `${c.margin}%` }}>{c.text}</div>
        </div>
        {c.guide && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[38%] h-[1.6em] border-y border-current/25 bg-current/[0.04]" style={{ fontSize: c.size * c.lineHeight * 0.75 }} />}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[22%] bg-gradient-to-b from-current/0 to-transparent" />
        {count !== null && <div className="absolute inset-0 grid place-items-center bg-black/60 text-[20vh] font-[700] text-white">{count}</div>}
        <div className="absolute inset-x-0 bottom-0 h-1 bg-current/10"><div className="h-full bg-current/60" style={{ width: `${progress * 100}%` }} /></div>
        {fs.on && <div className="absolute right-4 top-4 flex gap-2"><button className="rounded-full bg-current/15 px-4 py-2 text-sm" onClick={start}>{running ? 'Pause' : 'Start'}</button><button className="rounded-full bg-current/15 px-4 py-2 text-sm" onClick={fs.toggle}>Exit</button></div>}
      </div>
    </ToolLayout>
  )
}
