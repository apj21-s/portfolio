import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial, Vector3 } from 'three'
import { TAU, lerp, normalAt, roadDistance, smooth } from './track'
import { seeded } from './kit'

export const light = {
  sunDir: { value: new Vector3(0.6, 0.5, 0.4) },
  sun: { value: new Color() },
  sky: { value: new Color() },
  ground: { value: new Color() },
  haze: { value: new Color() },
}

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  const f = (v: number) => v * v * (3 - 2 * v)
  const u = f(x - i), v = f(y - j), w = f(z - k)
  let sum = 0
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++)
    sum += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w)
  return sum
}
const fbm = (n: Vector3, f: number) =>
  0.55 * noise(n.x * f + 9, n.y * f + 9, n.z * f + 9) + 0.3 * noise(n.x * f * 2.1, n.y * f * 2.1 + 5, n.z * f * 2.1) + 0.15 * noise(n.x * f * 4.3 + 2, n.y * f * 4.3, n.z * f * 4.3)

/** Dark contact patches under landmarks: [theta, lat, radius in radians, strength]. */
export type Patch = [number, number, number, number]
/** Paddy terraces and ponds, as [theta, lat, radius]. */
const ponds: [number, number, number][] = [[1.42, -0.5, 0.15], [2.75, 0.55, 0.19], [5.75, -0.42, 0.17], [4.5, 0.85, 0.2]]
const paddies: [number, number, number][] = [[1.95, -0.55, 0.3], [3.3, 0.72, 0.3], [5.55, 0.5, 0.3], [0.95, 0.7, 0.26], [2.6, -0.72, 0.26]]

