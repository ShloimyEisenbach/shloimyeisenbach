import * as T from 'three'

/** Shared pieces of the 3D homepage scene: the models, the photo studio the chrome reflects, cards and film. */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (x: number, a = 0, b = 1) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k) }
export const smoother = (v: number) => { const x = clamp(v); return x * x * x * (x * (x * 6 - 15) + 10) }
export const rng = (seed: number) => { let s = seed; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ (s + 0x6d2b79f5)) >>> 0) / 4294967296 }

type Finish = 'ch' | 'sa' | 'dk' | 'wh' | 'gold'
export type Mats = Record<Finish, T.MeshStandardMaterial>
export type Models = Record<string, { m: string; g: T.BufferGeometry }[]>

/** src/assets/mind/models.bin: gzip of [length, JSON index, raw arrays]. Positions are 16-bit, normals 8-bit. */
export async function loadModels(url: string): Promise<Models> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error('models')
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true), base = 4 + n
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Record<string, { s: number; p: [string, [number, number], [number, number], [number, number]][] }>
  const out: Models = {}
  for (const [k, v] of Object.entries(index)) out[k] = v.p.map(([m, p, no, i]) => {
    const q = new Int16Array(buf, base + p[0], p[1] / 2), f = new Float32Array(q.length)
    for (let j = 0; j < q.length; j++) f[j] = (q[j] / 32767) * v.s
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(f, 3))
    g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, base + no[0], no[1]), 3, true))
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, base + i[0], i[1] / 2), 1))
    return { m, g }
  })
  return out
}

export function makeMats(): Mats {
  const s = (color: string, roughness: number, metalness = 1) => new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
  return { ch: s('#f4f5f8', 0.07), sa: s('#c9cbd2', 0.3), dk: s('#17181c', 0.2, 0.95), wh: s('#e8e9ec', 0.3, 0.1), gold: s('#f2cf96', 0.12) }
}
export function model(models: Models, mats: Mats, name: string, scale = 1) {
  const o = new T.Group()
  for (const p of models[name]) o.add(new T.Mesh(p.g, mats[p.m as Finish] ?? mats.ch))
  o.scale.setScalar(scale)
  return o
}

/** A dark photo studio with soft boxes, baked into a reflection map. */
export function studio(renderer: T.WebGLRenderer) {
  const s = new T.Scene()
  const box = (w: number, h: number, x: number, y: number, z: number, v: number, tint = [1, 1, 1]) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(v * tint[0], v * tint[1], v * tint[2]), side: T.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m)
  }
  s.add(new T.Mesh(new T.SphereGeometry(40, 32, 24), new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;void main(){vec3 c=mix(vec3(.012,.013,.018),vec3(.32,.34,.38),smoothstep(.05,.75,d.y));c+=vec3(.10,.105,.12)*smoothstep(-.1,-.8,d.y);gl_FragColor=vec4(c,1.);}',
  })))
  box(5, 26, -17, 6, 12, 9); box(2.2, 26, 18, 4, 9, 11); box(26, 5, 0, 21, 8, 8); box(10, 10, 9, -15, -12, 2.2); box(1.2, 24, 6, 2, 20, 3)
  box(3, 18, -9, 2, -20, 6, [0.85, 0.92, 1.1]); box(3, 18, 13, 3, -17, 5, [1.12, 1, 0.85]); box(16, 1.2, 0, -8, 19, 2.5)
  const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, 0.015).texture
  p.dispose()
  s.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  return t
}

/** An invitation: the real design on the front, cream on the back, gold at the edges. */
export function invitationCard(src: string, h: number, mats: Mats) {
  const w = h * 5 / 7, g = new T.Group(); let t!: T.Texture
  g.userData.ready = new Promise<void>((done) => { t = new T.TextureLoader().load(src, () => done(), undefined, () => done()) })
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
  const front = new T.Mesh(new T.PlaneGeometry(w * 0.985, h * 0.985), new T.MeshBasicMaterial({ map: t, toneMapped: false })), back = new T.Mesh(new T.PlaneGeometry(w * 0.985, h * 0.985), new T.MeshStandardMaterial({ color: '#f4ead6', roughness: 0.7 }))
  front.position.z = 0.028; back.position.z = -0.028; back.rotation.y = Math.PI
  g.add(new T.Mesh(new T.BoxGeometry(w, h, 0.05), mats.gold), front, back)
  return g
}

export function filmReel(r: number, mats: Mats) {
  const s = new T.Shape(); s.absarc(0, 0, r, 0, 7, false)
  const hole = (x: number, y: number, q: number) => { const h = new T.Path(); h.absarc(x, y, q, 0, 7, true); s.holes.push(h) }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.2832 + 0.3; hole(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.235) }
  hole(0, 0, r * 0.1)
  const d = new T.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, curveSegments: 40 }), g = new T.Group()
  for (const z of [-0.3, 0.22]) { const m = new T.Mesh(d, mats.ch); m.position.z = z; g.add(m) }
  const film = new T.Mesh(new T.CylinderGeometry(r * 0.88, r * 0.88, 0.4, 64, 1, true), mats.dk); film.rotation.x = Math.PI / 2; g.add(film)
  return g
}

/** A strip of film whose frames are the given pictures. A picture that can't be read is replaced by the site's own artwork. */
export function filmTexture(pictures: string[], spare: string[]) {
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d')!; x.fillStyle = '#08080a'; x.fillRect(0, 0, W, H); x.fillStyle = '#e9ecf5'
  for (let i = 0; i < 64; i++) for (const y of [12, H - 30]) { x.beginPath(); x.roundRect(i * 32 + 9, y, 15, 18, 4); x.fill() }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 4
  const N = 6, w = W / N
  let round = 0
  /** Puts these pictures on the film. Settles when all of them are there. */
  const paint = (list: string[]) => { const mine = ++round; return Promise.all(Array.from({ length: N }, (_, i) => new Promise<void>((done) => {
    const load = (src: string, last: boolean) => {
      const m = new Image(); m.crossOrigin = 'anonymous'; m.referrerPolicy = 'no-referrer'
      m.onload = () => { done(); if (mine !== round) return; const a = w - 24, b = H - 88, q = Math.max(a / m.width, b / m.height); x.save(); x.beginPath(); x.roundRect(i * w + 12, 44, a, b, 10); x.clip(); x.fillStyle = '#15161b'; x.fillRect(i * w, 0, w, H); x.drawImage(m, i * w + 12 + (a - m.width * q) / 2, 44 + (b - m.height * q) / 2, m.width * q, m.height * q); x.restore(); t.needsUpdate = true }
      m.onerror = () => { if (last) done(); else load(spare[i % spare.length], true) }
      m.src = src
    }
    load(list.length ? list[i % list.length] : spare[i % spare.length], !list.length)
  }))) }
  t.userData = { paint, ready: paint(pictures) }
  return t
}

/** A flat upright band along a curve. */
export function band(curve: T.Curve<T.Vector3>, width: number, seg: number, repeat: number) {
  const P: number[] = [], U: number[] = [], I: number[] = []
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, p = curve.getPointAt(u), a = width / 2
    P.push(p.x, p.y - a, p.z, p.x, p.y + a, p.z); U.push(u * repeat, 0, u * repeat, 1)
    if (i < seg) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals()
  return g
}
