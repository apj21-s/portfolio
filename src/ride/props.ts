import { BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, DynamicDrawUsage, Group, LatheGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, TorusGeometry, Vector2, Vector3, type Material } from 'three'
import { Kit, paint, seeded, shadowed, solid } from './kit'
import { R1, lerp, normalAt } from './track'
import { heightAt } from './terrain'

type P3 = [number, number, number]
const WOOD = 0x8a5f39
/** Always lit: the one window that comes back at the end. */
export const lit = new MeshBasicMaterial({ color: 0xffc56b })
const RED = 0xa10f26

/** Home: one small house with a tiled roof, a step, and one window. */
export function cottage() {
  const g = new Group()
  const k = new Kit().of('plaster', 0.5)
  k.box([3, 1.3, 2.3], 0x8f5a44, [0, -0.43, 0.1]).box([2.7, 1.5, 1.7], 0xe8d2a4, [0, 0.95, 0])
  k.box([2.74, 0.2, 1.74], 0xb0523a, [0, 0.32, 0])
  k.of('tiles', 1).add(new ConeGeometry(1, 1, 4, 1), 0xa5583c, [0, 2.12, 0], [0, Math.PI / 4, 0], [2.35, 0.95, 1.75]).of('wood', 1)
  k.box([0.6, 1.08, 0.06], 0x4d3524, [0.62, 0.8, 0.86]).box([0.72, 0.07, 0.1], 0x2f5d4a, [0.62, 1.38, 0.87])
  for (const x of [-0.93, -0.6, -0.27]) k.box([0.045, 0.72, 0.07], 0x2f5d4a, [x, 1.03, 0.88])
  for (const y of [0.68, 1.03, 1.38]) k.box([0.72, 0.045, 0.07], 0x2f5d4a, [-0.6, y, 0.88])
  for (const s of [-1, 1]) k.box([0.32, 0.7, 0.035], 0x2f5d4a, [-0.6 + s * 0.54, 1.03, 0.9])
  for (const x of [-1.3, 1.3]) k.rod([x, 0.2, 1.12], [x, 1.62, 1.12], 0.045, WOOD, 8)
  k.of('plaster', 0.5).box([1.5, 0.12, 0.5], 0xa3705a, [0.4, 0.05, 1.42])
  g.add(k.mesh(solid, 0.7))
  const pane = new Mesh(new PlaneGeometry(0.66, 0.68), lit)
  pane.position.set(-0.6, 1.03, 0.862)
  g.add(pane)
  return g
}

/** The school gate: two tall pillars, an arch, iron gates standing open. */
export function gate() {
  const k = new Kit().of('plaster', 0.45)
  const wall = 0xe3d3ae, trim = 0xf3ead6
  for (const s of [-1, 1]) {
    k.box([0.8, 4.6, 0.8], wall, [s * 1.9, 2.3, 0]).box([0.98, 0.16, 0.98], trim, [s * 1.9, 0.5, 0]).box([0.98, 0.18, 0.98], trim, [s * 1.9, 4.1, 0]).ball(0.34, trim, [s * 1.9, 5.05, 0], 1, 2)
    k.box([2.6, 4.5, 0.3], 0xd9b45a, [s * 3.6, -0.75, 0]).box([2.7, 0.12, 0.42], trim, [s * 3.6, 1.54, 0])
    k.of()
    for (let i = 0; i < 8; i++) k.rod([s * (1.46 - 0.02 * i), 0.15, -0.12 - i * 0.16], [s * (1.46 - 0.02 * i), 2.3 + 0.35 * Math.sin((i / 7) * Math.PI), -0.12 - i * 0.16], 0.018, 0x23272b, 5)
    for (const y of [0.3, 1.3, 2.25]) k.rod([s * 1.46, y, -0.1], [s * 1.31, y, -1.28], 0.024, 0x23272b, 5)
    k.of('plaster', 0.45)
  }
  k.add(new TorusGeometry(1.9, 0.2, 8, 30, Math.PI), wall, [0, 4.2, 0], [0, 0, 0], [1, 0.62, 1.6]).add(new TorusGeometry(2.12, 0.07, 6, 30, Math.PI), trim, [0, 4.2, 0], [0, 0, 0], [1, 0.62, 3.4])
  return k.mesh(solid, 0.9)
}

