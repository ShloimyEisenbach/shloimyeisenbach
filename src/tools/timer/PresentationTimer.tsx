import { useEffect, useRef, useState } from 'react'
import { FullscreenButton, Group, L, ResetButton, ToolLayout, useFullscreen, useToolState } from '../kit'
import { cn } from '@/lib/utils'
import { IconPause, IconPlay } from '@/components/Icons'

interface Cfg { minutes: number; seconds: number; warn: number; danger: number; overtime: boolean; sound: boolean; label: string }
const DEFAULTS: Cfg = { minutes: 10, seconds: 0, warn: 2, danger: 0.5, overtime: true, sound: true, label: '' }

function beep(freq = 880, ms = 180) {
  try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = freq; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.15, a.currentTime); o.start(); o.stop(a.currentTime + ms / 1000); o.onended = () => a.close() } catch { /* */ }
}

export default function PresentationTimer() {
  const { state: c, set, reset } = useToolState<Cfg>('timer', DEFAULTS)
  const total = c.minutes * 60 + c.seconds
  const [elapsed, setElapsed] = useState(0)
  const [running, setRunning] = useState(false)
  const startedAt = useRef(0), base = useRef(0), warned = useRef({ w: false, d: false, z: false })
  const fs = useFullscreen<HTMLDivElement>()
  useEffect(() => {
    if (!running) return
    startedAt.current = performance.now(); base.current = elapsed
    const i = setInterval(() => setElapsed(base.current + (performance.now() - startedAt.current) / 1000), 100)
    return () => clearInterval(i)
  }, [running])
  const left = total - elapsed
  const state = left <= 0 ? 'over' : left <= c.danger * 60 ? 'danger' : left <= c.warn * 60 ? 'warn' : 'ok'
  useEffect(() => {
    if (!c.sound || !running) return
    if (state === 'warn' && !warned.current.w) { warned.current.w = true; beep(660) }
    if (state === 'danger' && !warned.current.d) { warned.current.d = true; beep(770); setTimeout(() => beep(770), 260) }
    if (state === 'over' && !warned.current.z) { warned.current.z = true; beep(990, 600) }
  }, [state])
  useEffect(() => { if (left <= 0 && !c.overtime) setRunning(false) }, [left <= 0])
  const restart = () => { setRunning(false); setElapsed(0); warned.current = { w: false, d: false, z: false } }
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; if (e.key === ' ') { e.preventDefault(); setRunning((r) => !r) } if (e.key.toLowerCase() === 'r') restart() }
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on)
  }, [])
  const abs = Math.abs(Math.ceil(left))
  const mm = Math.floor(abs / 60), ss = abs % 60
  const bg = { ok: 'bg-black text-white', warn: 'bg-amber-400 text-black', danger: 'bg-red-600 text-white', over: 'bg-red-800 text-white' }[state]
  return (
    <ToolLayout
      actions={<><FullscreenButton onClick={fs.toggle} /><ResetButton onReset={() => { reset(); restart() }} /></>}
      controls={<>
        <Group title="Duration">
          <div className="grid grid-cols-2 gap-3">
            <L label="Minutes"><input type="number" min={0} max={600} className="input" value={c.minutes} onChange={(e) => { set('minutes', Math.max(0, Number(e.target.value))); restart() }} /></L>
            <L label="Seconds"><input type="number" min={0} max={59} className="input" value={c.seconds} onChange={(e) => { set('seconds', Math.min(59, Math.max(0, Number(e.target.value)))); restart() }} /></L>
          </div>
          <div className="flex flex-wrap gap-2">{[5, 10, 15, 20, 30, 45].map((m) => <button key={m} className="chip" onClick={() => { set('minutes', m); set('seconds', 0); restart() }}>{m} min</button>)}</div>
          <L label="Label (optional)"><input className="input" value={c.label} onChange={(e) => set('label', e.target.value)} placeholder="e.g. Keynote" /></L>
        </Group>
        <Group title="Warnings">
          <L label={`Turn yellow with ${c.warn} min left`}><input type="range" min={0.5} max={10} step={0.5} value={c.warn} onChange={(e) => set('warn', Number(e.target.value))} /></L>
          <L label={`Turn red with ${c.danger} min left`}><input type="range" min={0.25} max={5} step={0.25} value={c.danger} onChange={(e) => set('danger', Number(e.target.value))} /></L>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.sound} onChange={(e) => set('sound', e.target.checked)} />Beep at each warning</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.overtime} onChange={(e) => set('overtime', e.target.checked)} />Keep counting overtime</label>
        </Group>
        <p className="text-xs muted">Keyboard: Space starts and pauses, R restarts.</p>
      </>}
    >
      <div ref={fs.ref} className={cn('relative flex flex-col items-center justify-center transition-colors duration-700', bg, fs.on ? 'fixed inset-0 z-[150]' : 'min-h-[320px] rounded-[28px] py-12 sm:aspect-video')}>
        {c.label && <div className="absolute top-[8%] text-[clamp(1rem,2.5vw,2rem)] opacity-70">{c.label}</div>}
        <div className="font-[640] tabular-nums leading-none tracking-[-0.05em]" style={{ fontSize: fs.on ? '28vw' : 'clamp(4rem,14vw,11rem)' }} role="timer" aria-live="off">{left < 0 ? '+' : ''}{mm}:{String(ss).padStart(2, '0')}</div>
        <div className="mt-4 h-1.5 w-[60%] overflow-hidden rounded-full bg-current/20"><div className="h-full rounded-full bg-current transition-[width] duration-200" style={{ width: `${Math.min(100, (elapsed / Math.max(1, total)) * 100)}%` }} /></div>
        {state === 'over' && <div className="mt-4 text-xl font-medium">Time’s up</div>}
        <div className={cn('flex gap-3', fs.on ? 'absolute bottom-[7%]' : 'mt-8')}>
          <button className="flex h-14 items-center gap-2 rounded-full bg-current/15 px-7 text-lg font-medium backdrop-blur" onClick={() => setRunning((r) => !r)} aria-label={running ? 'Pause' : 'Start'}>{running ? <><IconPause />Pause</> : <><IconPlay />{elapsed ? 'Resume' : 'Start'}</>}</button>
          <button className="h-14 rounded-full bg-current/15 px-6 text-lg font-medium backdrop-blur" onClick={restart}>Restart</button>
        </div>
        {fs.on && <button className="absolute right-4 top-4 rounded-full bg-current/15 px-4 py-2 text-sm" onClick={fs.toggle}>Exit full screen</button>}
      </div>
    </ToolLayout>
  )
}
