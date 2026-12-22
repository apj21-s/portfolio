import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3, type Texture } from 'three'
import { lerp, smooth } from './track'

/** Light crimson wool: a fine weave, two thin cream lines near each end, and a fringe. */
function weave() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = '#a10f26'
  g.fillRect(0, 0, 256, 1000)
  for (let y = 0; y < 1000; y += 4) { g.fillStyle = `rgba(${y % 8 ? '255,120,120' : '40,0,8'},0.10)`; g.fillRect(0, y, 256, 2) }
  for (let x = 0; x < 256; x += 4) { g.fillStyle = `rgba(${x % 8 ? '255,120,120' : '40,0,8'},0.08)`; g.fillRect(x, 0, 2, 1000) }
  g.fillStyle = '#efe3cb'
  g.fillRect(0, 868, 256, 7)
  g.fillRect(0, 886, 256, 3)
  // Fringe: cut away the gaps between the threads.
  g.globalCompositeOperation = 'destination-out'
  for (let x = 0; x < 256; x += 13) g.fillRect(x + 7, 948, 6, 76)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = RepeatWrapping
  t.anisotropy = 8
  return t
}

const AROUND = 56, SIDES = 14, LONG = 30, WIDE = 10

/** A long scarf round the neck, its two ends flying behind. `neck` is the resting neck joint of the full-size body. */
export function createScarf(neck: Vector3, env: Texture) {
  const root = new Group()
  const cloth = new MeshStandardMaterial({ map: weave(), roughness: 0.86, side: DoubleSide, envMap: env, envMapIntensity: 0.5, alphaTest: 0.5 })
  const grid = (a: number, b: number) => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(a * b * 3), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(a * b * 2), 2))
    const index: number[] = []
    for (let i = 0; i < a - 1; i++) for (let j = 0; j < b - 1; j++) index.push(i * b + j, i * b + j + 1, (i + 1) * b + j, (i + 1) * b + j, i * b + j + 1, (i + 1) * b + j + 1)
    g.setIndex(index)
    const m = new Mesh(g, cloth)
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    root.add(m)
    return g
  }

  // The loop: a loosely rolled cloth, low on the chest and high at the nape, with soft folds along it.
  const loop = grid(AROUND + 1, SIDES + 1)
  const p = loop.attributes.position, uv = loop.attributes.uv
  const y0 = neck.y - 0.050, z0 = neck.z + 0.016
  for (let i = 0; i <= AROUND; i++) {
    const a = (i / AROUND) * Math.PI * 2 // 0 at the chest
    const f = (1 + Math.cos(a)) / 2
    const cx = Math.sin(a) * 0.098, cz = z0 + Math.cos(a) * 0.090 + f * 0.032, cy = y0 + lerp(0.030, -0.046, f * f)
    for (let j = 0; j <= SIDES; j++) {
      const b = (j / SIDES) * Math.PI * 2
      const fold = 1 + 0.17 * Math.cos(3 * b + 2 * a) + 0.10 * Math.cos(5 * b - 3 * a) + 0.06 * Math.sin(2 * a + 7 * b)
      const out = Math.cos(b) * 0.019 * fold, up = Math.sin(b) * 0.027 * fold
      p.setXYZ(i * (SIDES + 1) + j, cx + Math.sin(a) * out, cy + up - 0.35 * out, cz + Math.cos(a) * out)
      uv.setXY(i * (SIDES + 1) + j, (j / SIDES) * 1.0, 0.12 + (i / AROUND) * 0.6)
    }
  }
  loop.computeVertexNormals()

  const ends = [{ x: 0.030, long: 1.02, lag: 0 }, { x: -0.028, long: 0.78, lag: 1.9 }].map((o) => ({ ...o, g: grid(LONG + 1, WIDE + 1) }))
  for (const { g } of ends) for (let i = 0; i <= LONG; i++) for (let j = 0; j <= WIDE; j++) g.attributes.uv.setXY(i * (WIDE + 1) + j, j / WIDE, 1 - i / LONG)

  return {
    root, cloth,
    /** `shown` unrolls it, `wind` 0 to 1 lifts the ends, `turned` is how far he has ridden. */
    update(shown: number, wind: number, turned: number, time: number) {
      root.visible = shown > 0.01
      if (!root.visible) return
      const beat = time * 5 + turned * 2.2
      for (const { g, x, long, lag } of ends) {
        const q = g.attributes.position
        for (let i = 0; i <= LONG; i++) {
          const s = i / LONG, d = s * long * shown
          const lift = lerp(-0.9, 0.05, wind)
          const sway = Math.sin(s * 6.2 - beat + lag) * 0.085 * s * (0.4 + wind)
          const rise = Math.sin(s * 7.6 - beat * 1.13 + lag) * 0.074 * s * (0.5 + wind)
          const w = lerp(0.030, 0.076, smooth(0, 0.6, s))
          for (let j = 0; j <= WIDE; j++) {
            const e = (j / WIDE) * 2 - 1
            const pleat = Math.cos(e * 7 + lag) * 0.013 * (1 - 0.75 * s)
            q.setXYZ(i * (WIDE + 1) + j,
              x + sway + e * w + x * 1.6 * s,
              y0 + 0.036 + lift * d * (0.35 + 0.65 * s) + rise + pleat + e * 0.03 * Math.sin(s * 4 - beat + lag),
              z0 - 0.098 - d * lerp(0.35, 0.96, wind))
          }
        }
        q.needsUpdate = true
        g.computeVertexNormals()
      }
    },
  }
}
