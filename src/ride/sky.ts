import { BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Mesh, Object3D, PlaneGeometry, Points, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type Texture } from 'three'
import { clamp, lerp, smooth } from './track'
import { maps } from './surface'
import { seeded } from './kit'
import { light } from './terrain'

/** The colour script. One row per beat of the story; the ride blends between rows. */
type Row = { p: number; top: number; low: number; sun: number; power: number; sky: number; ground: number; az: number; el: number; stars: number; cloud: number }
const script: Row[] = [
  { p: 0, top: 0x04060b, low: 0x0b0e16, sun: 0xffd2a0, power: 1.7, sky: 0x1b2740, ground: 0x0a0c12, az: 1.25, el: 0.34, stars: 1, cloud: 0 },
  { p: 0.052, top: 0x04060b, low: 0x121624, sun: 0xffd2a0, power: 1.9, sky: 0x22304e, ground: 0x0e1017, az: 1.25, el: 0.34, stars: 1, cloud: 0 },
  { p: 0.074, top: 0x3a6aa0, low: 0xf7c98a, sun: 0xffd9a0, power: 2.9, sky: 0x6f8fb4, ground: 0x5a432c, az: 0.95, el: 0.3, stars: 0.1, cloud: 0.3 },
  { p: 0.1, top: 0x4a9bd0, low: 0xf6e3bd, sun: 0xffe4b4, power: 3.1, sky: 0x7fa8c6, ground: 0x5c4a30, az: 0.8, el: 0.55, stars: 0, cloud: 0.8 },
  { p: 0.15, top: 0x4a9bd0, low: 0xf3e6cc, sun: 0xffe9c6, power: 3.0, sky: 0x84aac4, ground: 0x5c4c34, az: 0.7, el: 0.6, stars: 0, cloud: 0.8 },
  { p: 0.175, top: 0xb4bfc6, low: 0xe6e9e8, sun: 0xf4f3ee, power: 1.9, sky: 0xa3adb4, ground: 0x77736c, az: 0.7, el: 0.7, stars: 0, cloud: 0.6 },
  { p: 0.236, top: 0x8b9ba6, low: 0xdadedd, sun: 0xeceae4, power: 1.7, sky: 0x97a3ab, ground: 0x6c675f, az: 0.6, el: 0.65, stars: 0, cloud: 0.7 },
  { p: 0.25, top: 0x3c5c8c, low: 0xf5a873, sun: 0xffb070, power: 2.7, sky: 0x5d779f, ground: 0x4c3226, az: 1.25, el: 0.18, stars: 0.1, cloud: 0.5 },
  { p: 0.262, top: 0x3f95d0, low: 0xe6f0ee, sun: 0xfff0d4, power: 3.2, sky: 0x86adc9, ground: 0x5c4c30, az: 0.4, el: 0.95, stars: 0, cloud: 1 },
  { p: 0.274, top: 0x47407a, low: 0xee7d4b, sun: 0xff8d4e, power: 2.4, sky: 0x5a5486, ground: 0x43262a, az: -1.2, el: 0.17, stars: 0.2, cloud: 0.8 },
  { p: 0.281, top: 0x0a0d22, low: 0x2a2540, sun: 0xb9c4ff, power: 0, sky: 0x2c3158, ground: 0x17131d, az: -1.25, el: 0.12, stars: 1, cloud: 0.2 },
  { p: 0.2815, top: 0x0a0d22, low: 0x2a2540, sun: 0xb9c4ff, power: 0, sky: 0x2c3158, ground: 0x17131d, az: 1.0, el: 0.5, stars: 1, cloud: 0.2 },
  { p: 0.287, top: 0x0a0d22, low: 0x241f3a, sun: 0xb9c4ff, power: 0.9, sky: 0x2c3158, ground: 0x17131d, az: 0.8, el: 0.6, stars: 1, cloud: 0.2 },
  { p: 0.293, top: 0x10142c, low: 0x2f2a44, sun: 0xb9c4ff, power: 0, sky: 0x333a62, ground: 0x1a151f, az: 1.2, el: 0.2, stars: 0.8, cloud: 0.4 },
  { p: 0.299, top: 0x64737e, low: 0xa9b2b3, sun: 0xdadfe2, power: 1.6, sky: 0x77858f, ground: 0x3f3b36, az: 1.0, el: 0.5, stars: 0, cloud: 1 },
  { p: 0.306, top: 0x4196cf, low: 0xefe6c8, sun: 0xfff0d4, power: 3.2, sky: 0x86adc9, ground: 0x5c4c30, az: 0.2, el: 0.95, stars: 0, cloud: 1 },
  { p: 0.314, top: 0x47407a, low: 0xee7d4b, sun: 0xff8d4e, power: 2.4, sky: 0x5a5486, ground: 0x43262a, az: -1.2, el: 0.17, stars: 0.2, cloud: 0.8 },
  { p: 0.32, top: 0x0a0d22, low: 0x2a2540, sun: 0xdfe6ff, power: 0, sky: 0x2c3158, ground: 0x17131d, az: -1.25, el: 0.12, stars: 1, cloud: 0.1 },
  { p: 0.3205, top: 0x0a0d22, low: 0x2a2540, sun: 0xdfe6ff, power: 0, sky: 0x2c3158, ground: 0x17131d, az: 0.8, el: 0.35, stars: 1, cloud: 0.1 },
  { p: 0.331, top: 0x0a0d22, low: 0x2a2540, sun: 0xffd089, power: 0, sky: 0x2c3158, ground: 0x17131d, az: -0.7, el: 0.2, stars: 0.9, cloud: 0.1 },
  { p: 0.346, top: 0xd9953f, low: 0xffe0a0, sun: 0xffd089, power: 3.2, sky: 0xb99a72, ground: 0x6b4a2a, az: -0.7, el: 0.34, stars: 0, cloud: 0.5 },
  { p: 0.392, top: 0xc98a42, low: 0xffdc9c, sun: 0xffca80, power: 3.1, sky: 0xb0926c, ground: 0x654628, az: -0.8, el: 0.28, stars: 0, cloud: 0.6 },
  { p: 0.403, top: 0x2b2f57, low: 0xc0744a, sun: 0xff8d4e, power: 1.2, sky: 0x4a4a78, ground: 0x43262a, az: -0.9, el: 0.12, stars: 0.4, cloud: 0.4 },
  { p: 0.4095, top: 0x070814, low: 0x1c1a34, sun: 0xe6ebff, power: 0, sky: 0x232a4a, ground: 0x0d0d16, az: -0.95, el: 0.1, stars: 1, cloud: 0 },
  { p: 0.41, top: 0x070814, low: 0x1c1a34, sun: 0xe6ebff, power: 0, sky: 0x232a4a, ground: 0x0d0d16, az: 0.8, el: 0.36, stars: 1, cloud: 0 },
  { p: 0.42, top: 0x05060f, low: 0x14142a, sun: 0xe6ebff, power: 2.0, sky: 0x232a4a, ground: 0x0d0d16, az: 0.8, el: 0.38, stars: 1, cloud: 0 },
  { p: 0.446, top: 0x05060f, low: 0x101224, sun: 0xe6ebff, power: 2.3, sky: 0x232a4a, ground: 0x0d0d16, az: 0.8, el: 0.38, stars: 1, cloud: 0 },
  { p: 0.459, top: 0xd8c6a2, low: 0xf1e4c8, sun: 0xffe9c8, power: 2.7, sky: 0xb7a98c, ground: 0x7a6444, az: 0.5, el: 0.75, stars: 0, cloud: 0 },
  { p: 0.48, top: 0xd8c6a2, low: 0xf1e4c8, sun: 0xffe9c8, power: 2.7, sky: 0xb7a98c, ground: 0x7a6444, az: 0.5, el: 0.75, stars: 0, cloud: 0 },
  { p: 0.499, top: 0x59646c, low: 0x8f989a, sun: 0xc9d0d4, power: 1.0, sky: 0x6b777f, ground: 0x3d3a36, az: -0.8, el: 0.4, stars: 0, cloud: 1 },
  { p: 0.516, top: 0x0f131d, low: 0x262c38, sun: 0x9fb0d8, power: 0.4, sky: 0x2f3850, ground: 0x16151a, az: -0.7, el: 0.6, stars: 0.1, cloud: 0.4 },
  { p: 0.575, top: 0x141926, low: 0x2f3340, sun: 0x9fb0d8, power: 0.45, sky: 0x343d55, ground: 0x18171c, az: -0.4, el: 0.6, stars: 0.1, cloud: 0.4 },
  { p: 0.6, top: 0x1f2a40, low: 0x5a4a52, sun: 0xffb070, power: 0.8, sky: 0x44506e, ground: 0x2a2228, az: 0.9, el: 0.12, stars: 0.1, cloud: 0.7 },
  { p: 0.622, top: 0x3f74ad, low: 0xffc27a, sun: 0xffd08c, power: 3.5, sky: 0x7f9cba, ground: 0x6b4a34, az: 0.95, el: 0.3, stars: 0, cloud: 1 },
  { p: 0.665, top: 0x3f95d6, low: 0xfbe6c0, sun: 0xffe2ae, power: 3.2, sky: 0x86adc9, ground: 0x6b5138, az: 0.85, el: 0.55, stars: 0, cloud: 1 },
  { p: 0.75, top: 0x3b8fcb, low: 0xe8ecdf, sun: 0xffe7c2, power: 3.1, sky: 0x86adc9, ground: 0x6b5138, az: 0.7, el: 0.65, stars: 0, cloud: 1 },
  { p: 0.766, top: 0x2c2c5c, low: 0xec7b4b, sun: 0xff8d4e, power: 2.0, sky: 0x4d4c7d, ground: 0x43262a, az: -0.8, el: 0.18, stars: 0.3, cloud: 0.8 },
  { p: 0.779, top: 0x0d1026, low: 0x4a2c48, sun: 0xb9b4e0, power: 0.75, sky: 0x33365f, ground: 0x20151f, az: -0.7, el: 0.5, stars: 1, cloud: 0.3 },
  { p: 0.808, top: 0x0d1026, low: 0x4a2c48, sun: 0xb9b4e0, power: 0.75, sky: 0x33365f, ground: 0x20151f, az: -0.7, el: 0.5, stars: 1, cloud: 0.3 },
  { p: 0.82, top: 0x5f7fb0, low: 0xf3b88a, sun: 0xffb98a, power: 1.8, sky: 0x6b7ba0, ground: 0x4a3432, az: -0.8, el: 0.2, stars: 0.1, cloud: 0.6 },
  { p: 0.836, top: 0x2c2c5c, low: 0xec7b4b, sun: 0xff8d4e, power: 2.3, sky: 0x4d4c7d, ground: 0x43262a, az: -0.8, el: 0.2, stars: 0.3, cloud: 0.8 },
  { p: 0.858, top: 0x151634, low: 0x7a3a48, sun: 0xc9b4d0, power: 0.8, sky: 0x3b3863, ground: 0x2a1a22, az: -0.7, el: 0.5, stars: 1, cloud: 0.3 },
  { p: 0.886, top: 0x151634, low: 0x6b3a50, sun: 0xc9b4d0, power: 0.7, sky: 0x36365f, ground: 0x241820, az: -0.6, el: 0.6, stars: 1, cloud: 0.3 },
  { p: 0.902, top: 0x232c35, low: 0x3a4348, sun: 0xdadfe2, power: 0, sky: 0x6b6a72, ground: 0x7d5a33, az: -0.4, el: 0.7, stars: 0, cloud: 0.6 },
  { p: 0.944, top: 0x3a90d2, low: 0xe6f0ee, sun: 0xffe7c2, power: 0, sky: 0x6b6a72, ground: 0x7d5a33, az: 0.4, el: 0.7, stars: 0, cloud: 1 },
  { p: 0.957, top: 0x3a90d2, low: 0xf1ead6, sun: 0xffecc9, power: 3.2, sky: 0x8bb2cc, ground: 0x5c4c30, az: 0.9, el: 0.55, stars: 0, cloud: 1 },
  { p: 0.978, top: 0x5a8fc4, low: 0xf8d49a, sun: 0xffd9a0, power: 3.1, sky: 0x7f9cba, ground: 0x5a4630, az: 1.05, el: 0.36, stars: 0, cloud: 0.9 },
  { p: 1, top: 0x5a8fc4, low: 0xf8cd8c, sun: 0xffd294, power: 3.1, sky: 0x7f9cba, ground: 0x5a4630, az: 1.1, el: 0.32, stars: 0, cloud: 0.9 },
]

