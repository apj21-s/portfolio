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

/** Angle travelled around the planet. One full turn, so the end meets the start. */
export const theta = flow([
  [0, 0.12], [0.1, 0.36], [0.17, 0.92], [0.24, 1.3], [0.3, 1.68], [0.36, 2.02], [0.42, 2.42],
  [0.48, 2.78], [0.52, 3.12], [0.57, 3.62], [0.6, 3.86], [0.68, 4.25], [0.78, 4.78], [0.86, 5.42], [0.93, 5.86], [1, 6.16],
], 0.005)
export const radius = flow([
  [0, 4.4], [0.09, 4.5], [0.17, 6.6], [0.24, 7.6], [0.36, 9.4], [0.48, 11], [0.57, 12.2], [0.8, 12.6], [1, R1],
], 0.012)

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
const STEPS = 400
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
export const POCKET = { from: 3.88, to: 4.76, enter: 0.602, exit: 0.777 }
export const JUMP = { from: 0.795, to: 0.862, height: 3.4 }
export const jumpHeight = (p: number) => {
  const t = clamp((p - JUMP.from) / (JUMP.to - JUMP.from))
  return 4 * t * (1 - t) * JUMP.height
}
