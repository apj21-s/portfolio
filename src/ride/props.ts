import { BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, DynamicDrawUsage, Group, LatheGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, TorusGeometry, Vector2, Vector3, type Material } from 'three'
import { Kit, paint, seeded, shadowed, solid } from './kit'
import { R1, lerp, normalAt } from './track'
import { heightAt } from './terrain'
import { openWall } from './classrooms'
import { backdrop } from './launch'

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

const MAROON = 0x86332c, WALL = 0xeadbb4, TRIM = 0xf5ecd6
const LATIN = '"Anek Latin Variable", sans-serif', BANGLA = '"Noto Sans Bengali", "Nirmala UI", "Kohinoor Bangla", "Bangla Sangam MN", sans-serif'

/** The Ramakrishna Mission emblem, redrawn by hand: swan, lotus, waves and rising sun inside the serpent. `r` is the ring's radius. */
export function emblem(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  c.lineCap = c.lineJoin = 'round'
  const path = (color: string, d: string) => { c.fillStyle = color; c.fill(new Path2D(d)) }
  const line = (color: string, w: number, d: string) => { c.strokeStyle = color; c.lineWidth = w; c.stroke(new Path2D(d)) }
  c.save()
  c.beginPath(); c.arc(0, 0, 0.92, 0, 7); c.clip()
  const sky = c.createRadialGradient(0, -0.16, 0.1, 0, -0.16, 1)
  sky.addColorStop(0, '#ffe9a0'); sky.addColorStop(0.45, '#f39a2c'); sky.addColorStop(1, '#d9651c')
  c.fillStyle = sky; c.fillRect(-1, -1, 2, 1)
  for (let i = 0; i <= 18; i++) { const a = Math.PI + (i / 18) * Math.PI; line('#ffdf8d', 0.022, `M${Math.cos(a) * 0.3} ${-0.16 + Math.sin(a) * 0.3}L${Math.cos(a) * 0.95} ${-0.16 + Math.sin(a) * 0.95}`) }
  path('#c93a1c', 'M-.24-.16A.24.24 0 0 1 .24-.16Z')
  c.fillStyle = '#2d5265'; c.fillRect(-1, -0.16, 2, 1.2)
  for (let i = 0; i < 7; i++) { const q = -0.04 + i * 0.13, o = i % 2 ? 0.14 : 0; line(i % 3 ? '#4d7789' : '#c8d6d2', 0.022, `M${-0.95 + o} ${q}q.12-.07 .24 0t.24 0 .24 0 .24 0 .24 0 .24 0 .24 0`) }
  // Lotus and leaves.
  line('#6f9a4a', 0.03, 'M0 .62Q-.2 .8-.38 .62M0 .62Q.22 .82 .42 .6')
  path('#7fae4e', 'M-.62 .56a.17 .085 0 1 0 .34 0a.17 .085 0 1 0-.34 0ZM.3 .54a.17 .085 0 1 0 .34 0a.17 .085 0 1 0-.34 0Z')
  path('#f0a08c', 'M0 .72Q-.3 .7-.26 .42-.12 .5 0 .36 .12 .5 .26 .42 .3 .7 0 .72Z')
  path('#e67f6e', 'M0 .72Q-.15 .6 0 .4 .15 .6 0 .72Z')
  // The swan, swimming to the left.
  path('#fdf6e6', 'M-.4-.02C-.5-.1-.36-.3-.2-.3-.06-.3-.03-.18-.12-.08-.2 0-.22 .06-.1 .06 .1-.06 .34 0 .56 .2 .4 .24 .36 .3 .22 .34 0 .42-.24 .36-.34 .22-.4 .1-.26 0-.2-.1-.16-.18-.22-.22-.28-.16-.32-.1-.34-.06-.4-.02Z')
  line('#d8c7a4', 0.022, 'M-.06 .14Q.14 .06 .38 .18M-.02 .22Q.14 .16 .32 .25')
  c.fillStyle = '#30241a'; c.beginPath(); c.arc(-0.26, -0.21, 0.018, 0, 7); c.fill()
  c.restore()
  // The serpent: a ring that rises into a hood.
  line('#3b2c14', 0.2, 'M.12-.99A1 1 0 1 1-.14-.99')
  line('#9b8038', 0.145, 'M.12-.99A1 1 0 1 1-.14-.99')
  c.setLineDash([0.03, 0.05]); line('#d9c277', 0.05, 'M.12-.99A1 1 0 1 1-.14-.99'); c.setLineDash([])
  line('#3b2c14', 0.22, 'M-.42-.9Q-.1-1.04 .04-1.14'); line('#9b8038', 0.16, 'M-.42-.9Q-.1-1.04 .04-1.14')
  path('#4a2a18', 'M.02-1.04C-.3-1.18-.32-1.58 .02-1.64 .36-1.58 .34-1.18 .02-1.04Z')
  path('#9b8038', 'M.02-1.08C-.1-1.2-.1-1.48 .02-1.56 .14-1.48 .14-1.2 .02-1.08Z')
  // The ribbon with the name.
  line('#b3261c', 0.36, 'M-1.12 .72A1.33 1.33 0 0 0 1.12 .72'); line('#f7dc4c', 0.27, 'M-1.1 .74A1.33 1.33 0 0 0 1.1 .74')
  c.fillStyle = '#26327c'; c.font = `700 .2px ${LATIN}`; c.textAlign = 'center'; c.textBaseline = 'middle'
  const name = 'RAMAKRISHNA MISSION'
  c.restore()
  c.save(); c.translate(x, y); c.fillStyle = '#26327c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${r * 0.21}px ${LATIN}`
  for (let i = 0; i < name.length; i++) { const a = 0.83 - (i / (name.length - 1)) * 1.66; c.save(); c.translate(Math.sin(-a) * r * 1.325, Math.cos(a) * r * 1.325); c.rotate(a); c.fillText(name[i], 0, 0); c.restore() }
  c.restore()
}
const disc = () => paint(512, 620, (c) => { c.clearRect(0, 0, 512, 620); emblem(c, 256, 330, 182) })
/** A painted name board. */
const nameBoard = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => paint(w, h, (c) => {
  c.fillStyle = '#fbf4e0'; c.fillRect(0, 0, w, h)
  c.strokeStyle = '#7c2a24'; c.lineWidth = h * 0.035; c.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1)
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#7c2a24'
  draw(c)
})
const picture = (map: ReturnType<typeof paint>, w: number, h: number, clear = false) => {
  const m = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ map, transparent: clear, alphaTest: clear ? 0.35 : 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }))
  m.receiveShadow = true
  return m
}

