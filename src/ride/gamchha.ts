import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3, type Texture } from 'three'
import { lerp, smooth } from './track'

/** Handloom check: cream cotton, red lines, a broad red border at each end. */
function check() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = '#f3ead6'
  g.fillRect(0, 0, 256, 1024)
  g.globalAlpha = 0.82
  g.fillStyle = '#b3152b'
  for (let x = 12; x < 256; x += 32) g.fillRect(x, 0, 11, 1024)
  for (let y = 12; y < 1024; y += 32) g.fillRect(0, y, 256, 11)
  g.globalAlpha = 1
  for (const x of [0, 238]) g.fillRect(x, 0, 18, 1024)
  g.fillRect(0, 900, 256, 70)
  g.fillStyle = '#f3ead6'
  for (const y of [912, 950]) g.fillRect(0, y, 256, 7)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 8
  return t
}

const AROUND = 56, SIDES = 14, LONG = 22, WIDE = 9

/** A gamchha round the neck, its two ends flying behind. `neck` is the resting neck joint of the full-size body. */
export function createGamchha(neck: Vector3, env: Texture) {
  const root = new Group()
  const cloth = new MeshStandardMaterial({ map: check(), roughness: 0.92, side: DoubleSide, envMap: env, envMapIntensity: 0.4 })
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
    const cx = Math.sin(a) * 0.102, cz = z0 + Math.cos(a) * 0.094 + f * 0.030, cy = y0 + lerp(0.026, -0.060, f * f)
    for (let j = 0; j <= SIDES; j++) {
      const b = (j / SIDES) * Math.PI * 2
      const fold = 1 + 0.13 * Math.cos(3 * b + 2.2 * a) + 0.07 * Math.cos(5 * b - 3 * a)
      const out = Math.cos(b) * 0.028 * fold, up = Math.sin(b) * 0.033 * fold
      p.setXYZ(i * (SIDES + 1) + j, cx + Math.sin(a) * out, cy + up - 0.35 * out, cz + Math.cos(a) * out)
      uv.setXY(i * (SIDES + 1) + j, (j / SIDES) * 1.0, (i / AROUND) * 0.62)
    }
  }
  loop.computeVertexNormals()

  const ends = [{ x: 0.034, long: 0.62, lag: 0 }, { x: -0.03, long: 0.5, lag: 1.9 }].map((o) => ({ ...o, g: grid(LONG + 1, WIDE + 1) }))
  for (const { g } of ends) for (let i = 0; i <= LONG; i++) for (let j = 0; j <= WIDE; j++) g.attributes.uv.setXY(i * (WIDE + 1) + j, j / WIDE, 0.1 + (0.86 * (LONG - i)) / LONG)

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
          const sway = Math.sin(s * 5.2 - beat + lag) * 0.05 * s * (0.4 + wind)
          const rise = Math.sin(s * 6.4 - beat * 1.13 + lag) * 0.046 * s * (0.5 + wind)
          const w = lerp(0.032, 0.082, smooth(0, 0.5, s))
          for (let j = 0; j <= WIDE; j++) {
            const e = (j / WIDE) * 2 - 1
            const pleat = Math.cos(e * 7 + lag) * 0.011 * (1 - 0.65 * s)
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