/** One bay of the long school veranda. */
export function bay(length: number) {
  const k = new Kit().of('plaster', 0.45)
  k.box([0.34, 3, 0.34], 0xe9dcbc, [0, 1.5, 0]).box([0.5, 0.2, 0.5], 0xf3ead6, [0, 0.1, 0]).box([0.5, 0.16, 0.5], 0xf3ead6, [0, 2.86, 0])
  k.box([1.6, 0.18, length * 1.06], 0xf3ead6, [0.5, 3.08, 0]).box([0.3, 0.34, length * 1.06], 0xe3d3ae, [0, 3.3, 0])
  return k.mesh(solid, 0.9)
}

/** His family at the gate: small, plain, seen from behind. */
export function family() {
  const k = new Kit()
  const skin = 0x8a5637, hair = 0x17110f
  const person = (x: number, z: number, h: number, cloth: number, saree: boolean, low = 0x2c3440) => {
    const s = h / 1.65
    const at = (y: number, dx = 0, dz = 0): P3 => [x + dx * s, y * s, z + dz * s]
    if (saree) {
      k.add(new LatheGeometry([[0.25, 0], [0.24, 0.3], [0.17, 0.85], [0.15, 1.0], [0.2, 1.22], [0.19, 1.34], [0.06, 1.42]].map(([r, y]) => new Vector2(r * s, y * s)), 18), cloth, [x, 0, z])
      k.box([0.34 * s, 0.62 * s, 0.03 * s], low, at(0.98, -0.02, 0.19), [0.1, 0, 0.12])
      k.ball(0.075 * s, hair, at(1.5, 0, 0.12))
    } else {
      for (const q of [-1, 1]) k.rod(at(0, q * 0.09), at(0.84, q * 0.08), 0.07 * s, low, 8)
      k.add(new LatheGeometry([[0.18, 0.72], [0.18, 1.0], [0.21, 1.3], [0.16, 1.4], [0.05, 1.44]].map(([r, y]) => new Vector2(r * s, y * s)), 16), cloth, [x, 0, z])
    }
    for (const q of [-1, 1]) k.rod(at(1.3, q * 0.2), at(0.92, q * 0.27, -0.05), 0.045 * s, cloth, 7).rod(at(0.92, q * 0.27, -0.05), at(0.68, q * 0.25, -0.12), 0.036 * s, skin, 7)
    k.rod(at(1.4), at(1.5), 0.05 * s, skin, 8).ball(0.125 * s, skin, at(1.6, 0, -0.02), [0.92, 1.08, 1], 2).ball(0.135 * s, hair, at(1.63, 0, 0.022), [0.95, 1.02, 0.95], 2)
  }
  person(-0.42, 0, 1.72, 0xdfe3e2, false)
  person(0.12, 0.08, 1.58, 0x3f6b57, true, 0xd2a24a)
  person(0.68, 0.02, 1.6, 0xc99f5a, false, 0x5b4a3a)
  person(-0.98, 0.12, 1.5, 0xe8e4da, true, 0x4b5f86)
  person(1.12, 0.2, 1.12, 0x4b7fa6, false, 0x3a3f4a)
  return k.mesh(solid, 0.4)
}

/** A painted tin trunk, the kind that goes to a hostel. */
export function trunk() {
  const k = new Kit()
  k.box([0.86, 0.5, 0.46], 0x2f5563, [0, 0.25, 0]).box([0.89, 0.05, 0.49], 0x24434f, [0, 0.38, 0])
  for (const x of [-0.4, 0, 0.4]) k.box([0.05, 0.51, 0.475], 0x9aa3a6, [x, 0.25, 0])
  k.box([0.1, 0.09, 0.03], 0xc9b26a, [0, 0.36, 0.25]).tube([[-0.12, 0.5, 0], [-0.08, 0.58, 0], [0.08, 0.58, 0], [0.12, 0.5, 0]], 0.014, 0x9aa3a6, 12, 5)
  return k.mesh()
}

/** Signposts with nothing written on them. */
export function blankSign(seed: number) {
  const r = seeded(seed)
  const k = new Kit().of('wood', 0.7, true)
  k.rod([0, -0.2, 0], [0, 2.7, 0], 0.06, 0x5f5a52, 8)
  for (let i = 0; i < 3; i++) {
    const yaw = (r() - 0.5) * 2.4, w = 1.15 + r() * 0.4
    k.box([w, 0.3, 0.05], 0xa89a84, [Math.cos(yaw) * w * 0.42, 2.5 - i * 0.46, -Math.sin(yaw) * w * 0.42], [0, yaw, (r() - 0.5) * 0.1])
  }
  return k.mesh(solid, 0.9)
}

