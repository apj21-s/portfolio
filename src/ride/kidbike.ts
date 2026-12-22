import { BoxGeometry, BufferAttribute, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry, type Texture } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type V3 = [number, number, number]
const RED = 0xb8122a, CREAM = 0xf1e7d2, BLACK = 0x1a1b1e, STEEL = 0xc4c9ce

/** Coloured parts merged into one mesh, so each moving piece costs one draw. */
class Parts {
  private list: BufferGeometry[] = []
  add(g: BufferGeometry, color: number, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const q = g.index ? g.toNonIndexed() : g
    q.deleteAttribute('uv')
    q.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...scale)))
    const c = new Color(color)
    const n = q.attributes.position.count
    const rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) rgb.set([c.r, c.g, c.b], i * 3)
    q.setAttribute('color', new BufferAttribute(rgb, 3))
    this.list.push(q)
    return this
  }
  tube(points: V3[], r: number, color: number, steps = 18, sides = 12) {
    return this.add(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, r, sides), color)
  }
  mesh(material: MeshStandardMaterial) {
    const m = new Mesh(mergeGeometries(this.list)!, material)
    m.castShadow = m.receiveShadow = true
    return m
  }
}

export const KID = { wheel: 0.272, rear: -0.5, front: 0.52, head: 0.33 }

