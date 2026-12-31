import { useMemo } from 'react'
import { useReducedMotion } from 'motion/react'
import { useSite } from './site'

export type PlanetKey = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'neptune'
export interface PlanetDestination { planet: PlanetKey; label: string; path: string; enabled: boolean }

/** Everything on Admin → Appearance & Motion. Stored in site settings (no schema change needed). */
export interface Appearance {
  /** 0 = still, 100 = full cinematic motion */
  intensity: number
  /** Particles, ambient light and the light that follows the cursor */
  background_effects: boolean
  cursor_light: boolean
  /** 0–100 */
  particle_density: number
  /** What phones and tablets get */
  mobile: 'full' | 'reduced' | 'off'
  /** Second accent used for glows and lighting */
  accent_2: string
  /** Large statement in the About section (empty = use the homepage introduction) */
  about_statement: string
  /** Footer headline, one line per row */
  footer_headline: string
  /** Picture shown on the 3D laptop's screen (empty = first featured project's screenshot) */
  laptop_screen: string | null
  laptop_title: string
  laptop_caption: string
  universe_title: string
  universe_subtitle: string
  universe: PlanetDestination[]
}

export const PLANETS: PlanetKey[] = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'neptune']

export const DEFAULT_APPEARANCE: Appearance = {
  intensity: 100,
  background_effects: true,
  cursor_light: true,
  particle_density: 60,
  mobile: 'full',
  accent_2: '#8fa3c7',
  about_statement: 'I build businesses, create digital experiences, and turn everyday problems into useful tools.',
  footer_headline: 'Let’s build\nsomething.',
  laptop_screen: null,
  laptop_title: 'Software I build and use every day.',
  laptop_caption: 'From internal systems for my team to tools anyone can open for free.',
  universe_title: 'Shloimy’s Universe',
  universe_subtitle: 'Every planet is a part of my world. Pick one and fly there.',
  universe: [
    { planet: 'mercury', label: 'Projects', path: '/projects', enabled: true },
    { planet: 'venus', label: 'Creative Studio', path: '/studio', enabled: true },
    { planet: 'earth', label: 'Free Tools', path: '/tools', enabled: true },
    { planet: 'mars', label: 'Experimental Lab', path: '/lab', enabled: true },
    { planet: 'jupiter', label: 'Ideas', path: '/ideas', enabled: true },
    { planet: 'saturn', label: 'Timeline', path: '/timeline', enabled: true },
    { planet: 'neptune', label: 'About Me', path: '/about', enabled: true },
  ],
}

export function mergeAppearance(a?: Partial<Appearance> | null): Appearance {
  const m = { ...DEFAULT_APPEARANCE, ...(a || {}) }
  // keep one entry per planet, in solar-system order, even if saved data is partial
  const saved = new Map((a?.universe || []).map((p) => [p.planet, p]))
  m.universe = DEFAULT_APPEARANCE.universe.map((d) => ({ ...d, ...(saved.get(d.planet) || {}) }))
  m.intensity = Math.max(0, Math.min(100, Number(m.intensity) || 0))
  m.particle_density = Math.max(0, Math.min(100, Number(m.particle_density) || 0))
  return m
}

export function useAppearance(): Appearance {
  const { bundle } = useSite()
  return useMemo(() => mergeAppearance(bundle.settings.appearance), [bundle.settings.appearance])
}

/** `localStorage['se:fx'] = 'full'` forces full effects on any device (for testing) */
const forced = () => { try { return localStorage.getItem('se:fx') === 'full' } catch { return false } }
const isLowPower = () => {
  if (typeof navigator === 'undefined' || forced()) return false
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return (n.hardwareConcurrency && n.hardwareConcurrency <= 4) || (n.deviceMemory && n.deviceMemory <= 4) || !!n.connection?.saveData
}
const isTouch = () => typeof window !== 'undefined' && !forced() && matchMedia('(pointer: coarse), (max-width: 820px)').matches

export interface MotionLevel {
  /** No scroll-driven or ambient motion at all (reduced-motion preference, intensity 0, or phones set to off) */
  still: boolean
  /** Phone, tablet, or a low-powered device: same effects, drawn at lighter quality (fewer pixels, softer extras) */
  lite: boolean
  /** 0–1 multiplier for distances, speeds and glow */
  amount: number
  /** Particle count multiplier (0 = none) */
  particles: number
  effects: boolean
  cursorLight: boolean
}

/** How much motion this visitor gets: the admin settings, the device, and their accessibility preference combined. */
export function useMotionLevel(): MotionLevel {
  const a = useAppearance()
  const reduce = useReducedMotion()
  return useMemo(() => {
    const touch = isTouch(), low = isLowPower()
    const still = !!reduce || a.intensity === 0 || (touch && a.mobile === 'off')
    const lite = touch || !!low
    const amount = still ? 0 : (a.intensity / 100) * (lite && a.mobile !== 'full' ? 0.6 : 1)
    const effects = a.background_effects && !still
    return {
      still, lite, amount, effects,
      particles: effects ? (a.particle_density / 60) * (low ? 0.6 : 1) : 0,
      cursorLight: effects && a.cursor_light && !touch,
    }
  }, [a.intensity, a.mobile, a.background_effects, a.particle_density, a.cursor_light, reduce])
}

export function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}

/** 3D scenes need WebGL and gzip in the browser, and are left out when the visitor saves data. */
export const canShow3D = () => typeof DecompressionStream !== 'undefined' && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData && webglAvailable()

let quick: boolean | null = null
/** False when 3D would be drawn by the processor instead of a graphics chip. Starting it by itself would then hold up the page. */
export function quick3D(): boolean {
  if (quick === null) {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    // Some browsers draw in software without saying so, but the name tells
    const name = gl ? String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)) : 'software'
    quick = !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name); gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return quick
}
const FIRST = ['pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown'] as const
/** Runs start after the wait (ms). Without a graphics chip it runs at the first touch or scroll, or once the page has long settled. Returns a way to cancel. */
export function start3D(start: () => void, wait: number): () => void {
  let t = 0
  const stop = () => { clearTimeout(t); for (const e of FIRST) removeEventListener(e, now) }, now = () => { stop(); start() }
  if (!quick3D()) for (const e of FIRST) addEventListener(e, now, { passive: true })
  t = window.setTimeout(now, quick3D() ? wait : 6000)
  return stop
}