/** The gate of Ramakrishna Mission Vidyalaya, Narendrapur: cream and maroon, the name across the top and the emblem above it. */
export function gate() {
  const g = new Group()
  const k = new Kit().of('plaster', 0.45)
  for (const s of [-1, 1]) {
    k.box([0.9, 4.7, 0.9], WALL, [s * 1.95, 2.3, 0]).box([1.02, 0.9, 1.02], MAROON, [s * 1.95, 0.25, 0]).box([1.06, 0.12, 1.06], TRIM, [s * 1.95, 0.76, 0])
    for (const y of [1.5, 3.7]) k.box([0.94, 0.09, 0.94], MAROON, [s * 1.95, y, 0])
    for (const z of [0.46, -0.46]) k.box([0.5, 1.7, 0.03], TRIM, [s * 1.95, 2.6, z])
    // Boundary wall: cream lattice between maroon posts, as on the campus.
    for (let i = 0; i < 3; i++) {
      const x = s * (3.05 + i * 1.15)
      k.box([1.0, 3.4, 0.22], WALL, [x, -1.1, 0])
      for (let q = 0; q < 6; q++) k.box([0.07, 0.55, 0.12], TRIM, [x - 0.4 + q * 0.16, 0.86, 0])
      k.box([0.2, 4.4, 0.32], MAROON, [x + s * 0.56, -0.75, 0]).box([1.15, 0.11, 0.34], MAROON, [x, 1.18, 0])
    }
  }
  k.box([5.1, 1.16, 0.62], WALL, [0, 5.14, 0]).box([5.4, 0.14, 0.86], MAROON, [0, 4.55, 0]).box([5.4, 0.14, 0.86], MAROON, [0, 5.75, 0])
  // The crown that carries the emblem.
  k.drum(1.08, 1.08, 0.42, WALL, [0, 6.62, 0], [Math.PI / 2, 0, 0], 40).add(new TorusGeometry(1.08, 0.08, 8, 40), MAROON, [0, 6.62, 0.16]).add(new TorusGeometry(1.08, 0.08, 8, 40), MAROON, [0, 6.62, -0.16])
  for (const s of [-1, 1]) k.box([0.9, 0.5, 0.4], WALL, [s * 1.35, 6.02, 0]).box([0.96, 0.08, 0.5], MAROON, [s * 1.35, 6.3, 0]).drum(0.05, 0.26, 0.5, TRIM, [s * 2.3, 6.06, 0]).ball(0.17, MAROON, [s * 2.3, 6.4, 0], 1, 2)
  g.add(k.mesh(solid, 0.9))
  const board = nameBoard(1792, 384, (c) => {
    c.font = `600 78px ${BANGLA}`; c.fillText('রামকৃষ্ণ মিশন বিদ্যালয়, নরেন্দ্রপুর', 896, 112)
    c.font = `750 118px ${LATIN}`; c.fillText('RAMAKRISHNA MISSION VIDYALAYA', 896, 236, 1660)
    c.font = `650 82px ${LATIN}`; c.fillText('NARENDRAPUR', 896, 330)
  })
  const crest = disc()
  for (const s of [1, -1]) {
    const b = picture(board, 4.86, 1.04), e = picture(crest, 1.72, 2.08, true)
    b.position.set(0, 5.15, s * 0.325); e.position.set(0, 6.68, s * 0.225)
    b.rotation.y = e.rotation.y = s > 0 ? 0 : Math.PI
    g.add(b, e)
  }
  const leaves = [-1, 1].map((s) => {
    const l = gateLeaf(s, 1.43)
    l.position.set(s * 1.46, 0, -0.1)
    g.add(l)
    return l
  })
  return Object.assign(g, {
    /** 0 stands open, 1 is shut. */
    swing(shut: number) { leaves.forEach((l, i) => (l.rotation.y = (i ? -1 : 1) * (1 - shut) * 1.52)) },
  })
}

