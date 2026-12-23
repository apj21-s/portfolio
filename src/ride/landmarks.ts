import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, Shape, TorusGeometry, Vector3,
} from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, paint, seeded, shadowed, solid } from './kit'
import { LAP2, LAP3, R1, clamp, frame, lerp, normalAt, pAt, roadDistance, smooth, theta } from './track'
import { heightAt, light, type Patch } from './terrain'
import { alpona, bay, blankSign, boulders, campus, cottage, gate, institute, his, kite, pegs, screenDesk, strip, vidyalaya } from './props'
import { family } from './family'
import { schoolLights } from './classrooms'
import { students, studentsHere } from './students'
import { SPOT, landing, rolling } from './launch'
import { createVegetation } from './vegetation'

type P3 = [number, number, number]
const CREAM = 0xe9dfc8, INK = 0x24262b, WOOD = 0x8a5f39, CANE = 0xc79a5c, GOLD = 0xc08a2e, SINDOOR = 0xc3142d, MARIGOLD = 0xf0a21b

/** Lamps share one material so the whole festival can be dimmed together. */
const bulbs = new MeshBasicMaterial({ color: 0xffc56b })
/** Festival lights run: a soft wave of brightness passes along every string. */
const running = { value: 0 }
bulbs.onBeforeCompile = (s) => {
  s.uniforms.running = running
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBulb;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBulb = position;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBulb; uniform float running;')
    .replace('#include <color_fragment>', 'float along = abs(vBulb.x) * 1.5 - vBulb.y * 1.1 + vBulb.z * 2.4; diffuseColor.rgb *= .45 + .80 * pow(.5 + .5 * sin(along * 2.2 - running * 3.4), 2.);')
}
const panes = new MeshBasicMaterial({ color: 0xffd38a })
const warm = new Color(0xffc877)

/** The school's Vikram: foil-wrapped body, solar panels on three sides, four splayed legs and a ramp. */
function lander() {
  const k = new Kit().of('leather', 1.7)
  const FOIL = 0xe0a035
  k.box([1.0, 0.74, 1.0], FOIL, [0, 1.05, 0])
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box([0.36, 0.7, 0.36], FOIL, [x * 0.42, 1.05, z * 0.42], [0, Math.PI / 4, 0])
  k.of().box([1.12, 0.05, 1.12], 0x9da2a8, [0, 1.45, 0])
  for (let q = 0; q < 3; q++) {
    const yaw = (q * Math.PI) / 2
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const at = (a: number, b: number, o: number): P3 => [a * c + o * s, b, -a * s + o * c]
    k.box([0.96, 0.66, 0.03], 0x18244f, at(0, 1.07, 0.62), [0, yaw, 0]).box([1.0, 0.7, 0.02], 0xb9bec4, at(0, 1.07, 0.606), [0, yaw, 0])
    for (let i = -3; i <= 3; i++) k.box([0.008, 0.66, 0.006], 0x8f9cc4, at(i * 0.137, 1.07, 0.637), [0, yaw, 0])
    for (let i = -2; i <= 2; i++) k.box([0.96, 0.008, 0.006], 0x8f9cc4, at(0, 1.07 + i * 0.13, 0.637), [0, yaw, 0])
  }
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    k.rod([x * 0.44, 1.25, z * 0.44], [x * 0.98, 0.1, z * 0.98], 0.032, 0xc9ccd0, 10).rod([x * 0.52, 1.08, z * 0.52], [x * 0.74, 0.62, z * 0.74], 0.046, 0xe3e4e4, 10)
    k.rod([x * 0.5, 0.72, z * 0.2], [x * 0.84, 0.4, z * 0.84], 0.018, 0xb4b8bd, 8).rod([x * 0.2, 0.72, z * 0.5], [x * 0.84, 0.4, z * 0.84], 0.018, 0xb4b8bd, 8)
    k.drum(0.12, 0.2, 0.07, 0xc9ccd0, [x * 0.98, 0.05, z * 0.98], [0, 0, 0], 20)
  }
  k.drum(0.1, 0.24, 0.26, 0x4a4d53, [0, 0.58, 0], [0, 0, 0], 20)
  k.rod([0.25, 1.45, 0.1], [0.25, 1.9, 0.1], 0.014, 0xd6d8da, 8).drum(0.2, 0.05, 0.09, 0xf0efea, [0.25, 1.94, 0.1], [0.5, 0, 0.2], 24)
  k.box([0.22, 0.14, 0.18], 0x2a2d33, [-0.28, 1.54, -0.2]).drum(0.06, 0.06, 0.08, 0x111417, [-0.28, 1.55, -0.32], [Math.PI / 2, 0, 0], 16)
  k.box([0.58, 0.025, 1.6], 0x8d9096, [0, 0.42, -1.24], [-0.5, 0, 0])
  for (const x of [-0.27, 0.27]) k.box([0.03, 0.06, 1.6], 0xc9ccd0, [x, 0.44, -1.24], [-0.5, 0, 0])
  return k.mesh()
}
function rover() {
  const k = new Kit()
  k.box([0.46, 0.17, 0.66], GOLD, [0, 0.31, 0])
  k.box([0.5, 0.02, 0.7], 0x3a3d45, [0, 0.405, 0])
  // Upright solar panel, as on Pragyan.
  k.box([0.03, 0.5, 0.62], 0x23306a, [-0.27, 0.68, 0], [0, 0, 0.12])
  for (let i = 0; i < 4; i++) k.box([0.034, 0.012, 0.62], 0x8fa0cf, [-0.262 - i * 0.012, 0.5 + i * 0.115, 0], [0, 0, 0.12])
  for (const s of [1, -1]) {
    k.rod([s * 0.27, 0.27, -0.12], [s * 0.3, 0.14, -0.33], 0.014, 0x9aa0a6).rod([s * 0.27, 0.27, -0.12], [s * 0.3, 0.14, 0.14], 0.014, 0x9aa0a6).rod([s * 0.3, 0.18, 0.1], [s * 0.3, 0.14, 0.34], 0.014, 0x9aa0a6)
    for (const z of [-0.33, 0.0, 0.33]) k.drum(0.105, 0.105, 0.09, 0x73777d, [s * 0.33, 0.105, z], [0, 0, Math.PI / 2], 12)
  }
  k.rod([0.13, 0.4, -0.27], [0.13, 0.62, -0.27], 0.012, 0xd6d8da).box([0.17, 0.06, 0.05], INK, [0.13, 0.64, -0.28])
  return k.mesh()
}

