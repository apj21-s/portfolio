import { BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, type PerspectiveCamera, type Vector3 } from 'three'
import { seeded } from './kit'

/**
 * Dust lifted by the back wheel. Each grain's place depends only on distance ridden, so the trail
 * runs forwards and backwards with the scroll and never jumps.
 */
export function createDust() {
  const N = 90
  const TRAIL = 3.4
  const r = seeded(77)
  const seed = new Float32Array(N * 4)
  for (let i = 0; i < N * 4; i++) seed[i] = r()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3))
  g.setAttribute('seed', new BufferAttribute(seed, 4))
  const u = { ridden: { value: 0 }, amount: { value: 0 }, radius: { value: 10 }, tint: { value: new Color() }, size: { value: 500 } }
  const points = new Points(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float ridden, radius, size; varying float vA; varying vec2 vS;
      void main() {
        float age = fract(seed.x + ridden / ${TRAIL.toFixed(1)});
        float back = .62 + age * ${TRAIL.toFixed(1)};
        float lift = (.05 + seed.y * .55) * sqrt(age) * (1. - age * .35);
        float side = (seed.z - .5) * (.12 + age * .85);
        float a = back / radius; float r = radius + lift;
        vec4 w = vec4(side, r * cos(a) - radius, r * sin(a), 1.);
        vA = smoothstep(0., .06, age) * pow(1. - age, 1.6) * (.35 + .65 * seed.w); vS = seed.yz;
        vec4 e = viewMatrix * w; gl_Position = projectionMatrix * e;
        gl_PointSize = size * (.1 + age * .85) * (.6 + seed.w * .7) / -e.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint; uniform float amount; varying float vA; varying vec2 vS;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.; float d = length(q);
        float puff = smoothstep(1., .1, d + (n(gl_PointCoord * 4. + vS * 30.) - .5) * .7);
        gl_FragColor = vec4(tint, puff * vA * amount * .5);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  points.frustumCulled = false
  const c = new Color()
  return {
    points,
    update(metres: number, amount: number, light: { sun: { value: Color }; sky: { value: Color } }, R: number, _right: Vector3, camera: PerspectiveCamera) {
      u.ridden.value = metres
      u.amount.value = amount
      u.radius.value = R
      u.tint.value.set(0xd8a06a).multiply(c.copy(light.sun.value).multiplyScalar(0.22).add(c.clone().copy(light.sky.value).multiplyScalar(0.16)))
      u.size.value = (window.innerHeight * Math.min(devicePixelRatio, 1.5)) / (2 * Math.tan((camera.fov * Math.PI) / 360))
      points.visible = amount > 0.01
    },
  }
}
