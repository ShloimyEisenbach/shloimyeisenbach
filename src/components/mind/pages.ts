import * as T from 'three'
import modelsUrl from '@/assets/mind/models.bin?url'
import { band, clamp, filmReel, filmTexture, invitationCard, lerp, loadModels, makeMats, model, rng, smoother, studio } from './kit'
import { NOTE_TEXT, noteMaterial, noteMesh } from './notes'

/** The 3D opening of a page. Each kind shows what the page is about, in the materials of the homepage story. */
export type Kind = 'tools' | 'simcha' | 'work' | 'about' | 'contact' | 'notes'
/** How much of the scene has to fit in the picture, across and down. The still picture is made at the same shape. */
export const FRAME: Record<Kind, [number, number]> = { tools: [4.7, 4.5], simcha: [3.9, 3.9], work: [4.1, 4.4], about: [4.5, 5.6], contact: [3.9, 4], notes: [4.4, 4.2] }
const COLORS = ['#ffd23f', '#ff86ad', '#6fc3ff', '#a4e57c', '#ffa552']
const TOOLS = ['wheel', 'timer', 'invitation', 'certificate', 'qr', 'collage', 'greeting-card', 'countdown', 'invoice']
const CARDS = ['wedding-1', 'baby-boy-1', 'bar-mitzvah-2', 'kiddush-1', 'sheva-brachos-2', 'wedding-2']
const HEAD = [[1, -2.3], [1.08, -1.7], [1.5, -.95], [1.98, 0], [2.02, 1.1], [1.5, 2.05], [.45, 2.6], [-.6, 2.52], [-1.4, 2], [-1.8, 1.25], [-1.84, .75], [-1.74, .38], [-1.98, .02], [-2.36, -.38], [-2.26, -.53], [-1.92, -.6], [-2.03, -.8], [-1.9, -.94], [-1.98, -1.1], [-1.8, -1.27], [-1.88, -1.52], [-1.6, -1.84], [-.95, -1.82], [-.6, -2.05], [-.55, -2.5]]

/**
 * The 3D engine is started once and kept for the whole visit: moving to another page only swaps the objects, so nothing
 * has to be compiled again while the page is animating.
 */