/** One iron leaf, hung at its outer edge and reaching towards the middle. */
function gateLeaf(s: number, wide: number, IRON = 0x2b2420, BRASS = 0xc9a24a) {
  const k = new Kit().of()
  const top = (t: number) => 2.3 + 0.42 * t * t
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, x = -s * wide * t, stile = i === 0 || i === 10
    k.rod([x, 0.12, 0], [x, top(t), 0], stile ? 0.032 : 0.018, IRON, 6).ball(stile ? 0.05 : 0.034, BRASS, [x, top(t) + 0.04, 0], [1, 1.35, 1])
    // A second row of short bars keeps small animals out, as on most school gates.
    if (i < 10) k.rod([x - (s * wide) / 20, 0.12, 0], [x - (s * wide) / 20, 0.92, 0], 0.013, IRON, 5)
  }
  for (const y of [0.18, 0.95, 1.75]) k.box([wide, 0.05, 0.035], IRON, [(-s * wide) / 2, y, 0])
  k.add(new TorusGeometry(0.2, 0.018, 6, 28), BRASS, [(-s * wide) / 2, 1.35, 0]).box([0.1, 0.2, 0.06], IRON, [-s * (wide - 0.06), 1.12, 0])
  return k.mesh(solid)
}

/**
 * The entrance of IIIT Hyderabad: two dark granite pillars with round lamps, a steel double gate, the striped guard room
 * with its white roof on the left, and on the right the long curved wall with the name in steel letters.
 */