/** Granite boulders, balanced the way they stand around Hyderabad. */
export function boulders(seed: number) {
  const r = seeded(seed)
  const k = new Kit().of('rock', 0.4)
  let y = 0
  for (let i = 0; i < 3; i++) {
    const s = (1.15 - i * 0.26) * (0.8 + r() * 0.4)
    k.ball(1, [0xb39a80, 0xa58c74, 0xbda68c][i], [(r() - 0.5) * 0.5, y + s * 0.62, (r() - 0.5) * 0.5], [s * (1.1 + r() * 0.4), s * 0.78, s], 3)
    y += s * 1.18
  }
  k.ball(1, 0xa58c74, [1.5, 0.3, 0.6], [0.7, 0.5, 0.6], 3).ball(1, 0xb39a80, [-1.4, 0.25, -0.5], [0.6, 0.42, 0.7], 3)
  return k.mesh(solid, 0.8)
}

/** A campus block: concrete frame, long windows, one painted wall. No name on it. */
export function campus() {
  const g = new Group()
  const k = new Kit().of('plaster', 0.4)
  const frame_ = 0xe7e2d6, dark = 0x2b3a42
  k.box([8.4, 0.3, 3.8], 0xa99f8e, [0, 0.12, 0.1])
  for (let f = 0; f < 3; f++) {
    const y = 0.3 + f * 1.25
    k.of('plaster', 0.4).box([8, 0.16, 3.1], frame_, [0, y + 1.2, 0])
    k.of().box([7.7, 1.1, 2.7], dark, [0, y + 0.58, -0.05])
    k.of('plaster', 0.4)
    for (let i = 0; i <= 8; i++) k.box([0.12, 1.15, 0.3], frame_, [-3.9 + i * 0.975, y + 0.58, 1.38])
    k.box([7.8, 0.32, 0.08], 0xcbb894, [0, y + 0.18, 1.42])
  }
  k.box([2.1, 4.5, 3.3], 0xd9a868, [3.3, 2.3, 0.12]).box([2.2, 0.14, 3.4], frame_, [3.3, 4.6, 0.12])
  g.add(k.mesh(solid, 0.9))
  const mural = new Mesh(new PlaneGeometry(1.8, 3.9), new MeshLambertMaterial({ map: paint(256, 560, (c) => {
    c.fillStyle = '#e2b574'; c.fillRect(0, 0, 256, 560)
    const r = seeded(5)
    const ink = ['#2e6a72', '#3f8f7d', '#274b6b', '#f0e2c0', '#c9793f']
    for (let i = 0; i < 26; i++) { c.fillStyle = ink[i % 5]; c.beginPath(); c.ellipse(r() * 256, r() * 560, 18 + r() * 60, 12 + r() * 34, r() * 3, 0, 7); c.fill() }
    c.strokeStyle = '#f6efdf'; c.lineWidth = 7
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-10, 90 + i * 100); c.bezierCurveTo(80, 30 + i * 110, 170, 170 + i * 90, 270, 80 + i * 105); c.stroke() }
  }) }))
  mural.position.set(3.3, 2.35, 1.79)
  g.add(mural)
  return g
}

