import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, TorusGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, shadowed } from './kit'
import { light } from './terrain'
import { clamp, smooth, window4 } from './track'

type P3 = [number, number, number]
/** Three classrooms on each floor, six in all. */
export const ROOMS = 6
/** Where the veranda lamps hang, along the building. */
export const LAMPS = [-3.42, -1.47, 0.49, 2.44]
const STOREY = 1.72, WINDOWS = [-3.911, -1.956, -0.978, 0.978, 1.956, 3.911], DOORS = [-2.933, 0, 2.933]
const base = (f: number) => 0.14 + f * STOREY

/** The front wall of one storey with real openings, and thin walls around the rooms behind it. */
export function openWall(k: Kit, f: number, W: number, paint: number) {
  const y = base(f), H = STOREY, half = W / 2
  k.box([W, H, 0.1], paint, [0, y + H / 2, -1.55])
  for (const s of [-1, 1]) k.box([0.1, H, 1.5], paint, [s * (half - 0.05), y + H / 2, -0.75])
  k.box([W, 0.27, 0.1], paint, [0, y + H - 0.135, 0.05])
  // Piers between the openings, a sill under each window, nothing under a door.
  const holes = [...WINDOWS.map((x) => ({ x, w: 0.56, door: false })), ...DOORS.filter((x) => f || x).map((x) => ({ x, w: 0.5, door: true }))].sort((a, b) => a.x - b.x)
  let from = -half
  for (const h of [...holes, { x: half + 0.25, w: 0.5, door: true }]) {
    const to = h.x - h.w / 2
    k.box([to - from, H - 0.27, 0.1], paint, [(from + to) / 2, y + (H - 0.27) / 2, 0.05])
    if (!h.door) k.box([h.w, 0.5, 0.1], paint, [h.x, y + 0.25, 0.05])
    from = h.x + h.w / 2
  }
}