export function institute() {
  const g = new Group()
  const k = new Kit().of('plaster', 0.5)
  const GRANITE = 0x43484b, DARK = 0x33373a, RUST = 0x5e2a22, WHITE = 0xece7dc
  const sink = (x: number, z: number) => -(x * x + z * z) / (2 * R1)
  // Pillars, each with the campus motif let into the stone: a square above an arrow.
  for (const s of [-1, 1]) {
    const x = s * 2.2, y = sink(2.2, 0)
    k.of('plaster', 0.5).box([0.74, 4.2, 0.74], GRANITE, [x, y + 1.05, 0]).box([0.86, 0.1, 0.86], DARK, [x, y + 3.18, 0]).box([0.84, 0.3, 0.84], DARK, [x, y + 0.12, 0])
    k.of('plaster', 0.5)
    for (const z of [0.375, -0.375]) k.box([0.34, 0.34, 0.02], RUST, [x, y + 2.55, z]).box([0.26, 0.26, 0.02], RUST, [x, y + 1.85, z], [0, 0, Math.PI / 4]).box([0.09, 0.95, 0.02], RUST, [x, y + 1.3, z])
    k.box([0.02, 0.34, 0.34], RUST, [x - s * 0.375, y + 2.55, 0]).box([0.02, 0.26, 0.26], RUST, [x - s * 0.375, y + 1.85, 0], [Math.PI / 4, 0, 0]).box([0.02, 0.95, 0.09], RUST, [x - s * 0.375, y + 1.3, 0])
    k.of().drum(0.07, 0.1, 0.12, DARK, [x, y + 3.28, 0]).ball(0.2, 0xfff6de, [x, y + 3.5, 0], 1, 3)
  }
  // Guard room.
  const bx = -3.62, by = sink(3.62, 0)
  k.of('plaster', 0.5).drum(0.94, 0.94, 3.2, 0x241c1b, [bx, by + 0.65, 0], [0, 0, 0], 28)
  for (let i = 0; i < 28; i++) if (i % 2) { const a = (i / 28) * Math.PI * 2; k.box([0.11, 2.2, 0.03], 0x46201c, [bx + Math.sin(a) * 0.945, by + 1.15, Math.cos(a) * 0.945], [0, a, 0]) }
  k.drum(1.04, 1.12, 0.16, WHITE, [bx, by + 2.3, 0], [0, 0, 0], 32).drum(0.86, 1.04, 0.24, WHITE, [bx, by + 2.5, 0], [0, 0, 0], 32).drum(0.4, 0.86, 0.12, WHITE, [bx, by + 2.68, 0], [0, 0, 0], 32)
  for (const a of [0.15, 1.35]) k.of().box([0.5, 0.56, 0.05], WHITE, [bx + Math.sin(a) * 0.95, by + 1.5, Math.cos(a) * 0.95], [0, a, 0]).box([0.4, 0.46, 0.06], 0x1b2a30, [bx + Math.sin(a) * 0.96, by + 1.5, Math.cos(a) * 0.96], [0, a, 0])
  for (const q of [-0.3, 0.3]) k.rod([bx + q, by + 2.6, 0], [bx + q, by + 3.0, 0], 0.02, 0x2a2c2e)
  k.box([1.02, 0.4, 0.05], 0x14181c, [bx, by + 3.14, 0])
  // The street lamp with two arms.
  const lx = -3.0, lz = -1.5, ly = sink(lx, lz)
  k.rod([lx, ly - 0.4, lz], [lx, ly + 5.0, lz], 0.05, 0xb9bfc0, 8)
  for (const s of [-1, 1]) k.rod([lx, ly + 4.9, lz], [lx + s * 0.32, ly + 5.45, lz], 0.032, 0xb9bfc0).rod([lx + s * 0.32, ly + 5.45, lz], [lx + s * 0.85, ly + 5.7, lz], 0.03, 0xb9bfc0).box([0.42, 0.1, 0.2], 0xd8dbd8, [lx + s * 1.02, ly + 5.74, lz], [0, 0, s * 0.22])
  // The wall on the left is plain; the one on the right sweeps out towards the road and carries the name.
  for (let i = 0; i < 3; i++) { const x = -4.95 - i * 0.92, z = 0.1 + i * i * 0.12; k.of('plaster', 0.5).box([0.94, 3.2, 0.24], i % 2 ? GRANITE : 0x3d4245, [x, sink(x, z) - 0.2, z], [0, i * 0.2, 0]).box([0.98, 0.09, 0.34], DARK, [x, sink(x, z) + 1.43, z], [0, i * 0.2, 0]).of('plaster', 0.5).box([0.26, 0.26, 0.02], RUST, [x, sink(x, z) + 1.05, z + 0.13], [0, i * 0.2, 0]) }
  const LONG = 5.7, bow = (u: number) => new Vector3(2.62 + LONG * u, 0.62 * sink(2.62 + LONG * u, 2.5 * u * u), 0.12 + 2.5 * u * u)
  const N = 48, at: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= N; i++) {
    const u = i / N, c = bow(u)
    at.push(c.x, c.y - 0.12, c.z, c.x, c.y + 1.78, c.z); uv.push(u, 0, u, 1)
    if (i < N) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  }
  for (let i = 0; i < 12; i++) {
    const a = bow(i / 12), b = bow((i + 1) / 12), m = a.clone().add(b).multiplyScalar(0.5), turn: P3 = [0, -Math.atan2(b.z - a.z, b.x - a.x), Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))]
    const long = a.distanceTo(b) + 0.02
    k.of('plaster', 0.5).box([long, 3.6, 0.2], GRANITE, [m.x + 0.03, m.y - 0.03, m.z - 0.125], turn).box([long, 0.1, 0.36], DARK, [m.x, m.y + 1.82, m.z - 0.06], turn)
  }
  const face = new BufferGeometry()
  face.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); face.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); face.setIndex(index); face.computeVertexNormals()
  const wall = paint(3072, 960, (c) => {
    const r = seeded(41)
    c.fillStyle = '#3b4043'; c.fillRect(0, 0, 3072, 960)
    for (let i = 0; i < 9000; i++) { c.fillStyle = r() < 0.5 ? 'rgb(255 255 255 / 0.05)' : 'rgb(0 0 0 / 0.12)'; c.fillRect(r() * 3072, r() * 960, 2 + r() * 5, 1 + r() * 3) }
    for (let i = 0; i < 12; i++) {
      const x = i * 256, m = x + 128
      c.fillStyle = `rgb(0 0 0 / ${0.05 + 0.1 * r()})`; c.fillRect(x, 0, 256, 960)
      c.fillStyle = '#6a3128'; c.fillRect(m - 62, 90, 124, 124)
      c.beginPath(); c.moveTo(m, 262); c.lineTo(m + 74, 350); c.lineTo(m + 24, 418); c.lineTo(m + 24, 800); c.lineTo(m - 24, 800); c.lineTo(m - 24, 418); c.lineTo(m - 74, 350); c.closePath(); c.fill()
      c.fillStyle = 'rgb(0 0 0 / 0.5)'; c.fillRect(x - 2, 0, 5, 960)
    }
    // Steel letters standing a little off the stone.
    const steel = c.createLinearGradient(0, 150, 0, 760)
    for (const [q, tone] of [[0, '#ffffff'], [0.3, '#c9cfd1'], [0.5, '#f6f8f8'], [0.75, '#b7bec1'], [1, '#e9eded']] as const) steel.addColorStop(q, tone)
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.shadowColor = 'rgb(0 0 0 / 0.75)'; c.shadowBlur = 10; c.shadowOffsetX = 9; c.shadowOffsetY = 11; c.fillStyle = steel
    c.font = `800 232px ${LATIN}`; c.fillText('INTERNATIONAL INSTITUTE OF', 1536, 356, 2840); c.fillText('INFORMATION TECHNOLOGY', 1536, 590, 2560)
    c.font = `750 116px ${LATIN}`; c.fillText('(DEEMED UNIVERSITY) HYDERABAD', 1536, 752, 1900)
  })
  const front = new Mesh(face, new MeshLambertMaterial({ map: wall, emissive: 0xffffff, emissiveMap: wall, emissiveIntensity: 0.1 }))
  front.receiveShadow = true
  // White pots along the foot of the wall.
  for (let i = 0; i < 5; i++) {
    const u = 0.1 + i * 0.2, c = bow(u), d = bow(u + 0.01).sub(c).normalize(), x = c.x - d.z * 0.5, z = c.z + d.x * 0.5, y = sink(x, z)
    k.of('plaster', 0.6).drum(0.31, 0.25, 0.62, WHITE, [x, y + 0.12, z], [0, 0, 0], 20).drum(0.35, 0.35, 0.08, 0xf6f2e8, [x, y + 0.42, z], [0, 0, 0], 20)
    k.of('leather', 1).ball(0.2, 0x4d7a3c, [x - 0.08, y + 0.58, z], [1.1, 0.8, 1], 2).ball(0.17, 0x5f8f47, [x + 0.12, y + 0.62, z + 0.06], [1, 0.9, 1], 2).ball(0.14, 0x3f6a35, [x + 0.02, y + 0.7, z - 0.08], 1, 2)
  }
  g.add(k.mesh(solid, 0.9), front)
  // The older painted board that looks over the wall.
  const c = bow(0.4), sign = new Group(), board = picture(paint(1024, 540, (q) => {
    q.fillStyle = '#eef0ea'; q.fillRect(0, 0, 1024, 540); q.strokeStyle = '#3b6f9e'; q.lineWidth = 26; q.strokeRect(13, 13, 998, 514)
    q.fillStyle = '#46565a'; q.textAlign = 'center'; q.font = '700 104px Georgia, "Times New Roman", serif'
    q.fillText('INTERNATIONAL INSTITUTE', 512, 150, 900); q.fillText('OF INFORMATION', 512, 262, 700); q.fillText('TECHNOLOGY', 512, 374, 560)
    q.font = '600 54px Georgia, "Times New Roman", serif'; q.fillText('GACHIBOWLI, HYDERABAD - 32', 512, 464, 760)
  }), 1.75, 0.92)
  const posts = new Kit().of()
  for (const s of [-0.86, 0.86]) posts.rod([s, -2.4, -0.03], [s, 0.5, -0.03], 0.03, 0x3b6f9e, 8)
  posts.box([1.78, 0.95, 0.03], 0x3b6f9e, [0, 0, -0.025])
  sign.add(board, posts.mesh(solid)); sign.position.set(c.x + 0.1, c.y + 2.52, c.z - 0.5); sign.rotation.y = -0.26
  const name = paint(512, 200, (q) => { q.fillStyle = '#14181c'; q.fillRect(0, 0, 512, 200); q.fillStyle = '#f2f4f3'; q.textAlign = 'center'; q.font = `800 150px ${LATIN}`; q.fillText('IIIT-H', 256, 152) })
  for (const s of [1, -1]) { const b = picture(name, 0.98, 0.37); b.position.set(bx, by + 3.14, s * 0.028); b.rotation.y = s > 0 ? 0 : Math.PI; g.add(b) }
  const leaves = [-1, 1].map((s) => {
    const l = gateLeaf(s, 1.76, 0x9aa1a3, 0xc9cfd0)
    l.position.set(s * 1.8, sink(1.8, 0), -0.05); l.scale.y = 0.86
    g.add(l)
    return l
  })
  g.add(sign)
  return Object.assign(g, {
    /** 0 stands open, 1 is shut. */
    swing(shut: number) { leaves.forEach((l, i) => (l.rotation.y = (i ? -1 : 1) * (1 - shut) * 1.5)) },
  })
}

