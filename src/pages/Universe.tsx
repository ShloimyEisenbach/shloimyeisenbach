import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import * as THREE from 'three'
import { buildCatalog, type CatalogItem } from '@/lib/catalog'
import { useMeta } from '@/lib/meta'
import { useSite } from '@/lib/site'
import { cn, prefersReducedMotion } from '@/lib/utils'
import { IconClose } from '@/components/Icons'
import { SolarSystemView } from '@/components/universe/SolarSystemView'
import { useAppearance } from '@/lib/appearance'

type Group = CatalogItem['group']
const GROUPS: Group[] = ['Projects', 'Ideas', 'Studio', 'Lab', 'Tools']
const GROUP_LABEL: Record<string, string> = { Projects: 'Projects', Ideas: 'Writing', Studio: 'Creative work', Lab: 'Experiments', Tools: 'Free tools' }
// cluster centers on a loose ring, each group its own neighbourhood
const CENTER: Record<string, [number, number, number]> = { Projects: [0, 1.6, 0], Ideas: [-3.2, -0.3, 0.8], Studio: [3.2, -0.2, -0.6], Lab: [-1.6, -2.4, -1.2], Tools: [1.9, -2.6, 1.3] }

function rng(seed: string) { let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 } }

interface Node { item: CatalogItem; pos: THREE.Vector3; size: number }
function layout(items: CatalogItem[]): Node[] {
  return items.map((item) => {
    const r = rng(item.id), [cx, cy, cz] = CENTER[item.group]
    const rad = 0.5 + r() * 1.2, th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1)
    return { item, pos: new THREE.Vector3(cx + rad * Math.sin(ph) * Math.cos(th), cy + rad * Math.cos(ph) * 0.8, cz + rad * Math.sin(ph) * Math.sin(th)), size: item.group === 'Projects' ? 1.5 : 1 }
  })
}

function webglOk() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false } }

function Constellation() {
  const { bundle } = useSite()
  const all = useMemo(() => buildCatalog(bundle).filter((c) => c.group !== 'Pages'), [bundle])
  const [active, setActive] = useState<Set<Group>>(new Set(GROUPS))
  const items = all.filter((i) => active.has(i.group))
  const [sel, setSel] = useState<CatalogItem | null>(null)
  const lite = useMemo(() => prefersReducedMotion() || !webglOk() || matchMedia('(max-width: 700px), (pointer: coarse)').matches, [])
  const [mode, setMode] = useState<'3d' | '2d'>(lite ? '2d' : '3d')
  const nav = useNavigate()
  const toggle = (g: Group) => setActive((s) => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n.size ? n : new Set(GROUPS) })
  return (
    <section className="relative h-[100svh] overflow-hidden bg-black text-white">
      {mode === '3d' ? <Scene items={items} selected={sel} onSelect={setSel} /> : <Flat items={items} selected={sel} onSelect={setSel} />}
      <div className="pointer-events-none absolute inset-x-0 top-24 z-10">
        <div className="wrap flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[clamp(2rem,4.6vw,3.6rem)] font-[640] leading-none tracking-[-0.045em]">My universe</h1>
            <p className="mt-2 max-w-sm text-white/60">{all.length} things I’ve made. {mode === '3d' ? 'Drag to turn, scroll to zoom, click a star.' : 'Tap a star to see what it is.'}</p>
          </div>
          <div className="pointer-events-auto flex flex-wrap gap-2">
            {GROUPS.map((g) => <button key={g} onClick={() => toggle(g)} aria-pressed={active.has(g)} className={cn('h-8 rounded-full px-3 text-[13px] font-medium transition', active.has(g) ? 'bg-white text-black' : 'bg-white/10 text-white/70')}>{GROUP_LABEL[g]}</button>)}
            {!lite && <button onClick={() => setMode(mode === '3d' ? '2d' : '3d')} className="h-8 rounded-full bg-white/10 px-3 text-[13px] text-white/80">{mode === '3d' ? 'Simple view' : '3D view'}</button>}
          </div>
        </div>
      </div>
      <AnimatePresence>
        {sel && (
          <motion.aside initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} className="absolute bottom-6 left-1/2 z-20 w-[min(92vw,440px)] -translate-x-1/2 rounded-[24px] bg-white/10 p-6 backdrop-blur-xl ring-1 ring-white/15">
            <button className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/10" onClick={() => setSel(null)} aria-label="Close"><IconClose /></button>
            <div className="text-sm text-white/60">{GROUP_LABEL[sel.group]}</div>
            <h2 className="mt-1 pr-8 text-2xl font-[620] tracking-[-0.03em]">{sel.title}</h2>
            {sel.subtitle && <p className="mt-2 line-clamp-3 text-white/70">{sel.subtitle}</p>}
            <button className="mt-5 rounded-full bg-white px-5 py-2.5 font-medium text-black" onClick={() => nav(sel.path)}>Open</button>
          </motion.aside>
        )}
      </AnimatePresence>
      <ul className="sr-only">{items.map((i) => <li key={i.id}><Link to={i.path}>{GROUP_LABEL[i.group]}: {i.title}</Link></li>)}</ul>
    </section>
  )
}

