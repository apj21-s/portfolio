import { BufferAttribute, Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, TextureLoader, Vector3, type PerspectiveCamera, type Texture } from 'three'
import { seeded } from './kit'
import { heightAt } from './terrain'
import { JUMP, R1, clamp, frame, metres, normalAt, smooth, theta, window4 } from './track'

/** Two simulated puffs, 24 pictures each. Red, green and blue hold the light from the right, from above and from the left. */
export const puffSheet: { value: Texture | null } = { value: null }
export async function loadDust(base: string) {
  puffSheet.value = await new TextureLoader().loadAsync(`${base}ride/dust.webp`)
}
/** Reads the sheet at any moment `n` (0 to 23) of a puff's life, and lights it. `l` points to the sun, seen from the picture. */
export const PUFF = /* glsl */ `
  uniform sampler2D sheet;
  vec4 puffAt(vec2 uv, float n, float which) {
    n = clamp(n, 0., 22.99); float a = floor(n) + which * 24., b = a + 1.;
    vec4 A = texture2D(sheet, (vec2(mod(a, 8.), 5. - floor(a / 8.)) + uv) / vec2(8., 6.));
    vec4 B = texture2D(sheet, (vec2(mod(b, 8.), 5. - floor(b / 8.)) + uv) / vec2(8., 6.));
    return mix(A, B, fract(n));
  }
  float puffLight(vec4 s, vec3 l) {
    vec3 w = l * l;
    return w.x * (l.x > 0. ? s.r : s.b) + w.y * (l.y > 0. ? s.g : 1. - .85 * s.g) + w.z * (l.z > 0. ? .45 + .5 * max(s.g, max(s.r, s.b)) : .25 + .9 * (1. - s.a));
  }`

/**
 * Dust from a dirt road. Where a puff or a pebble lies depends only on the distance ridden (the trail) and on p (the landing),
 * so everything runs backwards with the scroll. `time` keeps the cloud rolling and drifting while the reader stands still.
 */
const TRAIL = 3.2, GRIT = 1.5
const PUFFS = 38, RING = 36, STONES = 40, CHIPS = 76
/** Contact points of the two wheels, in metres behind the middle of the bicycle. */
const REAR = 0.5, FRONT = -0.68

