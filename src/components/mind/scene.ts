import * as T from 'three'
import modelsUrl from '@/assets/mind/models.bin?url'
import { band, clamp, filmReel, filmTexture, invitationCard, lerp, loadModels, makeMats, model, rng, smooth, smoother, studio } from './kit'
import { COLS, NOTE_TEXT, ROWS, noteAtlas } from './notes'

/**
 * The homepage story: a mind crowded with sticky notes. Every scroll sorts it and clears some of it, and the notes that
 * matter turn into finished work. Position 0 is the crowded head, 1 the tools, 2 the invitations, 3 the film, 4 a clear mind.
 */
export interface MindOptions {
  canvas: HTMLCanvasElement
  /** Phone layout: fewer notes, the object above the words */
  phone: boolean
  dark: boolean
  /** Tools that get an object on the wall (up to nine) */
  tools: string[]
  /** Five invitation pictures */
  cards: string[]
  covers: string[]
  spare: string[]
}
export type Mind = Awaited<ReturnType<typeof createMind>>
export type Hit = { kind: 'tool'; slug: string } | { kind: 'simcha' | 'work' | 'contact' }

const NOTE_COLORS = ['#ffd23f', '#ff86ad', '#6fc3ff', '#a4e57c', '#ffa552']
/** The room gets lighter as the mind gets clearer. In dark mode it ends in clean black, in light mode in clean white. */
const ROOM = { light: ['#0b0b0f', '#15161b', '#efe9df', '#e9edf5', '#ffffff'], dark: ['#0b0b0f', '#131419', '#14110d', '#0c0e15', '#000000'] }

interface Note { role: string; P: T.Vector3[]; O: T.Quaternion[]; gone: number; exit: null | 'fly' | 'drop' | 'stack'; scale: number[]; d: number; a: number; ax: T.Vector3; sz: number; f: number }

