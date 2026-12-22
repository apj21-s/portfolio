import {
  BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, Shape, TorusGeometry, Vector3,
} from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, paint, seeded, solid } from './kit'
import { R1, clamp, frame, lerp, normalAt, roadDistance, smooth, window4 } from './track'
import type { Patch } from './terrain'

type P3 = [number, number, number]
const CREAM = 0xe9dfc8, INK = 0x24262b, WOOD = 0x8a5f39, CANE = 0xc79a5c, GOLD = 0xc08a2e, SINDOOR = 0xc3142d, MARIGOLD = 0xf0a21b

/** Lamps share one material so the whole festival can be dimmed together. */
const bulbs = new MeshBasicMaterial({ color: 0xffc56b })
const panes = new MeshBasicMaterial({ color: 0xffd38a })

function lander() {
  const k = new Kit()
  k.drum(0.62, 0.62, 0.75, GOLD, [0, 1.05, 0], [0, 0.39, 0], 8)
  k.box([1.05, 0.06, 1.05], 0x3b3f48, [0, 1.46, 0])
  k.box([1.02, 0.62, 0.04], 0x1f2c55, [0, 1.06, 0.62]).box([0.04, 0.62, 1.02], 0x1f2c55, [0.64, 1.06, 0])
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    k.rod([x * 0.44, 1.2, z * 0.44], [x * 0.98, 0.08, z * 0.98], 0.035, 0xb9bcc0)
    k.rod([x * 0.44, 0.74, z * 0.44], [x * 0.82, 0.42, z * 0.82], 0.024, 0xb9bcc0)
    k.drum(0.17, 0.2, 0.06, 0xb9bcc0, [x * 0.98, 0.04, z * 0.98])
  }
  k.drum(0.16, 0.26, 0.26, 0x55585f, [0, 0.58, 0])
  k.rod([0.2, 1.45, 0.1], [0.2, 1.95, 0.1], 0.015, 0xd6d8da).drum(0.2, 0.05, 0.1, 0xe7e6e1, [0.2, 1.98, 0.1], [0.5, 0, 0.2])
  k.box([0.62, 0.03, 1.7], 0x6d6f74, [0, 0.42, 1.28], [0.5, 0, 0])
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

/** Exam hall: long verandah, columns, clock, and desks set out in the sun. */
function hall() {
  const g = new Group()
  const k = new Kit()
  const wall = 0xd9c7a0, trim = 0xf1e8d4, roof = 0x8b4a33
  k.box([7.2, 0.3, 3.4], 0xa99a80, [0, 0.15, 0]).box([7.5, 0.16, 3.8], 0xbcae93, [0, 0.06, 0])
  k.box([6.7, 2.3, 2.1], wall, [0, 1.45, -0.45]).box([7.1, 0.2, 3.3], trim, [0, 2.72, 0])
  k.box([6.7, 0.34, 2.9], wall, [0, 2.95, 0]).box([7, 0.1, 3.15], trim, [0, 3.16, 0])
  for (let i = 0; i < 8; i++) {
    const x = -3.2 + i * (6.4 / 7)
    k.drum(0.12, 0.14, 2.2, trim, [x, 1.45, 1.3], [0, 0, 0], 8).box([0.36, 0.1, 0.36], trim, [x, 2.56, 1.3]).box([0.36, 0.1, 0.36], trim, [x, 0.36, 1.3])
  }
  for (let i = 0; i < 7; i++) {
    const x = -2.74 + i * (6.4 / 7)
    k.box([0.52, 0.95, 0.05], 0x3e5a63, [x, 1.5, -1.5]).box([0.62, 0.07, 0.12], trim, [x, 0.98, -1.54])
    if (i === 3) k.box([0.72, 1.5, 0.05], 0x4d3524, [x, 1.05, 0.61])
    else k.box([0.52, 0.95, 0.05], 0x3e5a63, [x, 1.5, 0.61]).box([0.62, 0.07, 0.12], trim, [x, 0.98, 0.64])
  }
  k.box([1.5, 1.05, 0.9], wall, [0, 3.6, 0.6]).add(new ConeGeometry(1.2, 0.55, 4), roof, [0, 4.4, 0.6], [0, Math.PI / 4, 0])
  k.drum(0.36, 0.36, 0.06, trim, [0, 3.65, 1.07], [Math.PI / 2, 0, 0], 20).drum(0.31, 0.31, 0.07, 0xfbf8ef, [0, 3.65, 1.08], [Math.PI / 2, 0, 0], 20)
  k.box([0.035, 0.24, 0.02], INK, [0, 3.76, 1.13]).box([0.17, 0.035, 0.02], INK, [0.07, 3.65, 1.13])
  for (let s = 0; s < 3; s++) k.box([1.9 - s * 0.1, 0.1, 0.24], 0xbcae93, [0, 0.05 + s * 0.1, 2.24 - s * 0.24])
  g.add(k.mesh(solid, 0.9))
  return g
}

