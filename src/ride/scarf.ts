import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3, type Texture } from 'three'
import { pictures } from './aside'
import type { Woven } from './cloth'
import { seeded } from './kit'
import { lighten } from './lod'
import { clamp, lerp, smooth } from './track'

/** One square of the check, in metres. The cloth repeats every two squares. */
const SQUARE = 0.056, TILE = SQUARE * 2

/**
 * How cloth lies on his collar, shoulders and chest: every 30 degrees from the chest (0) to the nape (180), four points from the
 * neck outwards, each as distance from the neck's axis and height above the neck joint, in millimetres. Measured on the shirt in all his poses.
 */
const LIE = [
  [78, -36, 97, -72, 114, -108, 128, -142],
  [80, -22, 102, -62, 122, -88, 140, -115],
  [84, 8, 106, -10, 128, -31, 150, -51],
  [88, 28, 108, 13, 128, 1, 148, -7],
  [86, 30, 105, 9, 122, -14, 140, -30],
  [80, 21, 94, -4, 108, -32, 121, -62],
  [72, 13, 86, -10, 98, -36, 109, -66],
]
const curve = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
/** The point at angle `a` round the neck and `q` down the slope: 0 at the neck, 1 at the outer edge. */
function lie(a: number, q: number, out: Vector3) {
  const turn = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / (Math.PI / 6), i = Math.min(5, Math.floor(turn)), k = clamp(Math.floor(q * 3), 0, 2)
  const value = (n: number, m: number, c: number): number => {
    const row = LIE[n < 0 ? -n : n > 6 ? 12 - n : n]
    return m < 0 ? 2 * row[c] - row[2 + c] : m > 3 ? 2 * row[6 + c] - row[4 + c] : row[m * 2 + c]
  }
  const [far, high] = [0, 1].map((c) => {
    const [w, x, y, z] = [-1, 0, 1, 2].map((m) => curve(value(i - 1, k + m, c), value(i, k + m, c), value(i + 1, k + m, c), value(i + 2, k + m, c), turn - i))
    return curve(w, x, y, z, q * 3 - k)
  })
  return out.set(Math.sin(a) * far, high, Math.cos(a) * far).multiplyScalar(0.001)
}

const AROUND = 108, ACROSS = 40, LONG = 46, WIDE = 18, RING = WIDE * 2, THREADS = 44, KNOTS = 4
const COS = [0, 1, 2].map((k) => Math.cos(k * Math.PI * 2 / 3)), SIN = [0, 1, 2].map((k) => -Math.sin(k * Math.PI * 2 / 3))

