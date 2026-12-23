import { seeded } from './numbers'

/** How hair is worked out from its files: numbers only, so it can be done beside the page (see aside.ts). */

/**
 * What mane.json says about the three hair files: tufts.bin, the scattered locks of the small boy; crop.bin, the neat
 * side parting of his school years; and mane.bin, the long hair he has now, grown by hand from guide curves on his own
 * skull (portfolio-assets/scripts/mane_grow.py).
 */
export interface HairShape {
  /** His long hair: the number of flat cards that make its locks, and of single hairs, each with the places along one. */
  cards: [number, number]; strands: [number, number]
  crop: { points: number; corners: number; strands: [number, number] }
  /** Number of locks, and of rings along each. */
  tufts: [number, number]
  /** Height of the skull above its middle at each age. */
  tops: [number, number, number]
}
/** A geometry as plain arrays: each with the count of numbers per point, and whether they stand for 0 to 1. */
export type Row = [array: Float32Array | Uint8Array | Int8Array, size: number, normalized?: boolean]
export interface Arrays { index: Uint16Array | Uint32Array; attributes: Record<string, Row>; morphs?: Record<string, Row[]> }
/** One head of hair: its sculpted mass, and single hairs of `points` places each. */
export interface Grown { mass: Arrays; hairs: Arrays; points: number }

/** Places are stored as whole numbers, up to `far` metres. */
const reader = (buffer: ArrayBuffer, far: number) => {
  let at = 0
  const take = (bytes: number) => { const a = buffer.slice(at, at + bytes); at += Math.ceil(bytes / 4) * 4; return a }
  return {
    take,
    places: (n: number) => Float32Array.from(new Int16Array(take(n * 6)), (v) => (v / 32767) * far),
    normals: (n: number) => new Int8Array(take(n * 4)),
    slopes: (n: number) => Float32Array.from(new Int8Array(take(n * 3)), (v) => v / 127),
    bytes: (n: number) => new Uint8Array(take(n)),
  }
}

/** Packs a direction into two numbers. */
function octa(x: number, y: number, z: number, out: Float32Array, i: number) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) + 1e-9
  let a = x / s, b = y / s
  if (z < 0) [a, b] = [(1 - Math.abs(b)) * (a >= 0 ? 1 : -1), (1 - Math.abs(a)) * (b >= 0 ? 1 : -1)]
  out[i] = a * 0.5 + 0.5
  out[i + 1] = b * 0.5 + 0.5
}

/** Flat ribbons along lines of points; the shader opens them to their width, facing the camera. */
function ribbons(points: number, line: Float32Array, normal: Float32Array, thick: Float32Array, mark: Float32Array, colour: Uint8Array, grown: Float32Array[] = []): Arrays {
  const n = thick.length, twice = (a: Float32Array, size: number) => { const o = new Float32Array(n * 2 * size); for (let i = 0; i < n; i++) for (let k = 0; k < size * 2; k++) o[i * size * 2 + k] = a[i * size + (k % size)]; return o }
  const along = new Float32Array(n * 2), half = new Float32Array(n * 2), tone = new Uint8Array(n * 6), index = new Uint32Array((n / points) * (points - 1) * 6)
  for (let i = 0, q = 0; i < n; i++) {
    const k = i % points, a = (k ? i - 1 : i) * 3, b = (k < points - 1 ? i + 1 : i) * 3
    octa(line[b] - line[a], line[b + 1] - line[a + 1], line[b + 2] - line[a + 2], along, i * 2)
    half[i * 2] = thick[i]
    half[i * 2 + 1] = -thick[i]
    for (let e = 0; e < 6; e++) tone[i * 6 + e] = colour[i * 3 + (e % 3)]
    if (k < points - 1) { index.set([i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2], q); q += 6 }
  }
  return {
    index, attributes: { position: [twice(line, 3), 3], normal: [twice(normal, 3), 3], uv: [twice(mark, 2), 2], uv1: [twice(along, 2), 2], aHalf: [half, 1], color: [tone, 3, true] },
    morphs: grown.length ? { position: grown.map((set) => [twice(set.map((v, i) => v - line[i]), 3), 3]) } : undefined,
  }
}

/** Thickness, colour and place along the strand for `count` single hairs of `points` places each. */
function strands(points: number, line: Float32Array, normal: Float32Array, open: Uint8Array | null, dice: Uint8Array, wide: number, grown: Float32Array[] = []) {
  const n = line.length / 3, half = new Float32Array(n), mark = new Float32Array(n * 2), tone = new Uint8Array(n * 3)
  for (let i = 0; i < n; i++) {
    const u = (i % points) / (points - 1), d = dice[Math.floor(i / points)] / 255
    half[i] = wide * (0.6 + 0.8 * d) * Math.min(1, 0.25 + u * 5) * (1 - 0.85 * u ** 2.5)
    mark.set([d, u], i * 2)
    tone.set([255, open ? Math.min(255, open[i] * 0.8 + 60) : 235, 150 + 105 * ((d * 7) % 1)], i * 3)
  }
  return ribbons(points, line, normal, half, mark, tone, grown)
}

