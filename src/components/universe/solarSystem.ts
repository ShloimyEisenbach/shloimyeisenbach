import * as THREE from 'three'
import type { PlanetKey } from '@/lib/appearance'

/**
 * Shloimy's Universe: a small solar system with the logo as its sun.
 * Planets orbit at Kepler-like speeds; textures and atmospheres are generated (no downloaded assets).
 */
export interface SolarPlanet { planet: PlanetKey; label: string; path: string }
export interface SolarApi {
  setZoom(z: number): void
  setVisible(v: boolean): void
  flyTo(planet: PlanetKey): Promise<void>
  reset(): void
  dispose(): void
}

interface Look { r: number; orbit: number; colors: string[]; bands?: boolean; atmo: string; ring?: boolean; tilt?: number }
const LOOK: Record<PlanetKey, Look> = {
  mercury: { r: 0.28, orbit: 3.2, colors: ['#8d8a86', '#5f5c59', '#b3afa9'], atmo: '#c8c2b8' },
  venus: { r: 0.42, orbit: 4.5, colors: ['#e6cf9e', '#c9a46a', '#f2e2bd'], bands: true, atmo: '#ffd99a' },
  earth: { r: 0.46, orbit: 6, colors: ['#1d4f91', '#2f7a4a', '#e9eef5'], atmo: '#6fb4ff' },
  mars: { r: 0.34, orbit: 7.4, colors: ['#b3502c', '#7d3018', '#d9855a'], atmo: '#ff9b6b' },
  jupiter: { r: 0.95, orbit: 9.6, colors: ['#d9b48a', '#9c6b45', '#efe0c8', '#b8865c'], bands: true, atmo: '#f3cf9f' },
  saturn: { r: 0.8, orbit: 12.2, colors: ['#e3cf9c', '#b79a62', '#f4e8c6'], bands: true, atmo: '#f5e2b0', ring: true, tilt: 0.45 },
  neptune: { r: 0.6, orbit: 14.6, colors: ['#2a4fd1', '#1b2f8a', '#5f86ff'], bands: true, atmo: '#7aa2ff' },
}

function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 } }

function planetTexture(l: Look, seed: number) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256
  const g = c.getContext('2d')!, r = rng(seed)
  g.fillStyle = l.colors[0]; g.fillRect(0, 0, 512, 256)
  if (l.bands) {
    for (let y = 0; y < 256; y += 4 + r() * 14) { g.fillStyle = l.colors[Math.floor(r() * l.colors.length)]; g.globalAlpha = 0.35 + r() * 0.5; g.fillRect(0, y, 512, 3 + r() * 12) }
    g.globalAlpha = 1
  } else {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = l.colors[1 + Math.floor(r() * (l.colors.length - 1))]; g.globalAlpha = 0.25 + r() * 0.5
      g.beginPath(); g.ellipse(r() * 512, r() * 256, 4 + r() * 40, 3 + r() * 22, r() * Math.PI, 0, Math.PI * 2); g.fill()
    }
    g.globalAlpha = 1
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping
  return t
}

function glowTexture(inner: string) {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!, gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  gr.addColorStop(0, inner); gr.addColorStop(0.25, 'rgba(255,240,220,0.55)'); gr.addColorStop(0.6, 'rgba(180,190,220,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

function logoTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512
  const g = c.getContext('2d')!
  const grd = g.createLinearGradient(80, 80, 432, 432)
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.45, '#8b9099'); grd.addColorStop(1, '#e6e8eb')
  g.fillStyle = '#050506'; g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 6; g.stroke()
  g.fillStyle = grd; g.font = '700 230px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText('SE', 256, 270)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

const atmoVertex = 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }'
const atmoFragment = 'uniform vec3 color; uniform float strength; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 3.5); gl_FragColor = vec4(color, f * strength); }'