function desk(i: number) {
  const k = new Kit()
  k.box([0.66, 0.045, 0.42], WOOD, [0, 0.56, 0]).box([0.6, 0.04, 0.24], WOOD, [0, 0.34, 0.42])
  for (const s of [1, -1]) k.box([0.04, 0.54, 0.4], 0x5f4128, [s * 0.28, 0.27, 0]).box([0.04, 0.32, 0.2], 0x5f4128, [s * 0.26, 0.16, 0.42])
  k.box([0.24, 0.012, 0.31], 0xfaf7ee, [0.05 * (i % 2 ? 1 : -1), 0.59, 0], [0, 0.12 * ((i % 3) - 1), 0])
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
  g.add(new Mesh(shape(front, 1), cloth), new Mesh(shape(front.clone(), -1), cloth))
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
  const k = new Kit()
  for (const z of [0.36, -0.36]) k.tube([[-0.85, 3.55, z * 1.25], [-0.86, 4.5, z], [-0.5, 5.45, z * 0.7], [0, 5.75, z * 0.5], [0.5, 5.45, z * 0.7], [0.86, 4.5, z], [0.85, 3.55, z * 1.25]], 0.085, 0xd8c9a6, 30, 6)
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
  const k = new Kit()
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

function junction() {
  const k = new Kit()
  // One request comes in, three routes go out.
  k.rod([0, -0.2, 0], [0, 3.3, 0], 0.06, 0x5b5f66, 8)
  const boards: [number, number, number, number][] = [[2.95, 0.5, 0x3f6b57, 1.5], [2.45, -0.35, 0x33508a, 1.35], [1.95, 0.15, 0x8a5f39, 1.2]]
  for (const [y, yaw, color, w] of boards) {
    const s = new Shape()
    s.moveTo(-0.25, -0.19)
    s.lineTo(w - 0.25, -0.19)
    s.lineTo(w, 0)
    s.lineTo(w - 0.25, 0.19)
    s.lineTo(-0.25, 0.19)
    k.add(new ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), color, [0, y, 0.05], [0, yaw, 0])
    k.box([w * 0.55, 0.05, 0.01], CREAM, [0.42 * Math.cos(yaw), y, 0.13 - Math.sin(yaw) * 0.42], [0, yaw, 0])
  }
  return k.mesh(solid, 0.9)
}

