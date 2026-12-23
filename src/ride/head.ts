import { BufferAttribute, BufferGeometry, SkinnedMesh, type MeshStandardMaterial } from 'three'

/** Where the grown head ends on his neck: a slanted line from the throat (first z) to the nape, as height by depth. */
export const SEAM = /* glsl */ `float seam(vec3 r) { return r.z < .020 ? mix(1.512, 1.478, clamp((r.z + .05) / .07, 0., 1.)) : r.z < .062 ? mix(1.478, 1.434, (r.z - .020) / .042) : mix(1.434, 1.424, clamp((r.z - .062) / .018, 0., 1.)); }`

/**
 * His grown head from head.bin, fitted to photographs of him; portfolio-assets/scripts/face/headbin.py describes the file.
 * It stands on the neck of `body` and hangs on the same bones. Each point also knows how it moves when he blinks, smiles or lifts his brows.
 */
export function createHead(data: ArrayBuffer, body: SkinnedMesh, material: MeshStandardMaterial) {
  const [points, corners] = new Uint32Array(data, 0, 2), [size, reach] = new Float32Array(data, 8, 2)
  let at = 16
  const next = (bytes: number) => { const from = at; at += Math.ceil(bytes / 4) * 4; return from }
  const g = new BufferGeometry(), place = new Float32Array(points * 3), raw = new Int16Array(data, next(points * 6), points * 3)
  for (let i = 0; i < raw.length; i++) place[i] = (raw[i] / 32767) * size
  g.setAttribute('position', new BufferAttribute(place, 3))
  for (const name of ['blink', 'smile', 'raise']) g.setAttribute(name, new BufferAttribute(new Int16Array(data, next(points * 6), points * 3), 3, true))
  g.setAttribute('uv', new BufferAttribute(new Int16Array(data, next(points * 4), points * 2), 2, true))
  g.setAttribute('normal', new BufferAttribute(new Int8Array(data, next(points * 3), points * 3), 3, true))
  g.setAttribute('color', new BufferAttribute(new Uint8Array(data, next(points * 4), points * 4), 4, true))
  g.setIndex(new BufferAttribute(new Uint16Array(data, next(corners * 2), corners), 1))

  // On the neck it bends exactly as the body does there: each low point borrows the bones of the nearest point of the body.
  const { position, skinIndex, skinWeight, color } = body.geometry.attributes, near: number[] = []
  let top = 0
  for (let i = 0; i < position.count; i++) if (color.getZ(i) > 0.5) { if (position.getY(i) < 1.56) near.push(i); if (position.getY(i) > position.getY(top)) top = i }
  const index = new Uint8Array(points * 4), weight = new Float32Array(points * 4)
  for (let i = 0; i < points; i++) {
    const x = place[i * 3], y = place[i * 3 + 1], z = place[i * 3 + 2]
    let from = top, least = 9
    if (y < 1.54) for (const k of near) { const d = (position.getX(k) - x) ** 2 + (position.getY(k) - y) ** 2 + (position.getZ(k) - z) ** 2; if (d < least) { least = d; from = k } }
    for (let c = 0; c < 4; c++) { index[i * 4 + c] = skinIndex.getComponent(from, c); weight[i * 4 + c] = skinWeight.getComponent(from, c) }
  }
  g.setAttribute('skinIndex', new BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new BufferAttribute(weight, 4))

  const m = new SkinnedMesh(g, material)
  m.name = 'head'
  m.frustumCulled = false
  m.castShadow = m.receiveShadow = true
  m.position.copy(body.position)
  m.quaternion.copy(body.quaternion)
  m.scale.copy(body.scale)
  m.bind(body.skeleton, body.bindMatrix)
  return { mesh: m, reach }
}
