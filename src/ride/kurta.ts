import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, type Texture, Vector3 } from 'three'

type V3 = [number, number, number]

/** Band collar and buttoned panel of his first kurta. Shapes were measured on the boy's own neck and chest. */
export function createKurta({ band, bib }: { band: [V3, V3][]; bib: V3[][] }, env: Texture) {
  const root = new Group()
  const cloth = new MeshStandardMaterial({ color: new Color(0.72, 0.665, 0.555), roughness: 0.9, side: DoubleSide, envMap: env })
  const surface = (rows: Vector3[][]) => {
    const W = rows[0].length, at: number[] = [], index: number[] = []
    rows.forEach((row) => row.forEach((v) => at.push(v.x, v.y, v.z)))
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < W - 1; j++) {
      const a = i * W + j
      index.push(a, a + W, a + 1, a + 1, a + W, a + W + 1)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const m = new Mesh(g, cloth)
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    root.add(m)
  }
  // The band has thickness: up the outside, over a rounded edge, down the inside.
  const c = band.reduce((s, [a]) => s.add(new Vector3(...a)), new Vector3()).divideScalar(band.length)
  surface(band.map(([a, b]) => {
    const lo = new Vector3(...a), hi = new Vector3(...b), out = lo.clone().sub(c).setY(0).normalize()
    const p = (t: number, o: number) => lo.clone().lerp(hi, t).addScaledVector(out, o)
    return [p(0, 0.004), p(0.5, 0.0045), p(0.94, 0.004), p(1.03, 0.0015), p(0.96, -0.0015), p(0.2, -0.002)]
  }))
  const at = bib.map((row) => row.map((v) => new Vector3(...v)))
  surface(at)
  // Raised button strip down the middle, with four buttons.
  const strip = at.map((row) => [3.3, 3.5, 5, 6.5, 6.7].map((x, i) => {
    const k = Math.floor(x), v = row[k].clone().lerp(row[k + 1], x - k)
    v.z += i % 4 ? 0.0032 : 0
    return v
  }))
  surface(strip)
  const bead = new SphereGeometry(0.0062, 14, 8)
  const shell = new MeshStandardMaterial({ color: new Color(0.62, 0.53, 0.4), roughness: 0.45, envMap: env })
  for (const i of [2, 5, 8, 11]) {
    const m = new Mesh(bead, shell)
    m.position.copy(strip[i][2])
    m.scale.set(1, 1, 0.4)
    m.frustumCulled = false
    root.add(m)
  }
  return { root, materials: [cloth, shell] }
}
