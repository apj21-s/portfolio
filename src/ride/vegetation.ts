import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type Material, type Texture } from 'three'
import { Kit, seeded, solid } from './kit'
import { clamp, frame, lerp, normalAt, pAt, roadDistance, smooth, window4 } from './track'
import { grassAt, heightAt, ponds, type Patch } from './terrain'

interface Shape { v: number[][]; i: number[][] }
interface Nature { trees: (Shape & { clusters: number[][]; r: number })[]; rocks: Shape[] }
let nature: Nature
let sheet: Texture
export async function loadVegetation(base: string) {
  const [n, t] = await Promise.all([fetch(`${base}ride/nature.json`).then((r) => r.json()), new TextureLoader().loadAsync(`${base}ride/foliage.webp`)])
  nature = n
  sheet = t
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
}
export type { CanvasTexture }

const wind = { value: 0 }
/** Leaves share one sheet. Their normals follow the crown, not the card, so a crown shades like a volume. */
function leafMaterial() {
  const m = new MeshLambertMaterial({ map: sheet, vertexColors: true, alphaTest: 0.42, side: DoubleSide, alphaToCoverage: true })
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway; uniform float wind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 seat = instanceMatrix[3].xyz;
          float gust = sin(wind * 1.3 + dot(seat, vec3(.5, .3, .4))) + .5 * sin(wind * 3.1 + dot(seat, vec3(1.7, 1.1, 2.3)) + position.y);
          transformed.xz += vec2(gust, gust * .6) * sway;
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 stepX = dFdx(vMapUv) * vec2(2048., 1024.), stepY = dFdy(vMapUv) * vec2(2048., 1024.);
        float level = max(0., .5 * log2(max(dot(stepX, stepX), dot(stepY, stepY)) + 1e-6));
        diffuseColor.a *= 1. + level * .32; // keeps crowns full when they are far away`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  return m
}

/** Collects textured cards. `cell` is the position on the leaf sheet. */
class Cards {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  sway: number[] = []
  index: number[] = []
  quad(cell: number, corners: Vector3[], normal: (v: Vector3) => Vector3, tone: (v: Vector3) => number, sway: (v: Vector3) => number, span: [number, number] = [0, 1]) {
    const base = this.pos.length / 3
    const u0 = (cell % 4) / 4, v0 = 1 - (Math.floor(cell / 4) + 1) / 2
    const st = [[0.004, span[0]], [0.996, span[0]], [0.996, span[1]], [0.004, span[1]]]
    corners.forEach((c, k) => {
      this.pos.push(c.x, c.y, c.z)
      const n = normal(c)
      this.nor.push(n.x, n.y, n.z)
      this.uv.push(u0 + st[k][0] / 4, v0 + (0.004 + st[k][1] * 0.99) / 2)
      const t = tone(c)
      this.col.push(t, t, t)
      this.sway.push(sway(c))
    })
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    g.setAttribute('sway', new BufferAttribute(new Float32Array(this.sway), 1))
    g.setIndex(this.index)
    return g
  }
}
const mesh3 = (s: Shape) => {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(s.v.flatMap(([x, y, z]) => [x, z, -y])), 3))
  g.setIndex(s.i.flat())
  g.computeVertexNormals()
  return g
}