/** Rooms, lamps and the light they throw. `lit` holds the brightness of each room, then of each lamp. */
export function schoolLights() {
  const g = new Group()
  const lit = new Float32Array(ROOMS + LAMPS.length * 2)
  const parts: BufferGeometry[] = []
  /** Adds one group of shapes that follows light `id`. `glow` tells how bright a point is when the light is on. */
  const under = (id: number, k: Kit, glow: (x: number, y: number, z: number) => number) => {
    const q = k.geometry(), at = q.attributes.position, c = q.attributes.color
    for (let i = 0; i < at.count; i++) { const b = glow(at.getX(i), at.getY(i), at.getZ(i)); c.setXYZ(i, c.getX(i) * b, c.getY(i) * b, c.getZ(i) * b) }
    q.deleteAttribute('metre'); q.deleteAttribute('layer')
    q.setAttribute('lamp', new BufferAttribute(new Float32Array(at.count).fill(id), 1))
    parts.push(q)
  }
  for (let f = 0; f < 2; f++) for (let r = 0; r < 3; r++) {
    const y = base(f) + 0.06, x0 = -4.4 + r * 2.933, x1 = x0 + 2.933, xc = (x0 + x1) / 2, w = x1 - x0, h = 1.6, k = new Kit()
    const wall = [0xdfe5c8, 0xe9dfbd, 0xcfe0d6][(r + f) % 3], low = [0x8fa887, 0xb08a5c, 0x7f9ea0][(r + f) % 3]
    // Painted walls with a darker band to shoulder height, a board, a tube light and two pictures.
    k.add(new PlaneGeometry(w, h, 10, 6), wall, [xc, y + h / 2, -1.495]).add(new PlaneGeometry(w, 0.62, 10, 1), low, [xc, y + 0.31, -1.49])
    for (const s of [0, 1]) k.add(new PlaneGeometry(1.49, h, 4, 6), wall, [s ? x1 - 0.02 : x0 + 0.02, y + h / 2, -0.75], [0, s ? -Math.PI / 2 : Math.PI / 2, 0]).add(new PlaneGeometry(1.49, 0.62, 4, 1), low, [s ? x1 - 0.025 : x0 + 0.025, y + 0.31, -0.75], [0, s ? -Math.PI / 2 : Math.PI / 2, 0])
    k.add(new PlaneGeometry(w, 1.49, 10, 4), 0xe9e6da, [xc, y + h - 0.01, -0.75], [Math.PI / 2, 0, 0]).add(new PlaneGeometry(w, 1.49, 6, 3), 0x7b6a58, [xc, y + 0.005, -0.75], [-Math.PI / 2, 0, 0])
    k.box([1.14, 0.62, 0.02], 0x6b4a2b, [xc, y + 0.92, -1.48]).box([1.06, 0.54, 0.02], 0x24382f, [xc, y + 0.92, -1.475])
    for (let i = 0; i < 5; i++) k.box([0.34 + ((i * 7) % 4) * 0.12, 0.014, 0.004], 0xc9cfc4, [xc - 0.18 + ((i * 5) % 3) * 0.05, y + 1.1 - i * 0.085, -1.462])
    for (const s of [-1, 1]) k.box([0.3, 0.38, 0.015], 0x5b3c22, [xc + s * 1.02, y + 1.02, -1.48]).box([0.25, 0.33, 0.015], s > 0 ? 0xd9b98a : 0xa9c4cf, [xc + s * 1.02, y + 1.02, -1.475])
    // Long desks under the windows, books on them.
    for (const x of WINDOWS) if (x > x0 && x < x1) {
      k.box([0.72, 0.035, 0.26], 0x8a5f39, [x, y + 0.6, -0.14])
      for (const d of [-0.16, 0.14]) k.box([0.17, 0.012, 0.12], 0xf4f0e2, [x + d, y + 0.625, -0.13], [0, d, 0])
    }
    const tube: P3 = [xc, y + 1.44, -1.4]
    under(f * 3 + r, k, (x, yy, z) => 0.16 + 1.15 / (1 + 1.5 * (Math.max(0, Math.abs(x - tube[0]) - 0.45) ** 2 + (yy - tube[1]) ** 2 + (z - tube[2]) ** 2)))
    under(f * 3 + r + 0.3, new Kit().box([0.92, 0.05, 0.05], 0xc4c4bd, tube), () => 1)
  }
  // Glass lamps under the ceiling of each veranda.
  const pool: number[] = [], mid: number[] = [], id: number[] = [], tint: number[] = []
  for (let f = 0; f < 2; f++) LAMPS.forEach((x, i) => {
    const y = base(f) + STOREY - 0.17, n = ROOMS + f * LAMPS.length + i, z = 0.86
    under(n, new Kit().rod([x, y, z], [x, y - 0.12, z], 0.008, 0x4a4038, 5), () => 0.5)
    under(n + 0.3, new Kit().ball(0.062, 0xb9b7ae, [x, y - 0.17, z], [1, 1.12, 1], 2), () => 1)
    // The pool of light around it, on the ceiling and on the wall. Faces the viewer; fades by distance from the lamp.
    const quad = (a: P3, b: P3, c: P3, d: P3, t: P3) => { for (const q of [a, b, c, a, c, d]) { pool.push(...q); mid.push(x, y - 0.18, z); id.push(n); tint.push(...t) } }
    const l = Math.max(-4.45, x - 1.7), r = Math.min(4.45, x + 1.7)
    quad([l, y - 0.014, 1.58], [l, y - 0.014, 0.17], [r, y - 0.014, 0.17], [r, y - 0.014, 1.58], [0.34, 0.205, 0.095])
    quad([l, y - STOREY + 0.24, 0.163], [r, y - STOREY + 0.24, 0.163], [r, y - 0.02, 0.163], [l, y - 0.02, 0.163], [0.50, 0.34, 0.17])
  })
  const uniforms = { lit: { value: lit }, dusk: { value: new Color() } }
  const list = `uniform float lit[${lit.length}]; attribute float lamp;`
  const inside = new MeshBasicMaterial({ vertexColors: true })
  inside.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${list} uniform vec3 dusk;`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= dusk + vec3(1., .82, .56) * lit[int(lamp + .1)] * (fract(lamp) > .1 ? 4.6 : .62);')
  }
  g.add(new Mesh(mergeGeometries(parts)!, inside))
  const air = new BufferGeometry()
  for (const [name, list_, size] of [['position', pool, 3], ['mid', mid, 3], ['lamp', id, 1], ['color', tint, 3]] as const) air.setAttribute(name, new BufferAttribute(new Float32Array(list_), size))
  const glow = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending })
  glow.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${list} attribute vec3 mid; varying vec4 vPool;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = vec4(position - mid, lit[int(lamp + .5)]);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPool;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat d2 = dot(vPool.xyz, vPool.xyz); diffuseColor.rgb *= vPool.w * smoothstep(1.7, .9, abs(vPool.x)) / (.35 + 2.6 * d2);')
  }
  const pools = new Mesh(air, glow)
  g.add(pools)

  // The bell that starts the day, on its bracket, with a rope.
  const bell = new Group(), brass = new MeshLambertMaterial({ vertexColors: true, emissive: 0xb8862f, emissiveIntensity: 0.05 })
  bell.position.set(-0.17, 1.56, 2.1)
  const b = new Kit()
  b.rod([0, 0, 0], [0, -0.1, 0], 0.014, 0x3a302a).ball(0.055, 0xb8862f, [0, -0.13, 0], [1, 0.75, 1], 2).drum(0.055, 0.092, 0.12, 0xb8862f, [0, -0.2, 0], [0, 0, 0], 18).drum(0.092, 0.142, 0.07, 0xb8862f, [0, -0.295, 0], [0, 0, 0], 18)
  b.add(new TorusGeometry(0.142, 0.013, 6, 20), 0xd09a3a, [0, -0.33, 0], [Math.PI / 2, 0, 0]).add(new TorusGeometry(0.083, 0.006, 5, 18), 0x8d6420, [0, -0.2, 0], [Math.PI / 2, 0, 0])
  b.ball(0.034, 0x5b431a, [0, -0.35, 0], 1, 1)
  bell.add(shadowed(new Mesh(b.geometry(), brass)))
  const rope = shadowed(new Mesh(new Kit().rod([0, 0, 0], [0, -0.42, 0], 0.009, 0xc9b184, 5).ball(0.018, 0xc9b184, [0, -0.42, 0]).geometry(), brass))
  rope.position.set(0, -0.36, 0)
  bell.add(rope)
  g.add(bell)

  const order = [2, 0, 4, 1, 5, 3], later = [3, 5, 1, 2, 0, 4]
  return Object.assign(g, {
    lit,
    /** How far the bell is swung, -1 to 1: it rings before the first class of each day. */
    ring(p: number, time: number) {
      const a = Math.max(window4(p, 0.2465, 0.2485, 0.256, 0.2595), window4(p, 0.2955, 0.2975, 0.3005, 0.304))
      const s = a * Math.sin(time * 5.6 + p * 900)
      bell.rotation.x = s * 0.62
      rope.rotation.x = -s * 0.5
      return s
    },
    update(p: number, time: number) {
      // Up at five by lamplight; lamps again at dusk, one after another; out one after another at half past ten.
      const night = (i: number, n: number, on: number, off: number, step: number) =>
        Math.max(smooth(0.239 + i * 0.0005, 0.2396 + i * 0.0005, p) * (1 - smooth(0.2505 + i * 0.0004, 0.2535 + i * 0.0004, p)), window4(p, on + i * step, on + 0.0006 + i * step, off + n * step, off + 0.0005 + n * step), smooth(0.313 + i * step, 0.3136 + i * step, p))
      let any = 0
      for (let i = 0; i < ROOMS; i++) any += lit[i] = night(order[i], later[i], 0.2735, 0.288, 0.0009) * (0.97 + 0.03 * Math.sin(time * 9 + i * 4))
      for (let i = 0; i < LAMPS.length * 2; i++) any += lit[ROOMS + i] = night((i * 3) % 8, (i * 5) % 8, 0.2715, 0.2895, 0.0005)
      const day = clamp((light.sun.value.r + light.sky.value.g) * 0.3)
      uniforms.dusk.value.copy(light.sky.value).multiplyScalar(0.16 + 0.12 * day)
      pools.visible = any > 0.01
      brass.emissiveIntensity = 0.02 + 0.05 * day
    },
  })
}
