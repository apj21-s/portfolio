import { BackSide, BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, Points, ShaderMaterial, SphereGeometry, Vector3 } from 'three'
import { clamp, window4 } from './track'
import { seeded } from './kit'
import { light } from './terrain'

/** The colour script. One row per beat of the story; the ride blends between rows. */
type Row = { p: number; top: number; low: number; sun: number; power: number; sky: number; ground: number; az: number; el: number; stars: number; cloud: number }
const script: Row[] = [
  { p: 0.0, top: 0x04060b, low: 0x0b0e16, sun: 0xfff3e2, power: 2.5, sky: 0x1b2740, ground: 0x0a0c12, az: 0.9, el: 0.28, stars: 1, cloud: 0 },
  { p: 0.095, top: 0x04060b, low: 0x0f1420, sun: 0xfff3e2, power: 2.5, sky: 0x1b2740, ground: 0x0a0c12, az: 0.85, el: 0.26, stars: 1, cloud: 0 },
  { p: 0.12, top: 0x101f40, low: 0x7a5670, sun: 0xffc9a0, power: 2.6, sky: 0x33456e, ground: 0x241d26, az: 0.8, el: 0.24, stars: 0.6, cloud: 0 },
  { p: 0.15, top: 0x2f4f80, low: 0xf3a56f, sun: 0xffb070, power: 2.9, sky: 0x54719f, ground: 0x4c3226, az: 0.75, el: 0.24, stars: 0.12, cloud: 0.35 },
  { p: 0.23, top: 0x3f86bf, low: 0xf2dfc0, sun: 0xffdca8, power: 3.0, sky: 0x7aa2c4, ground: 0x5a432c, az: 0.7, el: 0.45, stars: 0, cloud: 0.9 },
  { p: 0.375, top: 0x3b8fcb, low: 0xdcecf0, sun: 0xffe7c2, power: 3.1, sky: 0x86adc9, ground: 0x5c4c30, az: 0.6, el: 0.7, stars: 0, cloud: 1 },
  { p: 0.42, top: 0x2c2c5c, low: 0xec7b4b, sun: 0xff8d4e, power: 2.3, sky: 0x4d4c7d, ground: 0x43262a, az: -0.8, el: 0.2, stars: 0.3, cloud: 0.8 },
  { p: 0.47, top: 0x12142c, low: 0x6b3a50, sun: 0xb9b4e0, power: 0.75, sky: 0x33365f, ground: 0x20151f, az: -0.7, el: 0.5, stars: 1, cloud: 0.3 },
  { p: 0.52, top: 0x4b7fa6, low: 0xdbe4dc, sun: 0xffe0b0, power: 2.8, sky: 0x7d9cb5, ground: 0x54432f, az: -0.6, el: 0.6, stars: 0, cloud: 1 },
  { p: 0.59, top: 0x4a5a68, low: 0xa8b1b0, sun: 0xdadfe2, power: 1.5, sky: 0x74838e, ground: 0x3d3a36, az: -0.5, el: 0.7, stars: 0, cloud: 1 },
  { p: 0.625, top: 0x232c35, low: 0x3a4348, sun: 0xdadfe2, power: 0.0, sky: 0x6b6a72, ground: 0x7d5a33, az: -0.4, el: 0.7, stars: 0, cloud: 0.6 },
  { p: 0.68, top: 0x3a90d2, low: 0xe6f0ee, sun: 0xffe7c2, power: 0.0, sky: 0x6b6a72, ground: 0x7d5a33, az: 0.2, el: 0.7, stars: 0, cloud: 1 },
  { p: 0.762, top: 0x3a90d2, low: 0xe6f0ee, sun: 0xffe7c2, power: 0.0, sky: 0x6b6a72, ground: 0x7d5a33, az: 0.4, el: 0.7, stars: 0, cloud: 1 },
  { p: 0.785, top: 0x3a90d2, low: 0xe6f0ee, sun: 0xffecc9, power: 3.2, sky: 0x8bb2cc, ground: 0x5c4c30, az: 0.5, el: 0.75, stars: 0, cloud: 1 },
  { p: 0.9, top: 0x3b86c2, low: 0xefe2c6, sun: 0xffdba0, power: 3.1, sky: 0x80a4bf, ground: 0x5a4630, az: 0.7, el: 0.5, stars: 0, cloud: 1 },
  { p: 0.955, top: 0x3478b4, low: 0xf0dcb8, sun: 0xffd6a0, power: 3.1, sky: 0x7899b8, ground: 0x5a4532, az: -0.2, el: 0.55, stars: 0, cloud: 1 },
  { p: 1.0, top: 0x2c5f97, low: 0xf6d2a6, sun: 0xffc585, power: 3.1, sky: 0x6a88ac, ground: 0x5a4232, az: -1.15, el: 0.55, stars: 0.15, cloud: 1 },
]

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
          c += (h(gl_FragCoord.xy) - .5) / 255.;
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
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
  const starUniforms = { alpha: { value: 1 }, ratio: { value: 1 } }
  const stars = new Points(sg, new ShaderMaterial({
    uniforms: starUniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float size; uniform float ratio; varying float vS; void main(){ vS=size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = size * ratio * 1.25; }`,
    fragmentShader: `uniform float alpha; varying float vS; void main(){ gl_FragColor = vec4(vec3(1.,.97,.9), alpha * (.35 + .25 * vS)); }`,
  }))
  stars.renderOrder = -1

  // The Earth, seen from the starting moon. A quiet reminder of where the school rover was built.
  const earth = new Mesh(new SphereGeometry(9, 40, 28), new ShaderMaterial({
    uniforms: { sunDir: light.sunDir }, transparent: true,
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vP = normal; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir; varying vec3 vN, vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        float land = smoothstep(.5,.56, n(vP*2.3+3.)*.65 + n(vP*6.)*.35);
        float cloud = smoothstep(.52,.75, n(vP*vec3(3.,7.,3.)+9.)*.6 + n(vP*11.)*.4);
        vec3 c = mix(vec3(.03,.13,.32), mix(vec3(.13,.24,.1), vec3(.42,.33,.18), n(vP*4.)), land);
        c = mix(c, vec3(.88), cloud*.85);
        float d = max(0., dot(vN, sunDir));
        float rim = pow(1.-abs(dot(vN, normalize(vec3(0.,0.,1.)))), 3.);
        gl_FragColor = vec4(c*(d*1.35+.012) + vec3(.12,.3,.6)*rim*d, 1.);
        #include <colorspace_fragment>
      }`,
  }))
  const cloudMesh = new InstancedMesh(new IcosahedronGeometry(1, 2), new MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a8f96 }), 90)
  const o = new Object3D()
  const c = new Color()
  let k = 0
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + random() * 0.3
    const y = -26 + random() * 54
    const r = 82 + random() * 30
    const s = 0.8 + random() * 1.1
    for (let j = 0; j < 6; j++) {
      const u = j / 5 - 0.5
      o.position.set(Math.cos(a) * r - Math.sin(a) * u * 19 * s, y + (random() - 0.5) * 1.6 + (0.25 - u * u) * 7 * s, Math.sin(a) * r + Math.cos(a) * u * 19 * s)
      const w = (1.5 + (0.27 - u * u) * 15) * s
      o.scale.set(w * 1.25, w * 0.62, w * 1.25)
      o.updateMatrix()
      cloudMesh.setMatrixAt(k, o.matrix)
      cloudMesh.setColorAt(k++, c.setScalar(0.94 + random() * 0.08))
    }
  }
  const cloudMaterial = cloudMesh.material as MeshLambertMaterial
  group.add(dome, stars, cloudMesh, earth)

  const A = new Color()
  const B = new Color()
  const mix = (out: Color, a: number, b: number, t: number) => out.copy(A.set(a)).lerp(B.set(b), t)
  return {
    group,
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
      stars.visible = starUniforms.alpha.value > 0.01
      const cloud = l(a.cloud, b.cloud)
      cloudMesh.scale.setScalar(1.6 - 0.6 * cloud)
      cloudMesh.visible = cloud > 0.25
      cloudMaterial.emissive.copy(uniforms.low.value).multiplyScalar(0.55)
      cloudMesh.rotation.y = time * 0.004 + p * 2.2
      stars.rotation.x = p * 1.5
      const e = 1 - window4(p, 0.1, 0.17, 2, 3)
      earth.visible = e > 0.01
      earth.position.set(-46, 24 + (1 - e) * 60, -92)
      earth.rotation.set(0.3, time * 0.01 + 2, 0.2)
    },
  }
}