/**
 * The long hair he has now. Its locks are narrow cards, on which the shader draws the hairs and lets them end one by one;
 * `uv` holds a number of their own for each card, and the place across it, in one value.
 */
export function mane(buffer: ArrayBuffer, shape: HairShape): Grown {
  const a = reader(buffer, 1.8), [cards, rings] = shape.cards, m = cards * rings
  const mid = a.places(m), side = a.slopes(m), up = a.slopes(m), bright = a.bytes(m), wide = a.bytes(cards), own = a.bytes(cards)
  const place = new Float32Array(m * 6), facing = new Float32Array(m * 6), uv = new Float32Array(m * 4), along = new Float32Array(m * 4), tone = new Uint8Array(m * 6), index = new Uint32Array(cards * (rings - 1) * 6)
  for (let i = 0, q = 0; i < m; i++) {
    const k = i % rings, c = (i - k) / rings, t = k / (rings - 1), before = (k ? i - 1 : i) * 3, after = (k < rings - 1 ? i + 1 : i) * 3
    const half = (wide[c] / 255) * 0.016 * (t < 0.3 ? 0.62 + 1.27 * t : 1 - 0.84 * ((t - 0.3) / 0.7) ** 1.7)
    for (let e = 0; e < 2; e++) {
      const v = i * 2 + e, s = e ? 1 : -1
      for (let x = 0; x < 3; x++) {
        place[v * 3 + x] = mid[i * 3 + x] + side[i * 3 + x] * half * s
        // Rounded like a lock, so that light falls off towards its edges.
        facing[v * 3 + x] = up[i * 3 + x] + side[i * 3 + x] * s * 0.55
      }
      uv[v * 2] = own[c] + (e ? 0.99 : 0.01)
      uv[v * 2 + 1] = t
      octa(mid[after] - mid[before], mid[after + 1] - mid[before + 1], mid[after + 2] - mid[before + 2], along, v * 2)
      tone.set([255, bright[i], 170 + ((own[c] * 37) % 86)], v * 3)
    }
    if (k < rings - 1) { index.set([i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2], q); q += 6 }
  }
  const [count, points] = shape.strands, n = count * points, line = a.places(n), out = a.slopes(n), open = a.bytes(n)
  return {
    mass: { index, attributes: { position: [place, 3], normal: [facing, 3], uv: [uv, 2], uv1: [along, 2], color: [tone, 3, true] } },
    hairs: strands(points, line, out, open, a.bytes(count), 0.00032), points,
  }
}

/** The school hair, at three ages. */
export function crop(buffer: ArrayBuffer, { crop: c }: HairShape): Grown {
  const b = reader(buffer, 2), index = new Uint16Array(b.take(c.corners * 2))
  const at = [0, 1, 2].map(() => b.places(c.points)), way = [0, 1, 2].map(() => b.normals(c.points)), comb = new Float32Array(b.take(c.points * 8))
  const deep = b.bytes(c.points), kind = new Uint8Array(c.points * 4)
  for (let i = 0; i < c.points; i++) kind[i * 4] = deep[i]
  const turn = (q: number) => { const d = new Float32Array(c.points * 3); for (let i = 0; i < c.points; i++) for (let e = 0; e < 3; e++) d[i * 3 + e] = (way[q][i * 4 + e] - way[0][i * 4 + e]) / 127; return d }
  const [count, points] = c.strands, n = count * points, line = [0, 1, 2].map(() => b.places(n))
  return {
    mass: { index, attributes: { position: [at[0], 3], normal: [way[0], 4, true], comb: [comb, 2], kind: [kind, 4, true] }, morphs: { position: [1, 2].map((q) => [at[q].map((v, i) => v - at[0][i]), 3]), normal: [1, 2].map((q) => [turn(q), 3]) } },
    hairs: strands(points, line[0], b.slopes(n), null, b.bytes(count), 0.00030, [line[1], line[2]]), points,
  }
}

const AROUND = 4, STRANDS = 9, POINTS = 13, UNIT = 0.5 / 32767, FLOOR = 1.6
/**
 * Grows the boy's hair from the centre lines of its locks. Solid tapered locks give it body; over them lie single
 * strands, which fray at the ends and stray a little.
 */