function Scene({ items, selected, onSelect }: { items: CatalogItem[]; selected: CatalogItem | null; onSelect: (i: CatalogItem | null) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ item: CatalogItem; x: number; y: number } | null>(null)
  const [labels, setLabels] = useState<{ g: string; x: number; y: number; v: boolean }[]>([])
  const selRef = useRef(selected); selRef.current = selected
  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(el.clientWidth, el.clientHeight); renderer.setClearColor(0x000000)
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x000000, 0.06)
    const camera = new THREE.PerspectiveCamera(55, el.clientWidth / el.clientHeight, 0.1, 100)
    // Lower the map below the heading and filters, and stand further back (more so on tall screens) so it clears the controls
    let portrait = false
    const fitView = () => { if (!el.clientHeight) return; const a = el.clientWidth / el.clientHeight; portrait = a < 0.9; camera.setViewOffset(el.clientWidth, el.clientHeight, 0, -el.clientHeight * (portrait ? 0.1 : 0.09), el.clientWidth, el.clientHeight); camera.updateProjectionMatrix() }
    fitView()
    let dist = 11, yaw = 0.3, pitch = 0.15, tYaw = yaw, tPitch = pitch, tDist = dist
    const nodes = layout(items)
    // glow sprite
    const tc = document.createElement('canvas'); tc.width = tc.height = 64
    const g = tc.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.2, 'rgba(235,238,245,0.9)'); grad.addColorStop(0.5, 'rgba(180,186,198,0.25)'); grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64)
    const tex = new THREE.CanvasTexture(tc)
    const geo = new THREE.BufferGeometry().setFromPoints(nodes.map((n) => n.pos))
    geo.setAttribute('size', new THREE.Float32BufferAttribute(nodes.map((n) => n.size), 1))
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: el.clientHeight * 0.9 }, hi: { value: -1 } },
      vertexShader: 'attribute float size; uniform float scale; uniform float hi; varying float vHi; void main(){ vHi = float(abs(float(gl_VertexID) - hi) < 0.5); vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (0.42 + vHi*0.5) * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying float vHi; void main(){ vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(c.rgb, c.a * (0.85 + vHi*0.15)); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    const points = new THREE.Points(geo, mat); scene.add(points)
    // faint lines: each node to its nearest neighbour in the same group
    const seg: THREE.Vector3[] = []
    nodes.forEach((n, i) => { let best = -1, bd = 1e9; nodes.forEach((m, j) => { if (i !== j && m.item.group === n.item.group) { const d = n.pos.distanceToSquared(m.pos); if (d < bd) { bd = d; best = j } } }); if (best >= 0) seg.push(n.pos, nodes[best].pos) })
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color: 0x8e9199, transparent: true, opacity: 0.22 }))
    scene.add(lines)
    // background dust
    const dust = new THREE.BufferGeometry(); const dp: number[] = []; const r = rng('dust')
    for (let i = 0; i < 1400; i++) { const R = 12 + r() * 30, t = r() * Math.PI * 2, p = Math.acos(2 * r() - 1); dp.push(R * Math.sin(p) * Math.cos(t), R * Math.cos(p), R * Math.sin(p) * Math.sin(t)) }
    dust.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3))
    scene.add(new THREE.Points(dust, new THREE.PointsMaterial({ color: 0x6e7178, size: 0.05, transparent: true, opacity: 0.6 })))

    const ray = new THREE.Raycaster(); ray.params.Points = { threshold: 0.28 }
    const mouse = new THREE.Vector2(); let dragging = false, moved = 0, lx = 0, ly = 0, raf = 0, hovered = -1, idle = 0
    const pick = (cx: number, cy: number) => {
      const b = renderer.domElement.getBoundingClientRect()
      mouse.set(((cx - b.left) / b.width) * 2 - 1, -((cy - b.top) / b.height) * 2 + 1)
      ray.setFromCamera(mouse, camera)
      const hit = ray.intersectObject(points)[0]
      return hit ? hit.index ?? -1 : -1
    }
    const down = (e: PointerEvent) => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; renderer.domElement.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (dragging) { const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); tYaw -= dx * 0.005; tPitch = Math.max(-1.2, Math.min(1.2, tPitch + dy * 0.004)); lx = e.clientX; ly = e.clientY; idle = 0 }
      const i = pick(e.clientX, e.clientY)
      if (i !== hovered) { hovered = i; mat.uniforms.hi.value = i; renderer.domElement.style.cursor = i >= 0 ? 'pointer' : 'grab' }
      setHover(i >= 0 ? { item: nodes[i].item, x: e.clientX, y: e.clientY } : null)
    }
    const up = (e: PointerEvent) => { dragging = false; if (moved < 6) { const i = pick(e.clientX, e.clientY); onSelect(i >= 0 ? nodes[i].item : null) } }
    const wheel = (e: WheelEvent) => { e.preventDefault(); tDist = Math.max(4, Math.min(20, tDist + e.deltaY * 0.01)); idle = 0 }
    const resize = () => { renderer.setSize(el.clientWidth, el.clientHeight); camera.aspect = el.clientWidth / el.clientHeight; fitView(); mat.uniforms.scale.value = el.clientHeight * 0.9 }
    renderer.domElement.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    renderer.domElement.addEventListener('wheel', wheel, { passive: false })
    // Measure the map's own box (it can start at zero size and settle later), not just the window
    const ro = new ResizeObserver(resize); ro.observe(el)
    const v = new THREE.Vector3()
    let frame = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) return
      idle++
      if (!dragging && idle > 120) tYaw += 0.0012
      const s = selRef.current
      const focus = s ? nodes.find((n) => n.item.id === s.id)?.pos : null
      yaw += (tYaw - yaw) * 0.08; pitch += (tPitch - pitch) * 0.08; dist += ((focus ? Math.min(tDist, 7) : tDist * (portrait ? 1.45 : 1.12)) - dist) * 0.06
      const target = focus ?? new THREE.Vector3(0, -0.4, 0)
      camera.position.set(target.x + dist * Math.cos(pitch) * Math.sin(yaw), target.y + dist * Math.sin(pitch), target.z + dist * Math.cos(pitch) * Math.cos(yaw))
      camera.lookAt(target)
      renderer.render(scene, camera)
      if (++frame % 3 === 0) {
        setLabels(Object.keys(CENTER).filter((gname) => nodes.some((n) => n.item.group === gname)).map((gname) => {
          const ns = nodes.filter((n) => n.item.group === gname)
          v.set(0, 0, 0); ns.forEach((n) => v.add(n.pos)); v.divideScalar(ns.length); v.y = Math.max(...ns.map((n) => n.pos.y)) + 0.45
          v.project(camera); return { g: gname, x: (v.x * 0.5 + 0.5) * el.clientWidth, y: (-v.y * 0.5 + 0.5) * el.clientHeight, v: v.z < 1 }
        }))
      }
    }
    loop()
    return () => {
      cancelAnimationFrame(raf)
      renderer.domElement.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); ro.disconnect()
      geo.dispose(); mat.dispose(); tex.dispose(); dust.dispose(); lines.geometry.dispose(); renderer.dispose(); el.removeChild(renderer.domElement)
    }
  }, [items.map((i) => i.id).join('|')])
  return (
    <div ref={host} className="absolute inset-0" data-lenis-prevent>
      {labels.filter((l) => l.v).map((l) => <span key={l.g} className="pointer-events-none absolute -translate-x-1/2 text-[13px] font-medium text-white/45" style={{ left: l.x, top: l.y }}>{GROUP_LABEL[l.g]}</span>)}
      {hover && <div className="pointer-events-none fixed z-30 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-black shadow-xl" style={{ left: hover.x + 14, top: hover.y + 14 }}>{hover.item.title}</div>}
    </div>
  )
}