/** A desk with a screen: one question, four choices, a clock. The mock exam, without its name. */
const paper = () => paint(256, 160, (c) => {
  c.fillStyle = '#f7f4ec'; c.fillRect(0, 0, 256, 160)
  c.fillStyle = '#1f3a5c'; c.fillRect(0, 0, 256, 20)
  c.fillStyle = '#f7f4ec'; c.font = '600 14px "Anek Latin Variable", sans-serif'; c.fillText('01:59:42', 192, 15)
  c.fillStyle = '#3a4048'; for (const [y, w] of [[38, 170], [50, 140]]) c.fillRect(14, y, w, 6)
  for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(22, 78 + i * 19, 5.5, 0, 7); c.lineWidth = 2; c.strokeStyle = '#3a4048'; if (i === 2) { c.fillStyle = '#2e7d5b'; c.fill() } else c.stroke(); c.fillStyle = '#7b828b'; c.fillRect(36, 75 + i * 19, 60 + ((i * 37) % 50), 5) }
  for (let i = 0; i < 20; i++) { c.fillStyle = i % 5 === 1 ? '#c9793f' : i < 11 ? '#2e7d5b' : '#cfd3d6'; c.fillRect(176 + (i % 5) * 14, 76 + Math.floor(i / 5) * 14, 10, 10) }
})
let sheet: MeshBasicMaterial | null = null
export function screenDesk() {
  sheet ??= new MeshBasicMaterial({ map: paper() })
  const g = new Group()
  const k = new Kit().of('wood', 1.1)
  k.box([0.9, 0.05, 0.5], 0x9a7148, [0, 0.62, 0])
  for (const x of [-0.4, 0.4]) k.of().box([0.04, 0.6, 0.44], 0x2b2f34, [x, 0.3, 0])
  k.box([0.66, 0.43, 0.035], 0x1d2024, [0, 0.95, -0.1]).box([0.06, 0.16, 0.05], 0x1d2024, [0, 0.71, -0.12]).box([0.4, 0.02, 0.14], 0x34383d, [0, 0.655, 0.12])
  g.add(k.mesh(solid, 0.4))
  const s = new Mesh(new PlaneGeometry(0.62, 0.39), sheet)
  s.position.set(0, 0.95, -0.08)
  g.add(s)
  return g
}

/** Pegs and red string on both sides of an unfinished road. `step` is the angle to the next pair. */
export function pegs(step: number) {
  const k = new Kit().of('wood', 0.9)
  const z = -Math.sin(step) * R1, y = Math.cos(step) * R1 - R1
  for (const s of [-1, 1]) k.box([0.07, 0.62, 0.07], WOOD, [s * 1.12, 0.24, 0]).of().rod([s * 1.12, 0.48, 0], [s * 1.12, 0.48 + y, z], 0.013, RED, 5).of('wood', 0.9)
  return k.mesh()
}

/** A strip laid on the ground. `side` gives its latitude along the way. */
export function strip(t0: number, t1: number, side: (u: number) => number, width: number, lift: number, material: Material, steps = 60, across = 4) {
  const at: number[] = [], uv: number[] = [], index: number[] = [], n = new Vector3()
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= across; j++) {
    const u = i / steps, q = j / across - 0.5
    normalAt(lerp(t0, t1, u), side(u) + (q * width) / R1, n)
    const r = 1 + heightAt(n) + lift / R1
    at.push(n.x * r, n.y * r, n.z * r)
    uv.push(q + 0.5, u)
    if (i < steps && j < across) { const a = i * (across + 1) + j; index.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const m = new Mesh(g, material)
  m.receiveShadow = true
  m.frustumCulled = false
  return m
}

/** Alpona: white rice paste drawn on the road before a puja. It draws itself just ahead of his wheel. */
export function alpona(t0: number, t1: number) {
  const drawn = { value: 0 }
  const map = paint(512, 512, (c) => {
    c.clearRect(0, 0, 512, 512)
    c.strokeStyle = c.fillStyle = '#ffffff'
    c.lineCap = 'round'
    c.translate(256, 256)
    for (const s of [-1, 1]) {
      c.lineWidth = 9
      c.beginPath(); for (let y = -256; y <= 256; y += 8) c.lineTo(s * (205 + 22 * Math.sin((y / 512) * Math.PI * 4)), y); c.stroke()
      for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(s * 160, -192 + i * 128, 13, 30, s * 0.7, 0, 7); c.fill() }
      c.beginPath(); c.arc(s * 118, 0, 26, 0, 5); c.stroke()
    }
    c.lineWidth = 8
    for (let i = 0; i < 12; i++) { c.save(); c.rotate((i / 12) * Math.PI * 2); c.beginPath(); c.moveTo(0, -34); c.quadraticCurveTo(24, -66, 0, -104); c.quadraticCurveTo(-24, -66, 0, -34); c.stroke(); c.beginPath(); c.arc(0, -122, 6, 0, 7); c.fill(); c.restore() }
    c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill()
  })
  const repeat = Math.round(((t1 - t0) * R1) / 1.5)
  const m = new MeshLambertMaterial({ map, transparent: true, depthWrite: false, color: 0xfffaf0, emissive: 0x6a6258 })
  map.wrapT = 1000
  map.repeat.set(1, repeat)
  m.onBeforeCompile = (s) => {
    s.uniforms.drawn = drawn
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = uv.y;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWay; uniform float drawn;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(drawn, drawn - .05, vWay);')
  }
  return { mesh: strip(t0, t1, () => 0, 1.5, 0.03, m, 90, 6), drawn }
}