export function createDust() {
  const N = PUFFS + RING + STONES + CHIPS
  const r = seeded(77)
  const seed = new Float32Array(N * 4), kind = new Float32Array(N), rise = new Float32Array(N)
  const land = theta(JUMP.to), n = new Vector3()
  for (let i = 0; i < N; i++) {
    const k = i < PUFFS ? 0 : i < PUFFS + RING ? 1 : i < PUFFS + RING + STONES ? 2 : 3
    // Evenly spread, then shaken a little: no holes in the ring and no clumps in the trail.
    const j = i - [0, PUFFS, PUFFS + RING, PUFFS + RING + STONES][k], count = [PUFFS, RING, STONES, CHIPS][k]
    seed.set([(j + r() * 0.9) / count, r(), r(), r()], i * 4)
    kind[i] = k
    if (k !== 1 && k !== 3) continue
    // The ground beside the road is not level; the cloud follows it.
    const a = seed[i * 4] * Math.PI * 2, out = k === 1 ? 2.1 : 2.4
    rise[i] = heightAt(normalAt(land - (Math.sin(a) * out * 0.8) / R1, (Math.cos(a) * out) / R1, n)) * R1
  }
  const g = new InstancedBufferGeometry()
  // Eight sides instead of four: the corners of a puff are empty, and empty pixels cost as much as full ones.
  const K = 0.42
  g.setAttribute('position', new BufferAttribute(new Float32Array([-K, -1, 0, K, -1, 0, 1, -K, 0, 1, K, 0, K, 1, 0, -K, 1, 0, -1, K, 0, -1, -K, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7])
  g.setAttribute('seed', new InstancedBufferAttribute(seed, 4))
  g.setAttribute('kind', new InstancedBufferAttribute(kind, 1))
  g.setAttribute('rise', new InstancedBufferAttribute(rise, 1))
  g.instanceCount = N
  const u = {
    sheet: puffSheet, ridden: { value: 0 }, radius: { value: 10 }, time: { value: 0 }, burst: { value: -1 }, landed: { value: 99 }, still: { value: 0 },
    trail: { value: 0 }, size: { value: 1 }, bend: { value: 0 }, wet: { value: 0 }, tint: { value: new Color() }, sun: { value: new Color() }, sky: { value: new Color() }, toSun: { value: new Vector3() },
  }
  const cloud = new Mesh(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 seed; attribute float kind, rise;
      uniform float ridden, radius, time, burst, landed, still, trail, size, bend, wet; uniform vec3 toSun;
      varying vec2 vUv; varying vec3 vL; varying vec4 vS; varying float vA, vH, vFrame;
      const vec2 WIND = vec2(.34, .16);
      /** x sideways, y up, z back along the road. */
      vec3 place(vec3 q) { float a = q.z / radius, r = radius + q.y, b = q.x / r; return vec3(r * sin(b) + bend * q.z * q.z, r * cos(b) * cos(a) - radius, r * cos(b) * sin(a)); }
      float hop(float q) { return q < 1. ? 4. * q * (1. - q) : q < 1.45 ? .5 * (q - 1.) * (1.45 - q) * 4. : 0.; }
      void main() {
        vec3 q = vec3(0.); float big = 0., spin = 0., ground = 0.; vA = 0.; vFrame = 0.; vS = seed;
        // Each puff lives through a slow turn of its own: it swells out of the cloud, leans with the wind and thins again.
        float beat = fract(seed.w * 7. + time * (.085 + .05 * seed.y)), live = smoothstep(0., .28, beat) * smoothstep(1., .55, beat);
        if (kind < .5) {
          float age = fract(seed.x + ridden / ${TRAIL.toFixed(1)}), front = step(seed.y, .28), from = mix(${REAR.toFixed(2)}, ${FRONT.toFixed(2)}, front) * size;
          float wide = pow(age, .7);
          big = (.13 + .50 * wide) * (.65 + .7 * seed.z) * mix(1., .72, front) * (.9 + .25 * beat) * size;
          q = vec3((seed.w - .5) * (.10 + .9 * age) + WIND.x * (age * .5 + beat * .5 * wide), big * .42 + wide * (.02 + .34 * seed.z + .16 * beat), from + age * ${TRAIL.toFixed(1)} + WIND.y * beat * wide);
          q.xy *= size;
          vA = smoothstep(0., .05, age) * pow(1. - age, 1.35) * live * trail * smoothstep(landed + .5, landed - .3, q.z);
          vFrame = 23. * (.05 + age * .55 + beat * .38); spin = (seed.z - .5) * 5. + (beat + age * 1.5) * mix(-.9, .9, step(.5, seed.w));
        } else if (kind < 1.5) {
          if (burst > 0.) {
            // A low ring that runs out over the ground, and a third of it that goes up in the middle.
            float u = burst, high = step(.68, seed.y), a = seed.x * 6.2832, fast = 1. - exp(-6.5 * u);
            float out_ = (.55 + .75 * seed.z) * mix(1.9, .75, high) * fast + .12, wheel = mix(${REAR.toFixed(2)}, ${FRONT.toFixed(2)}, step(.5, seed.w));
            big = (.20 + (.36 + .34 * seed.w) * (1. - exp(-5. * u)) + .16 * u + .07 * beat) * mix(1., 1.15, high);
            float up = mix(.05 + .30 * seed.w, .45 + .75 * seed.w, high) * smoothstep(.03, .5, u) * (1. - .35 * smoothstep(.5, 1., u));
            ground = rise * min(1., out_ / 2.1);
            q = vec3(cos(a) * out_ + WIND.x * (u * .7 + beat * .7), big * .40 + up + .16 * beat * u + ground, wheel + sin(a) * out_ * .8 + landed + WIND.y * beat);
            vA = smoothstep(0., .02, u) * pow(1. - u, 1.25) * mix(.35 + .65 * live, 1., smoothstep(.14, .0, u));
            vFrame = 23. * (.04 + .62 * (1. - exp(-3. * u)) + beat * .30);
            // It rolls the way it runs.
            float across = (viewMatrix * vec4(cos(a), 0., sin(a), 0.)).x; spin = seed.y * 6.28 - across * out_ / big * .55 + (beat - .5) * mix(-.7, .7, step(.5, seed.z));
          }
        } else {
          float f, h, far;
          if (kind < 2.5) {
            f = fract(seed.x + ridden / ${GRIT.toFixed(1)}); far = f / (.45 + .3 * seed.y); h = (.06 + .24 * seed.z * seed.z) * mix(1., 1.7, wet) * hop(far);
            q = vec3((seed.w - .5) * (.06 + .55 * min(far, 1.4)), h, ${REAR.toFixed(2)} * size - .05 + f * ${GRIT.toFixed(1)} * .8 + .35 * min(far, 1.4)); q.xy *= size;
            vA = trail * smoothstep(0., .03, f) * smoothstep(1., .8, f); big = (.006 + .010 * seed.y * seed.y) * mix(1., .7, wet) * size * step(q.z, landed + .1);
          } else if (burst > 0.) {
            float a = seed.x * 6.2832 * 3.; f = burst; far = f / (.12 + .22 * seed.z); h = (.18 + 1.05 * seed.z * seed.z) * hop(far);
            float out_ = (.5 + 2. * seed.w) * min(far, 1.45) / 1.45;
            ground = rise * min(1., out_ / 2.4);
            q = vec3(cos(a) * out_, h + ground, mix(${REAR.toFixed(2)}, ${FRONT.toFixed(2)}, step(.5, seed.y)) + sin(a) * out_ * .8 + landed);
            vA = smoothstep(1., .75, f); big = .008 + .020 * seed.y * seed.y * seed.y;
          }
          // Nobody scrolling: what is still in the air comes down.
          q.y = mix(q.y, ground, still * still) + big * .6; spin = seed.y * 30. + far * 9.;
        }
        vec3 w = place(q); vec4 e = viewMatrix * vec4(w, 1.);
        // Thin out in front of the lens, and never draw what cannot be seen.
        if (kind < 1.5) {
          vA *= smoothstep(1.3, 3.3, -e.z);
          // Thinner right at his legs, so no puff is seen cut by them.
          vec2 body = max(abs(vec2(q.x, q.z)) - vec2(.05, .7) * size, 0.); vA *= mix(.22, 1., smoothstep(.05, .75, length(body) + max(0., .25 - q.y)));
        }
        if (vA < .008 || e.z > -.2) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float c = cos(spin), s = sin(spin); vec2 k = mat2(c, s, -s, c) * position.xy * big;
        vec3 at = w + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * k.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * k.y;
        vH = length(at + vec3(0., radius, 0.)) - radius - ground;
        vL = vec3(mat2(c, -s, s, c) * toSun.xy, toSun.z); vUv = position.xy * .5 + .5; vS.x = kind;
        e.xy += k; gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint, sun, sky; uniform float wet; varying vec2 vUv; varying vec3 vL; varying vec4 vS; varying float vA, vH, vFrame;
      ${PUFF}
      void main() {
        if (vS.x < 1.5) {
          vec4 s = puffAt(vUv, vFrame, step(.5, fract(vS.w * 5.)));
          float a = s.a * vA * smoothstep(-.03, .17, vH) * mix(1., .2, wet);
          if (a < .003) discard;
          vec3 c = mix(tint, vec3(.58, .60, .60), wet);
          gl_FragColor = vec4(c * (sun * pow(puffLight(s, vL), 1.35) * .70 + sky * vec3(.82, .95, 1.15) * (.10 + .15 * s.g)), a);
        } else {
          // A pebble: a lumpy disc shaded like a ball. In the rain it is a drop.
          vec2 q = vUv * 2. - 1.; float t = atan(q.y, q.x), d = length(q) * (1. + mix(.16, 0., wet) * (sin(t * 3. + vS.y * 40.) + .6 * sin(t * 5. + vS.z * 30.)));
          if (d > 1.) discard;
          vec3 n = vec3(q, sqrt(max(0., 1. - d * d)));
          vec3 c = mix(tint * (.45 + .75 * vS.w), vec3(.80, .76, .68), wet);
          gl_FragColor = vec4(c * (sun * max(0., dot(n, vL)) * .40 + sky * (.26 + .12 * n.y)), smoothstep(1., .72, d) * min(1., vA * 3.) * mix(1., .55, wet));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  cloud.frustumCulled = false
  cloud.renderOrder = 1
  const EARTH = new Color(0xcb925e), REGOLITH = new Color(0x9a968e)
  return {
    cloud,
    /** `tall` is his height compared with now, `air` 1 while he flies, `idle` 1 when nobody scrolls, `soaked` 1 on a wet road. */
    update(p: number, time: number, R: number, tall: number, air: number, idle: number, soaked: number, inPocket: number, light: { sun: { value: Color }; sky: { value: Color }; sunDir: { value: Vector3 } }, camera: PerspectiveCamera) {
      const since = metres(p) - metres(JUMP.to)
      u.burst.value = clamp((p - JUMP.to + 0.0003) / 0.021, -1, 1)
      const gone = u.burst.value >= 1
      if (gone) u.burst.value = -1
      u.trail.value = smooth(0.075, 0.1, p) * (1 - air) * (1 - 0.92 * inPocket) * 0.82
      cloud.visible = u.trail.value > 0.01 || u.burst.value > 0
      if (!cloud.visible) return
      u.landed.value = p < JUMP.to - 0.001 ? 99 : since
      u.ridden.value = metres(p)
      u.radius.value = R
      u.time.value = time
      u.size.value = tall
      u.still.value = idle
      u.wet.value = soaked
      // The road bends away behind him; the trail bends with it.
      const f = frame(theta(p)), a = 3 / R
      u.bend.value = (normalAt(theta(p) - a, 0, n).dot(f.right) * R) / 9
      u.tint.value.copy(EARTH).lerp(REGOLITH, window4(p, 0.406, 0.418, 0.482, 0.492))
      u.sun.value.copy(light.sun.value)
      u.sky.value.copy(light.sky.value)
      camera.updateMatrixWorld()
      u.toSun.value.copy(light.sunDir.value).transformDirection(camera.matrixWorldInverse)
    },
  }
}