export function createSolarSystem(host: HTMLElement, opts: { planets: SolarPlanet[]; labels: (planet: PlanetKey) => HTMLElement | null; onSelect: (p: SolarPlanet) => void; lite: boolean }): SolarApi {
  const renderer = new THREE.WebGLRenderer({ antialias: !opts.lite, alpha: true, powerPreference: opts.lite ? 'low-power' : 'high-performance' })
  renderer.setPixelRatio(Math.min(opts.lite ? 1.5 : 2, devicePixelRatio))
  renderer.setSize(host.clientWidth, host.clientHeight)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  host.appendChild(renderer.domElement)
  renderer.domElement.style.touchAction = 'pan-y' // vertical page scrolling keeps working on phones

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, host.clientWidth / host.clientHeight, 0.1, 400)

  // Sun: the logo, wrapped in light
  const sunLight = new THREE.PointLight(0xfff1dc, 3.2, 0, 0); scene.add(sunLight)
  scene.add(new THREE.AmbientLight(0x5a6478, 0.5))
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,240,1)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
  glow.scale.set(6, 6, 1); scene.add(glow)
  const logo = new THREE.Sprite(new THREE.SpriteMaterial({ map: logoTexture(), transparent: true, depthWrite: false }))
  logo.scale.set(1.5, 1.5, 1); scene.add(logo)

  // Star field
  const sp: number[] = [], r0 = rng(7)
  for (let i = 0; i < (opts.lite ? 900 : 2200); i++) { const R = 60 + r0() * 120, t = r0() * Math.PI * 2, ph = Math.acos(2 * r0() - 1); sp.push(R * Math.sin(ph) * Math.cos(t), R * Math.cos(ph), R * Math.sin(ph) * Math.sin(t)) }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xc9ccd1, size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false }))
  scene.add(stars)

  interface Body { def: SolarPlanet; look: Look; pivot: THREE.Object3D; mesh: THREE.Mesh; angle: number; speed: number }
  const bodies: Body[] = opts.planets.map((def, i) => {
    const look = LOOK[def.planet]
    const pivot = new THREE.Object3D(); scene.add(pivot)
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(look.r, opts.lite ? 32 : 48, opts.lite ? 24 : 32), new THREE.MeshStandardMaterial({ map: planetTexture(look, 11 + i * 97), roughness: 0.9, metalness: 0 }))
    mesh.position.x = look.orbit
    mesh.rotation.z = look.tilt ?? 0.2
    mesh.userData.planet = def.planet
    pivot.add(mesh)
    // glowing atmosphere
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(look.r * 1.12, 32, 24), new THREE.ShaderMaterial({ vertexShader: atmoVertex, fragmentShader: atmoFragment, uniforms: { color: { value: new THREE.Color(look.atmo) }, strength: { value: 0.8 } }, transparent: true, blending: THREE.AdditiveBlending, side: THREE.FrontSide, depthWrite: false }))
    mesh.add(atmo)
    if (look.ring) {
      const rc = document.createElement('canvas'); rc.width = 256; rc.height = 8
      const g = rc.getContext('2d')!, gr = g.createLinearGradient(0, 0, 256, 0)
      ;[[0, 0], [0.12, 0.5], [0.3, 0.85], [0.45, 0.3], [0.55, 0.8], [0.8, 0.55], [1, 0]].forEach(([o, a]) => gr.addColorStop(o, `rgba(230,214,170,${a})`))
      g.fillStyle = gr; g.fillRect(0, 0, 256, 8)
      const geo = new THREE.RingGeometry(look.r * 1.35, look.r * 2.3, 96)
      const pos = geo.attributes.position, uv = geo.attributes.uv, v = new THREE.Vector3()
      for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k); uv.setXY(k, (v.length() - look.r * 1.35) / (look.r * 0.95), 0.5) }
      const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, side: THREE.DoubleSide, depthWrite: false }))
      ring.rotation.x = Math.PI / 2
      mesh.add(ring)
    }
    // orbit path
    const pts = Array.from({ length: 160 }, (_, k) => new THREE.Vector3(Math.cos((k / 160) * Math.PI * 2) * look.orbit, 0, Math.sin((k / 160) * Math.PI * 2) * look.orbit))
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8e9199, transparent: true, opacity: 0.16 })))
    const angle = (i * 2.399) % (Math.PI * 2) // golden-angle spread so they don't line up
    return { def, look, pivot, mesh, angle, speed: 0.55 / Math.pow(look.orbit, 1.5) }
  })

  // Camera state
  // Portrait screens look down more steeply so the orbits spread over the tall screen instead of a thin band
  const portrait = host.clientWidth / Math.max(1, host.clientHeight) < 0.9
  let zoom = 0, yaw = -0.5, pitch = portrait ? 0.95 : 0.42, tYaw = yaw, tPitch = pitch, mx = 0, my = 0
  let fly: { body: Body; t: number; from: THREE.Vector3; fromLook: THREE.Vector3; resolve: () => void } | null = null
  let focus: Body | null = null
  const lookAt = new THREE.Vector3()
  const sunPos = new THREE.Vector3()
  // Narrow (portrait) screens pull the camera back so the outer orbits still fit across the width
  let fit = 1
  const camDist = () => (34 - zoom * 14) * fit

  // Pointer: hover gives a gentle camera drift; drag turns the system
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  let dragging = false, moved = 0, lx = 0, ly = 0, hovered: Body | null = null
  const meshes = bodies.map((b) => b.mesh)
  const pick = (x: number, y: number) => {
    const r = renderer.domElement.getBoundingClientRect()
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(meshes, false)[0]
    return hit ? bodies.find((b) => b.mesh === hit.object) ?? null : null
  }
  const el = renderer.domElement
  const down = (e: PointerEvent) => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY }
  const move = (e: PointerEvent) => {
    const r = el.getBoundingClientRect()
    mx = ((e.clientX - r.left) / r.width - 0.5) * 2; my = ((e.clientY - r.top) / r.height - 0.5) * 2
    if (dragging) {
      const dx = e.clientX - lx, dy = e.clientY - ly; moved += Math.abs(dx) + Math.abs(dy); lx = e.clientX; ly = e.clientY
      tYaw += dx * 0.005
      if (e.pointerType === 'mouse') tPitch = Math.max(0.08, Math.min(1.2, tPitch + dy * 0.004))
    }
    if (e.pointerType === 'mouse') {
      const h = pick(e.clientX, e.clientY)
      if (h !== hovered) { hovered = h; el.style.cursor = h ? 'pointer' : 'grab' }
    }
  }
  const up = (e: PointerEvent) => {
    const wasDrag = moved > 8; dragging = false
    if (wasDrag || fly) return
    const b = pick(e.clientX, e.clientY)
    if (b) opts.onSelect(b.def)
  }
  el.addEventListener('pointerdown', down); addEventListener('pointermove', move, { passive: true }); el.addEventListener('pointerup', up)
  addEventListener('pointerup', () => (dragging = false))
  el.style.cursor = 'grab'

  const tmp = new THREE.Vector3(), proj = new THREE.Vector3()
  let raf = 0, visible = true, last = performance.now()
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now
    const slow = fly ? 0.15 : 1
    bodies.forEach((b) => { b.angle += b.speed * dt * slow; b.pivot.rotation.y = b.angle; b.mesh.rotation.y += dt * 0.25 })
    stars.rotation.y += dt * 0.004

    yaw += (tYaw + mx * 0.12 - yaw) * 0.05
    pitch += (tPitch - my * 0.06 - pitch) * 0.05
    const d = camDist()
    const orbitPos = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d)
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 1.6)
      const e = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - Math.pow(-2 * fly.t + 2, 3) / 2
      fly.body.mesh.getWorldPosition(tmp)
      const toward = tmp.clone().add(tmp.clone().normalize().multiplyScalar(fly.body.look.r * 3.2)).add(new THREE.Vector3(0, fly.body.look.r * 1.2, 0))
      camera.position.lerpVectors(fly.from, toward, e)
      lookAt.lerpVectors(fly.fromLook, tmp, e)
      if (fly.t >= 1) { const r = fly.resolve; focus = fly.body; fly = null; r() }
    } else if (focus) {
      focus.mesh.getWorldPosition(tmp)
      camera.position.copy(tmp.clone().add(tmp.clone().normalize().multiplyScalar(focus.look.r * 3.2)).add(new THREE.Vector3(0, focus.look.r * 1.2, 0)))
      lookAt.copy(tmp)
    } else {
      camera.position.lerp(orbitPos, 0.08)
      lookAt.lerp(new THREE.Vector3(0, 0, 0), 0.08)
    }
    camera.lookAt(lookAt)
    renderer.render(scene, camera)

    // Labels follow their planets
    const W = host.clientWidth, H = host.clientHeight
    // Screen height of the sun: labels sit on the side of their planet that faces away from it
    sunPos.set(0, 0, 0).project(camera)
    const sunY = (-sunPos.y * 0.5 + 0.5) * H
    bodies.forEach((b) => {
      const lab = opts.labels(b.def.planet); if (!lab) return
      b.mesh.getWorldPosition(proj); const dist = camera.position.distanceTo(proj); proj.project(camera)
      const behind = proj.z > 1
      const x = (proj.x * 0.5 + 0.5) * W, y = (-proj.y * 0.5 + 0.5) * H
      const offset = (b.look.r / dist) * H * 1.1 + 14
      // Keep every label fully on screen; hide it while its planet is out of view
      const half = (lab.offsetWidth || 90) / 2 + 6
      const lx = Math.max(half, Math.min(W - half, x))
      const off = x < -20 || x > W + 20 || y < -20 || y > H + 20
      const above = y < sunY - 4
      lab.style.transform = above ? `translate3d(${lx}px, ${y - offset}px, 0) translate(-50%, -100%)` : `translate3d(${lx}px, ${y + offset}px, 0) translate(-50%, 0)`
      lab.style.opacity = behind || off || focus || fly ? '0' : '1'
      lab.dataset.hover = String(hovered === b)
    })
    raf = visible && !document.hidden ? requestAnimationFrame(tick) : 0
  }
  const resize = () => {
    const W = host.clientWidth, H = host.clientHeight
    camera.aspect = W / H
    fit = Math.min(1.9, Math.max(1, 1.02 / camera.aspect))
    // On portrait screens, lower the system a little so the heading above it has room
    // Portrait and very short screens: lower the system so the heading above it has room
    if (camera.aspect < 0.9) camera.setViewOffset(W, H, 0, -H * 0.07, W, H); else if (H < 560) camera.setViewOffset(W, H, 0, -H * 0.1, W, H); else camera.clearViewOffset()
    camera.updateProjectionMatrix(); renderer.setSize(W, H)
  }
  const ro = new ResizeObserver(resize); ro.observe(host)
  const onVis = () => { if (!document.hidden && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) } }
  document.addEventListener('visibilitychange', onVis)
  raf = requestAnimationFrame(tick)

  return {
    setZoom(z) { zoom = Math.max(0, Math.min(1, z)) },
    setVisible(v) { visible = v; if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) } },
    flyTo(planet) {
      const body = bodies.find((b) => b.def.planet === planet)
      if (!body) return Promise.resolve()
      return new Promise((resolve) => { focus = null; fly = { body, t: 0, from: camera.position.clone(), fromLook: lookAt.clone(), resolve } })
    },
    reset() { fly = null; focus = null },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis)
      el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); el.removeEventListener('pointerup', up)
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose()
        const mats = (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as (THREE.Material & { map?: THREE.Texture | null })[]
        mats.forEach((x) => { x.map?.dispose(); x.dispose() })
      })
      renderer.dispose(); el.remove()
    },
  }
}
