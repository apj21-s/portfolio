import { BufferAttribute, type BufferGeometry, type Camera, type InstancedMesh, type Matrix4, type Mesh, type Object3D, type OrthographicCamera, type SkinnedMesh, Vector2, Vector3, type WebGLRenderer } from 'three'

/**
 * Far away, a triangle of his hair or of his shoes is smaller than a pixel, yet it costs as much as a large one.
 * Each model therefore keeps coarser sets of triangles behind its fine one, over the same corners. The finest set
 * whose missing detail could be seen is drawn; shadows take the set that fits the shadow map.
 */
interface Level { cell: number; start: number; count: number }
const sets = new WeakMap<BufferGeometry, Level[]>()
const waiting: Generator[] = []

/** Corners in the same small cube that face the same way become one. `apart` keeps corners with different values from joining. */
function* coarser(g: BufferGeometry, cells: () => number[], apart?: string) {
  if (sets.has(g)) return
  const at = g.attributes.position, way = g.attributes.normal, other = apart ? g.attributes[apart] : null
  const fine = Uint32Array.from(g.index!.array), out: Uint32Array[] = [fine], levels: Level[] = [{ cell: 0, start: 0, count: fine.length }]
  const to = new Uint32Array(at.count)
  let start = fine.length
  for (const cell of cells()) {
    yield
    const seen = new Map<number, number>()
    for (let i = 0; i < at.count; i++) {
      const x = way.getX(i), y = way.getY(i), z = way.getZ(i), ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z)
      const face = ax > ay && ax > az ? (x > 0 ? 0 : 1) : ay > az ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5
      const c = (v: number) => (Math.floor(v / cell) + 4096) & 8191
      const key = (((c(at.getX(i)) * 8192 + c(at.getY(i))) * 8192 + c(at.getZ(i))) * 8 + face) * 32 + (other ? other.getX(i) % 32 : 0)
      const first = seen.get(key)
      if (first === undefined) seen.set(key, i)
      to[i] = first ?? i
    }
    const some = new Uint32Array(fine.length)
    let n = 0
    for (let i = 0; i < fine.length; i += 3) {
      const a = to[fine[i]], b = to[fine[i + 1]], c = to[fine[i + 2]]
      if (a === b || b === c || a === c) continue
      some[n++] = a; some[n++] = b; some[n++] = c
    }
    out.push(some.subarray(0, n))
    levels.push({ cell, start, count: n })
    start += n
  }
  const all = at.count > 65535 ? new Uint32Array(start) : new Uint16Array(start)
  out.forEach((part, i) => all.set(part, levels[i].start))
  g.setIndex(new BufferAttribute(all, 1))
  g.setDrawRange(0, fine.length)
  sets.set(g, levels)
}

const spread = (m: Matrix4) => m.getMaxScaleOnAxis()
/** How many metres on the planet one unit of the model is. */
function metres(o: Object3D) {
  const s = o as SkinnedMesh
  return s.isSkinnedMesh ? spread(s.skeleton.bones[0].matrixWorld) * spread(s.skeleton.boneInverses[0]) * spread(s.bindMatrix) : spread(o.matrixWorld)
}

const size = new Vector2(), eye = new Vector3(), here = new Vector3()
/** `place` says where the thing is when its own matrix does not. The coarse sets are worked out later, step by step, by `lighter()`. */
export function lighten(mesh: Mesh | InstancedMesh, { cells = [0.004, 0.0065, 0.01, 0.016, 0.026], place, apart }: { cells?: number[]; place?: Vector3; apart?: string } = {}) {
  const g = mesh.geometry
  if (!g.index || g.index.count < 3000) return
  const pick = (seen: number) => {
    const levels = sets.get(g)
    if (!levels) return
    let best = levels[0]
    for (const l of levels) if (l.cell * seen <= 1) best = l
    g.setDrawRange(best.start, best.count)
  }
  const drawn = mesh.onBeforeRender, cast = mesh.onBeforeShadow
  mesh.onBeforeRender = function (...a) {
    const [renderer, , camera] = a as unknown as [WebGLRenderer, unknown, Camera]
    const from = place ?? here.setFromMatrixPosition(((mesh as SkinnedMesh).skeleton?.bones[0] ?? mesh).matrixWorld)
    const far = Math.max(0.1, from.distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)) - 0.7)
    pick((metres(mesh) * renderer.getDrawingBufferSize(size).y * camera.projectionMatrix.elements[5]) / (2 * far) / 1.9)
    drawn.apply(this, a)
  }
  mesh.onBeforeShadow = function (...a) {
    const lens = (a as unknown as unknown[])[3] as OrthographicCamera
    pick((metres(mesh) * 1536) / (lens.right - lens.left) / 1.5)
    cast.apply(this, a)
  }
  waiting.push(coarser(g, () => cells.map((c) => c / metres(mesh)), apart))
}
/** Works out one more coarse set. False when nothing is waiting. */
export function lighter() {
  if (!waiting.length) return false
  if (waiting[0].next().done) waiting.shift()
  return true
}