/** A long scarf wound twice round the neck, its two ends flying behind. `neck` is the resting neck joint of the full-size body. */
export function createScarf(neck: Vector3, env: Texture, woven: Woven) {
  const root = new Group()
  const [map, normalMap] = pictures(woven)
  const cloth = new MeshStandardMaterial({ map, normalMap, roughness: 1, side: DoubleSide, envMap: env, envMapIntensity: 0.5, vertexColors: true })
  // Loose hairs catch the light where the cloth turns away.
  cloth.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= 1. + .55 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.5);\n#include <opaque_fragment>')
  }
  const piece = (count: number, index: number[], still = false) => {
    const g = new BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(count * size), size))
    g.setIndex(index)
    const m = new Mesh(g, cloth)
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    if (still) lighten(m)
    root.add(m)
    return g
  }
  const axis = new Vector3(0, neck.y, neck.z + 0.0086)

  // --- The two turns. One hangs low on his left, the other low on his right and over the first, so they cross on the chest and at the nape.
  const swing = (a: number) => Math.sin(a) * (1 + 0.5 * Math.cos(a))
  const turns = [
    { mid: (a: number) => 0.44 + 0.25 * swing(a), half: 0.033, thick: 0.015, lag: 0.4, start: 0.012 },
    { mid: (a: number) => 0.50 - 0.25 * swing(a + 0.12), half: 0.036, thick: 0.018, lag: 2.3, start: 0.050 },
  ]
  const [under, over] = turns
  const p = new Vector3(), e1 = new Vector3(), e2 = new Vector3(), e3 = new Vector3(), n = new Vector3(), last = new Vector3()
  for (const o of turns) {
    const R = ACROSS + 1, index: number[] = []
    for (let i = 0; i < AROUND; i++) for (let j = 0; j < ACROSS; j++) { const k = i * R + j; index.push(k, k + 1, k + R, k + R, k + 1, k + R + 1) }
    const g = piece((AROUND + 1) * R, index, true), { position, uv, color, normal } = g.attributes
    const round = Array.from({ length: AROUND + 1 }, (_, i) => (i / AROUND * 2 - 1) * Math.PI)
    const mids = round.map((a) => lie(a, o.mid(a), new Vector3())), way = [0]
    for (let i = 1; i <= AROUND; i++) way.push(way[i - 1] + mids[i].distanceTo(mids[i - 1]))
    const whole = Math.round(way[AROUND] / TILE) / way[AROUND]
    round.forEach((a, i) => {
      const L = lie(a, 1, e1).distanceTo(lie(a, 0, e2)), w = o.half * (1 + 0.14 * Math.cos(a) + 0.06 * Math.sin(3 * a + o.lag))
      const drift = o.lag + 0.8 * Math.sin(a + o.lag) + 0.45 * Math.sin(2 * a + 1.3 * o.lag) + 0.25 * Math.sin(5 * a), nape = smooth(-0.75, -0.97, Math.cos(a))
      const deep = (0.80 + 0.20 * Math.sin(2 * a + o.lag * 2)) * (1 - 0.6 * nape)
      const far = [0]
      for (let j = 0; j <= ACROSS; j++) {
        const x = j / ACROSS * 2 - 1, th = x * 2, f = x * Math.PI * 2.4 + drift, loose = 1 - smooth(0.7, 1, Math.abs(x)), k = i * R + j
        // Rolls with round backs and sharp creases between them, leaning on one another.
        const t = Math.sign(x) * Math.pow(Math.abs(Math.sin(th)), 0.85) * w + 1.35 * deep * loose * w / (Math.PI * 2.4) * Math.sin(f), q = o.mid(a) + t / L
        let up = o.thick * (Math.cos(th) < 0 ? -1.6 : 1) * Math.pow(Math.abs(Math.cos(th)), 0.6) * (1 - 0.42 * deep * loose * (1 - Math.cos(f + 0.5)))
        up += 0.0016 * loose * (Math.sin(9 * a + 5 * x + o.lag) + 0.7 * Math.sin(17 * a - 6 * x))
        let shade = lerp(1, lerp(0.20, 1, smooth(-1, 0.5, Math.cos(f + 0.3))), loose * deep) * lerp(0.45, 1, smooth(-0.3, 0.5, Math.cos(th)))
        // The second turn climbs over the first, and leaves room at the nape for the ends to slip out below.
        if (o === over) up += under.thick * 0.95 * (1 - smooth(0.7, 1.35, Math.abs(q - under.mid(a)) * L / under.half)) + 0.007 * nape
        else shade *= lerp(0.20, 1, smooth(0.95, 1.7, Math.abs(q - over.mid(a)) * L / over.half))
        lie(a, q, p)
        n.crossVectors(lie(a, q + 0.02, e1).sub(lie(a, q - 0.02, e2)), lie(a + 0.02, q, e3).sub(lie(a - 0.02, q, e2))).normalize()
        p.addScaledVector(n, up).add(axis)
        if (j) far.push(far[j - 1] + p.distanceTo(last))
        last.copy(p)
        position.setXYZ(k, p.x, p.y, p.z)
        color.setXYZ(k, shade, shade, shade)
      }
      // The pattern keeps to the middle of the cloth; its edges are tucked under.
      for (let j = 0; j <= ACROSS; j++) uv.setXY(i * R + j, (far[j] - far[ACROSS / 2] + o.start) / TILE, (way[i] - way[AROUND] / 2) * whole)
    })
    g.computeVertexNormals()
    for (let j = 0; j <= ACROSS; j++) {
      const k = AROUND * R + j
      n.fromBufferAttribute(normal, j).add(e1.fromBufferAttribute(normal, k)).normalize()
      normal.setXYZ(j, n.x, n.y, n.z)
      normal.setXYZ(k, n.x, n.y, n.z)
    }
  }

  // --- The two ends: gathered where they leave the nape, spread to three squares, then a fringe of single threads.
  const along = Array.from({ length: LONG + 1 }, (_, i) => Math.pow(i / LONG, 1.35))
  const broad = (s: number) => lerp(0.032, SQUARE * 1.5, smooth(0, 0.55, s))
  const rand = seeded(5)
  const ends = [{ x: 0.026, long: 1.00, lag: 0, roll: 0.55 }, { x: -0.026, long: 0.80, lag: 1.9, roll: -0.45 }].map((o) => {
    const index: number[] = [], body = (LONG + 1) * RING
    const tube = (a: number, b: number, up: number) => index.push(a, b, a + up, a + up, b, b + up)
    for (let i = 0; i < LONG; i++) for (let k = 0; k < RING; k++) tube(i * RING + k, i * RING + (k + 1) % RING, RING)
    for (let t = 0; t < THREADS; t++) for (let i = 0; i < KNOTS - 1; i++) for (let k = 0; k < 3; k++) tube(body + (t * KNOTS + i) * 3 + k, body + (t * KNOTS + i) * 3 + (k + 1) % 3, 3)
    const g = piece(body + THREADS * KNOTS * 3, index), { uv, color } = g.attributes
    // Lengthwise pleats, deep near the neck and nearly gone at the tip. Under the loop the cloth bends round the nape.
    const pleat = new Float32Array((LONG + 1) * (WIDE + 1))
    for (let i = 0; i <= LONG; i++) {
      const s = along[i], far = [0], fold = (j: number) => Math.cos((j / WIDE * 2 - 1) * 7 + o.lag + s * 1.5), deep = smooth(0, 0.12, s) * (1 - smooth(0.1, 0.7, s))
      for (let j = 0; j <= WIDE; j++) {
        const k = i * (WIDE + 1) + j
        pleat[k] = fold(j) * lerp(0.0022, 0.012, deep) - (o.x + (j / WIDE * 2 - 1) * broad(s)) ** 2 / 0.2 * (1 - smooth(0.02, 0.16, s))
        if (j) far.push(far[j - 1] + Math.hypot(broad(s) * 2 / WIDE, pleat[k] - pleat[k - 1]))
      }
      for (let k = 0; k < RING; k++) {
        const j = k <= WIDE ? k : RING - k, shade = lerp(0.5, 1, smooth(0.02, 0.16, s)) * (1 - 0.25 * deep * (1 - fold(j) * (k <= WIDE ? 1 : -1)))
        uv.setXY(i * RING + k, (far[j] - far[WIDE] / 2) / TILE + 0.25, (1 - s) * o.long / TILE)
        color.setXYZ(i * RING + k, shade, shade, shade)
      }
    }
    const threads = Array.from({ length: THREADS }, (_, t) => {
      const tone = 0.42 + 0.3 * rand()
      for (let i = 0; i < KNOTS; i++) for (let k = 0; k < 3; k++) {
        const v = body + (t * KNOTS + i) * 3 + k
        uv.setXY(v, 0.1 + 0.3 * (t / THREADS) + k * 0.008, 0.1 + i * 0.1)
        color.setXYZ(v, tone, tone, tone)
      }
      return { e: (t + 0.75 - 0.5 * rand()) / THREADS * WIDE, side: t % 2 ? 1 : -1, long: 0.026 + 0.010 * rand(), wide: (rand() - 0.5) * 0.42, bend: (rand() - 0.5) * 0.009 }
    })
    return { ...o, g, pleat, threads, body }
  })
  const mid = new Float32Array((LONG + 1) * (WIDE + 1) * 3)
  const RAISE = Float32Array.from({ length: WIDE + 1 }, (_, j) => 0.0034 * Math.sqrt(1 - Math.pow(Math.abs(j / WIDE * 2 - 1), 4)))
  const flow = new Vector3(), side = new Vector3(), face = new Vector3(), at = new Vector3()

  return {
    root, cloth,
    /** `shown` unrolls it, `wind` 0 to 1 lifts the ends, `turned` is how far he has ridden. */
    update(shown: number, wind: number, turned: number, time: number) {
      root.visible = shown > 0.01
      if (!root.visible) return
      const beat = time * 4.2 + turned * 2.1, blow = (0.5 + wind) / 1.3
      for (const { g, x, long, lag, roll, pleat, threads, body } of ends) {
        const pos = g.attributes.position.array, nor = g.attributes.normal.array
        at.set(x, axis.y - 0.016, axis.z - 0.108)
        // Cloth does not stretch, so the wave turns its heading and the length follows.
        for (let i = 0; i <= LONG; i++) {
          const s = along[i], free = smooth(0.02, 0.13, s), grow = Math.pow(s, 0.75) * blow
          const pitch = lerp(-1.15, lerp(-0.9, 0.05, wind) * (0.3 + 0.8 * s) + 0.50 * grow * Math.cos(s * 7.2 - beat * 1.1 + lag), free)
          const yaw = free * (x * 3.2 + 0.40 * grow * Math.cos(s * 5.8 - beat + lag + 0.6))
          const bank = roll * smooth(0.05, 0.5, s) + 0.40 * grow * Math.sin(s * 4.4 - beat * 0.9 + lag)
          const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(bank), sr = Math.sin(bank)
          flow.set(sy * cp, sp, -cy * cp)
          side.set(cy * cr - sy * sp * sr, cp * sr, sy * cr + cy * sp * sr)
          face.crossVectors(side, flow)
          if (i) at.addScaledVector(flow, (s - along[i - 1]) * long * shown)
          const w = broad(s), cup = 0.012 * grow * Math.sin(s * 5 - beat * 0.7 + lag * 2)
          for (let j = 0, k = i * (WIDE + 1); j <= WIDE; j++, k++) {
            const e = j / WIDE * 2 - 1, up = pleat[k] + cup * e * e + 0.006 * grow * Math.sin(s * 13 - beat * 1.5 + e * 1.9 + lag)
            mid[k * 3] = at.x + side.x * e * w + face.x * up
            mid[k * 3 + 1] = at.y + side.y * e * w + face.y * up
            mid[k * 3 + 2] = at.z + side.z * e * w + face.z * up
          }
        }
        // A front and a back, a few millimetres apart and round at the edges.
        for (let i = 0; i <= LONG; i++) for (let j = 0; j <= WIDE; j++) {
          const k = (i * (WIDE + 1) + j) * 3, l = j ? k - 3 : k, r = j < WIDE ? k + 3 : k, b = i ? k - (WIDE + 1) * 3 : k, f = i < LONG ? k + (WIDE + 1) * 3 : k
          const ax = mid[r] - mid[l], ay = mid[r + 1] - mid[l + 1], az = mid[r + 2] - mid[l + 2], bx = mid[f] - mid[b], by = mid[f + 1] - mid[b + 1], bz = mid[f + 2] - mid[b + 2]
          let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
          const d = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), h = RAISE[j], top = (i * RING + j) * 3
          nx *= d; ny *= d; nz *= d
          pos[top] = mid[k] + nx * h; pos[top + 1] = mid[k + 1] + ny * h; pos[top + 2] = mid[k + 2] + nz * h
          if (j === 0 || j === WIDE) {
            const m = (j ? 1 : -1) / (Math.sqrt(ax * ax + ay * ay + az * az) || 1)
            nor[top] = ax * m; nor[top + 1] = ay * m; nor[top + 2] = az * m
            continue
          }
          const low = (i * RING + RING - j) * 3
          pos[low] = mid[k] - nx * h; pos[low + 1] = mid[k + 1] - ny * h; pos[low + 2] = mid[k + 2] - nz * h
          nor[top] = nx; nor[top + 1] = ny; nor[top + 2] = nz
          nor[low] = -nx; nor[low + 1] = -ny; nor[low + 2] = -nz
        }
        // The threads of the fringe start inside the last row; `flow`, `side` and `face` still hold its directions.
        const size = Math.min(1, shown * 2)
        for (let t = 0; t < THREADS; t++) {
          const o = threads[t], j = Math.min(WIDE - 1, Math.floor(o.e)), m = o.e - j, a = (LONG * (WIDE + 1) + j) * 3
          for (let i = 0; i < KNOTS; i++) {
            const d = i / (KNOTS - 1), l = (d * o.long - 0.004) * size, out = o.side * 0.0016 * (1 - d) + o.bend * d * d, wide = o.wide * d * o.long + Math.sin(d * 5 + t) * 0.0009, thin = lerp(0.00135, 0.0008, d * d)
            const px = lerp(mid[a], mid[a + 3], m) + flow.x * l + face.x * out + side.x * wide, py = lerp(mid[a + 1], mid[a + 4], m) + flow.y * l + face.y * out + side.y * wide, pz = lerp(mid[a + 2], mid[a + 5], m) + flow.z * l + face.z * out + side.z * wide
            for (let k = 0; k < 3; k++) {
              const v = (body + (t * KNOTS + i) * 3 + k) * 3, nx = side.x * COS[k] + face.x * SIN[k], ny = side.y * COS[k] + face.y * SIN[k], nz = side.z * COS[k] + face.z * SIN[k]
              nor[v] = nx; nor[v + 1] = ny; nor[v + 2] = nz
              pos[v] = px + nx * thin; pos[v + 1] = py + ny * thin; pos[v + 2] = pz + nz * thin
            }
          }
        }
        g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
      }
    },
  }
}
