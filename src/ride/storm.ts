import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, PlaneGeometry, Points, Scene, ShaderMaterial, Vector3, type PerspectiveCamera } from 'three'
import { seeded } from './kit'
import { heightAt } from './terrain'
import { LAP2, clamp, metres, normalAt, smooth, window4 } from './track'

/** How hard it rains at p: a shower at school, and the long rain before the leap. */
export const wetAt = (p: number) => Math.max(window4(p, 0.276, 0.284, 0.296, 0.303), window4(p, 0.498, 0.514, 0.56, 0.576))
/** The road stays wet after the rain has stopped: no dust until he has left it. */
export const soakedAt = (p: number) => Math.max(window4(p, 0.276, 0.286, 0.296, 0.306), window4(p, 0.497, 0.509, 0.59, 0.6))

/**
 * Distant lightning. One strike is a soft double flicker; strikes come every few seconds, and once at three places on the road.
 * Never more than two rises in any second (the web accessibility limit is three), and none when the system asks for less motion.
 */
interface Strike { start: number; power: number; at: number; bolt: number }
const STEP = 5.2
const hash = (k: number, j: number) => { const x = Math.sin(k * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x) }
const strike = (k: number): Strike | null => hash(k, 5) < 0.1 ? null : { start: (k + 0.05 + hash(k, 1) * 0.5) * STEP, power: 0.55 + 0.45 * hash(k, 2), at: -0.75 + 1.25 * hash(k, 3), bolt: hash(k, 4) < 0.4 ? Math.floor(hash(k, 6) * 3) : -1 }
/** Brightness `x` seconds after a strike begins: up in a tenth of a second, down slower, and once more. */
const flicker = (x: number) => Math.max(smooth(0, 0.1, x) * Math.exp(-7.5 * Math.max(0, x - 0.1)), 0.85 * smooth(0.32, 0.42, x) * Math.exp(-4.4 * Math.max(0, x - 0.42)))
const PLACES: { p: number; at: number; bolt: number }[] = [{ p: 0.5105, at: 0.22, bolt: -1 }, { p: 0.5335, at: 0.05, bolt: 1 }, { p: 0.5575, at: 0.12, bolt: 2 }]

/** Three thin forked bolts in one buffer: `across` runs -1 to 1 over each ribbon, `down` from the cloud to the ground. */
function forks() {
  const at: number[] = [], info: number[] = [], index: number[] = [], groups: [number, number][] = []
  const r = seeded(41)
  const path = (a: [number, number], b: [number, number], rough: number) => {
    let q = [a, b]
    for (let level = 0; level < 5; level++) {
      const next = [q[0]]
      for (let i = 1; i < q.length; i++) {
        const [x0, y0] = q[i - 1], [x1, y1] = q[i], k = (r() - 0.5) * rough * Math.hypot(x1 - x0, y1 - y0)
        next.push([(x0 + x1) / 2 + (y1 - y0) * k / Math.hypot(x1 - x0, y1 - y0), (y0 + y1) / 2 - (x1 - x0) * k / Math.hypot(x1 - x0, y1 - y0)], q[i])
      }
      q = next
    }
    return q
  }
  const ribbon = (q: number[][], w0: number, w1: number, dim: number) => {
    const base = at.length / 3
    q.forEach(([x, y], i) => {
      const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const w = w0 + (w1 - w0) * (i / (q.length - 1))
      for (const s of [-1, 1]) { at.push(x - ((b[1] - a[1]) / l) * w * s, y + ((b[0] - a[0]) / l) * w * s, 0); info.push(s, clamp((62 - y) / 80), dim * (1 - 0.55 * (i / (q.length - 1)) * (dim < 1 ? 1.6 : 0))) }
      if (i) index.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2)
    })
  }
  for (let k = 0; k < 3; k++) {
    const from = index.length, main = path([0, 62], [(r() - 0.5) * 30, -44], 0.55)
    ribbon(main, 1.15, 0.85, 1)
    for (let b = 0; b < 6; b++) {
      const i = 5 + Math.floor(r() * 22), s = r() < 0.5 ? -1 : 1, l = 9 + r() * 17, a = 0.5 + r() * 0.6, o = main[i] as [number, number]
      const twig = path(o, [o[0] + s * Math.sin(a) * l, o[1] - Math.cos(a) * l], 0.6)
      ribbon(twig, 0.7, 0.3, 0.5)
      const j = 10 + Math.floor(r() * 12), m = twig[j] as [number, number]
      if (b % 2) ribbon(path(m, [m[0] + s * l * 0.22, m[1] - l * 0.36], 0.5), 0.5, 0.25, 0.3)
    }
    groups.push([from, index.length - from])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('info', new BufferAttribute(new Float32Array(info), 3))
  g.setIndex(index)
  return { g, groups }
}

