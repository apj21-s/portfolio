import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import { TAU, clamp, lerp, normalAt, roadDistance, smooth } from './track'
import { seeded } from './kit'
import { maps } from './surface'

export const light = {
  sunDir: { value: new Vector3(0.6, 0.5, 0.4) },
  sun: { value: new Color() },
  sky: { value: new Color() },
  ground: { value: new Color() },
  haze: { value: new Color() },
}

const hash = (x: number, y: number, z: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const f = (v: number) => v * v * v * (v * (v * 6 - 15) + 10)
  const u = f(x - i), v = f(y - j), w = f(z - k)
  const a = lerp(lerp(hash(i, j, k), hash(i + 1, j, k), u), lerp(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v)
  const b = lerp(lerp(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), lerp(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v)
  return lerp(a, b, w)
}
const fbm = (n: Vector3, f: number) =>
  0.55 * noise(n.x * f + 9, n.y * f + 9, n.z * f + 9) + 0.3 * noise(n.x * f * 2.1, n.y * f * 2.1 + 5, n.z * f * 2.1) + 0.15 * noise(n.x * f * 4.3 + 2, n.y * f * 4.3, n.z * f * 4.3)
const bell = (x: number, at: number, w: number) => Math.exp(-(((x - at) / w) ** 2))

/** Level, slightly shaded ground under landmarks: [theta, lat, radius in radians, strength]. */
export type Patch = [number, number, number, number]
export const ponds: [number, number, number][] = [[1.44, -0.56, 0.13], [2.78, 0.58, 0.17], [5.72, -0.5, 0.15], [4.5, 0.9, 0.2]]
/** Raised banks of earth and rock, as in a quarry: [theta, lat, radius, height in planet radii]. */
export const banks: [number, number, number, number][] = [
  [0.86, 0.5, 0.26, 0.13], [1.72, 0.62, 0.3, 0.16], [2.32, -0.62, 0.26, 0.13], [3.05, 0.95, 0.3, 0.15],
  [3.95, -0.78, 0.3, 0.16], [5.12, 0.52, 0.26, 0.13], [5.2, -0.68, 0.28, 0.15], [5.95, 0.72, 0.28, 0.14], [1.0, -1.05, 0.3, 0.12],
]
const at3 = <T extends number[]>(list: T[]) => list.map((e) => ({ n: normalAt(e[0], e[1]), r: e[2], s: e[3] ?? 0 }))
const pondAt = at3(ponds), bankAt = at3(banks)
let patchAt: ReturnType<typeof at3> = []
export const setPatches = (p: Patch[]) => (patchAt = at3(p))

/** Height of the living ground at a direction, as a share of the planet's radius. */
export function heightAt(n: Vector3) {
  const d = Math.abs(roadDistance(n))
  const away = smooth(0.105, 0.3, d)
  let h = (fbm(n, 2.6) - 0.46) * 0.14 * away + (fbm(n, 9) - 0.5) * 0.018 * smooth(0.09, 0.16, d)
  for (const b of bankAt) {
    const a = b.n.angleTo(n) / b.r + (fbm(n, 7) - 0.5) * 0.55
    if (a < 1) h += b.s * smooth(1, 0.55, a) * away
  }
  // The road: a shallow bed with a soft shoulder pushed up by years of wheels.
  h += 0.008 * bell(d, 0.098, 0.014) - 0.0035 * bell(d, 0.035, 0.012) - 0.0015 * bell(d, 0.066, 0.01)
  for (const p of patchAt) {
    const a = p.n.angleTo(n)
    if (a < p.r * 1.5) h = lerp(0, h, smooth(p.r * 0.85, p.r * 1.5, a))
  }
  for (const p of pondAt) {
    const a = p.n.angleTo(n) / p.r + (fbm(n, 6) - 0.5) * 0.3
    if (a < 1.5) h = lerp(-0.05, h, smooth(0.72, 1.5, a))
  }
  const t = (Math.atan2(-n.z, n.y) + TAU) % TAU
  const under = smooth(3.76, 3.86, t) * (1 - smooth(4.79, 4.87, t)) * (1 - smooth(0.26, 0.4, d))
  return h * (1 - under) - 0.02 * under
}

/** How grassy the ground is at a direction, 0 to 1. */
export function grassAt(n: Vector3, d = Math.abs(roadDistance(n)), fine = fbm(n, 11)) {
  return smooth(0.42, 0.55, fbm(n, 4.4) + smooth(0.16, 0.5, d) * 0.12) * smooth(0.115, 0.17, d + (fine - 0.5) * 0.06)
}

export function createTerrain() {
  const U = 340
  const V = 170
  const count = (U + 1) * (V + 1)
  const pos = new Float32Array(count * 3)
  const info = new Float32Array(count * 4) // moon height, living height, when life arrives, when green arrives
  const mask = new Float32Array(count * 4) // grass, rock, road, wet
  const tone = new Float32Array(count * 2) // broad light and dark, moon and living
  const random = seeded(4)
  const craters = Array.from({ length: 60 }, (_, i) => {
    const big = i < 22
    return { n: normalAt(random() * TAU, (random() < 0.5 ? -1 : 1) * (0.2 + random() * 1.15)), r: big ? 0.1 + random() * 0.17 : 0.03 + random() * 0.05 }
  })
  const n = new Vector3()
  for (let j = 0; j <= V; j++) {
    const q = (j / V) * 2 - 1
    const lat = Math.sign(q) * Math.abs(q) ** 1.4 * (Math.PI / 2) // denser near the road
    for (let i = 0; i <= U; i++) {
      const k = j * (U + 1) + i
      const t = ((i % U) / U) * TAU
      n.set(Math.sin(lat), Math.cos(lat) * Math.cos(t), -Math.cos(lat) * Math.sin(t))
      n.toArray(pos, k * 3)
      const d = Math.abs(roadDistance(n))
      const rough = fbm(n, 3.2)
      const fine = fbm(n, 11)
      let crater = 0
      let rim = 0
      for (const { n: at, r } of craters) {
        const a = at.angleTo(n) / r
        if (a < 1.7) {
          crater -= (1 - smooth(0.35, 1.02, a)) * r * 0.26
          rim += smooth(0.7, 1, a) * (1 - smooth(1, 1.65, a)) * r * 0.1
        }
      }
      const flat = smooth(0.07, 0.2, d)
      info[k * 4] = (crater + rim + (fine - 0.5) * 0.02) * flat + (rough - 0.5) * 0.06 * smooth(0.1, 0.3, d)
      tone[k * 2] = clamp(0.86 + crater * 3.2 + rim * 11 + (rough - 0.5) * 0.7, 0.5, 1.3)
      const h = heightAt(n)
      info[k * 4 + 1] = h
      // Life arrives in the order he rides the first lap, a little later far from the road.
      const reach = clamp((((t - 0.12 + TAU) % TAU) / TAU) * 0.94 + Math.min(d, 1.2) * 0.05)
      info[k * 4 + 2] = reach * 0.86 + fine * 0.14
      let grass = grassAt(n, d, fine)
      let wet = 0
      for (const p of pondAt) {
        const a = p.n.angleTo(n) / p.r
        wet = Math.max(wet, 1 - smooth(0.8, 1.35, a))
        grass = Math.max(grass, bell(a, 1.45, 0.3) * 0.9)
      }
      let shade = 1
      for (const p of patchAt) {
        const a = p.n.angleTo(n)
        shade *= 1 - p.s * (1 - smooth(p.r * 0.55, p.r * 1.25, a))
        if (a < p.r * 1.2) grass *= smooth(p.r * 0.5, p.r * 1.2, a)
      }
      info[k * 4 + 3] = reach * 0.86 + fine * 0.14
      mask.set([grass, 0, 1 - smooth(0.078, 0.108, d + (fine - 0.5) * 0.03), wet], k * 4)
      tone[k * 2 + 1] = shade * clamp(0.93 + (rough - 0.5) * 0.7 - bell(d, 0.035, 0.01) * 0.13 - bell(d, 0.066, 0.008) * 0.07, 0.6, 1.25)
    }
  }
  const index: number[] = []
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * (U + 1) + i
    const e = a + U + 1
    if ((i + j) % 2) index.push(a, e, a + 1, a + 1, e, e + 1)
    else index.push(a, e + 1, a + 1, a, e, e + 1)
  }
  // Two sets of smooth normals, one for each surface, blended along with the heights.
  const normals = (which: number) => {
    const g = new BufferGeometry()
    const p = new Float32Array(count * 3)
    for (let k = 0; k < count; k++) for (let a = 0; a < 3; a++) p[k * 3 + a] = pos[k * 3 + a] * (1 + info[k * 4 + which])
    g.setAttribute('position', new BufferAttribute(p, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const m = g.attributes.normal as BufferAttribute
    const v = new Vector3()
    const w = new Vector3()
    for (let j = 0; j <= V; j++) {
      const a = j * (U + 1), b = a + U
      v.fromBufferAttribute(m, a).add(w.fromBufferAttribute(m, b)).normalize()
      m.setXYZ(a, v.x, v.y, v.z)
      m.setXYZ(b, v.x, v.y, v.z)
    }
    for (let k = 0; k < count; k++) {
      v.fromArray(pos, k * 3)
      w.fromBufferAttribute(m, k)
      if (w.dot(v) < 0) m.setXYZ(k, -w.x, -w.y, -w.z)
    }
    return m
  }
  const moonNormal = normals(0)
  const lifeNormal = normals(1)
  for (let k = 0; k < count; k++) {
    const slope = 1 - Math.abs(pos[k * 3] * lifeNormal.getX(k) + pos[k * 3 + 1] * lifeNormal.getY(k) + pos[k * 3 + 2] * lifeNormal.getZ(k))
    mask[k * 4 + 1] = smooth(0.09, 0.2, slope)
    mask[k * 4] *= 1 - smooth(0.06, 0.16, slope)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', moonNormal)
  g.setAttribute('lifeNormal', lifeNormal)
  g.setAttribute('info', new BufferAttribute(info, 4))
  g.setAttribute('mask', new BufferAttribute(mask, 4))
  g.setAttribute('tone', new BufferAttribute(tone, 2))
  g.setIndex(index)
  const uniforms = { uLife: { value: 0 }, uGreen: { value: 0 }, haze: light.haze }
  const material = new MeshLambertMaterial()
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, maps)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 lifeNormal; attribute vec4 info, mask; attribute vec2 tone; uniform float uLife, uGreen;
        varying vec4 vMask; varying vec2 vTone; varying vec3 vAt, vWay; varying float vAlive;`)
      .replace('#include <beginnormal_vertex>', `
        vAlive = smoothstep(info.z - .035, info.z + .035, uLife * 1.1 - .05);
        vec3 objectNormal = normalize(mix(normal, lifeNormal, vAlive)); vWay = objectNormal;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position * (1. + mix(info.x, info.y, vAlive));
        vAt = transformed; vTone = tone;
        float green = smoothstep(info.w - .06, info.w + .06, uGreen * 1.12 - .06);
        vMask = vec4(mask.x * green, mask.yzw);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray surfaceMap, reliefMap; uniform vec3 haze; uniform mat3 normalMatrix;
        varying vec4 vMask; varying vec2 vTone; varying vec3 vAt, vWay; varying float vAlive;
        vec3 bend;
        // Two best-facing projections of a layer. Cheaper than three, and seams are hidden by the blend.
        vec4 layerAt(float id, float scale, vec3 px, vec3 py, vec3 n, out vec3 tilt) {
          vec3 a = abs(n); vec3 p = vAt * scale; px *= scale; py *= scale;
          ivec3 hi = a.x > a.y && a.x > a.z ? ivec3(0,1,2) : a.y > a.z ? ivec3(1,2,0) : ivec3(2,0,1);
          ivec3 lo = a.x < a.y && a.x < a.z ? ivec3(0,1,2) : a.y < a.z ? ivec3(1,2,0) : ivec3(2,0,1);
          ivec3 md = ivec3(3) - hi - lo;
          vec2 w = clamp((vec2(a[hi.x], a[md.x]) - .5773) / .4227, 0., 1.); w = pow(w, vec2(.6)); w /= max(w.x + w.y, .001); if (w.x + w.y < .5) w = vec2(1., 0.);
          vec3 u = vec3(p[hi.y], p[hi.z], id), v = vec3(p[md.y], p[md.z], id);
          vec2 ux = vec2(px[hi.y], px[hi.z]), uy = vec2(py[hi.y], py[hi.z]), vx = vec2(px[md.y], px[md.z]), vy = vec2(py[md.y], py[md.z]);
          vec4 r = vec4(textureGrad(surfaceMap, u, ux, uy).rgb, 1.) * w.x;
          vec3 b = textureGrad(reliefMap, u, ux, uy).xyz; tilt = vec3(0.); tilt[hi.y] += (b.x * 2. - 1.) * w.x; tilt[hi.z] += (b.y * 2. - 1.) * w.x; r.a = b.z * w.x;
          if (w.y > .02) {
            r.rgb += textureGrad(surfaceMap, v, vx, vy).rgb * w.y;
            b = textureGrad(reliefMap, v, vx, vy).xyz; tilt[md.y] += (b.x * 2. - 1.) * w.y; tilt[md.z] += (b.y * 2. - 1.) * w.y; r.a += b.z * w.y;
          }
          return r;
        }`)
      .replace('#include <color_fragment>', `
        vec3 px = dFdx(vAt), py = dFdy(vAt), nn = normalize(vWay), t1, t2; bend = vec3(0.);
        vec4 c = vec4(0.);
        if (vAlive < .995) { c = layerAt(0., 3.1, px, py, nn, bend); c.rgb = mix(vec3(dot(c.rgb, vec3(.33))), c.rgb, .45) * 1.55 * vTone.x; }
        if (vAlive > .005) {
          vec4 e = layerAt(1., 5.2, px, py, nn, t1);
          e.rgb = e.rgb * vec3(1.75, 1.6, 1.5);
          float lum = dot(e.rgb, vec3(.33)) * 2.4 - .35;
          float rock = smoothstep(.3, .7, vMask.y + lum * .35);
          if (rock > .01) { vec4 r = layerAt(4., 2.6, px, py, nn, t2); r.rgb *= 1.35; e = mix(e, r, rock); t1 = mix(t1, t2 * 1.3, rock); }
          float road = smoothstep(.35, .65, vMask.z + lum * .3);
          if (road > .01) { vec4 r = layerAt(2., 4.6, px, py, nn, t2); r.rgb *= vec3(1.02, .9, .8); e = mix(e, r, road); t1 = mix(t1, t2 * .7, road); }
          float grass = smoothstep(.36, .62, vMask.x + lum * .3);
          if (grass > .01) { vec4 r = layerAt(3., 5.5, px, py, nn, t2); r.rgb = mix(r.rgb, vec3(dot(r.rgb, vec3(.34))) , .35) * vec3(.62, .84, .3); e = mix(e, r, grass); t1 = mix(t1, t2, grass); }
          e.rgb *= vTone.y * mix(1., .42, vMask.w);
          c = mix(c, e, vAlive); bend = mix(bend, t1, vAlive);
        }
        diffuseColor.rgb = c.rgb * mix(.5, 1., c.a);`)
      .replace('#include <normal_fragment_maps>', `normal = normalize(normal + normalMatrix * bend / length(normalMatrix[0]) * 1.15);`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += haze * pow(1. - max(0., dot(normalize(vViewPosition), normalize(vNormal))), 4.) * .14;
        #include <opaque_fragment>`)
  }
  const mesh = new Mesh(g, material)
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  return { mesh, uniforms }
}
