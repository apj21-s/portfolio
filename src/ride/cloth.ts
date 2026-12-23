import { clamp, lerp, seeded, smooth } from './numbers'

/** Cloth drawn thread by thread, as plain pixels, so it can be done beside the page (see aside.ts). */
export interface Woven { size: number; pages: Uint8Array[] }
/** Pictures are kept bottom row first. */
const turned = (n: number, x: number, y: number) => ((n - 1 - y) * n + x) * 4
const byte = (v: number) => Math.round(Math.max(0, Math.min(255, v)))

/** Heathered wool in a check of charcoal and beige, a thin diamond in every beige square. Drawn stitch by stitch: colour, and the relief of the yarn. */
export function check(): Woven {
  const N = 640, PX = 8, ST = N / PX, HALF = ST / 2
  const r = seeded(11)
  const stitch = Float32Array.from({ length: ST * ST }, r), slip = Int32Array.from({ length: N / 2 }, () => r() * N), fibre = Float32Array.from({ length: (N / 2) * 64 }, r)
  // Each yarn is spun from a dark and a pale wool.
  const yarn = [[[36, 34, 33], [92, 89, 87]], [[128, 111, 87], [198, 181, 152]]]
  const paint = new Uint8Array(N * N * 4), relief = new Uint8Array(N * N * 4), high = new Float32Array(N * N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const sx = (x / PX) | 0, sy = (y / PX) | 0, k = y * N + x
    const u = (sx % HALF) + 0.5 - HALF / 2, v = (sy % HALF) + 0.5 - HALF / 2
    const beige = sx < HALF === sy < HALF && Math.abs(Math.abs(u) + Math.abs(v) - HALF * 0.45) > 0.75
    // Hairs run along the yarn, each column shifted by its own amount.
    const hair = fibre[(x >> 1) * 64 + ((((y + slip[x >> 1]) % N) / 10) | 0)], one = stitch[sy * ST + sx]
    const [dark, pale] = yarn[beige ? 1 : 0], t = clamp(0.16 + 0.40 * hair + 0.34 * one)
    const back = Math.sin(((x % PX) + 0.5) / PX * Math.PI)
    for (let c = 0; c < 3; c++) paint[turned(N, x, y) + c] = byte(lerp(dark[c], pale[c], t) * (0.84 + 0.16 * back))
    paint[turned(N, x, y) + 3] = 255
    high[k] = back * 0.9 + Math.sin((((y + (sx % 2) * 4) % PX) + 0.5) / PX * Math.PI) * 0.6 + hair * 0.7 + one * 0.6
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = high[y * N + ((x + 1) % N)] - high[y * N + ((x + N - 1) % N)], dy = high[((y + 1) % N) * N + x] - high[((y + N - 1) % N) * N + x]
    relief.set([byte(128 - dx * 62), byte(128 + dy * 62), 235, 255], turned(N, x, y))
  }
  return { size: N, pages: [paint, relief] }
}

/** Slub cord: soft ribs down the cloth, each of its own width, with thick and thin places in the yarn. Red and green hold the slope, blue how high a place lies. */
export function cord(): Woven {
  const N = 512, RIBS = 13, r = seeded(23), high = new Float32Array(N * N)
  const wide = Array.from({ length: RIBS }, () => 0.7 + 0.6 * r()), all = wide.reduce((a, b) => a + b), edge = wide.map((_, i) => wide.slice(0, i).reduce((a, b) => a + b, 0) / all)
  const KNOTS = 18, knot = Float32Array.from({ length: RIBS * KNOTS }, r), twist = Float32Array.from({ length: N }, r), lie = Array.from({ length: RIBS }, () => r() * 6.283)
  const round = (v: number) => v * v * (3 - 2 * v)
  for (let y = 0; y < N; y++) {
    const t = (y / N) * KNOTS, row = Math.floor(t), f = round(t - row)
    for (let x = 0; x < N; x++) {
      const at = (x / N + 0.0035 * Math.sin((y / N) * 6.283 * 2 + (x / N) * 6.283) + 1) % 1
      let i = RIBS - 1
      while (edge[i] > at) i--
      const u = ((at - edge[i]) * all) / wide[i], slub = lerp(knot[i * KNOTS + row], knot[i * KNOTS + ((row + 1) % KNOTS)], f)
      // The rib, the weft that binds it every few threads, and the fibres.
      const back = Math.pow(Math.sin(Math.PI * u), 0.75) * (0.62 + 0.55 * slub)
      high[y * N + x] = back * (0.90 + 0.10 * Math.cos((y / N) * 6.283 * 44 + (i % 2) * 3.14 + lie[i] * 0.3)) + 0.05 * twist[(x * 3 + y * 7) % N] * back
    }
  }
  const relief = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, dx = high[y * N + ((x + 1) % N)] - high[y * N + ((x + N - 1) % N)], dy = high[((y + 1) % N) * N + x] - high[((y + N - 1) % N) * N + x]
    relief.set([byte(128 - dx * 520), byte(128 + dy * 520), byte(255 * smooth(0, 1.05, high[k])), 255], turned(N, x, y))
  }
  return { size: N, pages: [relief] }
}