const NOISE = /* glsl */ `
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }`

/** Standing water in the wheel ruts, in the planet's own unit space so that it scales with the ground. */
function puddles() {
  const at: number[] = [], up: number[] = [], here: number[] = [], index: number[] = []
  const r = seeded(63), v = new Vector3()
  const RINGS = 5, SIDES = 22
  for (let i = 0; i < 13; i++) {
    const t = LAP2 + 4.5 + (i + r() * 0.6) * 0.074, off = (i % 2 ? 1 : -1) * (0.24 + r() * 0.42), long = 0.34 + r() * 0.42, wide = 0.15 + r() * 0.15, base = at.length / 3
    for (let q = 0; q <= RINGS; q++) for (let s = 0; s < SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2, x = Math.cos(a) * (q / RINGS), z = Math.sin(a) * (q / RINGS)
      normalAt(t + (z * long) / 11, (off + x * wide) / 11, v)
      const k = 1 + heightAt(v) + 0.0026
      at.push(v.x * k, v.y * k, v.z * k); up.push(v.x, v.y, v.z); here.push(x, z, i * 7.3, long)
      if (q < RINGS) { const b = (s + 1) % SIDES, A = base + q * SIDES; index.push(A + s, A + b, A + SIDES + s, A + b, A + SIDES + b, A + SIDES + s) }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(up), 3))
  g.setAttribute('here', new BufferAttribute(new Float32Array(here), 4))
  g.setIndex(index)
  return g
}