/** Lightweight fallback: an SVG constellation. No WebGL, no animation loop. */
function Flat({ items, selected, onSelect }: { items: CatalogItem[]; selected: CatalogItem | null; onSelect: (i: CatalogItem | null) => void }) {
  const nodes = layout(items).map((n) => ({ ...n, x: 50 + n.pos.x * 11 + n.pos.z * 3, y: 55 - n.pos.y * 11 }))
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" className="absolute inset-x-0 bottom-28 top-[290px] h-auto w-full md:inset-0 md:h-full" role="list" aria-label="Constellation of my work" onClick={(e) => e.target === e.currentTarget && onSelect(null)}>
      {GROUPS.map((g) => { const ns = nodes.filter((n) => n.item.group === g); return ns.slice(1).map((n, i) => <line key={n.item.id} x1={ns[i].x} y1={ns[i].y} x2={n.x} y2={n.y} stroke="rgba(160,165,175,0.25)" strokeWidth="0.12" />) })}
      {GROUPS.map((g) => { const c = CENTER[g]; return nodes.some((n) => n.item.group === g) ? <text key={g} x={50 + c[0] * 11 + c[2] * 3} y={55 - c[1] * 11 - 16} textAnchor="middle" fontSize="2.2" fill="rgba(255,255,255,0.45)">{GROUP_LABEL[g]}</text> : null })}
      {nodes.map((n) => (
        <g key={n.item.id} role="listitem" tabIndex={0} aria-label={n.item.title} onClick={() => onSelect(n.item)} onKeyDown={(e) => e.key === 'Enter' && onSelect(n.item)} className="cursor-pointer">
          <circle cx={n.x} cy={n.y} r={3} fill="transparent" />
          <circle cx={n.x} cy={n.y} r={selected?.id === n.item.id ? 1.6 : n.size * 0.8} fill="#fff" opacity={selected && selected.id !== n.item.id ? 0.5 : 1} style={{ filter: 'drop-shadow(0 0 1.2px rgba(255,255,255,0.9))' }} />
        </g>
      ))}
    </svg>
  )
}

