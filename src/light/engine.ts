import * as THREE from 'three'

/**
 * "Write in light": a word drawn by thousands of glowing particles.
 * Everything moves on the graphics card (one draw call); the page only feeds it a clock, the pointer and two springs.
 */

const VERT = /* glsl */ `
uniform float uTime, uProgress, uExplode, uPointerStrength, uSize, uPixelRatio, uSpan;
uniform vec2 uPointer;
attribute vec3 aTarget;
attribute vec3 aStart;
attribute vec4 aRand; // delay, size, phase, shade
varying float vShade, vGlow, vAlpha;

vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }

void main() {
  // Each particle leaves the galaxy at its own moment and settles into its letter
  float t = clamp((uProgress - aRand.x * 0.55) / 0.45, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - t, 4.0);
  // A slowly turning spiral galaxy, tilted toward you
  vec3 galaxy = rotX(rotY(aStart, uTime * 0.18), 1.08);
  galaxy.y += sin(uTime * 0.6 + aRand.z * 9.0) * 0.25;
  vec3 p = mix(galaxy, aTarget, e);

  // A gentle breath once it has landed
  p += vec3(sin(uTime * 1.3 + aRand.z * 6.28), cos(uTime * 1.1 + aRand.z * 5.1), sin(uTime * 0.7 + aRand.z * 4.3)) * 0.018 * e;

  // Tap: burst outward, then the springs pull it home
  float th = aRand.z * 6.2831, ph = acos(2.0 * fract(aRand.w * 7.31 + aRand.x) - 1.0);
  vec3 dir = vec3(sin(ph) * cos(th), sin(ph) * sin(th) * 0.8, cos(ph) * 0.6);
  p += dir * uExplode * (1.8 + aRand.y * 4.0);

  // Your finger or mouse pushes the light away
  vec2 d = p.xy - uPointer;
  float dist = length(d);
  float f = smoothstep(1.35, 0.0, dist) * uPointerStrength;
  p.xy += normalize(d + 0.0001) * f * 0.75;
  p.z += f * 1.2;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.55 + aRand.y) * uPixelRatio * (12.0 / -mv.z) * (1.0 + f * 0.8);

  // A band of brighter light sweeps across the word, like light on polished silver
  float sweep = mod(uTime * 0.28, 1.6) - 0.3;
  float x01 = p.x / uSpan + 0.5;
  vGlow = exp(-pow((x01 - sweep) * 7.0, 2.0)) * e + f * 0.9;
  vShade = aRand.w;
  vAlpha = mix(0.35, 1.0, e);
}`

const FRAG = /* glsl */ `
uniform vec3 uColorA, uColorB, uColorHot;
varying float vShade, vGlow, vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float core = smoothstep(0.5, 0.0, r);
  core *= core;
  vec3 col = mix(uColorA, uColorB, vShade);
  col = mix(col, uColorHot, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(col * (0.95 + vGlow * 1.5), core * vAlpha);
}`

export interface LightOptions { count: number; reduced: boolean }

/** Turns a word into points: draws it on a hidden canvas and keeps the pixels that are inside the letters. */
function samplePoints(word: string, count: number, span: number): Float32Array {
  const hebrew = /[\u0590-\u05FF]/.test(word)
  const W = 1400, H = 420
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })!
  const family = hebrew ? '"Frank Ruhl Libre Variable", "Frank Ruhl Libre", serif' : '"Inter Variable", Inter, system-ui, sans-serif'
  let size = 300
  x.font = `800 ${size}px ${family}`
  const wMeasured = x.measureText(word).width
  if (wMeasured > W * 0.92) size = Math.floor(size * (W * 0.92) / wMeasured)
  x.font = `800 ${size}px ${family}`
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'
  x.direction = hebrew ? 'rtl' : 'ltr'
  x.fillText(word, W / 2, H / 2)
  const data = x.getImageData(0, 0, W, H).data
  const inside: number[] = []
  let minX = W, maxX = 0
  for (let y = 0; y < H; y += 2) for (let px = 0; px < W; px += 2) {
    if (data[(y * W + px) * 4 + 3] > 128) { inside.push(px, y); if (px < minX) minX = px; if (px > maxX) maxX = px }
  }
  const out = new Float32Array(count * 3)
  const n = inside.length / 2
  if (!n) return out
  const textW = Math.max(1, maxX - minX)
  const scale = span / Math.max(textW, W * 0.35)
  for (let i = 0; i < count; i++) {
    const k = Math.floor(Math.random() * n) * 2
    out[i * 3] = (inside[k] - W / 2 + Math.random() * 2 - 1) * scale
    out[i * 3 + 1] = -(inside[k + 1] - H / 2 + Math.random() * 2 - 1) * scale
    out[i * 3 + 2] = (Math.random() - 0.5) * 0.35
  }
  return out
}

export class LightWriter {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
  private geo = new THREE.BufferGeometry()
  private mat: THREE.ShaderMaterial
  private points: THREE.Points
  private raf = 0
  private clock = new THREE.Clock()
  private progress = 0
  private explode = 0
  private explodeV = 0
  private pointer = new THREE.Vector2(99, 99)
  private pointerTarget = new THREE.Vector2(99, 99)
  private strength = 0
  private strengthTarget = 0
  private tilt = new THREE.Vector2()
  private span = 8
  private word = ''
  private running = true
  private ro: ResizeObserver