function house(seed: number) {
  const r = seeded(seed)
  const walls = [0xd8a25e, 0x9fb7a7, 0xc97b5b, 0xe2d3b0, 0x7f97b0]
  const g = new Group()
  const k = new Kit()
  const w = 1.25 + r() * 0.5, d = 1.2 + r() * 0.35, floors = 1 + Math.floor(r() * 3), h = floors * 1.02
  const wall = walls[seed % walls.length]
  k.box([w, h, d], wall, [0, h / 2, 0]).box([w + 0.16, 0.09, d + 0.16], CREAM, [0, h + 0.02, 0])
  for (const [x, z, sx, sz] of [[0, d / 2, w, 0.07], [0, -d / 2, w, 0.07], [w / 2, 0, 0.07, d], [-w / 2, 0, 0.07, d]]) k.box([sx, 0.22, sz], wall, [x, h + 0.16, z])
  k.drum(0.2, 0.22, 0.36, 0x1f2226, [w * 0.22, h + 0.3, -d * 0.18], [0, 0, 0], 12).drum(0.08, 0.16, 0.07, 0x1f2226, [w * 0.22, h + 0.51, -d * 0.18], [0, 0, 0], 12)
  const l = new Kit()
  for (let f = 0; f < floors; f++) for (const x of [-0.27, 0.27]) {
    const y = f * 1.02 + 0.56
    if (f === 0 && x < 0) k.box([0.32, 0.72, 0.05], 0x5b3b26, [x * w, 0.38, d / 2 + 0.01])
    else {
      k.box([0.42, 0.06, 0.18], CREAM, [x * w, y + 0.27, d / 2 + 0.07])
      l.box([0.32, 0.4, 0.03], 0xffffff, [x * w, y, d / 2 + 0.01])
    }
    l.box([0.32, 0.4, 0.03], 0xffffff, [x * w, y, -d / 2 - 0.01])
    l.box([0.03, 0.38, 0.32], 0xffffff, [w / 2 + 0.005, y, x * d])
    l.box([0.03, 0.38, 0.32], 0xffffff, [-w / 2 - 0.005, y, x * d])
  }
  g.add(k.mesh(solid, 0.9), l.mesh(panes))
  return g
}

function ramp() {
  const k = new Kit()
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    k.box([1.7, 0.05, 0.24], i % 2 ? 0x9a6c40 : 0x87592f, [0, 0.02 + 0.5 * t * t, 1 - t * 2], [Math.atan(0.5 * t), 0, 0])
  }
  for (const s of [1, -1]) k.box([0.07, 0.5, 0.07], 0x5f4128, [s * 0.78, 0.24, -0.94]).rod([s * 0.78, 0.46, -0.94], [s * 0.78, 0.02, 0.3], 0.03, 0x5f4128)
  return k.mesh()
}

/** The empty plot at the end: string, pegs and one red flag. */
function plot() {
  const g = new Group()
  const k = new Kit()
  k.box([3.4, 0.05, 2.7], 0xb48a58, [0, 0.02, 0])
  const c: [number, number][] = [[1.7, 1.35], [1.7, -1.35], [-1.7, -1.35], [-1.7, 1.35]]
  c.forEach(([x, z], i) => {
    const [a, b] = c[(i + 1) % 4]
    k.box([0.09, 0.55, 0.09], WOOD, [x, 0.25, z]).rod([x, 0.42, z], [a, 0.42, b], 0.012, CREAM, 4)
  })
  k.rod([0, 0, 0], [0, 2.4, 0], 0.03, 0x5f4128)
  g.add(k.mesh())
  const flag = new PlaneGeometry(1.05, 0.62, 12, 4)
  const cloth = new Mesh(flag, new MeshLambertMaterial({ color: SINDOOR, side: DoubleSide }))
  cloth.position.set(0.55, 2.06, 0)
  cloth.name = 'flag'
  g.add(cloth)
  return g
}

