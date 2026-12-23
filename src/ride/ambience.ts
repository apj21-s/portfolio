import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Euler, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Points, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type PerspectiveCamera,
} from 'three'
import { Kit, seeded, solid } from './kit'
import { PUFF, puffSheet } from './dust'
import { heightAt } from './terrain'
import { LAP2, LAP3, clamp, frame, lerp, normalAt, smooth, theta, window4 } from './track'

/**
 * Small life along the road, each thing in its own place: a clay stove smoking beside the first house, fireflies in the dark,
 * mynas that fly up as he comes, and shiuli flowers falling round the festival gate. Everything moves with `time` alone or with p.
 */
interface Hours { sun: { value: Color }; sky: { value: Color }; sunDir: { value: Vector3 } }

/** Fireflies: a dark spark most of the time, then a short green-gold breath of light. */
function fireflies() {
  const at: number[] = [], seed: number[] = [], group: number[] = []
  const r = seeded(301), n = new Vector3()
  const add = (count: number, which: number, t0: number, t1: number, near: number, far: number, world: number, keep = (_t: number, _off: number) => true) => {
    while (count > 0) {
      const t = lerp(t0, t1, r()), off = (r() < 0.5 ? -1 : 1) * lerp(near, far, r() ** 1.7)
      if (!keep(t, off)) continue
      normalAt(t, off / world, n)
      const k = 1 + heightAt(n)
      at.push(n.x * k, n.y * k, n.z * k); seed.push(r(), r(), r(), r()); group.push(which)
      count--
    }
  }
  add(38, 0, -0.75, 0.75, 0.9, 3.4, 4.4, (t, off) => !(off < 0 && t > -0.32 && t < 0.56 && off < -1.3))
  add(16, 1, LAP2 + 2.75, LAP2 + 3.5, 1.2, 4, 8.6)
  add(96, 2, LAP3 + 1.7, LAP3 + 3.6, 1.2, 5.5, 13)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('seed', new BufferAttribute(new Float32Array(seed), 4))
  g.setAttribute('group', new BufferAttribute(new Float32Array(group), 1))
  const u = { time: { value: 0 }, night: { value: new Vector3() }, ratio: { value: 900 } }
  const mesh = new Points(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 seed; attribute float group; uniform float time, ratio; uniform vec3 night; varying float vA;
      void main() {
        float dark = group < .5 ? night.x : group < 1.5 ? night.y : night.z, f = fract(time * (.18 + .17 * seed.x) + seed.y);
        vA = dark * (smoothstep(0., .07, f) * exp(-4.2 * f) * 3.2 + .10);
        if (vA < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 w = modelMatrix * vec4(position, 1.); float k = seed.z * 6.28, s = .35 + .4 * seed.w;
        w.xyz += normalize(mat3(modelMatrix) * position) * (.18 + 1.05 * seed.w * seed.w + .13 * sin(time * .9 * s + k));
        w.xyz += vec3(sin(time * s + k) + .4 * sin(time * 2.1 * s + k * 3.), .25 * sin(time * 1.7 * s + k * 2.), cos(time * .8 * s + k * 1.7)) * .34;
        vec4 e = viewMatrix * w; gl_Position = projectionMatrix * e; gl_PointSize = clamp(ratio * .13 / -e.z, 5., 34.);
      }`,
    fragmentShader: 'varying float vA; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q); if (d > 1.) discard; gl_FragColor = vec4(mix(vec3(.62,.86,.16), vec3(1.,1.,.72), exp(-d * 22.)) * (exp(-d * 20.) * 1.5 + exp(-d * 4.5) * .22 * (1. - d)) * vA, 1.); }',
  }))
  mesh.frustumCulled = false
  return { mesh, u }
}

/** The smoke of a cooking fire: the same simulated puffs as the dust, thinner and blue. */
function smoke() {
  const N = 15
  const g = new InstancedBufferGeometry(), r = seeded(88)
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(Array.from({ length: N * 3 }, (_, i) => (i % 3 ? r() : i / 3 / N))), 3))
  g.instanceCount = N
  const u = { sheet: puffSheet, time: { value: 0 }, amount: { value: 1 }, tall: { value: 1 }, base: { value: new Vector3() }, up: { value: new Vector3(0, 1, 0) }, sun: { value: new Color() }, sky: { value: new Color() }, toSun: { value: new Vector3() } }
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 seed; uniform float time, amount, tall; uniform vec3 base, up, toSun; varying vec2 vUv; varying vec3 vL; varying float vA, vF, vK, vAge;
      void main() {
        float age = fract(seed.x + time * .075); vAge = age;
        float h = (.05 + 2.5 * pow(age, .8)) * tall, big = (.05 + .40 * age) * (.8 + .4 * seed.y) * tall;
        vec3 w = base + up * h + vec3(.62, 0., -.74) * age * age * tall + vec3(sin(time * .6 - age * 5.), 0., cos(time * .47 - age * 4.)) * .16 * age * tall;
        vA = smoothstep(0., .06, age) * pow(1. - age, 1.3) * amount; vF = 1. + 21. * age; vK = step(.5, seed.z);
        float a = seed.y * 6.28 + (seed.z - .5) * age * 5., c = cos(a), s = sin(a);
        vec4 e = viewMatrix * vec4(w, 1.); e.xy += mat2(c, s, -s, c) * position.xy * big;
        vL = vec3(mat2(c, -s, s, c) * toSun.xy, toSun.z); vUv = position.xy * .5 + .5; gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sun, sky; varying vec2 vUv; varying vec3 vL; varying float vA, vF, vK, vAge; ${PUFF}
      void main() {
        vec4 s = puffAt(vUv, vF, vK); float a = s.a * vA; if (a < .003) discard;
        gl_FragColor = vec4(vec3(.74, .78, .84) * (sun * puffLight(s, vL) * .34 + sky * (.16 + .10 * s.g)) + vec3(.60, .20, .05) * exp(-vAge * 26.), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return { mesh, u }
}

/** A clay stove with a blackened pot, split wood and its fire. */
function stove() {
  const CLAY = 0x9c6242
  const k = new Kit().of('plaster', 0.9)
  k.drum(0.19, 0.235, 0.24, CLAY, [0, 0.1, 0], [0, 0, 0], 18).drum(0.27, 0.29, 0.05, 0x87553a, [0, 0.0, 0.02], [0, 0, 0], 18)
  for (let i = 0; i < 3; i++) k.ball(0.045, CLAY, [Math.cos(i * 2.09 + 0.5) * 0.15, 0.235, Math.sin(i * 2.09 + 0.5) * 0.15], [1, 0.9, 1], 1)
  k.of().box([0.17, 0.13, 0.03], 0x120a07, [0, 0.085, 0.215])
  k.ball(0.17, 0x25211f, [0, 0.36, 0], [1, 0.78, 1], 2).drum(0.115, 0.12, 0.05, 0x2d2826, [0, 0.48, 0], [0, 0, 0], 16).drum(0.135, 0.135, 0.014, 0x8d9094, [0, 0.512, 0], [0, 0, 0], 16).ball(0.02, 0x6a4a30, [0, 0.53, 0])
  k.of('wood', 1.4).rod([0.02, 0.07, 0.14], [0.10, 0.03, 0.52], 0.022, 0x7a5534, 6).rod([-0.04, 0.06, 0.14], [-0.11, 0.02, 0.48], 0.018, 0x8a6440, 6).rod([0.36, 0.02, 0.1], [0.42, 0.02, 0.46], 0.02, 0x7a5534, 6).rod([0.41, 0.02, 0.08], [0.47, 0.02, 0.44], 0.022, 0x6d4a2c, 6)
  const g = new Group(), coals = new MeshBasicMaterial({ color: 0xff7a26 })
  const fire = new Kit()
  for (let i = 0; i < 5; i++) fire.ball(0.026, 0xffffff, [(i - 2) * 0.03, 0.055 + (i % 2) * 0.022, 0.222], [1, 0.8, 0.5], 0)
  g.add(k.mesh(solid, 0.25), fire.mesh(coals))
  return { group: g, coals }
}

/** One shiuli: six white petals turned like a propeller round a short orange stem. */
function flower() {
  const at: number[] = [], color: number[] = []
  const tri = (p: number[][], c: number[]) => p.forEach((q) => { at.push(...q); color.push(...c) })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, p = (o: number, l: number, y: number) => [Math.cos(a + o) * l, y, Math.sin(a + o) * l]
    tri([p(0, 0.12, 0.02), p(-0.38, 0.72, 0.16), p(0.10, 1, 0.24)], [0.95, 0.93, 0.88])
    tri([p(0, 0.12, 0.02), p(0.10, 1, 0.24), p(0.42, 0.66, 0.10)], [0.80, 0.79, 0.77])
    if (i % 2) tri([p(-0.5, 0.2, 0.05), p(0.5, 0.2, 0.05), [0, -0.75, 0]], [0.95, 0.33, 0.04])
    tri([p(-0.53, 0.22, 0.06), [0, 0.03, 0], p(0.53, 0.22, 0.06)], [1, 0.42, 0.06])
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  return g
}
function shiuli() {
  const N = 150, g = flower(), r = seeded(17), n = new Vector3()
  const spot = new Float32Array(N * 3), seed = new Float32Array(N * 4)
  for (let i = 0; i < N; i++) {
    const t = LAP3 + 2.45 + r() * 1.0, off = (r() - 0.5) * 7.5
    normalAt(t, off / 13, n).multiplyScalar(1 + heightAt(n) + 0.0012).toArray(spot, i * 3)
    seed.set([r(), r(), r(), r()], i * 4)
  }
  g.setAttribute('spot', new InstancedBufferAttribute(spot, 3))
  g.setAttribute('seed', new InstancedBufferAttribute(seed, 4))
  g.instanceCount = N
  const u = { time: { value: 0 }, amount: { value: 0 }, light: { value: new Color() } }
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms: u, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 color, spot; attribute vec4 seed; uniform float time, amount; varying vec3 vC;
      mat3 about(vec3 a, float t) { float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
      void main() {
        // Each one falls, lies on the road for a while, and falls again somewhere in its own time.
        float f = fract(time / (9. + 6. * seed.x) + seed.y), fall = clamp(f / .62, 0., 1.), h = (3.2 + 2.2 * seed.z) * (1. - fall), air = smoothstep(0., .12, h);
        vec3 up = normalize(mat3(modelMatrix) * spot), w = (modelMatrix * vec4(spot, 1.)).xyz;
        float lie = seed.w * 6.28, spin = lie + (1. - fall) * (30. + 30. * seed.w), lean = (.35 + .3 * sin(time * 2. + lie)) * air;
        vec3 q = about(vec3(0., 1., 0.), spin) * position;
        q = about(normalize(vec3(cos(lie), 0., sin(lie))), lean + (1. - air) * .12) * q;
        q.y += (1. - air) * .3; q *= .052 * (.8 + .4 * seed.z) * smoothstep(0., .05, f) * smoothstep(1., .94, f) * step(seed.x, amount);
        w += up * h + vec3(sin(time * 1.1 + lie) + .5 * sin(time * 2.3 + lie * 2.), 0., cos(time * .9 + lie)) * .16 * air + vec3(.9, 0., .3) * (1. - fall);
        vC = color * (.72 + .4 * abs(about(vec3(0., 1., 0.), spin)[0].x) * air);
        vec4 e = viewMatrix * vec4(w, 1.); q *= smoothstep(1.4, 3.4, -e.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(w + q, 1.);
      }`,
    fragmentShader: 'uniform vec3 light; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * light, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }))
  mesh.frustumCulled = false
  return { mesh, u }
}

/** The common myna: brown, black head, yellow beak, eye patch and legs, a white bar that shows when the wing opens. */
function myna() {
  const at: number[] = [], normal: number[] = [], color: number[] = [], wing: number[] = []
  const v = new Vector3(), n = new Vector3(), c = new Color()
  const part = (shape: BufferGeometry, tone: number, p: [number, number, number], r: [number, number, number], s: [number, number, number]) => {
    const f = shape.index ? shape.toNonIndexed() : shape, m = new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(...s)), k = new Matrix4().copy(m).invert().transpose()
    c.set(tone)
    for (let i = 0; i < f.attributes.position.count; i++) {
      v.fromBufferAttribute(f.attributes.position as BufferAttribute, i).applyMatrix4(m)
      n.fromBufferAttribute(f.attributes.normal as BufferAttribute, i).transformDirection(k)
      at.push(v.x, v.y, v.z); normal.push(n.x, n.y, n.z); color.push(c.r, c.g, c.b); wing.push(0)
    }
  }
  const ball = new SphereGeometry(1, 10, 8)
  part(ball, 0x6b4630, [0, 0, 0.01], [0.1, 0, 0], [0.052, 0.05, 0.095])
  part(ball, 0xe9e2d4, [0, -0.022, 0.05], [0.1, 0, 0], [0.036, 0.03, 0.06])
  part(ball, 0x1a1614, [0, 0.036, -0.088], [0, 0, 0], [0.036, 0.036, 0.044])
  part(new ConeGeometry(0.012, 0.05, 6), 0xf0ac1c, [0, 0.03, -0.142], [-Math.PI / 2, 0, 0], [1, 1, 1])
  part(new ConeGeometry(0.045, 0.13, 6), 0x2a201a, [0, 0.0, 0.135], [-Math.PI / 2, 0, 0], [1, 1, 0.3])
  for (const s of [-1, 1]) {
    part(ball, 0xf0ac1c, [s * 0.028, 0.042, -0.104], [0, 0, 0], [0.011, 0.009, 0.013])
    part(ball, 0x543524, [s * 0.044, 0.008, 0.03], [0.1, 0, 0], [0.018, 0.036, 0.085])
    part(new ConeGeometry(0.006, 0.07, 4), 0xf0ac1c, [s * 0.02, -0.07, 0.015], [Math.PI, 0, 0], [1, 1, 1])
  }
  const N = 6
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const p = (a: number, b: number) => { const t = a / N, chord = 0.088 * Math.sqrt(1 - t ** 3); return [s * (0.03 + t * 0.19), 0.03, -0.055 + 0.045 * t * t + chord * b, s * Math.max(1e-4, t)] }
    const band = i === 3 ? 0xf4efe4 : i > 3 ? 0x1f1814 : 0x5a3a28
    const [A, B, C, D] = [p(i, 0), p(i + 1, 0), p(i, 1), p(i + 1, 1)]
    for (const q of s > 0 ? [A, C, B, B, C, D] : [A, B, C, B, D, C]) { at.push(q[0], q[1], q[2]); normal.push(0, 1, 0); wing.push(q[3]); c.set(band); color.push(c.r, c.g, c.b) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.setAttribute('wing', new BufferAttribute(new Float32Array(wing), 1))
  return g
}
/** Where they sit: angle on the road, how many, metres beside its middle, and how far he rides between the first one leaving and the last one gone. */
const PERCHES: { t: number; count: number; off: number; wide: number; span: number; side: number }[] = [
  { t: LAP2 + 3.42, count: 7, off: 0.1, wide: 1.5, span: 4.2, side: 0 },
  { t: LAP3 + 1.36, count: 6, off: 0.75, wide: 0.7, span: 5, side: 1 },
  { t: LAP3 + 5.5, count: 7, off: 0.3, wide: 1.6, span: 5, side: 0 },
]
function flight() {
  const COUNT = 7, clock = { value: 0 }
  const r = seeded(52), dice = Array.from({ length: COUNT }, () => [r(), r(), r(), r(), r()])
  const g = myna(), fly = new InstancedBufferAttribute(new Float32Array(COUNT * 2), 2)
  g.setAttribute('fly', fly)
  const feathers = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  feathers.onBeforeCompile = (p) => {
    p.uniforms.uClock = clock
    p.vertexShader = p.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute float wing; attribute vec2 fly; uniform float uClock;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `float beat = uClock * 25. + fly.y, reach = abs(wing), lift = (.25 + .95 * sin(beat - reach * .8)) * fly.x; vec3 objectNormal = wing == 0. ? normal : vec3(-sign(wing) * sin(lift), cos(lift), 0.);`)
      .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = position;
        if (wing != 0.) { float l = reach * .23 * fly.x; transformed.x = sign(wing) * (.03 + l * cos(lift)); transformed.y = .03 + l * sin(lift); transformed.z = mix(0., position.z, fly.x); }
        else transformed.y -= .02 * sin(beat) * fly.x;`)
  }
  const birds = new InstancedMesh(g, feathers, COUNT)
  birds.frustumCulled = false
  birds.castShadow = false
  const m = new Matrix4(), at = new Vector3(), q = new Quaternion(), e = new Euler(), one = new Vector3(), n = new Vector3()
  return {
    birds,
    update(p: number, time: number, R: number) {
      const t = theta(p), place = PERCHES.find((k) => t > k.t - 1.15 && t < k.t + (k.span + 1) / R)
      birds.visible = !!place
      if (!place) return
      clock.value = time
      for (let i = 0; i < COUNT; i++) {
        const [a, b, c, d, f] = dice[i], T = place.t + (a - 0.5) * 0.17, side = place.side || (i % 2 ? 1 : -1), off = place.off + side * (0.15 + b * 0.85) * place.wide * (place.side ? 1 : 0.6)
        const u = clamp((2.3 + 1.1 * c - (T - t) * R) / place.span), gone = smooth(0, 0.07, u)
        const w = frame(T, off / R)
        const h = R * (1 + heightAt(normalAt(T, off / R, n)))
        // On the ground: hops, looks about, pecks. Then up and away, ahead of him and to the side.
        const beat = Math.floor(time * 0.7 + a * 9), look = lerp(Math.sin(beat * 12.9) * 1.6, Math.sin((beat + 1) * 12.9) * 1.6, smooth(0.82, 1, (time * 0.7 + a * 9) % 1))
        const peck = Math.max(0, Math.sin(time * (1.1 + b) + c * 9)) ** 14
        const hop = Math.sin(smooth(0.82, 1, (time * 0.7 + a * 9) % 1) * Math.PI) * 0.05
        const out = u * (0.35 + 0.65 * u), ring = gone * (0.10 + 0.12 * u)
        at.copy(w.up).multiplyScalar(h + 0.1 + (1 - gone) * hop + 6.5 * (1 - (1 - u) ** 1.7) * (0.7 + 0.5 * d) * smooth(0, 0.3, u) + Math.sin(time * 1.9 + c * 9) * ring)
        at.addScaledVector(w.back, -(9 + 5 * f) * out + Math.sin(time * 1.3 + a * 9) * ring).addScaledVector(w.right, side * (1.2 + 3 * d) * out + Math.cos(time * 1.1 + b * 9) * ring)
        const heading = lerp(look + a * 6, -side * (0.35 + 0.3 * d) * (1 - 0.6 * u), gone)
        q.copy(w.quaternion).multiply(new Quaternion().setFromEuler(e.set(lerp(0.32 - 1.15 * peck, 0.55 - 0.45 * u, gone), heading, -side * 0.28 * gone * (1 - u) + Math.sin(time * 1.7 + a * 9) * 0.12 * gone, 'YXZ')))
        const show = i < place.count ? smooth(1, 0.9, u) * smooth(place.t - 1.15, place.t - 1.0, t) : 0
        birds.setMatrixAt(i, m.compose(at, q, one.setScalar(1.25 * Math.max(show, 0.001))))
        fly.setXY(i, gone, a * 30)
      }
      birds.instanceMatrix.needsUpdate = fly.needsUpdate = true
    },
  }
}

export function createAmbience(planet: Group) {
  const sparks = fireflies(), fire = stove(), fumes = smoke(), petals = shiuli(), mynas = flight()
  planet.add(sparks.mesh, fire.group, petals.mesh, mynas.birds)
  // The smoke is placed in the scene, so it always rises straight.
  let hung = false
  const base = new Vector3(), n = new Vector3(), Y = new Vector3(0, 1, 0), turn = new Quaternion(), lean = new Quaternion().setFromAxisAngle(Y, 0.95)
  return {
    update(p: number, time: number, R: number, light: Hours, camera: PerspectiveCamera) {
      if (!hung && planet.parent) { planet.parent.add(fumes.mesh); hung = true }
      const u = sparks.u
      u.night.value.set(1 - smooth(0.05, 0.068, p), window4(p, 0.3195, 0.324, 0.332, 0.339), Math.max(window4(p, 0.772, 0.781, 0.809, 0.817), window4(p, 0.846, 0.858, 0.888, 0.897)))
      u.time.value = time
      u.ratio.value = (window.innerHeight * Math.min(devicePixelRatio, 1.5)) / (2 * Math.tan((camera.fov * Math.PI) / 360))
      sparks.mesh.scale.setScalar(R)
      sparks.mesh.visible = u.night.value.x + u.night.value.y + u.night.value.z > 0.01

      // The stove stands by the first house, and again by the last one.
      const first = p < 0.15, home = first || p > 0.945
      fire.group.visible = fumes.mesh.visible = home
      if (home) {
        const T = first ? 0.12 - 1.2 / 4.4 : LAP3 + 5.24 - 1.95 / 13, off = first ? -1.2 / 4.4 : -3.1 / 13, f = frame(T, off)
        const small = first ? 0.86 : 1
        fire.group.position.copy(f.up).multiplyScalar(R * (1 + heightAt(normalAt(T, off, n))))
        fire.group.quaternion.copy(f.quaternion).multiply(turn.setFromAxisAngle(Y, 0.95))
        if (first) fire.group.quaternion.slerp(turn.copy(planet.quaternion).invert().multiply(lean), 0.6)
        fire.group.scale.setScalar(small)
        fire.coals.color.setHex(0xff6a1c).multiplyScalar(0.85 + 0.25 * Math.sin(time * 5.3) * Math.sin(time * 3.1 + 1) + 0.12 * Math.sin(time * 11))
        base.set(0, 0.42, 0.1).multiplyScalar(small).applyQuaternion(fire.group.quaternion).add(fire.group.position).applyQuaternion(planet.quaternion).add(planet.position)
        const s = fumes.u
        s.base.value.copy(base)
        s.up.value.copy(f.up).applyQuaternion(planet.quaternion).lerp(Y, 0.75).normalize()
        s.time.value = time
        s.tall.value = first ? 0.8 : 1.15
        s.amount.value = first ? 0.5 * (1 - smooth(0.12, 0.15, p)) : 0.75 * smooth(0.945, 0.955, p)
        s.sun.value.copy(light.sun.value)
        s.sky.value.copy(light.sky.value)
        s.toSun.value.copy(light.sunDir.value).transformDirection(camera.matrixWorldInverse)
      }

      const falling = window4(p, 0.805, 0.822, 0.893, 0.9)
      petals.mesh.visible = falling > 0.01
      petals.mesh.scale.setScalar(R)
      petals.u.time.value = time
      petals.u.amount.value = falling
      petals.u.light.value.copy(light.sun.value).multiplyScalar(0.18).add(n2.copy(light.sky.value).multiplyScalar(0.45)).add(n2.set(0xffc877).multiplyScalar(0.12))

      mynas.update(p, time, R)
    },
  }
}
const n2 = new Color()