async function start() {
  const models = await loadModels(modelsUrl), canvas = document.createElement('canvas')
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.setClearColor(0, 0); renderer.autoClear = false
  const mats = makeMats(), noteMat = noteMaterial(), env = studio(renderer)
  // Softens the edges of the picture, inside the picture itself (a CSS mask would cost time on every frame)
  const edge = { high: { value: .85 }, low: { value: .12 }, left: { value: new T.Vector2(-1, -.5) } }
  const veil = new T.Scene(), fade = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: edge, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.SrcAlphaFactor,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'varying vec2 u;uniform float high;uniform float low;uniform vec2 left;void main(){gl_FragColor=vec4(0.,0.,0.,(1.-smoothstep(high,1.,u.y))*smoothstep(0.,low,u.y)*smoothstep(left.x,left.y,u.x));}',
  }))
  fade.frustumCulled = false; veil.add(fade)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); engine = null })
  return { models, canvas, renderer, mats, noteMat, env, edge, veil }
}
let engine: ReturnType<typeof start> | null = null
export async function createPageScene(kind: Kind, covers: string[], spare: string[]) {
  const { models: M, canvas, renderer, mats, noteMat, env, edge, veil } = await (engine ??= start().catch((e) => { engine = null; throw e }))
  const scene = new T.Scene(), all = new T.Group(), cam = new T.PerspectiveCamera(40, 1, .05, 80), DIST = 8, r = rng(kind.length * 7 + 5)
  scene.environment = env; scene.add(all)
  const sun = new T.DirectionalLight('#ffffff', 1.6); sun.position.set(-4, 6, 8); scene.add(sun, new T.HemisphereLight('#dfe6ff', '#20222a', .5))
  const [FW, FH] = FRAME[kind], V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

  // Loose notes that circle the main object
  const N = { tools: 26, simcha: 22, work: 24, about: 46, contact: 34, notes: 54 }[kind], { mesh, write } = noteMesh(N + 1, noteMat), last = NOTE_TEXT.length - 1
  const notes = Array.from({ length: N }, (_, i) => { write(i, i % last); mesh.setColorAt(i, new T.Color(COLORS[i % 5])); return { a: i / N * 6.283 * 3 + r() * .5, d: 1.9 + r() * 1.7, y: (r() - .5) * 1.5, s: .3 + r() * .22, w: r() * 6.28, v: .5 + r() * .5, ax: V(r() - .5, r() - .5, r() - .5).normalize() } })
  write(N, last); mesh.setColorAt(N, new T.Color(COLORS[0])); scene.add(mesh)

  const spin = new T.Group(); all.add(spin)
  const parts: T.Object3D[] = []
  /** Moves the main object: k is how far it has arrived (0 to 1), p how far the opening is scrolled away, a the turn. */
  let move: (k: number, p: number, a: number, t: number) => void = () => {}
  if (kind === 'tools') {
    for (const n of TOOLS) { const o = model(M, mats, n, .5); parts.push(o); all.add(o) }
    move = (k, p, a, t) => parts.forEach((o, i) => {
      const u = i / parts.length * 6.283 + a, R = lerp(.3, 1.95, k) + p * 1.6, f = (Math.cos(u) + 1) / 2
      o.position.set(Math.sin(u) * R, .3 - Math.cos(u) * .72 + Math.sin(u * 2) * .5 + Math.sin(t * .9 + i) * .06, Math.cos(u) * R)
      o.scale.setScalar(lerp(.27, .56, f) * Math.max(.001, k)); o.rotation.set(.12, Math.sin(t * .6 + i) * .35 + (1 - k) * 5 + p * 2, Math.sin(t * .5 + i * 2) * .08)
    })
  } else if (kind === 'simcha') {
    for (const c of CARDS) { const o = invitationCard(`/simcha/thumb/${c}.webp`, 2.55, mats); parts.push(o); all.add(o) }
    move = (k, p, a, t) => parts.forEach((o, i) => { const u = i / 6 * 6.283 + a, R = 1.75 * k + p * 1.3; o.position.set(Math.sin(u) * R, Math.sin(t * .8 + i) * .05 + (1 - k) * -3 * (1 + i * .3) + p * Math.sin(i * 9) * 1.4, Math.cos(u) * R - .5); o.rotation.set(p * -.6, u + (1 - k) * 4, Math.sin(t * .5 + i) * .03) })
  } else if (kind === 'work') {
    const pts: T.Vector3[] = []; for (let i = 0; i <= 60; i++) { const q = i / 60, a = q * 8.4 - 1.4; pts.push(V(Math.sin(a) * 1.72, (q - .5) * 3, Math.cos(a) * 1.72)) }
    const tx = filmTexture(covers, spare), film = new T.Mesh(band(new T.CatmullRomCurve3(pts), .95, 320, 5), new T.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: .55, roughness: .25, metalness: .3, side: T.DoubleSide })), reel = filmReel(.86, mats), full = film.geometry.index!.count / 6
    spin.add(film, reel)
    move = (k, p, a, t) => { film.geometry.setDrawRange(0, Math.floor(full * k) * 6); tx.offset.x = -t * .02 - p * .8; spin.rotation.set(.12 + p * .7, a, 0); spin.scale.setScalar(1 + p * .5); reel.rotation.set(0, .5, t * .6 + p * 5) }
  } else if (kind === 'about') {
    const c = new T.CatmullRomCurve3(HEAD.map((q) => V(q[0], q[1])), false, 'centripetal'), tube = new T.TubeGeometry(c, 360, .085, 14), head = new T.Group(), s = model(M, mats, 'S', .52); head.add(new T.Mesh(tube, mats.ch))
    for (const e of [c.getPoint(0), c.getPoint(1)]) { const b = new T.Mesh(new T.SphereGeometry(.085, 14, 10), mats.ch); b.position.copy(e); head.add(b) }
    s.position.set(.08, .5, 0); spin.add(head, s); const count = tube.index!.count / 6
    move = (k, p, a, t) => { tube.setDrawRange(0, Math.floor(count * k) * 6); spin.rotation.y = Math.sin(a * .8) * .5; spin.scale.setScalar(1 + p * 1.2); s.rotation.y = t * .5 + (1 - k) * 6 + p * 4; s.scale.setScalar(.52 * Math.max(.001, k)) }
  } else {
    const s = model(M, mats, 'S', kind === 'contact' ? .62 : .78); if (kind === 'contact') s.position.set(-.55, .3, -.5); spin.add(s)
    move = (k, p, a, t) => { s.rotation.set(p * .8, a + (1 - k) * 6, Math.sin(t * .4) * .06); s.scale.setScalar((kind === 'contact' ? .62 : .78) * Math.max(.001, k) * (1 + p * .8)) }
  }

  // The graphics driver prepares the materials in the background, so the page stays responsive
  await Promise.all([renderer.compileAsync(scene, cam), renderer.compileAsync(veil, cam)])
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pos = V(), sc = V()
  return {
    /** k: arrival, p: scrolled away, a: turn, t: seconds, mx and my: the pointer from -1 to 1 */
    draw(k: number, p: number, a: number, t: number, mx: number, my: number) {
      const h = smoother(k)
      move(h, p, a, t); all.rotation.set(my * .14, mx * .28, 0)
      for (let i = 0; i < N; i++) {
        const n = notes[i], u = n.a + a * .45 * n.v, R = (n.d + (1 - h) * 7 + p * p * 7) * FW / 5.6
        pos.set(Math.cos(u) * R, n.y * (1 + p * 4) * (kind === 'about' ? 1.7 : 1) + Math.sin(u + .6) * .75 + Math.sin(t * n.v + n.w) * .07, Math.sin(u) * R * .9 - .7)
        q.setFromEuler(e.set(Math.sin(t * n.v + n.w) * .28, Math.sin(t * .6 * n.v + n.w * 2) * .5 + (1 - h) * 6 + p * 5, Math.sin(n.w) * .4)); sc.setScalar(n.s)
        mesh.setMatrixAt(i, m.compose(pos, q, sc))
      }
      // the note that stays is the subject of the contact page and is left out everywhere else
      const g = smoother(clamp(k * 1.6 - .6)); pos.set(.62 + (1 - g) * 5, -.62 - (1 - g) * 3 + p * 2, 1.1 + (1 - g) * 3 + p * 2.5); q.setFromEuler(e.set(Math.sin(t * .9) * .06 - p, Math.sin(t * .7) * .16 + (1 - g) * 5, -.09 + (1 - g) * 2)); sc.setScalar(kind === 'contact' ? 1.75 : 0)
      mesh.setMatrixAt(N, m.compose(pos, q, sc)); mesh.instanceMatrix.needsUpdate = true
      cam.position.set(0, .15, DIST); cam.lookAt(0, 0, 0); renderer.clear(); renderer.render(scene, cam); renderer.render(veil, cam)
    },
    /** part: how much of the width, from the right, belongs to the object. The rest lies behind the words. */
    size(w: number, h: number, dpr: number, part: number) {
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false)
      cam.aspect = w / h; cam.fov = Math.atan(Math.max(FH, FW * h / (w * part)) * (part < 1 ? 1.1 : 1) / 2 / DIST) * 360 / Math.PI
      cam.setViewOffset(w, h, -w * (1 - part) / 2, 0, w, h)
      edge.high.value = 1 - 74 / h; if (part < 1) edge.left.value.set(.2, .4); else edge.left.value.set(-1, -.5)
    },
    canvas,
    dispose() {
      const keep = new Set<unknown>([...Object.values(M).flat().map((x) => x.g), ...Object.values(mats), noteMat])
      scene.traverse((g) => { if (g instanceof T.Mesh) { if (!keep.has(g.geometry)) g.geometry.dispose(); for (const x of [g.material].flat() as T.MeshStandardMaterial[]) if (!keep.has(x)) { x.map?.dispose(); x.dispose() } } })
      mesh.dispose(); canvas.remove()
    },
  }
}