  constructor(private canvas: HTMLCanvasElement, private opts: LightOptions) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    this.camera.position.set(0, 0, 12)
    const n = opts.count
    const start = new Float32Array(n * 3), rand = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      // A flat spiral galaxy to start from
      const arm = i % 3, r = Math.pow(Math.random(), 0.6) * 7 + 0.4
      const a = r * 0.9 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.6
      start[i * 3] = Math.cos(a) * r
      start[i * 3 + 1] = (Math.random() - 0.5) * 0.6 * (1.2 - r / 8)
      start[i * 3 + 2] = Math.sin(a) * r
      rand.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    this.geo.setAttribute('aStart', new THREE.BufferAttribute(start, 3))
    this.geo.setAttribute('aTarget', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    this.geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4))
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50)
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uProgress: { value: 0 }, uExplode: { value: 0 }, uPointer: { value: this.pointer }, uPointerStrength: { value: 0 },
        uSize: { value: 2.4 }, uPixelRatio: { value: this.renderer.getPixelRatio() }, uSpan: { value: 8 },
        uColorA: { value: new THREE.Color('#aab3c2') }, uColorB: { value: new THREE.Color('#ffffff') }, uColorHot: { value: new THREE.Color('#ffffff') },
      },
    })
    this.points = new THREE.Points(this.geo, this.mat)
    this.scene.add(this.points)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    this.resize()
    document.addEventListener('visibilitychange', this.onVis)
    this.loop()
  }

  private onVis = () => { this.running = !document.hidden; if (this.running) { this.clock.getDelta(); this.loop() } }

  private visibleSize() {
    const h = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z
    return { w: h * this.camera.aspect, h }
  }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const v = this.visibleSize()
    this.span = Math.min(v.w * (w < 640 ? 0.9 : 0.78), v.h * 2.6)
    this.mat.uniforms.uSpan.value = this.span
    this.mat.uniforms.uSize.value = w < 640 ? 2.5 : 3.0
    if (this.word) this.setTargets(this.word, false)
  }

  private setTargets(word: string, replay: boolean) {
    const t = samplePoints(word, this.opts.count, this.span)
    const attr = this.geo.getAttribute('aTarget') as THREE.BufferAttribute
    ;(attr.array as Float32Array).set(t)
    attr.needsUpdate = true
    if (replay) this.progress = this.opts.reduced ? 1 : 0
  }

  /** Shows a new word: the particles go back to the galaxy and fly into the new letters. */
  write(word: string) {
    this.word = word.trim().slice(0, 18) || 'Shalom'
    const go = () => this.setTargets(this.word, true)
    // Make sure the letter shapes are loaded before they're measured
    const fam = /[\u0590-\u05FF]/.test(this.word) ? '"Frank Ruhl Libre Variable"' : '"Inter Variable"'
    if (document.fonts?.load) document.fonts.load(`800 100px ${fam}`, this.word).then(go, go); else go()
  }

  /** Bursts the word apart; it pulls itself back together. */
  burst() { this.explodeV += this.opts.reduced ? 0 : 3.2 }

  /** Pointer in screen pixels relative to the canvas, or null when it leaves. */
  setPointer(x: number | null, y = 0) {
    if (x === null) { this.strengthTarget = 0; return }
    const v = this.visibleSize(), w = this.canvas.clientWidth, h = this.canvas.clientHeight
    this.pointerTarget.set((x / w - 0.5) * v.w, -(y / h - 0.5) * v.h)
    if (this.pointer.x > 50) this.pointer.copy(this.pointerTarget)
    this.strengthTarget = 1
    this.tilt.set((x / w - 0.5), (y / h - 0.5))
  }

  /** A picture of the current frame. */
  snapshot(): string {
    this.renderer.render(this.scene, this.camera)
    const src = this.renderer.domElement
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
    const x = c.getContext('2d')!
    const g = x.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.7)
    g.addColorStop(0, '#16181d'); g.addColorStop(1, '#050506')
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height)
    x.drawImage(src, 0, 0)
    x.fillStyle = 'rgba(255,255,255,0.55)'; x.font = `${Math.round(c.height * 0.022)}px Inter, system-ui, sans-serif`; x.textAlign = 'center'
    x.fillText('shloimyeisenbach.com/light', c.width / 2, c.height * 0.95)
    return c.toDataURL('image/png')
  }

  private loop = () => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 1 / 20)
    const u = this.mat.uniforms
    u.uTime.value += dt
    // Forming takes about 2.6 seconds
    this.progress = Math.min(1, this.progress + dt / 2.6)
    u.uProgress.value = this.progress
    // Springs: the burst, the pointer and its strength
    this.explodeV += (-this.explode * 26 - this.explodeV * 7.5) * dt
    this.explode = Math.max(0, this.explode + this.explodeV * dt)
    u.uExplode.value = this.explode
    this.pointer.lerp(this.pointerTarget, Math.min(1, dt * 14))
    this.strength += (this.strengthTarget - this.strength) * Math.min(1, dt * (this.strengthTarget > this.strength ? 10 : 2.5))
    u.uPointerStrength.value = this.strength
    // The whole word leans a little toward the pointer
    this.points.rotation.y += ((this.tilt.x * 0.35) - this.points.rotation.y) * Math.min(1, dt * 3)
    this.points.rotation.x += ((this.tilt.y * 0.25) - this.points.rotation.x) * Math.min(1, dt * 3)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    document.removeEventListener('visibilitychange', this.onVis)
    this.geo.dispose(); this.mat.dispose(); this.renderer.dispose()
  }
}
