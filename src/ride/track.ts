import { Matrix4, Quaternion, Vector3 } from 'three'

/** Everything in the ride is a function of one number: p, from 0 (top of page) to 1 (end of ride). */
export const TAU = Math.PI * 2
/** Final planet radius. Landmark sizes are authored against it. */
export const R1 = 13

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** 0 to 1 to 0: rises over a..b, falls over c..d. */
export const window4 = (x: number, a: number, b: number, c: number, d: number) =>
  smooth(a, b, x) * (1 - smooth(c, d, x))

/** Monotone piecewise curve through [p, value] pairs, eased by Fritsch-Carlson tangents. */
export function curve(keys: [number, number][]) {
  const n = keys.length
  const d = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]))
  const m = keys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return (x: number) => {
    if (x <= keys[0][0]) return keys[0][1]
    if (x >= keys[n - 1][0]) return keys[n - 1][1]
    let i = 0
    while (x > keys[i + 1][0]) i++
    const h = keys[i + 1][0] - keys[i][0]
    const t = (x - keys[i][0]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1]
    )
  }
}

/** A curve with its corners rounded off, so speed never changes abruptly. `width` is in units of p. */
export function flow(keys: [number, number][], width: number) {
  const N = 1600
  const raw = curve(keys)
  const reach = Math.ceil(width * N * 3)
  const table = new Float64Array(N + 1)
  for (let i = 0; i <= N; i++) {
    let sum = 0
    let total = 0
    // Near the ends the window shrinks, so the first and last frames stay where they were placed.
    const r = Math.min(reach, i, N - i)
    for (let j = -r; j <= r; j++) {
      const w = Math.exp(-0.5 * (j / (width * N)) ** 2)
      sum += raw((i + j) / N) * w
      total += w
    }
    table[i] = sum / total
  }
  return (x: number) => {
    const t = clamp(x) * N
    const i = Math.min(N - 1, Math.floor(t))
    return lerp(table[i], table[i + 1], t - i)
  }
}

/** Where each of the thirteen scenes starts. The script itself is in the plan document. */
export const SCENE = { light: 0, world: 0.07, five: 0.15, bells: 0.24, moon: 0.33, ninth: 0.41, blank: 0.48, leap: 0.57, same: 0.68, nosleep: 0.76, puja: 0.82, pocket: 0.89, on: 0.95 }
/** School happens on the second lap, college on the third. Scenery changes while it is out of sight. */
export const LAP2 = TAU, LAP3 = TAU * 2
/** Angle travelled around the planet. The first lap is his whole world; he is home again in seconds. */
export const theta = flow([
  [0, 0.12], [0.05, 0.12], [0.07, 0.2], [0.082, 0.75], [0.14, 5.75], [0.152, 6.42],
  [0.172, LAP2 + 0.72], [0.19, LAP2 + 1.02], [0.202, LAP2 + 1.13], [0.216, LAP2 + 1.42], [0.24, LAP2 + 1.72],
  [0.33, LAP2 + 2.95], [0.36, LAP2 + 3.16], [0.385, LAP2 + 3.32], [0.41, LAP2 + 3.5], [0.48, LAP2 + 4.3], [0.57, LAP2 + 5.3],
  [0.588, LAP2 + 5.5], [0.598, LAP2 + 5.63], [0.672, LAP3 + 0.45], [0.7, LAP3 + 0.62], [0.72, LAP3 + 0.74], [0.76, LAP3 + 1.35],
  [0.82, LAP3 + 2.35], [0.86, LAP3 + 2.82], [0.89, LAP3 + 3.55], [0.9, LAP3 + 3.86], [0.944, LAP3 + 4.74], [0.955, LAP3 + 5.02], [1, LAP3 + 5.62],
], 0.0032)
export const radius = flow([
  [0, 4.4], [0.15, 4.4], [0.2, 5.8], [0.24, 7.2], [0.33, 8.6], [0.41, 9], [0.48, 10.6], [0.57, 11.8], [0.66, R1], [1, R1],
], 0.008)
/** The moment he reaches an angle, counted over all laps. */
export function pAt(t: number) {
  let a = 0, b = 1
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (theta(m) < t) a = m; else b = m }
  return a
}

/** Sideways wander of the road, as a latitude in radians. */
const bend = (t: number) => 0.085 * Math.sin(2 * t + 0.6) + 0.045 * Math.sin(5 * t + 1.9)

export function normalAt(t: number, lat = 0, out = new Vector3()) {
  const a = bend(t) + lat
  const c = Math.cos(a)
  return out.set(Math.sin(a), c * Math.cos(t), -c * Math.sin(t))
}

export function frame(t: number, lat = 0) {
  const up = normalAt(t, lat)
  const tangent = normalAt(t + 0.002, lat).sub(normalAt(t - 0.002, lat))
  const right = tangent.cross(up).normalize()
  const back = right.clone().cross(up).normalize()
  const quaternion = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, back))
  return { up, right, back, quaternion }
}

export const roadDistance = (n: Vector3) => {
  const t = Math.atan2(-n.z, n.y)
  return Math.asin(clamp(n.x, -1, 1)) - bend(t)
}

/** Metres ridden at p, used to turn the wheels. */
const STEPS = 1000
const table = [0]
for (let i = 1; i <= STEPS; i++) {
  const a = (i - 1) / STEPS
  const b = i / STEPS
  table.push(table[i - 1] + (theta(b) - theta(a)) * radius((a + b) / 2))
}
export const metres = (p: number) => {
  const x = clamp(p) * STEPS
  const i = Math.min(STEPS - 1, Math.floor(x))
  return lerp(table[i], table[i + 1], x - i)
}

/** Tunnel span and jump window. */
export const POCKET = { from: 3.88, to: 4.76, enter: 0.9, exit: 0.945 }
export const JUMP = { from: 0.598, to: 0.672, height: 5.4 }
export const jumpHeight = (p: number) => {
  const t = clamp((p - JUMP.from) / (JUMP.to - JUMP.from))
  return 4 * t * (1 - t) * JUMP.height
}