/** A fighter kite, square on its corner with a small tail. His own has a child's painting on it. */
export function kite(paintwork: (c: CanvasRenderingContext2D) => void) {
  const g = new PlaneGeometry(1, 1, 8, 8).rotateZ(Math.PI / 4)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, -0.28 * p.getX(i) ** 2)
  g.computeVertexNormals()
  const map = paint(256, 256, paintwork)
  const cloth = new MeshLambertMaterial({ map, side: DoubleSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.22 })
  const group = new Group()
  group.add(shadowed(new Mesh(g, cloth)))
  const k = new Kit().rod([0, 0.7, 0], [0, -0.7, 0], 0.011, 0xa8783f, 5).tube([[-0.7, 0, -0.14], [-0.36, 0.17, -0.04], [0, 0.22, 0], [0.36, 0.17, -0.04], [0.7, 0, -0.14]], 0.009, 0xa8783f, 16, 4)
  group.add(k.mesh())
  const tail = new BufferGeometry()
  tail.setAttribute('position', new BufferAttribute(new Float32Array([0, -0.6, 0, -0.17, -0.88, 0.02, 0.17, -0.88, 0.02]), 3))
  tail.computeVertexNormals()
  const fin = new Mesh(tail, new MeshLambertMaterial({ color: 0xffffff, side: DoubleSide, emissive: 0x444444 }))
  group.add(fin)
  return { group, tail: fin.material as MeshLambertMaterial }
}
/** What a six-year-old painted: a sun, a river, a fish. Corners show, so the picture sits on the diagonal. */
export const his = (c: CanvasRenderingContext2D) => {
  c.fillStyle = '#f6e9c9'; c.fillRect(0, 0, 256, 256)
  c.translate(128, 128); c.rotate(Math.PI / 4)
  c.fillStyle = '#a10f26'; c.fillRect(-190, -190, 380, 88)
  c.fillStyle = '#e9a62c'; c.beginPath(); c.arc(0, -50, 36, 0, 7); c.fill()
  c.strokeStyle = '#e9a62c'; c.lineWidth = 9; c.lineCap = 'round'
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.2; c.beginPath(); c.moveTo(Math.cos(a) * 46, -50 + Math.sin(a) * 46); c.lineTo(Math.cos(a) * 62, -50 + Math.sin(a) * 64); c.stroke() }
  c.fillStyle = '#2f6f8f'; c.beginPath(); c.moveTo(-200, 60); for (let x = -200; x <= 200; x += 20) c.lineTo(x, 52 + 10 * Math.sin(x / 17)); c.lineTo(200, 200); c.lineTo(-200, 200); c.fill()
  c.fillStyle = '#f6e9c9'; c.beginPath(); c.ellipse(-6, 88, 34, 16, 0.1, 0, 7); c.fill(); c.beginPath(); c.moveTo(24, 90); c.lineTo(52, 72); c.lineTo(50, 110); c.fill()
  c.fillStyle = '#17202a'; c.beginPath(); c.arc(-24, 84, 4, 0, 7); c.fill()
}
const colours = [['#2f6f8f', '#f0dfb8'], ['#3f8f5d', '#f3d264'], ['#e9a62c', '#24476b'], ['#7a5aa0', '#f0dfb8'], ['#f0dfb8', '#2f6f8f'], ['#d97b2f', '#f7efd9'], ['#24476b', '#e9a62c'], ['#f3d264', '#3f8f5d']]
export const plainKite = (i: number) => kite((c) => {
  const [a, b] = colours[i % 8]
  c.fillStyle = a; c.fillRect(0, 0, 256, 256)
  c.fillStyle = b
  if (i % 3 === 0) c.fillRect(0, 0, 128, 128), c.fillRect(128, 128, 128, 128)
  else if (i % 3 === 1) { c.beginPath(); c.moveTo(0, 0); c.lineTo(256, 256); c.lineTo(0, 256); c.fill() }
  else { c.beginPath(); c.arc(128, 128, 62, 0, 7); c.fill() }
})