/** Shloimy's Universe: the solar system (each planet a part of the site), plus the map of everything. */
export default function Universe() {
  const a = useAppearance()
  useMeta(a.universe_title, 'An interactive solar system: every planet is a part of Shloimy’s world. Also a map of every project, article, creative piece and tool.')
  const [view, setView] = useState<'solar' | 'map'>(() => (new URLSearchParams(location.search).get('view') === 'map' ? 'map' : 'solar'))
  return (
    <div className="on-dark relative bg-black">
      {view === 'solar' ? (
        <section className="relative h-[100svh] text-white">
          <SolarSystemView back="/universe" full className="absolute inset-0" />
          <div className="pointer-events-none absolute inset-x-0 top-24 z-10">
            <div className="wrap">
              <h1 className="text-[clamp(2rem,4.6vw,3.6rem)] font-[640] leading-none tracking-[-0.045em]"><span className="liquid-metal">{a.universe_title}</span></h1>
              <p className="mt-2 max-w-sm text-white/60">{a.universe_subtitle}</p>
            </div>
          </div>
        </section>
      ) : <Constellation />}
      <div className="absolute bottom-14 left-1/2 z-20 flex w-max -translate-x-1/2 gap-1 whitespace-nowrap rounded-full bg-white/10 p-1 text-[13px] backdrop-blur-md ring-1 ring-white/15" role="tablist" aria-label="Universe view">
        <button role="tab" aria-selected={view === 'solar'} onClick={() => setView('solar')} className={cn('h-8 rounded-full px-4 transition', view === 'solar' ? 'bg-white text-black' : 'text-white/75')}>Solar system</button>
        <button role="tab" aria-selected={view === 'map'} onClick={() => setView('map')} className={cn('h-8 rounded-full px-4 transition', view === 'map' ? 'bg-white text-black' : 'text-white/75')}>Everything I’ve made</button>
      </div>
    </div>
  )
}
