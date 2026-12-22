import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Euler,
  IcosahedronGeometry, Material, Matrix4, Mesh, MeshLambertMaterial, Quaternion, SRGBColorSpace, TubeGeometry, Vector3,
  CatmullRomCurve3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { detailMaterial, layerId, type Layer } from './surface'

type V3 = [number, number, number]
export const solid = detailMaterial()

/** Collects coloured primitives and merges them, so each landmark costs one draw call. */
export class Kit {
  private parts: BufferGeometry[] = []
  private layer = -1
  private scale = 1
  private spin = false

  /** Photographed material for the parts that follow. `scale` is texture repeats per metre; none means plain paint. */
  of(layer?: Layer, scale = 0.6, spin = false) {
    this.layer = layer ? layerId(layer) : -1
    this.scale = scale
    this.spin = spin
    return this
  }

  add(geometry: BufferGeometry, color: number | string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 | number = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale)
    if (!g.attributes.normal) g.computeVertexNormals()
    // Box projection in the part's own space, so grain follows each plank and column.
    const n0 = g.attributes.position.count
    const at0 = g.attributes.position
    const nm = g.attributes.normal
    const metre = new Float32Array(n0 * 2)
    const layers = new Float32Array(n0).fill(this.layer)
    const shift = (this.parts.length * 0.377) % 1
    for (let i = 0; i < n0; i += 3) {
      const ax = Math.abs(nm.getX(i) + nm.getX(i + 1) + nm.getX(i + 2)), ay = Math.abs(nm.getY(i) + nm.getY(i + 1) + nm.getY(i + 2)), az = Math.abs(nm.getZ(i) + nm.getZ(i + 1) + nm.getZ(i + 2))
      for (let j = i; j < i + 3; j++) {
        const x = at0.getX(j) * s.x, y = at0.getY(j) * s.y, z = at0.getZ(j) * s.z
        const [a, b] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y]
        metre.set(this.spin ? [b * this.scale + shift, a * this.scale + shift] : [a * this.scale + shift, b * this.scale + shift], j * 2)
      }
    }
    g.setAttribute('metre', new BufferAttribute(metre, 2))
    g.setAttribute('layer', new BufferAttribute(layers, 1))
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), s))
    const c = new Color(color)
    const count = g.attributes.position.count
    const rgb = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) rgb.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new BufferAttribute(rgb, 3))
    this.parts.push(g)
    return this
  }
  box(size: V3, color: number | string, at?: V3, turn?: V3) {
    return this.add(new BoxGeometry(...size), color, at, turn)
  }
  rod(a: V3, b: V3, r: number, color: number | string, sides = 6) {
    const from = new Vector3(...a)
    const to = new Vector3(...b)
    const dir = to.clone().sub(from)
    const g = new CylinderGeometry(r, r, dir.length(), sides)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize()))
    const mid = from.add(to).multiplyScalar(0.5)
    return this.add(g, color, [mid.x, mid.y, mid.z])
  }
  drum(top: number, bottom: number, h: number, color: number | string, at?: V3, turn?: V3, sides = 14) {
    return this.add(new CylinderGeometry(top, bottom, h, sides), color, at, turn)
  }
  ball(r: number, color: number | string, at?: V3, scale?: V3 | number, detail = 1) {
    return this.add(new IcosahedronGeometry(r, detail), color, at, [0, 0, 0], scale)
  }
  tube(points: V3[], r: number, color: number | string, segments = 24, sides = 6) {
    const path = new CatmullRomCurve3(points.map((q) => new Vector3(...q)))
    return this.add(new TubeGeometry(path, segments, r, sides), color)
  }
  /** `settle` darkens the lowest metre a little, so objects sit on the ground instead of floating. */
  geometry(settle = 0) {
    const g = mergeGeometries(this.parts)!
    if (settle) {
      const y = g.attributes.position
      const c = g.attributes.color
      for (let i = 0; i < y.count; i++) {
        const t = Math.max(0, Math.min(1, y.getY(i) / settle))
        const k = 0.5 + 0.5 * t * (2 - t)
        c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k)
      }
    }
    return g
  }
  mesh(material: Material = solid, settle = 0) {
    return shadowed(new Mesh(this.geometry(settle), material))
  }
}

export const capsule = (r: number, color: number) =>
  new Mesh(new CapsuleGeometry(r, 1, 3, 8), new MeshLambertMaterial({ color }))

export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Small repeatable random generator, so the world is the same on every visit. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shadowed<T extends Mesh>(m: T) {
  m.castShadow = m.receiveShadow = true
  return m
}