interface Hours { sun: { value: Color }; sky: { value: Color }; sunDir: { value: Vector3 }; haze: { value: Color } }
export function createStorm(scene: Scene, planet: Group, sky: { air: { top: { value: Color }; low: { value: Color } }; cloud: { bright: { value: Color }; shade: { value: Color } } }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const u = { time: { value: 0 }, lit: { value: 0 }, seed: { value: 0 }, rain: { value: 0 }, pool: { value: 0 }, fall: { value: 1 }, toFlash: { value: new Vector3(0, 0.3, -1) }, low: sky.air.low, top: sky.air.top, radius: { value: 10 }, ridden: { value: 0 }, ratio: { value: 600 } }
  const flash = new Group()
  // The cloud lit up from inside: brighter where it is thin, dark where it hangs in lumps.
  const glow = new Mesh(new PlaneGeometry(230, 120), new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      uniform float lit, seed; varying vec2 q; ${NOISE}
      void main() {
        vec2 s = q * vec2(2.9, 2.2) + seed; s += 1.1 * vec2(n(s * 1.3 + 3.), n(s * 1.3 + 11.)) - .55;
        mat2 turn = mat2(.80, .60, -.60, .80); float lump = .46 * n(s) + .27 * n(turn * s * 2.1 + 4.) + .17 * n(turn * turn * s * 4.3) + .10 * n(s * 8.7);
        float d = length(q * vec2(1., 1.15)) + (lump - .5) * .55;
        float core = exp(-d * d * 7.), wide = smoothstep(1., .1, d);
        float a = (core * .75 + wide * wide * .34) * mix(.25, 1.3, smoothstep(.30, .72, lump)) * smoothstep(1., .75, length(q));
        gl_FragColor = vec4(mix(vec3(.50, .52, .92), vec3(.86, .88, 1.), core) * a * lit * .62, 1.);
        #include <colorspace_fragment>
      }`,
  }))
  glow.renderOrder = -1.6
  const { g, groups } = forks()
  const bolt = new Mesh(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'attribute vec3 info; varying vec3 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float lit, fall; varying vec3 vI; void main(){ float x = vI.x * vI.x; float a = exp(-x * 42.) * 1.1 + exp(-x * 5.) * .16 * (1. - x); gl_FragColor = vec4(mix(vec3(.62,.62,1.), vec3(1.), exp(-x * 42.)) * a * vI.z * lit * smoothstep(fall, fall - .06, vI.y) * smoothstep(0., .22, vI.y), 1.); }',
  }))
  bolt.renderOrder = -1.4
  bolt.position.set(0, -13, 6)
  bolt.scale.set(0.8, 0.8, 1)
  bolt.frustumCulled = glow.frustumCulled = false
  flash.add(glow, bolt)
  scene.add(flash)

  const pools = new Mesh(puddles(), new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: DoubleSide,
    vertexShader: 'attribute vec4 here; varying vec4 vP; varying vec3 vW, vN; void main(){ vP = here; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float time, lit, rain, pool; uniform vec3 low, top, toFlash; varying vec4 vP; varying vec3 vW, vN; ${NOISE}
      /** One drop per square of the grid at a time; each leaves a ring that runs out and dies. */
      vec2 rings(vec2 p, float beat) {
        vec2 c = floor(p); float t = time * 1.15 + h(c) + beat, k = floor(t); t -= k;
        vec2 o = fract(p) - .5 - (vec2(h(c + k * 1.7), h(c + k * 3.1 + 9.)) - .5) * .5; float d = length(o), x = (d - t * .42) * 26.;
        return o / (d + .001) * sin(x) * exp(-x * x * .12) * (1. - t) * smoothstep(.5, .4, d);
      }
      void main() {
        float d = length(vP.xy) + (.65 * n(vP.xy * 2.2 + vP.z) + .35 * n(vP.xy * 5.1 + vP.z) - .5) * .80, edge = smoothstep(.80, .66, d);
        if (edge < .01) discard;
        vec2 m = vec2(vP.x * .5, vP.y) * vP.w * 7.; vec2 r = (rings(m + vP.z, 0.) + rings(m * 1.4 + 3.7 + vP.z, .5)) * rain;
        vec3 v = normalize(vW - cameraPosition), n1 = normalize(vN + vec3(r.x, 0., r.y) * .34), b = reflect(v, n1);
        float f = .10 + .90 * pow(1. - max(0., dot(-v, n1)), 3.);
        vec3 sky = mix(low, top, smoothstep(-.3, .55, b.y)) * 2.1 + vec3(.55, .60, .85) * lit * (.12 + .9 * pow(max(0., dot(b, toFlash)), 6.));
        sky += vec3(.5, .56, .66) * max(0., r.x + r.y) * .10 * (1. + 3. * lit);
        gl_FragColor = vec4(mix(vec3(.012, .009, .007), sky, f), edge * .92 * pool);
        #include <colorspace_fragment>
      }`,
  }))
  pools.frustumCulled = false
  planet.add(pools)

  // Where a drop hits the road: a flat ring and three beads that jump out of it.
  const N = 110, seed = new Float32Array(N * 3), r = seeded(5)
  for (let i = 0; i < N * 3; i++) seed[i] = r()
  const sg = new BufferGeometry()
  sg.setAttribute('position', new BufferAttribute(seed, 3))
  const splash = new Points(sg, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float time, radius, ridden, ratio, rain; varying float vT, vK;
      float h(float x){ return fract(sin(x * 91.7) * 43758.5453); }
      void main() {
        float t = time * (1.5 + position.y) + position.x * 7., k = floor(t); vT = (t - k) / .34; vK = position.z;
        if (vT > 1. || position.z > rain) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float z = mod(h(k * 1.3 + position.y * 50.) * 10. + ridden, 10.) - 5.6, x = (h(k * 2.7 + position.z * 50.) - .5) * 2.7, a = z / radius;
        vec4 e = viewMatrix * vec4(x, (radius + .055) * cos(a) - radius - x * x / (2. * radius), (radius + .055) * sin(a), 1.);
        gl_Position = projectionMatrix * e; gl_PointSize = min(120., ratio * (.10 + .07 * position.z) / -e.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform float lit; varying float vT, vK;
      void main() {
        vec2 q = vec2(gl_PointCoord.x * 2. - 1., .72 - gl_PointCoord.y); float a = 0., rise = 2.6 * vT * (1. - vT);
        for (int i = 0; i < 4; i++) { float s = float(i) - 1.5, k = fract(vK * 17. + float(i) * .618); vec2 c = vec2((s * .52 + k * .4 - .2) * vT, rise * (.35 + .65 * k)); a += smoothstep(.075, .02, length((q - c) * vec2(1., .7))); }
        float d = length(q * vec2(1., 3.6)); a += smoothstep(.13, .0, abs(d - vT * .85)) * .7;
        gl_FragColor = vec4(vec3(.60, .68, .80) * (1. + lit), min(1., a) * (1. - vT) * .62);
      }`,
  }))
  splash.frustumCulled = false
  splash.renderOrder = 1
  scene.add(splash)

  let inside = -1, granted = false, last = -9
  // The safety catch: whatever the reader does with the scroll, a third rise within a second stays too faint to be a flash.
  let clock = 0, up = false, low = 0, peak = 0, rises = [-9, -9]
  const tame = (lit: number, time: number) => {
    const dt = time - clock
    clock = time
    if (dt <= 0) { up = false; low = 0; rises = [-9, -9]; return lit }
    if (!up && lit > low + 0.05) {
      if (time - rises[0] < 1.05) return low + 0.05
      up = true
      peak = lit
      rises = [rises[1], time]
    }
    if (up) {
      peak = Math.max(peak, lit)
      if (lit < peak - 0.05) { up = false; low = lit }
    } else low = Math.min(low, lit)
    return lit
  }
  const COOL = new Color(0.52, 0.66, 1), side = new Vector3()
  return {
    /** Brightness of the lightning now, 0 to 1. Changes the light of the hour, so call it after the sky and before the lamps. */
    update(p: number, time: number, R: number, idle: number, light: Hours, camera: PerspectiveCamera) {
      const rain = window4(p, 0.498, 0.514, 0.56, 0.576), on = p > 0.494 && p < 0.601
      // Drawn once, unlit, while the page warms up, so the first strike does not stall.
      const warm = time === 0
      let lit = 0, at = 0, which = -1, fall = 2
      if (on && !calm) {
        const k = Math.floor(time / STEP)
        const near = [k - 1, k, k + 1].some((i) => { const s = strike(i); return s && time > s.start - 1.2 && time < s.start + 1.4 })
        const now = PLACES.findIndex((q) => p > q.p - 0.0042 && p < q.p + 0.0075)
        if (now !== inside) { inside = now; granted = !near && !(time >= last && time - last < 0.75) }
        if (now >= 0 && granted) {
          const q = PLACES[now]
          // It passes with the scroll. If the reader stops right here it dies away by itself.
          lit = smooth(q.p - 0.0042, q.p, p) * (1 - smooth(q.p + 0.0004, q.p + 0.0075, p)) * (1 - smooth(0, 0.5, idle)) * 0.9
          at = q.at
          which = q.bolt
          if (lit > 0.02) last = time
        }
        const s = strike(k)
        if (lit < 0.02 && s && time > s.start && !(last <= time && last > s.start - 1.1)) {
          const x = time - s.start
          lit = flicker(x) * s.power
          at = s.at
          which = s.bolt
          fall = x / 0.075
          u.seed.value = k % 17
        }
        lit *= smooth(0.02, 0.5, rain)
      }
      lit = tame(lit, time)
      u.lit.value = lit
      u.fall.value = fall
      u.time.value = time
      u.rain.value = rain
      u.pool.value = window4(p, 0.498, 0.512, 0.592, 0.601)
      u.radius.value = R
      u.ridden.value = metres(p)
      u.ratio.value = (window.innerHeight * Math.min(devicePixelRatio, 1.5)) / (2 * Math.tan((camera.fov * Math.PI) / 360))
      splash.visible = rain > 0.03
      pools.visible = on && p > 0.499
      pools.scale.setScalar(R)
      flash.visible = lit > 0.004 || (warm && on)
      bolt.visible = which >= 0 || warm
      if (bolt.visible) g.setDrawRange(...groups[Math.max(0, which)])
      if (lit <= 0.004) return 0
      flash.position.set(Math.sin(at) * 150, 25, -Math.cos(at) * 150)
      flash.lookAt(0, 12, 0)
      u.toFlash.value.set(Math.sin(at), 0.24, -Math.cos(at)).normalize()
      // Ground, trees and he are lit from the side of the strike; what the moon gave stays.
      const was = light.sun.value.r + light.sun.value.g + light.sun.value.b, add = lit * 1.7
      side.set(Math.sin(at) + (at < 0 ? -0.9 : 0.9), 0.75, -0.25 * Math.cos(at)).normalize()
      light.sunDir.value.multiplyScalar(was).addScaledVector(side, add * 2.5).normalize()
      add3(light.sun.value, COOL, add)
      add3(light.sky.value, COOL, lit * 0.62)
      add3(light.haze.value, COOL, lit * 0.10)
      add3(sky.cloud.bright.value, COOL, lit * 0.22)
      add3(sky.cloud.shade.value, COOL, lit * 0.05)
      return lit
    },
  }
}
const add3 = (c: Color, d: Color, k: number) => c.setRGB(c.r + d.r * k, c.g + d.g * k, c.b + d.b * k)