/** The Vidyalaya building: two storeys of open corridors, maroon pillars, cream bands, a lattice wall and a garden. */
export function vidyalaya() {
  const g = new Group()
  const k = new Kit().of('plaster', 0.4)
  const W = 9, H = 1.72, WOOD_ = 0x7a4a2b
  k.box([W + 0.5, 2, 3.5], MAROON, [0, -0.86, 0])
  for (let f = 0; f < 2; f++) {
    const y = 0.14 + f * H
    openWall(k, f, W, 0xf1e6cb)
    // Whitewash under the veranda roof, so that people stand out against it.
    k.box([W + 0.2, 0.012, 3.1], 0xd9cfb8, [0, y + H - 0.172, 0.05])
    k.box([W + 0.4, 0.16, 3.3], TRIM, [0, y + H - 0.02, 0.05]).box([W + 0.44, 0.07, 3.34], MAROON, [0, y + H - 0.13, 0.05])
    for (let i = 0; i <= 9; i++) {
      const x = -W / 2 + 0.1 + (i * (W - 0.2)) / 9
      k.box([0.2, H - 0.14, 0.2], 0xa4574a, [x, y + (H - 0.14) / 2, 1.42]).box([0.3, 0.1, 0.3], TRIM, [x, y + H - 0.26, 1.42])
      if (i === 9) continue
      const m = x + (W - 0.2) / 18
      if (f) {
        k.box([0.8, 0.06, 0.12], MAROON, [m, y + 0.57, 1.42]).box([0.8, 0.06, 0.1], TRIM, [m, y + 0.07, 1.42])
        for (let q = 0; q < 5; q++) k.box([0.034, 0.46, 0.036], TRIM, [m - 0.3 + q * 0.15, y + 0.32, 1.42])
      }
      if (f === 0 && i === 4) continue
      if (i % 3 === 1) { for (const q of [-1, 1]) k.box([0.05, 1.45, 0.09], WOOD_, [m + q * 0.27, y + 0.72, 0.11]); k.box([0.64, 0.06, 0.1], TRIM, [m, y + 1.47, 0.12]) }
      else { for (const q of [-1, 1]) k.box([0.22, 0.95, 0.05], 0xb06a34, [m + q * 0.40, y + 0.975, 0.13]); for (let q = 0; q < 3; q++) k.box([0.014, 0.95, 0.02], 0x3a302a, [m - 0.14 + q * 0.14, y + 0.975, 0.13]) }
    }
  }
  // Entrance porch, parapet and name.
  k.box([1.9, 0.14, 1.3], TRIM, [0, 1.72, 2.1]).box([1.96, 0.07, 1.36], MAROON, [0, 1.62, 2.1])
  for (const s of [-1, 1]) k.box([0.22, 1.6, 0.22], 0xa4574a, [s * 0.8, 0.8, 2.6])
  k.box([1.0, 1.35, 0.06], 0x2a2320, [0, 0.8, 0.12]).box([W + 0.1, 0.46, 0.14], 0xf1e6cb, [0, 3.86, 1.55]).box([W + 0.2, 0.07, 0.22], MAROON, [0, 4.11, 1.55])
  k.box([4.7, 0.95, 0.24], WALL, [0, 4.3, 1.56]).box([4.9, 0.09, 0.34], MAROON, [0, 4.8, 1.56])
  k.drum(0.62, 0.62, 0.22, WALL, [0, 5.4, 1.56], [Math.PI / 2, 0, 0], 32).add(new TorusGeometry(0.62, 0.05, 8, 32), MAROON, [0, 5.4, 1.68])
  // Lattice wall and hedge along the road.
  k.of('plaster', 0.5)
  for (let i = 0; i < 8; i++) {
    const x = -4.3 + i * 1.23
    if (i === 3 || i === 4) continue
    k.box([1.1, 1.2, 0.12], WALL, [x, -0.42, 3.3]).box([1.24, 0.08, 0.24], MAROON, [x, 0.55, 3.3]).box([0.16, 1.7, 0.2], MAROON, [x + 0.6, -0.2, 3.3])
    for (let q = 0; q < 6; q++) k.box([0.07, 0.32, 0.08], TRIM, [x - 0.42 + q * 0.165, 0.34, 3.3])
    k.of('leather', 1).ball(0.34, i % 2 ? 0x3f6a35 : 0x4d7a3c, [x - 0.2, 0.3, 2.72], [1.2, 0.85, 0.9], 2).ball(0.09, [0xd8586a, 0xe7a13a, 0xf2e6d2][i % 3], [x, 0.56, 2.9]).ball(0.07, [0xe7a13a, 0xf2e6d2, 0xd8586a][i % 3], [x - 0.35, 0.52, 2.95]).of('plaster', 0.5)
  }
  g.add(k.mesh(solid, 0.4))
  const b = picture(nameBoard(1536, 300, (c) => {
    c.font = `750 112px ${LATIN}`; c.fillText('RAMAKRISHNA MISSION VIDYALAYA', 768, 142, 1420)
    c.font = `650 84px ${LATIN}`; c.fillText('NARENDRAPUR', 768, 246)
  }), 4.5, 0.86)
  b.position.set(0, 4.29, 1.69)
  const e = picture(disc(), 1.0, 1.21, true)
  e.position.set(0, 5.43, 1.7)
  g.add(b, e)
  return g
}