export function createTerrain(patches: Patch[]) {
  const U = 260
  const V = 130
  const count = (U + 1) * (V + 1)
  const pos = new Float32Array(count * 3)
  const moon = new Float32Array(count * 3)
  const life = new Float32Array(count * 3)
  const info = new Float32Array(count * 4) // moon height, living height, when life arrives, when green arrives
  const random = seeded(4)
  const craters = Array.from({ length: 34 }, () => {
    const t = random() * TAU
    const lat = (random() < 0.5 ? -1 : 1) * (0.2 + random() * 1.15)
    return { n: normalAt(t, lat), r: 0.07 + random() * 0.17 }
  })
  const dry = new Color(0xb48a58), path = new Color(0xc99d66), edge = new Color(0x8f6a41)
  const grass = new Color(0x6d9645), deep = new Color(0x43703c), paddy = new Color(0xa9b651), water = new Color(0x3b7a80)
  const pale = new Color(0x9c9994), dark = new Color(0x68665f)
  const pondDirs = ponds.map(([t, l, r]) => ({ n: normalAt(t, l), r }))
  const paddyDirs = paddies.map(([t, l, r]) => ({ n: normalAt(t, l), r }))
  const patchDirs = patches.map(([t, l, r, s]) => ({ n: normalAt(t, l), r, s }))
  const origin = normalAt(0.3)
  const n = new Vector3()
  const c = new Color()
  for (let j = 0; j <= V; j++) {
    const q = (j / V) * 2 - 1
    const lat = Math.sign(q) * Math.abs(q) ** 1.5 * (Math.PI / 2) // denser near the road
    for (let i = 0; i <= U; i++) {
      const k = j * (U + 1) + i
      const t = (i / U) * TAU
      n.set(Math.sin(lat), Math.cos(lat) * Math.cos(t), -Math.cos(lat) * Math.sin(t))
      n.toArray(pos, k * 3)
      const d = Math.abs(roadDistance(n))
      const away = smooth(0.1, 0.26, d)
      const rough = fbm(n, 3.2)
      const fine = fbm(n, 11)
      // Moon: craters with raised rims, flattened where the wheels go.
      let crater = 0
      let rim = 0
      for (const { n: at, r } of craters) {
        const a = at.angleTo(n) / r
        if (a < 1.5) {
          crater -= (1 - smooth(0.55, 1, a)) * r * 0.24
          rim += smooth(0.72, 1, a) * (1 - smooth(1, 1.45, a)) * r * 0.1
        }
      }
      const flat = smooth(0.08, 0.2, d)
      info[k * 4] = (crater + rim + (fine - 0.5) * 0.03) * flat + (rough - 0.5) * 0.05 * away
      c.copy(pale).lerp(dark, smooth(0.3, 0.72, fine) * 0.55 + (crater < -0.01 ? 0.35 : 0)).multiplyScalar(1 + rim * 14)
      c.toArray(moon, k * 3)
      // Living surface.
      let h = (rough - 0.42) * 0.17 * away + 0.012 * window2(d, 0.095, 0.03)
      c.copy(dry).lerp(edge, fine * 0.5)
      const green = smooth(0.105, 0.14, d + (fine - 0.5) * 0.05)
      c.lerp(new Color().copy(grass).lerp(deep, smooth(0.35, 0.65, rough)).lerp(paddy, smooth(0.55, 0.8, fine) * 0.35), green)
      for (const { n: at, r } of paddyDirs) {
        const a = at.angleTo(n)
        if (a < r && d > 0.2) {
          const band = 0.5 + 0.5 * Math.cos((a / r) * Math.PI * 6)
          const rimless = 1 - smooth(0.8, 1, a / r)
          h = lerp(h, 0.03 - (a / r) * 0.02 + band * 0.004, rimless)
          c.lerp(new Color().copy(paddy).lerp(grass, smooth(0.35, 0.75, band) * 0.6), rimless)
        }
      }
      for (const { n: at, r } of pondDirs) {
        const a = at.angleTo(n)
        if (a < r) {
          h = -0.012
          c.copy(water)
        } else if (a < r * 1.16) {
          h = Math.min(h, 0.012)
          c.copy(edge).lerp(grass, 0.35)
        }
      }
      // The pocket brings its own floor, so the ground stays out of the way.
      const under = smooth(3.76, 3.86, t) * (1 - smooth(4.79, 4.87, t)) * (1 - smooth(0.26, 0.4, d))
      h = h * (1 - under) - 0.02 * under
      if (d < 0.092) {
        const ruts = Math.max(window2(d, 0.03, 0.012), window2(d, 0.062, 0.012))
        c.copy(path).lerp(edge, ruts * 0.28 + smooth(0.07, 0.092, d) * 0.5 + (fine - 0.5) * 0.3)
      }
      let shade = 1
      for (const { n: at, r, s } of patchDirs) shade *= 1 - s * (1 - smooth(r * 0.55, r * 1.25, at.angleTo(n)))
      c.multiplyScalar(shade)
      c.toArray(life, k * 3)
      info[k * 4 + 1] = h
      const reach = origin.angleTo(n) / Math.PI
      info[k * 4 + 2] = reach * 0.86 + fine * 0.14
      info[k * 4 + 3] = green
    }
  }
  const index: number[] = []
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * (U + 1) + i
    const b = a + 1
    const e = a + U + 1
    if ((i + j) % 2) index.push(a, b, e, b, e + 1, e)
    else index.push(a, b, e + 1, a, e + 1, e)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('moon', new BufferAttribute(moon, 3))
  g.setAttribute('life', new BufferAttribute(life, 3))
  g.setAttribute('info', new BufferAttribute(info, 4))
  g.setIndex(index)
  const uniforms = { ...light, uLife: { value: 0 }, uGreen: { value: 0 } }
  const material = new ShaderMaterial({
    uniforms,
    side: 2,
    vertexShader: /* glsl */ `
      attribute vec3 moon; attribute vec3 life; attribute vec4 info;
      uniform float uLife, uGreen; varying vec3 vCol; varying vec3 vPos;
      void main() {
        float alive = smoothstep(info.z - .035, info.z + .035, uLife * 1.1 - .05);
        float green = mix(1., smoothstep(info.z - .06, info.z + .06, uGreen * 1.12 - .06), info.w);
        vec3 bare = vec3(.42, .27, .14) * (.72 + .5 * life.g);
        vCol = mix(moon, mix(bare, life, green), alive);
        vec3 q = position * (1. + mix(info.x, info.y, alive));
        vec4 w = modelMatrix * vec4(q, 1.);
        vPos = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir, sun, sky, ground, haze; varying vec3 vCol; varying vec3 vPos;
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 v = normalize(cameraPosition - vPos);
        if (dot(n, v) < 0.) n = -n;
        float d = max(0., dot(n, sunDir));
        vec3 c = vCol * (sun * d + mix(ground, sky, n.y * .5 + .5)) / 3.14159;
        c += haze * pow(1. - max(0., dot(n, v)), 4.) * .35;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(g, material)
  mesh.frustumCulled = false
  return { mesh, uniforms }
}
function window2(x: number, at: number, w: number) {
  return Math.exp(-(((x - at) / w) ** 2))
}