function desk(i: number) {
  const k = new Kit().of('wood', 1.1)
  k.box([0.66, 0.045, 0.42], WOOD, [0, 0.56, 0]).box([0.6, 0.04, 0.24], WOOD, [0, 0.34, 0.42])
  for (const s of [1, -1]) k.box([0.04, 0.54, 0.4], 0x5f4128, [s * 0.28, 0.27, 0]).box([0.04, 0.32, 0.2], 0x5f4128, [s * 0.26, 0.16, 0.42])
  k.of().box([0.24, 0.012, 0.31], 0xfaf7ee, [0.05 * (i % 2 ? 1 : -1), 0.59, 0], [0, 0.12 * ((i % 3) - 1), 0])
  return k.mesh(solid, 0.4)
}

/** A canvas tote the size of a house, with the painting still wet. */
function tote() {
  const g = new Group()
  const w = 2.05, h = 4.1, d = 0.75
  const front = new PlaneGeometry(w * 2, h, 14, 14)
  const shape = (geo: BufferGeometry, side: number) => {
    const a = geo.attributes.position
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i) / w
      const v = a.getY(i) / h + 0.5
      const belly = (1 - u * u) * (0.35 + 0.65 * (1 - v)) * 0.42
      a.setXYZ(i, u * w * lerp(1, 0.93, v) + Math.sin(v * 7) * 0.02, v * h - 0.12 * u * u * v + 0.05, side * (d * lerp(1, 0.42, v) + belly + Math.sin(u * 9 + v * 5) * 0.018))
    }
    geo.computeVertexNormals()
    return geo
  }
  const art = paint(1024, 1024, (c) => {
    c.fillStyle = '#e8dcc1'
    c.fillRect(0, 0, 1024, 1024)
    const r = seeded(7)
    for (let i = 0; i < 1024; i += 4) {
      c.fillStyle = `rgba(120,95,55,${0.03 + r() * 0.05})`
      c.fillRect(i, 0, 1.5, 1024)
      c.fillRect(0, i, 1024, 1.5)
    }
    const edge = (y: number, amp: number, f: number, o: number) => {
      c.beginPath()
      c.moveTo(180, 830)
      for (let x = 180; x <= 844; x += 8) c.lineTo(x, y + Math.sin(x * f + o) * amp + (r() - 0.5) * 7)
      c.lineTo(844, 830)
      c.closePath()
      c.fill()
    }
    c.save()
    c.beginPath()
    for (let i = 0; i <= 120; i++) {
      const t = i / 30
      const s = Math.floor(t) % 4
      const f = t - Math.floor(t)
      const j = (r() - 0.5) * 9
      const q = [[180 + f * 664, 250 + j], [844 + j, 250 + f * 580], [844 - f * 664, 830 + j], [180 + j, 830 - f * 580]][s]
      c.lineTo(q[0], q[1])
    }
    c.clip()
    c.fillStyle = '#f4d99a'
    c.fillRect(150, 220, 730, 640)
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(${230 + r() * 20},${165 + r() * 40},90,.16)`
      c.lineWidth = 8 + r() * 16
      c.beginPath()
      const y = 250 + r() * 330
      c.moveTo(170 + r() * 300, y)
      c.lineTo(500 + r() * 360, y + (r() - 0.5) * 24)
      c.stroke()
    }
    c.fillStyle = '#d8902a'
    c.beginPath()
    c.arc(520, 455, 84, 0, 7)
    c.fill()
    c.strokeStyle = '#d8902a'
    c.lineWidth = 11
    c.lineCap = 'round'
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      c.beginPath()
      c.moveTo(520 + Math.cos(a) * 112, 455 + Math.sin(a) * 112)
      c.lineTo(520 + Math.cos(a) * (140 + r() * 22), 455 + Math.sin(a) * (140 + r() * 22))
      c.stroke()
    }
    c.fillStyle = '#8f98cf'
    edge(585, 20, 0.013, 0)
    c.fillStyle = '#4c5bb0'
    edge(655, 24, 0.011, 2)
    c.fillStyle = '#28307a'
    edge(735, 18, 0.014, 4)
    c.restore()
    c.setLineDash([16, 11])
    c.strokeStyle = '#b79c68'
    c.lineWidth = 4
    c.strokeRect(30, 30, 964, 964)
    c.beginPath()
    c.moveTo(30, 100)
    c.lineTo(994, 100)
    c.stroke()
  })
  const cloth = new MeshLambertMaterial({ map: art, side: DoubleSide })
  g.add(shadowed(new Mesh(shape(front, 1), cloth)), shadowed(new Mesh(shape(front.clone(), -1), cloth)))
  const sides = new Kit()
  for (const s of [1, -1]) {
    const q = new PlaneGeometry(1, 1, 1, 8)
    const a = q.attributes.position
    for (let i = 0; i < a.count; i++) {
      const v = a.getY(i) + 0.5
      const z = a.getX(i) * 2
      a.setXYZ(i, s * (w * lerp(1, 0.93, v) - (1 - Math.abs(z)) * 0.12), v * h - 0.12 * v + 0.05, z * d * lerp(1, 0.42, v))
    }
    q.computeVertexNormals()
    sides.add(q, 0xcdbf9f)
  }
  g.add(sides.mesh(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })))
  const k = new Kit().of('cloth', 1.5)
  for (const z of [0.36, -0.36]) k.tube([[-0.85, 3.55, z * 1.25], [-0.86, 4.5, z], [-0.5, 5.45, z * 0.7], [0, 5.75, z * 0.5], [0.5, 5.45, z * 0.7], [0.86, 4.5, z], [0.85, 3.55, z * 1.25]], 0.085, 0xd8c9a6, 30, 6)
  k.of()
  // Paint pots and a brush left leaning on the bag.
  const pots: [number, number, number][] = [[2.6, 1.3, 0x3c4aa0], [3.15, 0.75, MARIGOLD], [2.3, 1.95, 0x4f7a53]]
  for (const [x, z, color] of pots) k.drum(0.27, 0.24, 0.44, 0xb8b4aa, [x, 0.24, z], [0, 0, 0], 16).drum(0.245, 0.245, 0.02, color, [x, 0.465, z], [0, 0, 0], 16)
  k.rod([2.75, 0.3, 0.7], [1.98, 3.3, 0.35], 0.055, WOOD).rod([2.75, 0.3, 0.7], [2.83, 0.02, 0.73], 0.085, 0x9aa0a6).ball(0.11, 0x3c4aa0, [2.86, -0.02, 0.74], [1, 1.6, 1])
  g.add(k.mesh(solid, 0.9))
  return g
}

/** Festival gate in woven cane, after the craft pandals of Kolkata. */
function pandal() {
  const g = new Group()
  const k = new Kit().of('cane', 1.6)
  for (const s of [1, -1]) {
    // Stacked clay-pot columns.
    const x = s * 2.35
    const profile: [number, number][] = [[0.46, 0.5], [0.34, 0.24], [0.5, 0.62], [0.3, 0.2], [0.42, 0.55], [0.26, 0.2], [0.36, 0.48]]
    let y = 0
    profile.forEach(([r, h], i) => {
      if (i % 2) k.drum(r, r, h, 0xa8783f, [x, y + h / 2, 0], [0, 0, 0], 12)
      else k.ball(1, i % 4 ? 0xb5623a : CANE, [x, y + h / 2, 0], [r, h * 0.62, r], 2)
      for (let b = 0; b < 2; b++) if (!(i % 2)) k.add(new TorusGeometry(r * 0.985, 0.018, 4, 22), CREAM, [x, y + h * (0.4 + b * 0.22), 0], [Math.PI / 2, 0, 0])
      y += h * (i % 2 ? 1 : 0.96)
    })
    k.box([1.1, 0.16, 1.1], WOOD, [x, 0.04, 0])
    // Paisley scroll beside each column.
    const scroll: P3[] = []
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 3.1
      const r = 0.78 * (1 - i / 32)
      scroll.push([x + s * (0.95 + Math.cos(a) * r * 0.72), 1.55 + Math.sin(a) * r, 0])
    }
    k.tube(scroll, 0.075, CANE, 60, 6)
    k.tube([[x + s * 1.5, 1.55, 0], [x + s * 1.35, 0.7, 0], [x + s * 0.6, 0.1, 0]], 0.09, CANE, 14, 6)
  }
  // Three nested arches with a woven infill.
  for (const [r, thick, color, z] of [[2.42, 0.13, CANE, 0], [2.12, 0.07, 0xa8783f, 0.06], [2.72, 0.07, 0xa8783f, -0.06]] as const)
    k.add(new TorusGeometry(r, thick, 6, 34, Math.PI), color, [0, 2.75, z], [0, 0, 0], [1, 0.82, 1])
  for (let i = 0; i <= 30; i++) {
    const a = (i / 30) * Math.PI
    const b = a + (i % 2 ? 0.09 : -0.09)
    k.rod([Math.cos(a) * 2.14, 2.75 + Math.sin(a) * 1.755, 0.02], [Math.cos(b) * 2.7, 2.75 + Math.sin(b) * 2.21, -0.02], 0.022, CREAM, 4)
  }
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI
    k.ball(0.17, CREAM, [Math.cos(a) * 2.42, 2.75 + Math.sin(a) * 1.98, 0.15], [1, 1, 0.45], 1).ball(0.08, 0xb5623a, [Math.cos(a) * 2.42, 2.75 + Math.sin(a) * 1.98, 0.23])
  }
  k.add(new ConeGeometry(0.34, 1.15, 8), CANE, [0, 5.4, 0]).ball(0.17, CREAM, [0, 6.03, 0], [1, 1.25, 1])
  // Hanging threads with lotus buds, thinner towards the middle so the road stays clear.
  for (let i = 0; i < 21; i++) {
    const x = -1.9 + i * 0.19
    const top = 2.75 + Math.sqrt(Math.max(0, 1 - (x / 2.12) ** 2)) * 1.7
    const len = 0.35 + Math.abs(x) * 0.45 + (i % 3) * 0.16
    k.rod([x, top, 0], [x, top - len, 0], 0.011, 0xb0442e, 3).ball(0.055, CREAM, [x, top - len - 0.05, 0], [1, 1.5, 1])
  }
  // Two dhaks waiting to be played.
  for (const [x, z] of [[-3.7, 1.5], [3.8, 1.3]]) {
    k.drum(0.36, 0.36, 0.9, 0xb5623a, [x, 0.38, z], [Math.PI / 2, 0, 0.35], 16).drum(0.375, 0.375, 0.06, CREAM, [x - 0.16, 0.38, z + 0.43], [Math.PI / 2, 0, 0.35], 16)
  }
  g.add(k.mesh(solid, 0.9))
  const l = new Kit()
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI
    l.ball(0.043, 0xffffff, [Math.cos(a) * 2.88, 2.75 + Math.sin(a) * 2.36, 0.05], 1, 0)
  }
  g.add(l.mesh(bulbs))
  return g
}

/** Swags of bulbs on bamboo poles, either side of the road. */
function lampPole(side: number) {
  const g = new Group()
  g.add(new Kit().rod([0, -0.2, 0], [0, 3, 0], 0.045, CANE).rod([0, 2.85, 0], [-side * 0.5, 3.05, 0], 0.03, CANE).mesh())
  const l = new Kit()
  for (let i = 0; i <= 11; i++) {
    const t = i / 11
    l.ball(0.05, 0xffffff, [0, 2.95 - Math.sin(t * Math.PI) * 0.62, lerp(-1.35, 1.35, t)], 1, 0)
  }
  l.ball(0.13, 0xffffff, [-side * 0.5, 2.88, 0], [1, 1.2, 1])
  g.add(l.mesh(bulbs))
  return g
}

function house(seed: number) {
  const r = seeded(seed)
  const walls = [0xd9a45f, 0xb9c4ae, 0xc8785a, 0xe0d2b4, 0x8fa3b4]
  const shutters = [0x2f5d4a, 0x3a5470, 0x6b4630, 0x2f5d4a, 0x7a3a2c]
  const g = new Group()
  const k = new Kit().of('plaster', 0.55)
  const w = 1.35 + r() * 0.5, d = 1.25 + r() * 0.35, floors = 1 + Math.floor(r() * 3), F = 1.06, h = floors * F + 0.1
  const wall = walls[seed % 5], wood = shutters[seed % 5], trim = 0xefe6d2
  k.box([w, h, d], wall, [0, h / 2, 0]).box([w + 0.06, 0.22, d + 0.06], 0x8d7f6e, [0, 0.08, 0])
  for (let f = 1; f <= floors; f++) k.box([w + 0.07, 0.05, d + 0.07], trim, [0, f * F + 0.08, 0])
  k.box([w + 0.2, 0.06, d + 0.2], trim, [0, h + 0.03, 0])
  // Parapet with small piers.
  for (const [x, z, sx, sz] of [[0, d / 2, w, 0.06], [0, -d / 2, w, 0.06], [w / 2, 0, 0.06, d], [-w / 2, 0, 0.06, d]]) k.box([sx, 0.2, sz], wall, [x, h + 0.15, z]).box([sx + 0.05, 0.03, sz + 0.05], trim, [x, h + 0.265, z])
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box([0.12, 0.3, 0.12], trim, [(x * w) / 2, h + 0.17, (z * d) / 2])
  k.of()
  // Rooftop tank on a brick stand, and a rainwater pipe.
  k.drum(0.2, 0.21, 0.36, 0x1d2023, [w * 0.2, h + 0.42, -d * 0.18], [0, 0, 0], 20).drum(0.07, 0.19, 0.08, 0x1d2023, [w * 0.2, h + 0.64, -d * 0.18], [0, 0, 0], 20)
  for (let i = 0; i < 3; i++) k.add(new TorusGeometry(0.207, 0.008, 4, 24), 0x2a2e33, [w * 0.2, h + 0.32 + i * 0.1, -d * 0.18], [Math.PI / 2, 0, 0])
  k.rod([w / 2 + 0.03, 0.1, d / 2 - 0.1], [w / 2 + 0.03, h + 0.1, d / 2 - 0.1], 0.022, 0x9d9588, 8)
  const l = new Kit()
  /** A framed window. Shutters stand open at random; a ledge keeps the rain off. */
  const window_ = (x: number, y: number, z: number, yaw: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const at = (a: number, b: number, o: number): P3 => [x + a * c + o * s, y + b, z - a * s + o * c]
    const t: P3 = [0, yaw, 0]
    l.box([0.27, 0.42, 0.02], 0xffffff, at(0, 0, 0.005), t)
    k.of('wood', 1.2)
    for (const a of [-0.15, 0, 0.15]) k.box([0.024, 0.46, 0.035], wood, at(a, 0, 0.018), t)
    for (const b of [-0.22, 0.08, 0.22]) k.box([0.32, 0.024, 0.035], wood, at(0, b, 0.018), t)
    const open = r() < 0.6
    for (const a of [-1, 1]) {
      if (open) {
        k.box([0.15, 0.44, 0.022], wood, at(a * 0.235, 0, 0.03), t)
        for (let i = 0; i < 6; i++) k.box([0.12, 0.012, 0.03], wood, at(a * 0.235, -0.17 + i * 0.068, 0.038), t)
      }
    }
    k.of('plaster', 0.55).box([0.62, 0.045, 0.17], trim, at(0, 0.33, 0.08), t).box([0.4, 0.035, 0.08], trim, at(0, -0.25, 0.03), t)
  }
  for (let f = 0; f < floors; f++) {
    const y = f * F + 0.62
    for (const x of [-0.27, 0.27]) {
      if (f === 0 && x < 0) {
        k.of('wood', 1.1).box([0.34, 0.74, 0.04], 0x5b3b26, [x * w, 0.47, d / 2 + 0.01]).box([0.42, 0.05, 0.06], wood, [x * w, 0.86, d / 2 + 0.02])
        for (const a of [-0.19, 0.19]) k.box([0.04, 0.78, 0.06], wood, [x * w + a, 0.47, d / 2 + 0.02])
        k.of('plaster', 0.55).box([0.56, 0.1, 0.24], 0xa99a84, [x * w, 0.05, d / 2 + 0.12])
      } else window_(x * w, y, d / 2, 0)
      window_(x * w, y, -d / 2, Math.PI)
      window_(w / 2, y, x * d, Math.PI / 2)
      window_(-w / 2, y, x * d, -Math.PI / 2)
    }
    if (f === 1) {
      // Balcony with an iron rail and washing hung out to dry.
      const B = w * 0.92
      k.box([B, 0.05, 0.36], trim, [0, F + 0.12, d / 2 + 0.17]).of()
      for (let i = 0; i <= 14; i++) k.rod([-B / 2 + (i / 14) * B, F + 0.14, d / 2 + 0.33], [-B / 2 + (i / 14) * B, F + 0.42, d / 2 + 0.33], 0.007, 0x22262a, 4)
      k.rod([-B / 2, F + 0.42, d / 2 + 0.33], [B / 2, F + 0.42, d / 2 + 0.33], 0.014, 0x22262a, 6)
      k.of('cloth', 1.4)
      for (const [x, c, ww] of [[-0.3, 0xc9552f, 0.26], [0.02, 0xe9dfc8, 0.2], [0.32, 0x4a6b8a, 0.24]] as const) k.box([ww, 0.34, 0.014], c, [x * w, F + 0.27, d / 2 + 0.35], [0.05, 0, 0])
      k.of('plaster', 0.55)
    }
  }
  const glass = l.mesh(panes)
  glass.castShadow = false
  g.add(k.mesh(solid, 0.9), glass)
  return g
}

function ramp() {
  const k = new Kit().of('wood', 0.9)
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    k.box([1.7, 0.05, 0.24], i % 2 ? 0x9a6c40 : 0x87592f, [0, 0.02 + 0.5 * t * t, 1 - t * 2], [Math.atan(0.5 * t), 0, 0])
  }
  for (const s of [1, -1]) k.box([0.07, 0.5, 0.07], 0x5f4128, [s * 0.78, 0.24, -0.94]).rod([s * 0.78, 0.46, -0.94], [s * 0.78, 0.02, 0.3], 0.03, 0x5f4128)
  return k.mesh()
}

interface Item { object: Object3D | null; make: () => Object3D | null; T: number; off: number; yaw: number; from: number; until: number; size: number; stand: number; walk?: (p: number) => number; spin?: (p: number) => number; act?: (p: number, time: number) => void }

/** Ground kept level under each building: angle, latitude, radius, bare earth. */
export const patches: Patch[] = [
  [0.12, -0.55, 0.5, 0.35], [1.25, 0, 0.42, 0.3], [1.12, 0.3, 0.22, 0.3], [1.95, -0.7, 0.42, 0.25], [2.0, 0.25, 0.2, 0.3], [2.35, 0.24, 0.24, 0.3], [2.7, 0.22, 0.2, 0.3],
  [4.13, -0.27, 0.13, 0.05], [4.95, 0.3, 0.14, 0.2], [0.95, -0.43, 0.38, 0.25], [1.7, -0.29, 0.14, 0.4], [3.0, 0, 0.42, 0.1], [5.2, -0.3, 0.2, 0.3],
]

const lazy = <T>(make: () => T) => { let it: T | undefined; return () => (it ??= make()) }
export function createLandmarks(planet: Group) {
  const items: Item[] = []
  /** `lead` and `trail`: how far before and after him, in radians, the object exists. It comes and goes behind the horizon. */
  const put = (make: () => Object3D | null, T: number, off: number, yaw: number, { size = 1, lead = 2.1, trail = 1.7, from = pAt(T - lead), until = T + trail >= theta(1) ? 2 : pAt(T + trail), stand = 0, walk, spin, act }: { size?: number; stand?: number; lead?: number; trail?: number; from?: number; until?: number; walk?: (p: number) => number; spin?: (p: number) => number; act?: (p: number, time: number) => void } = {}) => {
    items.push({ object: null, make, T, off, yaw, from, until, size, stand, walk, spin, act })
  }
  /** Nothing is modelled before it is needed: the first scene opens sooner, and the rest follows while he rides. */
  const build = (it: Item) => {
    it.object = it.make()
    if (it.object) planet.add(it.object)
    return it.object
  }
  const H = Math.PI / 2
  // Lap one: home.
  put(() => cottage(), 0.12, -2.55, H, { from: -1, until: 0.166, size: 0.86, stand: 0.62 })
  // Lap two: school.
  // It swings shut once his trunk is clear, knocks once against the stop, and stays shut.
  let school!: ReturnType<typeof gate>
  put(() => (school = gate()), LAP2 + 1.25, 0, 0, { lead: 1.6, until: 0.3, act: (p) => { const t = clamp((p - 0.2165) / 0.0145), k = clamp((p - 0.231) / 0.007); school.swing(t * t * (1.6 - 0.6 * t) - 0.05 * Math.sin(k * Math.PI) * (1 - k)) } })
  // They wave until the gate has shut, then turn and walk home.
  const waiting = LAP2 + 0.9
  let them: ReturnType<typeof family> = null
  put(() => (them = family(waiting)), waiting, 0, 0, { from: pAt(LAP2 - 0.4), until: 0.258, walk: (p) => -1.1 * smooth(0.234, 0.258, p), act: (p, time) => them?.act(p, time) })
  // The boys come with the building, or as soon after it as their file is here.
  let vidya: Group | null = null, boys: ReturnType<typeof students> | null = null
  const rooms = lazy(schoolLights)
  const fill = () => { if (vidya && !boys && studentsHere()) boys = students(planet, LAP2 + 1.98, vidya, rooms()) }
  put(() => { vidya = vidyalaya(); vidya.add(rooms()); fill(); return vidya }, LAP2 + 1.98, -6.2, H, { lead: 1.7, until: 0.352, stand: 0.25 })
  for (let i = 0; i < 6; i++) put(() => bay(1), LAP2 + 2.4 + i * 0.135, 1.95, 0, { lead: 1.4, until: 0.331 })
  // The lander comes down ahead of him on threads; the rover rolls off its ramp and keeps him company.
  let vikram: ReturnType<typeof landing>, pragyan: ReturnType<typeof rolling>
  put(() => (vikram = landing(lander())).object, SPOT.T, SPOT.off, SPOT.yaw, { from: 0.409, until: 0.493, act: (p, time) => vikram.act(p, time) })
  put(() => (pragyan = rolling(rover())).object, SPOT.T, 0, 0, { from: 0.409, until: 0.493, act: (p) => pragyan.act(p) })
  for (const [t, off, seed] of [[4.62, 1.75, 3], [4.92, -1.8, 5], [5.2, 1.9, 8]]) put(() => blankSign(seed), LAP2 + t, off, 0.2, { from: 0.486 })
  put(() => house(14), LAP2 + 4.95, 4.3, -H - 0.3, { from: 0.486 })
  put(() => ramp(), LAP2 + 5.55, 0, 0, { lead: 1.4, trail: 1 })
  // Lap three: Hyderabad.
  // The other gate: this one opens for him as he comes up to it.
  let college!: ReturnType<typeof institute>
  put(() => (college = institute()), LAP3 + 0.92, 0, 0, { lead: 1.5, trail: 1.2, act: (p) => { const t = clamp((p - 0.688) / 0.017); college.swing(1 - t * t * (3 - 2 * t)) } })
  put(() => campus(), LAP3 + 1.4, -5.9, H, { lead: 1.6 })
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) put(() => screenDesk((i + r) % 2 === 1), LAP3 + 1.16 + i * 0.12, -2.1 - r * 1.15, H, { lead: 1.3 })
  for (const [t, off, seed, size] of [[0.2, -4.9, 2, 1.3], [1.45, 6.4, 4, 1.1], [0.42, 3.1, 7, 0.55], [2.45, -4.4, 9, 1.2]]) put(() => boulders(seed), LAP3 + t, off, seed, { size })
  put(() => tote(), LAP3 + 1.84, -3.5, 1.15, { size: 0.78 })
  const homes: [number, number][] = [[1.72, 3.1], [1.66, 5.6], [1.84, 3.0], [2.0, -3.1], [2.0, 3.4], [2.12, -3.2], [2.2, 3.1], [2.32, -3.3], [1.9, 5.3], [2.12, 5.4], [2.05, -5.4]]
  homes.forEach(([t, off], i) => put(() => house(i + 11), LAP3 + t, off, off > 0 ? -H + 0.2 * (i % 3) : H - 0.2 * (i % 3), { lead: 1.6 }))
  put(() => {
    const gateway = pandal(), crest = kite(his).group
    crest.position.set(0, 5.4, 0.7)
    crest.scale.setScalar(1.25)
    return gateway.add(crest)
  }, LAP3 + 3, 0, 0, { lead: 1.6 })
  for (let i = 0; i < 6; i++) for (const q of [1, -1]) if (i !== 2) put(() => lampPole(q), LAP3 + 2.58 + i * 0.2, q * 3.1, 0, { lead: 1.5 })
  put(() => cottage(), LAP3 + 5.24, -4, H, { size: 0.95, lead: 1.3, stand: 0.4 })
  for (let i = 0; i < 13; i++) put(() => pegs(0.082), LAP3 + 5.2 + i * 0.082, 0, 0, { lead: 1.5 })

  // Flat things that follow the ground: the rice-paste drawing before the puja, and the roads he did not take.
  const flat = new Group()
  planet.add(flat)
  const drawing = alpona(2.42, 3.3)
  flat.add(drawing.mesh)
  const soil = new MeshLambertMaterial({ color: 0x9a7854 })
  const forks = [1, -1, 1].map((q, i) => strip(4.55 + i * 0.3, 5.15 + i * 0.28, (u) => q * (0.03 + 0.46 * u ** 1.4), 1.0, 0.035, soil, 40, 6))
  flat.add(...forks)

  const yards = homes.map(([a, b]) => normalAt(a, b / R1)), NEAR = Math.cos(0.12)
  const plants = createVegetation(planet, patches, (t, lat, n) => !yards.some((yard) => yard.dot(n) > NEAR) && !(t > 0.6 && t < 0.98 && lat > 0.12 && lat < 0.7) && !(t > 2.7 && t < 4.95 && Math.abs(lat) < 0.42))
  const about = new Quaternion()
  const Y = new Vector3(0, 1, 0)
  const n = new Vector3()
  const level = new Quaternion()
  return {
    /** Models one more thing that lies ahead, nearest first, and hands it back. Null when all is built; with `due`, all that stands at p. */
    prepare(p: number, due = false) {
      // The boys, when their file has come after the building was made.
      if (vidya && !boys && studentsHere()) { fill(); return planet }
      const passed = (it: Item) => (it.until > p ? 0 : 1)
      for (const it of items.filter((o) => !o.object && (!due || (o.from < p + 0.004 && o.until > p))).sort((a, b) => passed(a) - passed(b) || a.from - b.from)) {
        const object = build(it)
        if (!object) continue
        object.visible = false
        return object
      }
      return null
    },
    /** With `patient`, what is not built yet is left out and counted; otherwise it is built on the spot. */
    update(p: number, R: number, time: number, eye: Vector3, patient = false) {
      let missing = 0
      plants.update(p, R, eye, time)
      const day = light.sun.value.r + light.sun.value.g
      const night = 1 - 0.75 * smooth(0.5, 2.6, day)
      bulbs.color.setHex(0xffc56b).multiplyScalar(night * (0.96 + 0.04 * Math.sin(time * 3)))
      running.value = time
      panes.color.setHex(0x26343c).lerp(warm, clamp((night - 0.25) / 0.75))
      for (const it of items) {
        const k = smooth(it.from, it.from + 0.006, p) * (1 - smooth(it.until - 0.007, it.until, p))
        if (k <= 0.001) { if (it.object) it.object.visible = false; continue }
        if (!it.object && patient) { missing++; continue }
        const object = it.object ?? build(it)
        if (!object) continue
        object.visible = true
        const T = it.T + (it.walk?.(p) ?? 0)
        const f = frame(T, it.off / R)
        const h = it.off ? heightAt(normalAt(T, it.off / R, n)) : 0
        object.position.copy(f.up).multiplyScalar(R * (1 + h) - (1 - k) * 1.2)
        // Small worlds lean their houses a long way over; `stand` brings some back towards upright.
        object.quaternion.copy(f.quaternion)
        if (it.stand) object.quaternion.slerp(level.copy(frame(T).quaternion), it.stand)
        object.quaternion.multiply(about.setFromAxisAngle(Y, it.yaw + (it.spin?.(p) ?? 0)))
        object.scale.setScalar(lerp(0.2, 1, k) * it.size)
        it.act?.(p, time)
      }
      if (vidya?.visible) { fill(); rooms().update(p, time) }
      boys?.update(p, R, time)
      flat.scale.setScalar(R)
      drawing.mesh.visible = p > 0.79 && p < 0.9
      drawing.drawn.value = clamp((theta(p) - LAP3 + 0.55 - 2.42) / 0.88, 0, 1.05)
      for (const f of forks) f.visible = p > 0.487 && p < 0.6
      return missing
    },
  }
}