function palm() {
  const k = new Kit()
  const pts: P3[] = [[0, -0.2, 0], [0.12, 0.9, 0], [0.34, 1.9, 0.05], [0.66, 2.9, 0.1]]
  k.tube(pts, 0.085, 0x8d7355, 12, 6)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const leaf = new PlaneGeometry(0.34, 1.7, 2, 6)
    const p = leaf.attributes.position
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) / 0.17
      const v = p.getY(j) / 1.7 + 0.5
      const width = 0.2 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.14))
      p.setXYZ(j, u * width, 0.3 * v - 1.05 * v * v - Math.abs(u) * 0.09, v * 1.55)
    }
    leaf.computeVertexNormals()
    const both = leaf.toNonIndexed()
    const flip = both.clone().scale(1, 1, 1)
    const q = flip.attributes.position
    for (let t = 0; t < q.count; t += 3) {
      const x = q.getX(t), y = q.getY(t), z = q.getZ(t)
      q.setXYZ(t, q.getX(t + 1), q.getY(t + 1), q.getZ(t + 1))
      q.setXYZ(t + 1, x, y, z)
    }
    flip.computeVertexNormals()
    const tone = i % 2 ? 0x55853f : 0x47763a
    k.add(both, tone, [0.67, 2.92, 0.1], [0, a, 0]).add(flip, tone, [0.67, 2.92, 0.1], [0, a, 0])
  }
  for (const [x, z] of [[0.55, 0.2], [0.8, 0.02], [0.62, -0.05]]) k.ball(0.1, 0x7b6a35, [x, 2.78, z])
  return k.geometry()
}
function tree() {
  const k = new Kit()
  k.rod([0, -0.2, 0], [0.05, 1.1, 0], 0.09, 0x6d5138, 6).rod([0.04, 0.8, 0], [0.4, 1.45, 0.1], 0.05, 0x6d5138, 5)
  const r = seeded(3)
  const blobs: [number, number, number, number, number][] = [[0, 1.75, 0, 0.72, 0x4f7f3c], [0.55, 1.6, 0.18, 0.5, 0x5f9044], [-0.5, 1.55, -0.12, 0.52, 0x467437], [0.08, 2.2, 0.08, 0.5, 0x6a9a4a], [-0.1, 1.6, 0.5, 0.44, 0x58883f]]
  for (const [x, y, z, s, color] of blobs) {
    const raw = new IcosahedronGeometry(s, 3)
    raw.deleteAttribute('uv')
    raw.deleteAttribute('normal')
    const g = mergeVertices(raw)
    const p = g.attributes.position
    const v = new Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const w = 1 + 0.13 * Math.sin(v.x * 11 + v.y * 7) * Math.cos(v.z * 9 + v.y * 5)
      p.setXYZ(i, v.x * w, v.y * w * 0.86, v.z * w)
    }
    g.computeVertexNormals()
    k.add(g, color, [x, y, z], [0, r() * 6, 0])
  }
  return k.geometry(1.5)
}
function flower() {
  const k = new Kit().rod([0, 0, 0], [0, 0.26, 0], 0.012, 0x4f7f3c, 3)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    k.ball(0.055, 0xffffff, [Math.cos(a) * 0.075, 0.28, Math.sin(a) * 0.075], [1, 0.45, 1], 0)
  }
  return k.ball(0.045, MARIGOLD, [0, 0.3, 0], 1, 0).geometry()
}
function planeGeometry() {
  const v = [0, 0, -0.5, -0.32, 0.05, 0.36, -0.05, 0, 0.3, 0, 0, -0.5, 0.05, 0, 0.3, 0.32, 0.05, 0.36, 0, 0, -0.5, -0.05, 0, 0.3, 0, -0.16, 0.3, 0, 0, -0.5, 0, -0.16, 0.3, 0.05, 0, 0.3]
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
  g.computeVertexNormals()
  return g
}

interface Item { object: Object3D; t: number; off: number; yaw: number; from: number; to: number; size?: number }
interface Prop { mesh: InstancedMesh; seeds: { t: number; lat: number; n: Vector3; q: Quaternion; s: number; from: number }[] }

export const spots = {
  portal: { t: 1.18, off: -5.1 }, artora: { t: 1.86, off: -3.7 }, ayojon: { t: 2.62, off: 0 },
  october: { t: 3.42, off: 2.6 }, stride: { t: 4.3, off: 0 }, next: { t: 5.98, off: -3.2 },
}
export const patches: Patch[] = [
  [1.18, -0.36, 0.33, 0.35], [1.86, -0.29, 0.2, 0.45], [2.62, 0.18, 0.06, 0.5], [2.62, -0.18, 0.06, 0.5], [5.98, -0.25, 0.14, 0.15],
]