export function tufts(buffer: ArrayBuffer, { tufts: [L, R] }: HairShape): Grown {
  const d = reader(buffer, 1), take = d.take
  const line = Float32Array.from(new Int16Array(take(L * R * 6)), (v, i) => v * UNIT + (i % 3 === 1 ? FLOOR : 0))
  const both = new Int8Array(take(L * R * 6)), fx3 = both.subarray(0, L * R * 3), fy3 = both.subarray(L * R * 3)
  const wide = new Uint16Array(take(L * 2)), open = d.bytes(L * R), column = d.bytes(L), stray = d.bytes(L), shade = d.bytes(L)
  const profile = (t: number) => (t < 0.12 ? 0.62 + 2.75 * t : t < 0.45 ? 0.95 + (0.05 * (t - 0.12)) / 0.33 : t < 0.72 ? 1 - (0.3 * (t - 0.45)) / 0.27 : t < 0.88 ? 0.7 - (0.34 * (t - 0.72)) / 0.16 : 0.36 - (0.34 * (t - 0.88)) / 0.12)

  const across = AROUND + 1, nv = L * R * across
  const place = new Float32Array(nv * 3), facing = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), along = new Float32Array(nv * 2), tone = new Uint8Array(nv * 3)
  const faces = new Uint32Array(L * (R - 1) * AROUND * 6)
  let q = 0
  for (let l = 0; l < L; l++) for (let r = 0; r < R; r++) {
    const c = (l * R + r) * 3, t = r / (R - 1), a = (l * R + Math.max(0, r - 1)) * 3, b = (l * R + Math.min(R - 1, r + 1)) * 3, w = wide[l] * 1e-6 * profile(t)
    for (let m = 0; m < across; m++) {
      const v = (l * R + r) * across + m, an = (m / AROUND) * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an), n = [0, 0, 0]
      for (let e = 0; e < 3; e++) {
        const X = fx3[c + e] / 127, Y = fy3[c + e] / 127
        place[v * 3 + e] = line[c + e] + X * w * cs + Y * w * 0.5 * sn
        n[e] = X * cs * 0.5 + Y * sn
      }
      const len = Math.hypot(...n) + 1e-9
      facing.set(n.map((x) => x / len), v * 3)
      uv.set([(column[l] + 0.06 + (0.88 * m) / AROUND) / 4, t], v * 2)
      octa(line[b] - line[a], line[b + 1] - line[a + 1], line[b + 2] - line[a + 2], along, v * 2)
      tone.set([255, open[l * R + r], shade[l]], v * 3)
      if (r < R - 1 && m < AROUND) { faces.set([v, v + 1, v + across + 1, v, v + across + 1, v + across], q); q += 6 }
    }
  }
  const mass: Arrays = { index: faces, attributes: { position: [place, 3], normal: [facing, 3], uv: [uv, 2], uv1: [along, 2], color: [tone, 3, true] } }

  // Strands are stored set by set, so a small figure far away can draw only the first few sets.
  const full = [...Array(L).keys()].filter((l) => !stray[l]), N = full.length * STRANDS, rnd = seeded(21)
  const p = new Float32Array(N * POINTS * 3), out = new Float32Array(N * POINTS * 3), thick = new Float32Array(N * POINTS), mark = new Float32Array(N * POINTS * 2), colour = new Uint8Array(N * POINTS * 3)
  for (let k = 0, s = 0; k < STRANDS; k++) for (const l of full) {
    const loose = k === STRANDS - 1, phi = -0.35 + Math.PI * 1.22 * ((k + rnd()) / (STRANDS - 1)), rho = loose ? 1.2 + 0.9 * rnd() : 0.9 + 0.36 * rnd()
    const twist = (rnd() - 0.5) * 1.6, fx = (rnd() - 0.5) * (loose ? 2.2 : 1.7), fy = (rnd() - 0.2) * (loose ? 1.6 : 1.1), end = 0.80 + 0.24 * rnd(), wave = loose ? 1.1 : 0.30, beat = 5 + 5 * rnd(), phase = rnd() * 6.3, hue = rnd(), half = (loose ? 0.00020 : 0.00040) * (0.75 + 0.5 * rnd()), w = wide[l] * 1e-6
    for (let i = 0; i < POINTS; i++, s++) {
      const u = i / (POINTS - 1), t = u * end * (R - 1), r0 = Math.min(R - 2, Math.floor(t)), h = t - r0
      const a = (l * R + r0) * 3, pr = profile(Math.min(1, u * end)) * 0.72 + 0.3 * (1 - u), an = phi + twist * u, fray = u * u
      const ox = Math.cos(an) * rho * pr + fx * fray * 0.6 + wave * u * Math.sin(u * beat + phase), oy = Math.sin(an) * rho * pr * 0.62 + fy * fray * 0.45 + wave * 0.5 * u * Math.cos(u * beat + phase)
      for (let e = 0; e < 3; e++) {
        const X = (fx3[a + e] * (1 - h) + fx3[a + 3 + e] * h) / 127, Y = (fy3[a + e] * (1 - h) + fy3[a + 3 + e] * h) / 127
        p[s * 3 + e] = line[a + e] + (line[a + 3 + e] - line[a + e]) * h + (X * ox + Y * oy) * w
        out[s * 3 + e] = X * Math.cos(an) * 0.6 + Y * Math.sin(an)
      }
      thick[s] = half * (1 - 0.82 * u ** 2.2)
      mark.set([hue, u * end], s * 2)
      colour.set([255, Math.min(255, (open[l * R + r0] * (1 - h) + open[l * R + r0 + 1] * h) * 0.75 + 70), Math.min(255, shade[l] * (0.8 + 0.45 * hue))], s * 3)
    }
  }
  return { mass, hairs: ribbons(POINTS, p, out, thick, mark, colour), points: POINTS }
}