/** One bay of the long school veranda. */
export function bay(length: number) {
  const k = new Kit().of('plaster', 0.45)
  k.box([0.34, 3, 0.34], WALL, [0, 1.5, 0]).box([0.36, 0.95, 0.36], 0xa4574a, [0, 0.47, 0]).box([0.4, 0.07, 0.4], TRIM, [0, 0.98, 0]).box([0.5, 0.16, 0.5], TRIM, [0, 2.86, 0])
  k.box([1.6, 0.18, length * 1.06], TRIM, [0.5, 3.08, 0]).box([1.64, 0.08, length * 1.06], MAROON, [0.5, 2.98, 0]).box([0.3, 0.34, length * 1.06], WALL, [0, 3.3, 0])
  return k.mesh(solid, 0.9)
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

const logo = new Image()
/** The AceIIIT wordmark for the screens. */
export const loadPrint = (base: string) => { logo.src = `${base}ride/aceiiit.webp`; return logo.decode() }
/** What the screens at the desks show: the AceIIIT portal, either its first page or an open question. */
const portal = (first: boolean) => {
  const map = paint(640, 400, () => {}), c = (map.image as HTMLCanvasElement).getContext('2d')!
  const mark = (x: number, y: number, w: number) => logo.complete && logo.naturalWidth && c.drawImage(logo, x, y, w, (w * logo.naturalHeight) / logo.naturalWidth)
  const font = (weight: number, size: number) => { c.font = `${weight} ${size}px "Anek Latin Variable", sans-serif` }
  const draw = () => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 640, 400)
    if (first) {
      mark(110, 78, 420)
      c.fillStyle = '#c8922b'; c.fillRect(110, 284, 420, 5)
      c.fillStyle = '#16181c'; c.textAlign = 'center'; font(600, 38); c.fillText('Mock examination platform', 320, 340); c.textAlign = 'left'
    } else {
      mark(22, 8, 172)
      c.fillStyle = '#16181c'; c.textAlign = 'right'; font(700, 36); c.fillText('01:59:42', 616, 60); c.textAlign = 'left'
      c.fillStyle = '#c8922b'; c.fillRect(0, 88, 640, 6)
      c.fillStyle = '#4a4f57'; for (const [y, w] of [[122, 400], [148, 330]]) c.fillRect(28, y, w, 12)
      for (let i = 0; i < 4; i++) {
        const y = 200 + i * 48, right = i === 2
        c.beginPath(); c.arc(44, y, 12, 0, 7); c.lineWidth = 4; c.strokeStyle = '#4a4f57'; c.fillStyle = '#16181c'
        if (right) c.fill(); else c.stroke()
        c.fillStyle = right ? '#16181c' : '#9aa0a8'; c.fillRect(74, y - 5, [210, 250, 180, 230][i], 10)
      }
      for (let i = 0; i < 20; i++) { c.fillStyle = i === 11 ? '#b3202c' : i % 5 === 1 ? '#c8922b' : i < 11 ? '#2f7d57' : '#dadde1'; c.fillRect(470 + (i % 5) * 30, 190 + Math.floor(i / 5) * 34, 22, 24) }
    }
    map.needsUpdate = true
  }
  if (!logo.complete) logo.addEventListener('load', draw)
  draw()
  return map
}
const sheets: Record<string, MeshBasicMaterial> = {}
/** A desk with a screen. `first` shows the portal's first page, large and plain; the others are in the middle of a paper. */
export function screenDesk(first = false) {
  const sheet = (sheets[String(first)] ??= new MeshBasicMaterial({ map: portal(first) }))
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

/** The school's annual exhibition: the whole moon on a table, a label in front and a display board behind. */
export function table() {
  const g = new Group()
  const k = new Kit().of('wood', 0.07)
  k.box([64, 1.3, 40], 0x9a6c42, [0, -0.65, 0])
  k.of('wood', 0.1).add(new TorusGeometry(4.4, 0.8, 10, 40), 0x5f4128, [0, 0.7, 0], [Math.PI / 2, 0, 0])
  k.of('leather', 0.1).box([64, 26, 0.5], 0x86332c, [0, -14, 19.8])
  k.of('wood', 0.06).box([66, 1.4, 1.2], 0x6a4527, [0, 37, -18.4])
  for (const x of [-32.4, 32.4]) k.box([1.4, 52, 1.2], 0x6a4527, [x, 12, -18.4])
  k.of().rod([15, 0.45, 13], [24, 0.45, 9], 0.42, 0xe0a63a, 6).add(new ConeGeometry(0.42, 1.3, 6), 0xe8cfa2, [14.4, 0.45, 13.27], [0, 0.42, Math.PI / 2])
  // The controller for the rover.
  k.box([5, 0.9, 3], 0x2b3036, [18, 0.45, 15.5], [0, -0.3, 0]).ball(0.6, 0xc9ced3, [17, 1.1, 15.8], [1, 0.6, 1], 2).ball(0.6, 0xc9ced3, [19, 1.1, 15.2], [1, 0.6, 1], 2).rod([20, 0.9, 14.4], [20.4, 3.4, 14.2], 0.1, 0x9aa0a6)
  g.add(k.mesh())
  const wall = new Mesh(new PlaneGeometry(64, 37), new MeshLambertMaterial({ map: paint(1536, 888, (c) => {
    c.fillStyle = '#24476b'; c.fillRect(0, 0, 1536, 888)
    c.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < 1536; i += 6) c.fillRect(i, 0, 2, 888)
    // Bunting along the top.
    for (let i = 0; i < 26; i++) { c.fillStyle = ['#e9a62c', '#f0dfb8', '#3f8f7d', '#d97b2f'][i % 4]; c.beginPath(); c.moveTo(i * 60, 0); c.lineTo(i * 60 + 56, 0); c.lineTo(i * 60 + 28, 52); c.fill() }
    emblem(c, 128, 226, 66)
    c.fillStyle = '#fbf4e0'; c.textAlign = 'left'
    c.font = `750 92px ${LATIN}`; c.fillText('Annual Exhibition', 240, 214)
    c.font = `500 40px ${LATIN}`; c.fillText('Ramakrishna Mission Vidyalaya, Narendrapur', 244, 272)
    backdrop(c)
  }) }))
  wall.position.set(0, 18.5, -17.7)
  g.add(wall)
  const card = new Mesh(new PlaneGeometry(13, 5.6), new MeshLambertMaterial({ side: DoubleSide, map: paint(1040, 448, (c) => {
    c.fillStyle = '#fbf6e8'; c.fillRect(0, 0, 1040, 448)
    c.strokeStyle = '#24476b'; c.lineWidth = 10; c.strokeRect(22, 22, 996, 404)
    c.fillStyle = '#24476b'; c.textAlign = 'center'
    c.font = `750 128px ${LATIN}`; c.fillText('Chandrayaan-2', 520, 180)
    c.font = `500 58px ${LATIN}`; c.fillText('Mission model with Bluetooth rover', 520, 274)
    c.fillText('Class XI', 520, 356)
  }) }))
  card.position.set(-9.5, 2.65, 15)
  card.rotation.set(-0.25, 0.16, 0)
  g.add(shadowed(card))
  return g
}