export function createLandmarks(planet: Group) {
  const items: Item[] = []
  const put = (object: Object3D, t: number, off: number, yaw: number, from: number, to = from + 0.045, size = 1) => {
    planet.add(object)
    items.push({ object, t, off, yaw, from, to, size })
    return object
  }
  const pole = (o: Object3D) => (o.userData.pole = true)
  put(lander(), 0.52, -2.5, 0.7, -1)
  put(rover(), 0.2, -1.15, 0.5, -1)
  put(hall(), 1.18, -5.1, Math.PI / 2, 0.125, 0.175, 0.8)
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) put(desk(i + r), 0.98 + i * 0.1, -1.75 - r * 0.95, Math.PI / 2, 0.15 + i * 0.006 + r * 0.004, 0.18 + i * 0.006)
  put(tote(), 1.86, -3.7, 1.15, 0.245, 0.3)
  put(pandal(), 2.62, 0, 0, 0.37, 0.415)
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) if (i !== 2) pole(put(lampPole(s), 2.2 + i * 0.21, s * 3.1, 0, 0.36 + i * 0.012))
  put(junction(), 3.06, 1.75, 0.2, 0.47)
  const homes: [number, number][] = [[3.2, -2.5], [3.27, 3.0], [3.36, -3.1], [3.43, 2.5], [3.53, -2.4], [3.6, 3.2], [3.38, 4.9], [3.5, -4.7], [3.24, -4.6], [3.58, 5.1]]
  homes.forEach(([t, off], i) => put(house(i + 11), t, off, off > 0 ? -Math.PI / 2 + 0.2 * (i % 3) : Math.PI / 2 - 0.2 * (i % 3), 0.49 + i * 0.006, 0.515 + i * 0.006))
  put(ramp(), 4.895, 0, 0, 0.6, 0.62)
  const land = put(plot(), 5.98, -3.2, 0.9, 0.86, 0.9)

  // Vegetation avoids the road, the landmarks and the tunnel.
  const random = seeded(21)
  const o = new Object3D()
  const props: Prop[] = []
  const scatter = (geometry: BufferGeometry, count: number, min: number, max: number, size: [number, number], material = solid, tint?: number[]) => {
    const mesh = new InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    const seeds: Prop['seeds'] = []
    let guard = 0
    while (seeds.length < count && guard++ < 6000) {
      const t = 0.62 + random() * 5.55
      const lat = (random() < 0.5 ? -1 : 1) * lerp(min, max, random() ** 1.25)
      const n = normalAt(t, lat)
      if (Math.abs(roadDistance(n)) < min) continue
      if (patches.some(([a, b, r]) => normalAt(a, b).angleTo(n) < r + 0.05)) continue
      if (homes.some(([a, b]) => normalAt(a, b / R1).angleTo(n) < 0.12)) continue
      if (t > 3.75 && t < 4.95 && Math.abs(lat) < 0.42) continue
      if (seeds.some((s) => s.n.angleTo(n) < 0.03)) continue
      const q = frame(t, lat).quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), random() * 6.28))
      seeds.push({ t, lat, n, q, s: lerp(size[0], size[1], random()), from: 0.13 + clamp((t - 0.62) / 5.5) * 0.36 + random() * 0.05 })
      if (tint) mesh.setColorAt(seeds.length - 1, new MeshLambertMaterial({ color: tint[Math.floor(random() * tint.length)] }).color)
    }
    mesh.count = seeds.length
    planet.add(mesh)
    props.push({ mesh, seeds })
  }
  scatter(palm(), 34, 0.2, 1.2, [0.85, 1.3])
  scatter(tree(), 58, 0.24, 1.35, [0.7, 1.25])
  scatter(flower(), 320, 0.13, 0.5, [0.55, 1.05], solid, [0xf3efe6, 0xf0a21b, 0xd9668a, 0x6d7fd0])
  scatter(new Kit().ball(0.3, 0x8d877c, [0, 0.08, 0], [1, 0.62, 0.8]).geometry(), 46, 0.15, 1.2, [0.5, 1.5])

  const PLANES = 34
  const planes = new InstancedMesh(planeGeometry(), new MeshLambertMaterial({ color: 0xfdfbf4, side: DoubleSide, emissive: 0x55534c }), PLANES)
  planes.frustumCulled = false
  planet.add(planes)

  const m = new Matrix4()
  const pos = new Vector3()
  const spin = new Quaternion()
  const Y = new Vector3(0, 1, 0)
  for (const it of items) it.object.userData.big = it.object.children.length > 0 && !it.object.userData.pole
  let lastP = -1
  return {
    items, land,
    update(p: number, R: number, time: number) {
      const night = 0.3 + 0.7 * Math.max(window4(p, 0.36, 0.42, 0.5, 0.54), smooth(0.95, 1, p) * 0.6)
      bulbs.color.setHex(0xffc56b).multiplyScalar(night * (0.96 + 0.04 * Math.sin(time * 3)))
      panes.color.setHex(0xffd38a).multiplyScalar(lerp(0.45, 1, night))
      // Storybook proportions for the last view, so each landmark reads from far away.
      const tale = 1 + 0.85 * smooth(0.92, 0.995, p)
      if (p !== lastP) {
        for (const it of items) {
          const k = 1 - (1 - clamp((p - it.from) / (it.to - it.from))) ** 3
          it.object.visible = k > 0.001
          if (!it.object.visible) continue
          const f = frame(it.t, it.off / R)
          // Starting-moon props keep their size as the ground grows; buildings rise out of it.
          it.object.position.copy(f.up).multiplyScalar(R * 1.002 - (1 - k) * 1.2)
          it.object.quaternion.copy(f.quaternion).multiply(spin.setFromAxisAngle(Y, it.yaw))
          it.object.scale.setScalar(lerp(0.2, 1, k) * (it.size ?? 1) * (Math.abs(it.off) < 6 && it.object.userData.big ? tale : 1))
        }
        for (const { mesh, seeds } of props) {
          seeds.forEach((s, i) => {
            const k = smooth(s.from, s.from + 0.05, p) * s.s
            o.position.copy(s.n).multiplyScalar(R * 1.004 + (mesh === props[2].mesh ? 0 : -0.05))
            o.quaternion.copy(s.q)
            o.scale.setScalar(Math.max(0.0001, k * clamp(R / 11, 0.5, 1)))
            o.updateMatrix()
            mesh.setMatrixAt(i, o.matrix)
          })
          mesh.instanceMatrix.needsUpdate = true
        }
        lastP = p
      }
      const out = smooth(0.15, 0.24, p)
      planes.visible = out > 0
      if (planes.visible) {
        const home = frame(1.18, -5.1 / R)
        for (let i = 0; i < PLANES; i++) {
          const a = i * 2.399 + time * (0.1 + (i % 5) * 0.012)
          const wide = (1.5 + (i % 7) * 0.75) * lerp(0.4, 1.25, out)
          const y = 3.6 + (i % 6) * 0.62 + Math.sin(time * 0.6 + i) * 0.2
          pos.copy(home.up).multiplyScalar(R + y * lerp(0.5, 1, out)).addScaledVector(home.right, Math.cos(a) * wide).addScaledVector(home.back, Math.sin(a) * wide)
          spin.setFromAxisAngle(Y, -a + Math.PI)
          m.compose(pos, home.quaternion.clone().multiply(spin), new Vector3().setScalar(out * (0.75 + (i % 3) * 0.18)))
          planes.setMatrixAt(i, m)
        }
        planes.instanceMatrix.needsUpdate = true
      }
      const flag = land.getObjectByName('flag') as Mesh
      if (land.visible) {
        const a = flag.geometry.attributes.position
        for (let i = 0; i < a.count; i++) {
          const x = a.getX(i) + 0.525
          a.setZ(i, Math.sin(x * 6 - time * 4) * 0.09 * x)
        }
        a.needsUpdate = true
        flag.geometry.computeVertexNormals()
      }
    },
  }
}