/** The outline of a head, seen from the side and facing left. */
const PROFILE = [[.95, -3.1], [1, -2.3], [1.08, -1.7], [1.5, -.95], [1.98, 0], [2.02, 1.1], [1.5, 2.05], [.45, 2.6], [-.6, 2.52], [-1.4, 2], [-1.8, 1.25], [-1.84, .75], [-1.74, .38], [-1.98, .02], [-2.36, -.38], [-2.26, -.53], [-1.92, -.6], [-2.03, -.8], [-1.9, -.94], [-1.98, -1.1], [-1.8, -1.27], [-1.88, -1.52], [-1.6, -1.84], [-.95, -1.82], [-.6, -2.05], [-.55, -2.5], [-.68, -3.1]]
export async function createMind(o: MindOptions) {
  const { phone } = o, models = await loadModels(modelsUrl)
  const renderer = new T.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
  const mats = makeMats(), film0 = filmTexture(o.covers, o.spare), filmMat = new T.MeshStandardMaterial({ map: film0, emissiveMap: film0, emissive: '#ffffff', emissiveIntensity: .55, roughness: .25, metalness: .3, side: T.DoubleSide })
  const scene = new T.Scene(), tone = new T.Color(ROOM.dark[0]), fog = new T.Fog('#000', 11.5, 19), cam = new T.PerspectiveCamera(45, 1, .05, 160)
  scene.background = tone; scene.fog = fog; scene.environment = studio(renderer)
  const sun = new T.DirectionalLight('#ffffff', 1.6); sun.position.set(-4, 6, 8); scene.add(sun, new T.HemisphereLight('#dfe6ff', '#20222a', .5))
  let BG = ROOM[o.dark ? 'dark' : 'light'].map((c) => new T.Color(c)), W = 1, H = 1, at = 0
  const r = rng(21)
  const hc = new T.CatmullRomCurve3(PROFILE.map((p) => new T.Vector3(p[0], p[1], 0)), false, 'centripetal'), poly = hc.getSpacedPoints(160)
  const headM = mats.ch.clone(), head = new T.Mesh(new T.TubeGeometry(hc, 420, .085, 16), headM); for (const p of [poly[0], poly[160]]) { const b = new T.Mesh(new T.SphereGeometry(.085, 16, 12), headM); b.position.copy(p); head.add(b) } scene.add(head)
  const inside = (x: number, y: number) => { let k = false; for (let i = 0, j = 160; i <= 160; j = i++) { const a = poly[i], b = poly[j]; if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) k = !k } return k }
  const edge = (x: number, y: number) => Math.sqrt(Math.min(...poly.map(p => (p.x - x) ** 2 + (p.y - y) ** 2)))
  /* ---- the notes ---- */
  const N = phone ? 430 : 680, SZ = .44, geo = new T.PlaneGeometry(1, 1, 5, 5), gp = geo.attributes.position; for (let i = 0; i < gp.count; i++) { const y = gp.getY(i), x = gp.getX(i), k = Math.max(0, .3 - y); gp.setZ(i, k * k * .24 + Math.max(0, x - y - .45) ** 2 * .42) } geo.computeVertexNormals()
  const uvo = new Float32Array(N * 2), ig = new T.InstancedBufferGeometry(); ig.index = geo.index; ig.attributes = { ...geo.attributes }; ig.setAttribute('cell', new T.InstancedBufferAttribute(uvo, 2)); const mat = new T.MeshStandardMaterial({ map: noteAtlas(), roughness: .82, metalness: 0, side: T.DoubleSide, envMapIntensity: .62 })
  mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv=vec2((uv.x*.985+.0075+cell.x)/${COLS}.0,1.-(1.-uv.y*.985-.0075+cell.y)/${ROWS}.0);`); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vColor.rgb*.8;') }
  const mesh = new T.InstancedMesh(ig, mat, N); mesh.frustumCulled = false; scene.add(mesh)
  const e3 = new T.Euler(), Q = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(e3.set(x, y, z)), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), notes: Note[] = [], ph = phone ? .78 : 1
  // tidy places
  const GR = 9, grid = (i: number) => V((i % 3 - 1) * 1.5 * ph, (1 - Math.floor(i / 3)) * 1.5 * ph, 0), fan = (i: number) => { const q = i - 2; return V(q * (phone ? .74 : .98), .25 - q * q * .13 * ph, .5 - Math.abs(q) * .3) }
  const cp: T.Vector3[] = []; for (let i = 0; i <= 60; i++) { const k = i / 60, a = k * 8.4 - 1.4; cp.push(V(Math.sin(a) * 2.25 * ph, (k - .5) * 3.7 * ph, Math.cos(a) * 2.25 * ph)) } const fc = new T.CatmullRomCurve3(cp), FR = 26
  const wall = (k: number, n: number, cols: number, gap: number, z: number, mess: number) => V((k % cols - (cols - 1) / 2) * gap + (r() - .5) * mess, (Math.floor(k / cols) - (Math.ceil(n / cols) - 1) / 2) * gap + (r() - .5) * mess, z)
  const tidy = Math.floor(N * .36), last = Math.floor(N * .13)
  for (let i = 0; i < N; i++) {
    const role = i < GR ? 'tool' : i < GR + 5 ? 'card' : i < GR + 5 + FR ? 'film' : 'clutter', k = i - GR - 5 - FR, kind = role === 'tool' ? 0 : role === 'card' ? 1 : role === 'film' ? 2 : Math.floor(r() * 5), P: T.Vector3[] = [], O: T.Quaternion[] = []
    // 0: crowded into the head, with some spilling out of the top
    let x, y; if (r() < .9 || role !== 'clutter') { do { x = (r() - .5) * 4.6; y = -2.6 + r() * 5.3 } while (!inside(x, y) || edge(x, y) < .2); const th = Math.min(1, edge(x, y) / 1.1) ** .6 * .95; P.push(V(x, y, (r() < .72 ? 1 : -1) * th * (.45 + r() * .55))) } else { const a = r() * 3.4 - .15, d = 2.75 + r() * r() * 2.2; P.push(V(Math.cos(a) * d * (phone ? .8 : 1.05), Math.sin(a) * d * .8 + .5, (r() - .5) * 2.6 - .8)) }
    O.push(Q((r() - .5) * .9, (r() - .5) * 1.1, (r() - .5) * 1.5))
    // where it goes, and at which scroll it is done with
    let gone = 5, scale = [1, 1, 1, 1, 1], exit: Note['exit'] = null
    if (role === 'tool') { P.push(grid(i), V(grid(i).x, grid(i).y - 9, 2)); O.push(Q(0, 0, 0), Q(2, 1, 1)); gone = 1; scale[1] = 2.35 * ph }
    else if (role === 'card') { const c = i - GR; P.push(V((c - 2) * 1.05, -3.2, -3.4), fan(c), V(fan(c).x, 8, 2)); O.push(Q(0, 0, 0), Q(0, 3.1416, (c - 2) * -.13), Q(2, 2, 1)); gone = 2; scale[2] = phone ? 2 : 2.65 }
    else if (role === 'film') { const c = i - GR - 5, u = (c + .5) / FR, p = fc.getPointAt(u); P.push(wall(c, FR, 13, .72, -4.6, 0).add(V(0, 3.4, 0)), wall(c, FR, 13, .62, -4.6, 0).add(V(0, 2.9, 0)), p.clone()); O.push(Q(0, 0, 0), Q(0, 0, 0), Q(0, Math.atan2(p.x, p.z), 0)); gone = 3; scale[3] = 1.7 * ph }
    else if (k < last) { const w = wall(k, last, phone ? 8 : 12, .66, -5.6, 0); P.push(wall(k, last, phone ? 9 : 14, .8, -5.2, .22), w, V(0, 0, -7), V(0, 0, -7)); O.push(Q((r() - .5) * .2, (r() - .5) * .2, (r() - .5) * .3), Q(0, 0, 0), Q(0, 0, 0)); gone = 2; exit = 'stack' }
    else if (k < tidy) { P.push(wall(k, tidy, phone ? 11 : 19, .74, -4.4 - r() * 1.4, .55)); O.push(Q((r() - .5) * .5, (r() - .5) * .5, (r() - .5) * .8)); gone = 1; exit = 'drop' }
    else { gone = 0; exit = 'fly' }
    const cell = i === N - 1 ? NOTE_TEXT.length - 1 : i % (NOTE_TEXT.length - 1); uvo[i * 2] = cell % COLS; uvo[i * 2 + 1] = Math.floor(cell / COLS)
    mesh.setColorAt(i, new T.Color(NOTE_COLORS[i === N - 1 ? 0 : kind])); notes.push({ role, P, O, gone, exit, scale, d: r(), a: r() * 6.28, ax: V(r() - .5, r() - .5, r() - .5).normalize(), sz: SZ * (.72 + r() * .5), f: r() })
  }
  /* ---- what the notes turn into ---- */
  const tools = o.tools.slice(0, GR).map((k, i) => { const o = model(models, mats, k, .36 * ph); o.position.copy(grid(i)).add(V(0, 0, .55)); scene.add(o); return o })
  const cards = o.cards.map((k) => { const c = invitationCard(k, phone ? 1.62 : 2.15, mats); scene.add(c); return c })
  const film = new T.Mesh(band(fc, 1.12 * ph, 320, 5), filmMat), FULL = film.geometry.index!.count, rl = filmReel(1.05 * ph, mats); const work = new T.Group(); work.add(film, rl); scene.add(work)
  // the one clear idea at the end
  const idea = new T.Group(); idea.add(model(models, mats, 'S', .5)); scene.add(idea); const NOTE = notes.length - 1
  const M = new T.Matrix4(), p = V(), q = new T.Quaternion(), q2 = new T.Quaternion(), sc = V(), zero = new T.Matrix4().makeScale(0, 0, 0), done = V(.95, -.95, .75)
  const span = (s: number, i: number, d: number) => clamp((s - i - d * .38) / .62), ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)

  /** Moves everything to story position s (0 to 4). t is seconds, mx and my the pointer from -1 to 1. */
  const pose = (s: number, t: number, mx: number, my: number) => {
    const i = Math.min(3, Math.floor(s)), calmness = clamp(s / 1.2)
    for (let j = 0; j < N; j++) {
      const n = notes[j]
      if (j === NOTE) { // the last note comes back at the end, stuck next to the clear idea
        const k = ease(clamp((s - 3.35) / .6)); if (k <= 0) { mesh.setMatrixAt(j, zero); continue } p.set(lerp(6, done.x, k), lerp(-5, done.y, k), lerp(6, done.z, k)); q.setFromEuler(e3.set(0, (1 - k) * 5, .1 - (1 - k) * 2)); sc.setScalar(1.15); mesh.setMatrixAt(j, M.compose(p, q, sc)); continue }
      if (s >= n.gone + 1 || (n.role !== 'clutter' && s > n.gone + .55)) { mesh.setMatrixAt(j, zero); continue }
      const from = Math.min(i, n.gone), k = ease(span(s, i, n.d)), arc = Math.sin(k * Math.PI); let size = n.sz
      if (i === n.gone && n.exit) { // clearing out
        p.copy(n.P[Math.min(from, n.P.length - 1)]); q.copy(n.O[Math.min(from, n.O.length - 1)])
        if (n.exit === 'fly') { const g = k * k; p.x += Math.cos(n.a) * g * 7 + p.x * g * 1.6; p.y += Math.sin(n.a) * g * 6 + p.y * g * 1.4; p.z += k * (10 + n.f * 6) }
        else if (n.exit === 'drop') { const g = clamp((s - i - n.d * .5) / .5); p.y -= g * g * 15; p.z += g * 3 * n.f; p.x += Math.sin(g * 5 + n.a) * .6; size *= 1 - g * .25; q.multiply(q2.setFromAxisAngle(n.ax, g * 6)) }
        else { p.lerp(sc.set(0, 0, -6 + n.f * .3), ease(clamp(k * 1.8))); const g = ease(clamp((k - .5) * 2)); p.x += g * 16 }
        if (n.exit === 'fly') q.multiply(q2.setFromAxisAngle(n.ax, k * 5))
        if (k >= 1 && n.exit !== 'stack') { mesh.setMatrixAt(j, zero); continue }
      } else {
        const A = Math.min(i, n.P.length - 1), B = Math.min(i + 1, n.P.length - 1); p.copy(n.P[A]).lerp(n.P[B], k); q.copy(n.O[Math.min(A, n.O.length - 1)]).slerp(n.O[Math.min(B, n.O.length - 1)], k)
        p.x += Math.cos(n.a) * arc * 1.9; p.y += Math.sin(n.a) * arc * 1.7; p.z += arc * (1.6 + n.f * 3.4); q.multiply(q2.setFromAxisAngle(n.ax, arc * 2.4)); size *= lerp(n.scale[Math.min(i, 4)], n.scale[Math.min(i + 1, 4)], k)
        if (n.role !== 'clutter') size = lerp(size, SZ * n.scale[Math.min(i + 1, 4)] * .98, i + 1 === n.gone ? k : 0)
      }
      // nervous when crowded, calm when tidy
      const b = (1 - calmness) * (.05 + .05 * n.f); if (b > 0) { p.x += Math.sin(t * (2 + n.f * 3) + n.a) * b; p.y += Math.cos(t * (1.7 + n.f * 3) + n.a * 2) * b; q.multiply(q2.setFromAxisAngle(n.ax, Math.sin(t * (2.4 + n.f * 2.5) + n.a) * b * 3.2)) }
      if (n.role !== 'clutter' && s > n.gone) { const g = 1 - smooth(s - n.gone, .05, .45); size *= g; }
      // the three kinds of finished work take over from their notes
      if (n.role === 'card') size *= 1 - smooth(s, 1.86, 1.94); if (n.role === 'film') size *= 1 - smooth(s, 2.86, 2.95)
      sc.setScalar(size); mesh.setMatrixAt(j, M.compose(p, q, sc))
    }
    mesh.instanceMatrix.needsUpdate = true
    tools.forEach((o, k) => { const v = smooth(s, .8 + k * .012, .93 + k * .012) * (1 - smooth(s, 1.06 + k * .012, 1.3 + k * .012)); o.visible = v > 0; o.scale.setScalar(.36 * ph * Math.max(.001, v * (1 + .35 * Math.sin(clamp((s - .8) / .2) * Math.PI)))); o.rotation.set(.1, Math.sin(t * .7 + k) * .4 + (1 - v) * 3, 0) })
    cards.forEach((o, k) => { const v = smooth(s, 1.86, 1.92), x = smoother(clamp((s - 2 - k * .03) / .5)), f = fan(k); o.visible = v > 0 && x < 1; o.position.set(f.x + x * (k - 2) * 2, f.y + x * 9 + Math.sin(t * .8 + k) * .05 * v, f.z + x * 2); o.rotation.set(x * 1.5, (1 - smoother(clamp((s - 1.84) / .16))) * 3.1416 + Math.sin(t * .5 + k) * .1, (k - 2) * -.13); o.scale.setScalar(lerp(.62, 1, smooth(s, 1.86, 1.98))) })
    const d = smooth(s, 2.84, 3) * (1 - smooth(s, 3.1, 3.4)); work.visible = d > 0; work.rotation.set(.1, (s - 3) * 1.6 + Math.sin(t * .3) * .12 * smooth(s, 2.95, 3), 0); film.geometry.setDrawRange(0, Math.floor(FULL / 6 * smooth(s, 2.82, 2.97) * (1 - smooth(s, 3.08, 3.36))) * 6); rl.scale.setScalar(Math.max(.001, d)); rl.rotation.set(0, .5, t * .5)
    // the head: you go into it, and come back out to find it clear
    const go = smoother(clamp(s / .62)), back = smoother(clamp((s - 3.12) / .8)), hs = s < 2 ? 1 + go * 6 : 1 + (1 - back) * 6; head.visible = s < .62 || s > 3.12; head.scale.set(hs, hs, hs); head.position.z = (s < 2 ? go : 1 - back) * 5
    idea.visible = back > 0; idea.scale.setScalar(Math.max(.001, smooth(s, 3.5, 3.92))); idea.position.set(.1, .55, 0); idea.rotation.y = Math.sin(t * .5) * .35 + (1 - back) * 5
    tone.copy(BG[i]).lerp(BG[i + 1], smooth(s - i, .35, .65)); fog.color.copy(tone)
    const turn = Math.sin((s - i) * Math.PI); scene.rotation.set(my * .1, mx * .2 + Math.sin(t * .3) * .07, 0); cam.up.set(0, 1, 0); cam.position.set(0, 0, (phone ? 10 : 8.8) - turn * 1.6); cam.lookAt(0, 0, 0); const wide = Math.max(1 - smooth(s, .1, .6), smooth(s, 3.2, 3.8)) * (phone ? 2.5 + smooth(s, 3, 4) * 1.1 : 1.3); cam.position.z += wide
    // at a stop the object sits beside the words, or above them on a phone
    const rest = 1 - smooth(Math.abs(s - Math.round(s)), 0, .3)
    cam.fov = ((phone ? 48 : 40) + turn * 16) * (H / W > 2 ? 1.06 : 1) * (phone && H < 720 ? 1.2 : 1); cam.aspect = W / H
    cam.setViewOffset(W, H, phone ? 0 : -.2 * rest * W, phone ? ((s < .5 || s > 2.5 ? .19 : .155) + (H < 720 ? .05 : 0)) * rest * H : 0, W, H)
  }
  const v = V(), near = (g: T.Object3D, x: number, y: number) => { g.getWorldPosition(v).project(cam); return Math.hypot((v.x + 1) / 2 * W - x, (1 - v.y) / 2 * H - y) }
  return {
    total: N,
    draw(s: number, t: number, mx: number, my: number) { at = s; pose(s, t, mx, my); renderer.render(scene, cam) },
    size(w: number, h: number, dpr: number) { W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false) },
    setDark(dark: boolean) { BG = ROOM[dark ? 'dark' : 'light'].map((c) => new T.Color(c)) },
    /** What is under this point of the picture, when the story is standing at a stop. */
    pick(x: number, y: number): Hit | null {
      const i = Math.round(at), R = H * (phone ? .085 : .11)
      if (Math.abs(at - i) > .06) return null
      if (i === 1) { const d = tools.map((g) => near(g, x, y)), k = d.indexOf(Math.min(...d)); return d[k] < R ? { kind: 'tool', slug: o.tools[k] } : null }
      if (i === 2) return cards.some((g) => near(g, x, y) < R * 1.35) ? { kind: 'simcha' } : null
      if (i === 3) return near(work, x, y) < H * .3 ? { kind: 'work' } : null
      if (i === 4) { v.copy(done).applyMatrix4(scene.matrixWorld).project(cam); return Math.hypot((v.x + 1) / 2 * W - x, (1 - v.y) / 2 * H - y) < R ? { kind: 'contact' } : null }
      return null
    },
    dispose() {
      scene.traverse((g) => { if (g instanceof T.Mesh) { g.geometry.dispose(); for (const m of [g.material].flat() as T.MeshStandardMaterial[]) { m.map?.dispose(); m.dispose() } } })
      mesh.dispose(); scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss()
    },
  }
}

/** How many things are still on this mind at story position s. */
export const notesLeft = (total: number, s: number) => {
  const e = (x: number) => smoother(x), k = s < 1 ? lerp(1, .36, e(s)) : s < 2 ? lerp(.36, .13, e(s - 1)) : s < 3 ? lerp(.13, .038, e(s - 2)) : lerp(.038, 0, e(s - 3))
  return Math.max(1, Math.round(total * k))
}
