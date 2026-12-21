import { motion, type MotionValue } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppearance, useMotionLevel, webglAvailable, type PlanetKey } from '@/lib/appearance'
import { cn } from '@/lib/utils'
import { markFromUniverse } from '../UniverseReturn'
import { useNearViewport, useOnScreen } from '../fx'
import type { SolarApi, SolarPlanet } from './solarSystem'

const SWATCH: Record<PlanetKey, string> = { mercury: '#9a958f', venus: '#e3c58c', earth: '#3f7fd0', mars: '#c25a33', jupiter: '#d4ac80', saturn: '#e6d29f', neptune: '#3f63e8' }

/** The interactive solar system. Loads Three.js only when it's about to be seen. */
export function SolarSystemView({ zoom, back, className, full }: { zoom?: MotionValue<number>; back: string; className?: string; full?: boolean }) {
  const a = useAppearance()
  const m = useMotionLevel()
  const nav = useNavigate()
  const host = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const labels = useRef<Partial<Record<PlanetKey, HTMLButtonElement | null>>>({})
  const api = useRef<SolarApi | null>(null)
  const near = useNearViewport(frame, '700px')
  const on = useOnScreen(frame, '100px')
  const planets: SolarPlanet[] = a.universe.filter((p) => p.enabled && p.path)
  const three = !m.still && webglAvailable()
  const [ready, setReady] = useState(false)
  const [flying, setFlying] = useState<string | null>(null)
  const [isFull, setIsFull] = useState(false)
  const key = planets.map((p) => p.planet + p.path).join('|')

  const go = async (p: SolarPlanet) => {
    if (flying) return
    setFlying(p.label)
    if (api.current) await api.current.flyTo(p.planet)
    markFromUniverse(back)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    nav(p.path)
  }
  const goRef = useRef(go); goRef.current = go

  useEffect(() => {
    if (!three || !near || !host.current) return
    let alive = true
    import('./solarSystem').then(({ createSolarSystem }) => {
      if (!alive || !host.current) return
      api.current = createSolarSystem(host.current, { planets, labels: (k) => labels.current[k] ?? null, onSelect: (p) => goRef.current(p), lite: m.lite })
      if (zoom) api.current.setZoom(zoom.get())
      setReady(true)
    }).catch((e) => console.warn('Universe 3D unavailable', e))
    return () => { alive = false; api.current?.dispose(); api.current = null; setReady(false) }
  }, [three, near, key, m.lite])
  useEffect(() => { api.current?.setVisible(on) }, [on, ready])
  useEffect(() => { const f = () => setIsFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  // Coming back from a destination: start from the overview again
  useEffect(() => () => setFlying(null), [])
  useEffect(() => zoom?.on('change', (v) => api.current?.setZoom(v)), [zoom])

  const toggleFull = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else frame.current?.requestFullscreen?.().catch(() => {}) }

  return (
    <div ref={frame} className={cn('overflow-hidden bg-black text-white', className || 'relative')}>
      {three ? (
        <>
          <div ref={host} className="absolute inset-0 transition-opacity duration-1000" style={{ opacity: ready ? 1 : 0 }} />
          <div className="pointer-events-none absolute inset-0">
            {planets.map((p) => (
              <button key={p.planet} ref={(el) => { labels.current[p.planet] = el }} onClick={() => go(p)}
                className="group pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium tracking-wide text-white/75 opacity-0 transition-[opacity,color,background] duration-300 hover:bg-white/10 hover:text-white data-[hover=true]:bg-white/10 data-[hover=true]:text-white">
                <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: SWATCH[p.planet], boxShadow: `0 0 8px ${SWATCH[p.planet]}` }} />
                {p.label}
              </button>
            ))}
          </div>
        </>
      ) : <FlatSystem planets={planets} onPick={go} />}

      <div className="absolute bottom-4 right-4 z-10 flex gap-2">
        {three && document.fullscreenEnabled && <button onClick={toggleFull} className={cn('h-9 rounded-full bg-white/10 px-4 text-[13px] text-white/85 backdrop-blur-md ring-1 ring-white/15 hover:bg-white/20', !full && !isFull && 'hidden sm:block')}>{isFull ? 'Exit full screen' : 'Full screen'}</button>}
      </div>
      {three && <p className="pointer-events-none absolute bottom-4 left-1/2 hidden sm:block [@media(max-height:559px)]:hidden -translate-x-1/2 whitespace-nowrap text-[12px] text-white/45">{full ? 'Drag to turn · tap a planet to fly there' : 'Drag to turn · scroll to zoom · tap a planet'}</p>}
      {flying && (
        <motion.div className="pointer-events-none absolute inset-0 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <span className="text-[clamp(1.4rem,3vw,2.2rem)] font-[600] tracking-[-0.03em]">Flying to {flying}…</span>
        </motion.div>
      )}
      <nav aria-label="Universe destinations" className="sr-only"><ul>{planets.map((p) => <li key={p.planet}><a href={p.path} onClick={(e) => { e.preventDefault(); go(p) }}>{p.label}</a></li>)}</ul></nav>
    </div>
  )
}

/** No WebGL or reduced motion: the same destinations as a flat orrery. */
function FlatSystem({ planets, onPick }: { planets: SolarPlanet[]; onPick: (p: SolarPlanet) => void; still?: boolean }) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="relative aspect-square w-[min(92vw,88svh,720px)]">
        <div className="absolute left-1/2 top-1/2 grid h-[13%] w-[13%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black text-[clamp(0.9rem,2.4vw,1.4rem)] font-bold shadow-[0_0_60px_20px_rgb(255_240_220/0.35)] ring-1 ring-white/30"><span className="chrome-text">SE</span></div>
        {planets.map((p, i) => {
          const r = 16 + (i / Math.max(1, planets.length - 1)) * 32
          const ang = i * 2.399
          return (
            <div key={p.planet} className="absolute inset-0" style={{ transform: `rotate(${ang}rad)` }}>
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10" style={{ width: `${r * 2}%`, height: `${r * 2}%` }} />
              <button onClick={() => onPick(p)} className="absolute top-1/2 flex items-center gap-2" style={{ left: `${50 + r}%`, transform: 'translate(-14px, -50%)' }} aria-label={p.label}>
                <span className="block h-7 w-7 rounded-full" style={{ background: `radial-gradient(circle at 30% 30%, #fff8, ${SWATCH[p.planet]} 45%, #000 120%)`, boxShadow: `0 0 18px ${SWATCH[p.planet]}88` }} />
                <span className="whitespace-nowrap rounded-full bg-white/10 px-2 py-0.5 text-[12px]" style={{ transform: `rotate(${-ang}rad)` }}>{p.label}</span>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