/** A first bicycle: fat little wheels, a low red frame, high bars, streamers and training wheels. Shares seat, grips and pedals with the big one. */
export function createKidBike(env: Texture) {
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.05, envMap: env })
  const root = new Group()
  const W = KID.wheel
  const crank: V3 = [0, 0.289, -0.1]

  const frame = new Parts()
    .tube([[0, 0.8, 0.31], [0, 0.6, 0.26], [0, 0.4, 0.09], crank], 0.03, RED, 24)
    .tube([[0, 0.86, 0.3], [0, 0.68, 0.18], [0, 0.55, -0.02], [0, 0.6, -0.2]], 0.024, RED, 24)
    .tube([crank, [0, 0.55, -0.185], [0, 0.8, -0.265]], 0.027, RED)
    .add(new CylinderGeometry(0.036, 0.036, 0.2, 18), RED, [0, 0.8, 0.31], [0.2, 0, 0])
    .add(new CylinderGeometry(0.045, 0.045, 0.1, 18), BLACK, crank, [0, 0, Math.PI / 2])
    .add(new CylinderGeometry(0.016, 0.016, 0.16, 12), STEEL, [0, 0.85, -0.28], [-0.3, 0, 0])
    // Saddle
    .add(new SphereGeometry(0.12, 24, 14), BLACK, [0, 0.905, -0.34], [0.06, 0, 0], [1, 0.36, 0.92])
    .add(new CapsuleGeometry(0.042, 0.15, 6, 16), BLACK, [0, 0.905, -0.2], [Math.PI / 2 + 0.06, 0, 0], [1, 1, 0.8])
    // Chain guard
    .add(new CapsuleGeometry(0.07, 0.36, 8, 20), RED, [0.052, 0.288, -0.29], [Math.PI / 2, 0, 0], [0.16, 1, 1])
    .add(new CapsuleGeometry(0.034, 0.3, 6, 16), CREAM, [0.0645, 0.288, -0.3], [Math.PI / 2, 0, 0], [0.12, 1, 1])
    .add(new BoxGeometry(0.05, 0.034, 0.014), 0xd8201f, [0, 0.545, -0.80], [-0.75, 0, 0])
  for (const s of [1, -1]) {
    frame.tube([[s * 0.03, 0.289, -0.12], [s * 0.062, 0.28, -0.3], [s * 0.062, W, KID.rear]], 0.013, RED)
    frame.tube([[s * 0.02, 0.7, -0.24], [s * 0.062, 0.52, -0.37], [s * 0.062, W, KID.rear]], 0.013, RED)
  }
  const guard = (z: number, from: number, to: number) => {
    const pts: V3[] = []
    for (let i = 0; i <= 14; i++) { const a = from + ((to - from) * i) / 14; pts.push([0, W + Math.sin(a) * (W + 0.045), z + Math.cos(a) * (W + 0.045)]) }
    return new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), 28, 0.05, 10).applyMatrix4(new Matrix4())
  }
  frame.add(guard(KID.rear, 0.55, 2.95), CREAM)
  root.add(frame.mesh(paint))

  const steer = new Group()
  steer.position.z = KID.head
  const z = KID.front - KID.head
  const bars = new Parts()
    .add(new CylinderGeometry(0.018, 0.018, 0.24, 14), STEEL, [0, 0.98, -0.055], [-0.2, 0, 0])
    .tube([[-0.36, 1.137, -0.27], [-0.22, 1.17, -0.17], [-0.13, 1.1, -0.085], [0, 1.075, -0.065], [0.13, 1.1, -0.085], [0.22, 1.17, -0.17], [0.36, 1.137, -0.27]], 0.0135, STEEL, 44)
    .add(new CapsuleGeometry(0.075, 0.05, 8, 18), CREAM, [0, 0.94, 0.03], [0.2, 0, Math.PI / 2], [1, 1, 0.22])
    .add(new SphereGeometry(0.032, 16, 10), STEEL, [-0.17, 1.175, -0.125], [0, 0, 0], [1, 0.72, 1])
  for (const s of [1, -1]) {
    bars.tube([[s * 0.03, 0.72, 0.0], [s * 0.062, 0.6, 0.05], [s * 0.066, 0.42, 0.13], [s * 0.066, W, z]], 0.016, RED)
    bars.add(new CylinderGeometry(0.021, 0.021, 0.115, 14), RED, [s * 0.335, 1.143, -0.254], [0.25 , s * 0.42, Math.PI / 2])
    // Streamers from the grips
    for (let i = 0; i < 5; i++) {
      const a = i - 2
      bars.tube([[s * 0.392, 1.135, -0.29], [s * (0.42 + 0.008 * i), 1.10, -0.32 + a * 0.012], [s * (0.425 + 0.01 * i), 1.0 - 0.012 * i, -0.345 + a * 0.02]], 0.0045, i % 2 ? CREAM : RED, 8, 5)
    }
  }
  bars.add(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const a = 0.35 + (i / 11) * 1.9; return new Vector3(0, W + Math.sin(a) * (W + 0.045), z + Math.cos(a) * (W + 0.045)) })), 24, 0.05, 10), CREAM)
  steer.add(bars.mesh(paint))
  root.add(steer)

  const wheel = () => {
    const w = new Parts()
      .add(new TorusGeometry(W - 0.036, 0.038, 14, 44), BLACK, [0, 0, 0], [0, Math.PI / 2, 0])
      .add(new TorusGeometry(W - 0.078, 0.014, 10, 44), CREAM, [0, 0, 0], [0, Math.PI / 2, 0])
      .add(new CylinderGeometry(0.026, 0.026, 0.1, 14), STEEL, [0, 0, 0], [0, 0, Math.PI / 2])
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      const L = W - 0.09
      w.add(new CylinderGeometry(0.0035, 0.0035, L, 5), STEEL, [(i % 2 ? 1 : -1) * 0.014, (Math.sin(a) * L) / 2, (Math.cos(a) * L) / 2], [Math.PI / 2 - a, 0, 0])
    }
    w.add(new BoxGeometry(0.012, 0.03, 0.05), 0xe8a020, [0.012, 0.11, 0])
    return w.mesh(paint)
  }
  const rear = wheel(), front = wheel()
  rear.position.set(0, W, KID.rear)
  front.position.set(0, W, z)
  root.add(rear)
  steer.add(front)

  const arms = new Parts()
    .add(new CylinderGeometry(0.062, 0.062, 0.01, 24), STEEL, [0.056, 0, 0], [0, 0, Math.PI / 2])
  for (const s of [1, -1]) arms.add(new BoxGeometry(0.016, 0.028, 0.18), STEEL, [s * 0.078, 0, -s * 0.085])
  const turning = arms.mesh(paint)
  turning.position.set(...crank)
  root.add(turning)
  const pedals = [1, -1].map((s) => {
    const p = new Parts().add(new BoxGeometry(0.09, 0.028, 0.075), CREAM, [s * 0.05, 0, 0]).add(new BoxGeometry(0.094, 0.012, 0.079), BLACK, [s * 0.05, 0, 0]).mesh(paint)
    p.position.set(s * 0.082, 0, -s * 0.17)
    turning.add(p)
    return p
  })

  // Training wheels, on arms that fold up and away as he learns.
  const steady = [1, -1].map((s) => {
    const side = new Group()
    side.position.set(s * 0.075, W, KID.rear)
    const t = 0.088
    side.add(new Parts().tube([[0, 0, 0], [s * 0.07, -0.02, 0], [s * 0.12, -0.1, 0], [s * 0.125, t - W, 0]], 0.012, STEEL, 16, 8).mesh(paint))
    const w = new Parts()
      .add(new TorusGeometry(t - 0.02, 0.02, 10, 26), BLACK, [0, 0, 0], [0, Math.PI / 2, 0])
      .add(new CylinderGeometry(t - 0.026, t - 0.026, 0.03, 24), RED, [0, 0, 0], [0, 0, Math.PI / 2])
      .add(new CylinderGeometry(0.016, 0.016, 0.044, 12), CREAM, [0, 0, 0], [0, 0, Math.PI / 2])
      .add(new BoxGeometry(0.034, 0.02, 0.05), CREAM, [0, 0.038, 0])
      .mesh(paint)
    w.position.set(s * 0.148, t - W, 0)
    side.add(w)
    root.add(side)
    return { side, w, s, t }
  })

  return {
    root, material: paint,
    /** Same dials as the big bicycle; `learn` 1 has training wheels down, 0 has none. */
    update(d: number, a: number, turnBars: number, learn: number) {
      rear.rotation.x = front.rotation.x = d / W
      steer.rotation.y = turnBars
      turning.rotation.x = a
      pedals.forEach((p) => (p.rotation.x = -a))
      for (const { side, w, s, t } of steady) {
        side.visible = learn > 0.01
        side.rotation.z = s * (1 - learn) * 1.9
        side.scale.setScalar(0.35 + 0.65 * learn)
        w.rotation.x = d / t
      }
    },
  }
}
