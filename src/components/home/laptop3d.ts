import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * A silver laptop built from original geometry (no downloaded model).
 * setProgress(0→1): enters closed → lid opens → display turns on → camera moves into the screen.
 */
export interface LaptopApi { setProgress(p: number): void; setVisible(v: boolean): void; dispose(): void }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const seg = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function createLaptop(host: HTMLElement, opts: { screen: string | null; fallback: (c: HTMLCanvasElement) => void; dark: () => boolean }): LaptopApi {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.75, devicePixelRatio))
  renderer.setSize(host.clientWidth, host.clientHeight)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex

  let progress = 0, visible = true, raf = 0
  const t0 = performance.now()
  const camera = new THREE.PerspectiveCamera(32, host.clientWidth / host.clientHeight, 0.05, 100)

  // Materials: brushed aluminium, dark glass, keyboard
  const aluminium = new THREE.MeshPhysicalMaterial({ color: 0xb4b8be, metalness: 1, roughness: 0.36, clearcoat: 0.3, clearcoatRoughness: 0.4 })
  const darkGlass = new THREE.MeshPhysicalMaterial({ color: 0x050506, metalness: 0.2, roughness: 0.08, clearcoat: 1 })
  const kbCanvas = document.createElement('canvas'); kbCanvas.width = 1024; kbCanvas.height = 420
  {
    const g = kbCanvas.getContext('2d')!
    g.fillStyle = '#1a1b1e'; g.fillRect(0, 0, 1024, 420)
    const rows = [14, 14, 13, 12, 11]
    rows.forEach((n, r) => {
      const kw = 1000 / 14.6
      for (let k = 0; k < n; k++) {
        g.fillStyle = '#0c0c0e'
        const x = 14 + k * kw + (14 - n) * kw * 0.5, y = 14 + r * 70
        g.beginPath(); g.roundRect(x, y, kw - 8, 60, 8); g.fill()
      }
    })
    g.fillStyle = '#0c0c0e'; g.beginPath(); g.roundRect(300, 364, 420, 46, 8); g.fill()
  }
  const kbTex = new THREE.CanvasTexture(kbCanvas); kbTex.colorSpace = THREE.SRGBColorSpace; kbTex.anisotropy = 4
  const keyboard = new THREE.MeshStandardMaterial({ map: kbTex, roughness: 0.7, metalness: 0.1 })
  const trackpad = new THREE.MeshPhysicalMaterial({ color: 0xb9bcc2, metalness: 0.9, roughness: 0.45 })

  const W = 3.2, D = 2.2, BASE_H = 0.11, LID_T = 0.06
  const laptop = new THREE.Group(); scene.add(laptop)
  const base = new THREE.Mesh(new RoundedBoxGeometry(W, BASE_H, D, 6, 0.06), aluminium)
  base.position.y = BASE_H / 2; laptop.add(base)
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.84, D * 0.4), keyboard)
  kb.rotation.x = -Math.PI / 2; kb.position.set(0, BASE_H + 0.001, -D * 0.16); laptop.add(kb)
  const tp = new THREE.Mesh(new RoundedBoxGeometry(W * 0.36, 0.004, D * 0.3, 2, 0.002), trackpad)
  tp.position.set(0, BASE_H + 0.002, D * 0.27); laptop.add(tp)

  // Lid hinged at the back edge
  const hinge = new THREE.Group(); hinge.position.set(0, BASE_H, -D / 2); laptop.add(hinge)
  const lid = new THREE.Mesh(new RoundedBoxGeometry(W, LID_T, D, 6, 0.04), aluminium)
  lid.position.set(0, LID_T / 2, D / 2); hinge.add(lid)
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.97, D * 0.95), darkGlass)
  bezel.rotation.x = Math.PI / 2; bezel.position.set(0, -0.0015, D / 2); hinge.add(bezel)

  // The display: black when off, the screenshot when on
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, side: THREE.DoubleSide })
  const SW = W * 0.9, SH = D * 0.86
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenMat)
  // faces the keyboard when closed; upright and facing the viewer when open
  screen.rotation.x = Math.PI / 2; screen.position.set(0, -0.003, D / 2 + 0.01); hinge.add(screen)

  const applyTexture = (t: THREE.Texture) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; screenMat.map = t; screenMat.needsUpdate = true }
  const useFallback = () => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1000; opts.fallback(c); applyTexture(new THREE.CanvasTexture(c)) }
  if (opts.screen) {
    const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous')
    loader.load(opts.screen, (t) => {
      // crop to the screen's shape (cover)
      const img = t.image as HTMLImageElement, ar = SW / SH, iar = img.width / img.height
      if (iar > ar) { t.repeat.set(ar / iar, 1); t.offset.set((1 - ar / iar) / 2, 0) } else { t.repeat.set(1, iar / ar); t.offset.set(0, (1 - iar / ar) / 2) }
      applyTexture(t)
    }, undefined, useFallback)
  } else useFallback()

  // Soft shadow on the floor
  const sc = document.createElement('canvas'); sc.width = sc.height = 128
  { const g = sc.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128) }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.7, D * 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.01; laptop.add(shadow)

  // Screen glow on the keyboard once the display is on
  const glow = new THREE.PointLight(0x9fb4ff, 0, 4, 2); glow.position.set(0, 1, 0.2); laptop.add(glow)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x222233, 0.6))
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(3, 5, 4); scene.add(key)

  const screenCenter = new THREE.Vector3()
  const camFrom = new THREE.Vector3(), camTo = new THREE.Vector3(), look = new THREE.Vector3()

  function layout(p: number, time: number) {
    const enter = ease(seg(p, 0, 0.18)), open = ease(seg(p, 0.14, 0.5)), on = seg(p, 0.46, 0.6), zoom = ease(seg(p, 0.58, 1))
    laptop.position.y = lerp(-1.4, 0, enter) + Math.sin(time * 0.0012) * 0.02 * (1 - zoom)
    laptop.rotation.y = lerp(0.9, 0, enter) * (1 - zoom) + lerp(-0.25, 0, open) * (1 - zoom)
    hinge.rotation.x = lerp(0, -1.85, open) // ~106° open
    const c = 1 * on
    screenMat.color.setRGB(c, c, c)
    glow.intensity = on * 1.2
    renderer.toneMappingExposure = 1
    // camera: three-quarter view → straight at the display, close enough that it fills the view
    screen.getWorldPosition(screenCenter)
    const aspect = camera.aspect
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    if (aspect < 0.9) {
      // Tall phone screens: a raised three-quarter view of the whole laptop (it fills more of a tall screen
      // than a straight-on view), drifting a little closer as the display turns on. Never cropped.
      const whole = (W * 0.53) / (tanV * aspect)
      const dist = lerp(whole * 1.22, whole * 1.03, open)
      const tilt = lerp(0.62, 0.42, open) // radians above the horizon: from above while closed, lower once open
      look.set(0, lerp(0.25, 0.62, open), 0)
      camera.position.set(0, look.y + Math.sin(tilt) * dist, Math.cos(tilt) * dist)
      camera.lookAt(look)
      return
    }
    // Distance at which the whole laptop (plus a small margin) fits across the screen
    const wholeDist = (W * 0.56) / (tanV * aspect)
    const fitDist = Math.max((SH / 2) / tanV * Math.max(1, (SW / SH) / aspect) * 0.92, aspect < 1 ? wholeDist * 0.98 : 0)
    const k = Math.max(1, wholeDist / 7.8)
    camFrom.set(0, 2.4 * k, 7.4 * k)
    // normal of the open screen
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(screen.getWorldQuaternion(new THREE.Quaternion()))
    camTo.copy(screenCenter).addScaledVector(n, fitDist)
    camera.position.lerpVectors(camFrom, camTo, zoom)
    look.lerpVectors(new THREE.Vector3(0, 0.6, 0), screenCenter, Math.min(1, zoom * 1.4))
    camera.lookAt(look)
  }
  function render() { layout(progress, performance.now() - t0); renderer.render(scene, camera) }
  const loop = () => { render(); raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0 }
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight
    camera.aspect = w / h
    // Tall phone screens: move the laptop a little below the middle, under the section title
    if (camera.aspect < 0.9) camera.setViewOffset(w, h, 0, -h * 0.17, w, h); else camera.clearViewOffset()
    camera.updateProjectionMatrix(); renderer.setSize(w, h); render()
  }
  addEventListener('resize', resize)
  resize()
  const onVis = () => { if (!document.hidden && visible && !raf) raf = requestAnimationFrame(loop) }
  document.addEventListener('visibilitychange', onVis)
  raf = requestAnimationFrame(loop)

  return {
    setProgress(p) { progress = p },
    setVisible(v) { visible = v; if (v && !raf) raf = requestAnimationFrame(loop) },
    dispose() {
      cancelAnimationFrame(raf); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis)
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | undefined; mat?.dispose?.() })
      envTex.dispose(); pmrem.dispose(); kbTex.dispose(); screenMat.map?.dispose(); renderer.dispose(); renderer.domElement.remove()
    },
  }
}