function tree(kind: number) {
  const t = nature.trees[kind]
  const r = seeded(31 + kind)
  const c = new Cards()
  const pts = t.clusters.map(([x, y, z]) => new Vector3(x, z, -y))
  const mid = pts.reduce((a, b) => a.add(b), new Vector3()).multiplyScalar(1 / pts.length)
  const reach = Math.max(...pts.map((q) => q.distanceTo(mid)))
  const low = mid.clone().setY(mid.y - reach * 0.55)
  for (const q of pts) {
    const yaw = r() * Math.PI
    for (let k = 0; k < 2; k++) {
      const turnTo = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw + k * 1.57).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (r() - 0.5) * 0.9)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), r() * 6.28))
      const s = t.r * (0.98 + r() * 0.3)
      const corners = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => new Vector3(a, b, 0).applyQuaternion(turnTo).add(q))
      c.quad(kind, corners, (v) => v.clone().sub(low).normalize(), (v) => clamp(0.55 + 0.95 * (v.distanceTo(mid) / reach) + (v.y - mid.y) * 0.2, 0.45, 1.9), (v) => 0.012 * v.y)
    }
  }
  const trunk = new Kit().of('rock', 0.9).add(mesh3(t), kind ? 0x8a7a66 : 0x7a6a54).geometry(0.8)
  return { leaves: c.geometry(), trunk }
}
function palm() {
  const k = new Kit().of('wood', 0.8, true)
  const path: [number, number, number][] = [[0, -0.3, 0], [0.1, 0.8, 0], [0.3, 1.9, 0.04], [0.62, 3.0, 0.08], [0.8, 3.55, 0.1]]
  k.tube(path, 0.1, 0x94836c, 14, 8)
  for (let i = 0; i < 6; i++) k.ball(0.085, 0x8a7a3c, [0.8 + Math.cos(i) * 0.13, 3.46, 0.1 + Math.sin(i) * 0.13], [1, 1.2, 1])
  const c = new Cards()
  const top = new Vector3(0.8, 3.58, 0.1)
  const r = seeded(8)
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4
    const lift = 1.05 - (i / 17) * 1.25 // young fronds stand, old ones hang
    const len = 1.75 + r() * 0.35
    const out = new Vector3(Math.cos(a), 0, Math.sin(a))
    const wide = new Vector3(-out.z, 0, out.x)
    const spine = (u: number) => top.clone().addScaledVector(out, len * u * Math.cos(lift * (1 - u * 0.5)) * (1 - 0.12 * u)).add(new Vector3(0, len * (Math.sin(lift) * u - 0.62 * u * u), 0))
    const N = 5
    for (let j = 0; j < N; j++) for (const side of [-1, 1]) {
      const u0 = j / N, u1 = (j + 1) / N
      const w = 0.62
      const droop = (u: number) => new Vector3(0, -0.2 - 0.12 * u, 0)
      const a0 = spine(u0), a1 = spine(u1)
      const b0 = a0.clone().addScaledVector(wide, side * w).add(droop(u0)), b1 = a1.clone().addScaledVector(wide, side * w).add(droop(u1))
      const base = c.pos.length / 3
      for (const [q, su, sv] of [[a0, 0.5, u0], [b0, side > 0 ? 1 : 0, u0], [b1, side > 0 ? 1 : 0, u1], [a1, 0.5, u1]] as [Vector3, number, number][]) {
        c.pos.push(q.x, q.y, q.z)
        const n = q.clone().sub(top).setY(0).multiplyScalar(0.35).add(new Vector3(0, 1, 0)).normalize()
        c.nor.push(n.x, n.y, n.z)
        c.uv.push((2 + 0.004 + su * 0.992) / 4, 0.5 + (0.004 + sv * 0.99) / 2)
        const t = 0.62 + 0.45 * sv + lift * 0.12
        c.col.push(t * (lift < 0 ? 1.12 : 1), t, t * 0.95)
        c.sway.push(0.012 * q.y + 0.03 * sv)
      }
      c.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  return { leaves: c.geometry(), trunk: k.geometry(0.8) }
}
/** Upright crossed cards: grass, shrubs, ferns, kash. */
function tuft(cell: number, w: number, h: number, planes: number, sway: number, sink = 0.04) {
  const c = new Cards()
  for (let i = 0; i < planes; i++) {
    const a = (i / planes) * Math.PI + 0.3
    const x = (Math.cos(a) * w) / 2, z = (Math.sin(a) * w) / 2
    c.quad(cell, [new Vector3(-x, -sink, -z), new Vector3(x, -sink, z), new Vector3(x, h, z), new Vector3(-x, h, -z)], (v) => new Vector3(v.x * 0.5, 1, v.z * 0.5).normalize(), (v) => (v.y > 0 ? 1.12 : 0.5), (v) => (v.y > 0 ? sway : 0))
  }
  return c.geometry()
}

interface Seed { rank: number; n: Vector3; h: number; q: Quaternion; s: number; from: number; tint: Color }
interface Prop { meshes: InstancedMesh[]; seeds: Seed[]; tall: number }

export function createVegetation(planet: Group, patches: Patch[], keep: (t: number, lat: number, n: Vector3) => boolean) {
  const props: Prop[] = []
  const leaf = leafMaterial()
  const random = seeded(21)
  const patchAt = patches.map(([a, b, r]) => ({ n: normalAt(a, b), r }))
  const within = (a: Vector3, b: Vector3, angle: number) => a.dot(b) > Math.cos(angle)
  const pondAt = ponds.map(([a, b, r]) => ({ n: normalAt(a, b), r }))
  const scatter = (shapes: [BufferGeometry, Material][], count: number, min: number, max: number, size: [number, number], tall: number, o: { gap?: number; grass?: boolean; tint?: [number, number]; bias?: number; shadow?: boolean } = {}) => {
    const seeds: Seed[] = []
    const gap = Math.cos(o.gap ?? 0)
    let guard = 0
    while (seeds.length < count && guard++ < count * 30 + 2000) {
      const t = 0.5 + random() * 5.75
      const lat = (random() < 0.5 ? -1 : 1) * lerp(min, max, random() ** (o.bias ?? 1.25))
      const n = normalAt(t, lat)
      if (Math.abs(roadDistance(n)) < min || !keep(t, lat, n)) continue
      if (patchAt.some((p) => within(p.n, n, p.r + (tall > 1 ? 0.06 : -0.02)))) continue
      if (pondAt.some((p) => within(p.n, n, p.r * 1.02))) continue
      if (o.grass && grassAt(n) < 0.45 + random() * 0.2) continue
      if (o.gap && seeds.some((s) => s.n.dot(n) > gap)) continue
      const q = frame(t, lat).quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), random() * 6.28))
      const g = lerp(...(o.tint ?? [0.82, 1.12]), random())
      seeds.push({ n, h: heightAt(n), q, s: lerp(size[0], size[1], random()), from: pAt(t) - 0.004 + random() * 0.004, rank: random(), tint: new Color(g * lerp(0.94, 1.14, random()), g, g * 0.94) })
    }
    const meshes = shapes.map(([g, m]) => {
      const mesh = new InstancedMesh(g, m, seeds.length)
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(seeds.length * 3), 3)
      mesh.frustumCulled = false
      mesh.castShadow = o.shadow !== false
      mesh.receiveShadow = true
      planet.add(mesh)
      return mesh
    })
    props.push({ meshes, seeds, tall })
  }
  const a = tree(0), b = tree(1), p = palm()
  scatter([[a.leaves, leaf], [a.trunk, solid]], 46, 0.27, 1.4, [0.62, 1.0], 3.4, { gap: 0.13 })
  scatter([[b.leaves, leaf], [b.trunk, solid]], 26, 0.27, 1.35, [0.8, 1.15], 3, { gap: 0.15 })
  scatter([[p.leaves, leaf], [p.trunk, solid]], 26, 0.2, 1.15, [0.72, 1.05], 4, { gap: 0.1 })
  scatter([[tuft(5, 0.8, 0.8, 3, 0.02), leaf]], 90, 0.15, 1.2, [0.6, 1.35], 0.8, { gap: 0.03, shadow: false })
  scatter([[tuft(6, 0.95, 0.95, 3, 0.02), leaf]], 90, 0.16, 1.3, [0.6, 1.3], 0.9, { gap: 0.03, shadow: false })
  scatter([[tuft(4, 0.8, 0.8, 3, 0.012, 0.12), leaf]], 80, 0.15, 1.2, [0.6, 1.1], 0.5, { gap: 0.03, shadow: false })
  scatter([[tuft(7, 1.15, 1.35, 3, 0.05), leaf]], 84, 0.14, 0.62, [0.7, 1.15], 1.3, { gap: 0.022, tint: [0.78, 0.95], shadow: false })
  scatter([[tuft(3, 0.55, 0.42, 2, 0.03), leaf]], 1700, 0.112, 0.75, [0.55, 1.25], 0.4, { grass: true, bias: 1.5, shadow: false })
  nature.rocks.forEach((s, i) => scatter([[new Kit().of('rock', 0.55).add(mesh3(s), 0xa08a70).geometry(0.25), solid]], [34, 34, 22][i], 0.135, 1.3, i === 2 ? [0.7, 1.9] : [0.25, 0.8], 0.5, { gap: 0.02, tint: [0.75, 1.15] }))

  const m = new Matrix4()
  const pos = new Vector3()
  const scale = new Vector3()
  return {
    /** `eye` is the camera in planet space. Plants beyond the horizon are skipped. */
    update(p: number, R: number, eye: Vector3, time: number) {
      wind.value = time
      const far = eye.length()
      // Fewer plants on the small world, none on the moon, and a drier land after the leap.
      const moon = window4(p, 0.408, 0.42, 0.482, 0.492)
      const grow = clamp(R / 11, 0.5, 1) * (1 - moon)
      const share = lerp(0.42, 1, smooth(5, 9.5, R)) * lerp(1, 0.72, smooth(0.61, 0.65, p))
      const dir = eye.clone().multiplyScalar(1 / far)
      for (const { meshes, seeds, tall } of props) {
        // Horizon angle, widened by how far the plant stands up past it.
        const edge = Math.cos(Math.acos(clamp(R / far)) + Math.acos(clamp(R / (R + tall + 1.2))) + 0.12)
        const small = tall < 0.45 && far - R > 16
        let k = 0
        if (!small) for (const s of seeds) {
          if (p <= s.from || moon > 0.98 || s.rank > share || s.n.dot(dir) < edge) continue
          const g = smooth(s.from, s.from + 0.014, p) * s.s * grow
          pos.copy(s.n).multiplyScalar(R * (1 + s.h) - 0.02)
          m.compose(pos, s.q, scale.setScalar(Math.max(g, 0.001)))
          for (const mesh of meshes) {
            mesh.setMatrixAt(k, m)
            mesh.setColorAt(k, s.tint)
          }
          k++
        }
        for (const mesh of meshes) {
          mesh.count = k
          mesh.visible = k > 0
          mesh.instanceMatrix.needsUpdate = true
          mesh.instanceColor!.needsUpdate = true
        }
      }
    },
  }
}