/** A string from a to b, drawn as a thin band that always faces the camera. */
export function cord(color: number, width: number) {
  const N = 30
  const g = new BufferGeometry()
  const at = new BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(DynamicDrawUsage)
  g.setAttribute('position', at)
  const index: number[] = []
  for (let i = 0; i < N; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  g.setIndex(index)
  const mesh = new Mesh(g, new MeshBasicMaterial({ color, side: DoubleSide }))
  mesh.frustumCulled = false
  const p = new Vector3(), q = new Vector3(), d = new Vector3(), v = new Vector3()
  const point = (a: Vector3, b: Vector3, sag: number, t: number, out: Vector3) => out.copy(a).lerp(b, t).setY(lerp(a.y, b.y, t) - sag * 4 * t * (1 - t))
  return {
    mesh,
    set(a: Vector3, b: Vector3, sag: number, eye: Vector3) {
      for (let i = 0; i <= N; i++) {
        point(a, b, sag, i / N, p)
        point(a, b, sag, i / N + 0.01, q)
        d.copy(q).sub(p)
        v.copy(eye).sub(p)
        const w = width * Math.max(1, v.length() / 9)
        d.cross(v).normalize().multiplyScalar(w)
        at.setXYZ(i * 2, p.x + d.x, p.y + d.y, p.z + d.z)
        at.setXYZ(i * 2 + 1, p.x - d.x, p.y - d.y, p.z - d.z)
      }
      at.needsUpdate = true
    },
  }
}

export function rain() {
  const N = 900
  const r = seeded(9)
  const at = new Float32Array(N * 6), end = new Float32Array(N * 2)
  for (let i = 0; i < N; i++) {
    const x = (r() - 0.5) * 22, y = r() * 12, z = (r() - 0.5) * 22
    at.set([x, y, z, x, y, z], i * 6)
    end.set([0, 1], i * 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(at, 3))
  g.setAttribute('end', new BufferAttribute(end, 1))
  const u = { time: { value: 0 }, amount: { value: 0 } }
  const mesh = new LineSegments(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'attribute float end; uniform float time; varying float vA; void main(){ vec3 q = position; q.y = mod(q.y - time * 11. - fract(q.x * 7.3) * 5., 12.) - 2.5; q += vec3(.03, .34, .05) * end; vA = 1. - end * .8; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }',
    fragmentShader: 'uniform float amount; varying float vA; void main(){ gl_FragColor = vec4(.72, .80, .92, amount * vA * .42); }',
  }) as unknown as LineBasicMaterial)
  mesh.frustumCulled = false
  return { mesh, u }
}

/** The school exhibition: his whole moon, standing on a table with a card in front of it. */
export function table() {
  const g = new Group()
  const k = new Kit().of('wood', 0.07)
  k.box([58, 1.3, 40], 0x9a6c42, [0, -0.65, 0])
  k.of('wood', 0.1).add(new TorusGeometry(4.4, 0.8, 10, 40), 0x5f4128, [0, 0.7, 0], [Math.PI / 2, 0, 0])
  for (const [x, z] of [[-26, 16], [26, 16]]) k.box([2, 30, 2], 0x7a5230, [x, -16, z])
  k.of().rod([15, 0.45, 13], [24, 0.45, 9], 0.42, 0xe0a63a, 6).add(new ConeGeometry(0.42, 1.3, 6), 0xe8cfa2, [14.4, 0.45, 13.27], [0, 0.42, Math.PI / 2])
  g.add(k.mesh())
  const card = new Mesh(new PlaneGeometry(11, 5), new MeshLambertMaterial({ side: DoubleSide, map: paint(880, 400, (c) => {
    c.fillStyle = '#fbf6e8'; c.fillRect(0, 0, 880, 400)
    c.strokeStyle = '#24476b'; c.lineWidth = 10; c.strokeRect(22, 22, 836, 356)
    c.fillStyle = '#24476b'; c.textAlign = 'center'
    c.font = '700 124px "Anek Latin Variable", sans-serif'; c.fillText('Chandrayaan-2', 440, 190)
    c.font = '500 62px "Anek Latin Variable", sans-serif'; c.fillText('a model that lands and drives', 440, 296)
  }) }))
  card.position.set(-9.5, 2.35, 15)
  card.rotation.set(-0.25, 0.16, 0)
  g.add(shadowed(card))
  return g
}