let cloudSheet: Texture
export async function loadSky(base: string) {
  cloudSheet = await new TextureLoader().loadAsync(`${base}ride/clouds.webp`)
  cloudSheet.colorSpace = SRGBColorSpace
}

export function createSky() {
  const group = new Group()
  const uniforms = { top: { value: new Color() }, low: { value: new Color() }, sunDir: light.sunDir, sun: light.sun }
  const dome = new Mesh(
    new SphereGeometry(190, 32, 20),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top, low, sunDir, sun; varying vec3 vDir;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float a = smoothstep(-.34, .5, d.y);
          vec3 c = mix(low, top, a);
          c += low * pow(max(0., dot(d, sunDir)), 5.) * .22;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (h(gl_FragCoord.xy) - .5) / 255.; // hides banding, too faint to see as grain
        }`,
    })
  )
  dome.renderOrder = -2
  const random = seeded(12)
  const N = 900
  const at = new Float32Array(N * 3)
  const size = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const z = random() * 2 - 1
    const a = random() * Math.PI * 2
    const r = Math.sqrt(1 - z * z)
    at.set([r * Math.cos(a) * 170, z * 170, r * Math.sin(a) * 170], i * 3)
    size[i] = 1 + random() ** 6 * 2.6
  }
  const sg = new BufferGeometry()
  sg.setAttribute('position', new BufferAttribute(at, 3))
  sg.setAttribute('size', new BufferAttribute(size, 1))
  const starUniforms = { alpha: { value: 1 }, ratio: { value: 1 }, time: { value: 0 } }
  const stars = new Points(sg, new ShaderMaterial({
    uniforms: starUniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float size; uniform float ratio, time; varying float vS; void main(){ float k = fract(position.x * 3.7 + position.y * 1.3), a = sin(time * (1.1 + 2.3 * k) + k * 40.) * sin(time * (.7 + k) + k * 90.); vS = size * (1. + .75 * a) + .5 * a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = size * ratio * 1.25 * (1. + .22 * a); }`,
    fragmentShader: `uniform float alpha; varying float vS; void main(){ gl_FragColor = vec4(vec3(1.,.97,.9), alpha * (.35 + .25 * vS)); }`,
  }))
  stars.renderOrder = -1

  // The moon: huge at the start, and the ground under his wheels in the fifth scene.
  const moon = new Mesh(new SphereGeometry(1, 72, 48), new ShaderMaterial({
    uniforms: { sunDir: { value: new Vector3(0.75, 0.42, 0.5).normalize() }, ...maps },
    vertexShader: `varying vec3 vN, vP; void main(){ vP = normal; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray; uniform sampler2DArray surfaceMap; uniform vec3 sunDir; varying vec3 vN, vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        vec3 a = pow(abs(vP), vec3(5.)); a /= a.x + a.y + a.z; vec3 p = vP * 1.7;
        vec3 c = texture(surfaceMap, vec3(p.yz, 0.)).rgb * a.x + texture(surfaceMap, vec3(p.xz, 0.)).rgb * a.y + texture(surfaceMap, vec3(p.xy, 0.)).rgb * a.z;
        float seas = smoothstep(.45, .62, n(vP * 2.1 + 4.) * .65 + n(vP * 4.6) * .35);
        c = vec3(dot(c, vec3(.33))) * vec3(1., .97, .92) * mix(2.6, 1.5, seas);
        gl_FragColor = vec4(c * (smoothstep(-.08, .85, dot(normalize(vN), sunDir)) * 1.5 + .012), 1.);
        #include <colorspace_fragment>
      }`,
  }))
  // Clouds are pictures of simulated cumulus. Their bright and shaded sides take the colours of the hour.
  const cloudUniforms = { sheet: { value: cloudSheet }, bright: { value: new Color() }, shade: { value: new Color() }, alpha: { value: 1 } }
  const N2 = 22
  const cloudMesh = new InstancedMesh(new PlaneGeometry(1, 448 / 768), new ShaderMaterial({
    uniforms: cloudUniforms, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ float cell = mod(float(gl_InstanceID), 3.); vUv = vec2(uv.x, (uv.y + cell) / 3.); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D sheet; uniform vec3 bright, shade; uniform float alpha; varying vec2 vUv;
      void main(){
        vec4 t = texture2D(sheet, vUv);
        float l = smoothstep(.38, .98, dot(t.rgb, vec3(.33)));
        gl_FragColor = vec4(mix(shade, bright, l), t.a * alpha);
        #include <colorspace_fragment>
      }`,
  }), N2)
  cloudMesh.renderOrder = -1
  cloudMesh.frustumCulled = false
  const o = new Object3D()
  for (let i = 0; i < N2; i++) {
    const a = (i / N2) * Math.PI * 2 + random() * 0.25
    const y = -34 + ((i * 7) % N2) / N2 * 78
    const r = 100 + random() * 40
    const w = (30 + random() * 34) * (r / 110)
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r)
    o.lookAt(0, y * 0.4, 0)
    o.scale.set((random() < 0.5 ? -1 : 1) * w, w, 1)
    o.updateMatrix()
    cloudMesh.setMatrixAt(i, o.matrix)
  }
  group.add(dome, stars, cloudMesh, moon)

  const A = new Color()
  const B = new Color()
  const mix = (out: Color, a: number, b: number, t: number) => out.copy(A.set(a)).lerp(B.set(b), t)
  return {
    group,
    /** For the storm, which lights the clouds up for a moment. */
    air: uniforms, cloud: cloudUniforms,
    setRatio: (r: number) => (starUniforms.ratio.value = r),
    update(p: number, time: number) {
      let i = 0
      while (i < script.length - 2 && p > script[i + 1].p) i++
      const a = script[i]
      const b = script[i + 1]
      const t0 = clamp((p - a.p) / (b.p - a.p))
      const t = t0 * t0 * (3 - 2 * t0)
      const l = (x: number, y: number) => x + (y - x) * t
      mix(uniforms.top.value, a.top, b.top, t)
      mix(uniforms.low.value, a.low, b.low, t)
      const az = l(a.az, b.az)
      const el = l(a.el, b.el)
      light.sunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
      mix(light.sun.value, a.sun, b.sun, t).multiplyScalar(l(a.power, b.power))
      mix(light.sky.value, a.sky, b.sky, t).multiplyScalar(3.2)
      mix(light.ground.value, a.ground, b.ground, t).multiplyScalar(3.2)
      light.haze.value.copy(uniforms.low.value)
      starUniforms.alpha.value = l(a.stars, b.stars)
      starUniforms.time.value = time
      stars.visible = starUniforms.alpha.value > 0.01
      const cloud = l(a.cloud, b.cloud)
      cloudUniforms.alpha.value = clamp((cloud - 0.15) / 0.5)
      cloudMesh.visible = cloudUniforms.alpha.value > 0.01
      cloudUniforms.bright.value.set(0xffffff).lerp(A.copy(light.sun.value).multiplyScalar(0.36), 0.6).lerp(uniforms.low.value, 0.22)
      cloudUniforms.shade.value.copy(uniforms.top.value).lerp(uniforms.low.value, 0.55).multiplyScalar(0.86)
      cloudMesh.rotation.y = time * 0.004 + p * 2.2
      stars.rotation.x = p * 1.5
      // Overhead at the start; later it comes down out of the night to meet the road.
      const down = smooth(0.401, 0.425, p)
      const early = p < 0.09
      moon.visible = early || (p > 0.396 && p < 0.426)
      if (early) moon.position.set(-35.5, 3.4 + smooth(0.045, 0.085, p) * 50, -44)
      else moon.position.set(lerp(-9, 0, down), lerp(20, -15, down), lerp(-64, -26, down))
      moon.scale.setScalar(early ? 4.6 : lerp(6, 13, down))
      moon.rotation.set(0.3, 0.8 + p * 3, 0)
    },
  }
}
