import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, ShaderMaterial, Shape, ShapeGeometry, TorusGeometry, Vector3 } from 'three'
import { Kit, paint } from './kit'
import { POCKET, R1, frame, lerp, smooth } from './track'
import { light } from './terrain'
import { maps } from './surface'

/** Half-width and height of the pocket along its length, u from 0 (mouth) to 1. */
const size = (u: number) => {
  const mouth = Math.exp(-u * 9) + 0.75 * Math.exp(-(1 - u) * 9)
  return { w: 2.35 + mouth * 0.75, h: 2.95 + mouth * 0.75 }
}

/** The inside of a jeans pocket. Counting steps was hardest there, so that is where the lamp comes on. */
export function createPocket(planet: Group) {
  const group = new Group()
  const A = 110
  const B = 44
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let i = 0; i <= A; i++) {
    const u = i / A
    const f = frame(lerp(POCKET.from, POCKET.to, u))
    const s = size(u)
    for (let j = 0; j <= B; j++) {
      const a = (j / B) * Math.PI * 2
      const fold = 0.09 * Math.sin(u * 23 + Math.sin(a * 3) * 1.7) * Math.max(0, Math.sin(a))
      const x = Math.cos(a) * (s.w + fold)
      const y = Math.max(0.035, s.h * 0.42 + Math.sin(a) * (s.h * 0.58 + fold))
      const v = f.up.clone().multiplyScalar(R1 + y).addScaledVector(f.right, x)
      pos.push(v.x, v.y, v.z)
      uv.push(u * (POCKET.to - POCKET.from) * R1, (j / B) * 13)
    }
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) {
    const a = i * (B + 1) + j
    index.push(a, a + 1, a + B + 1, a + 1, a + B + 2, a + B + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const lamp = { at: { value: new Vector3() }, dir: { value: new Vector3(0, 0, -1) }, power: { value: 0 } }
  const denim = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { ...light, ...maps, lampAt: lamp.at, lampDir: lamp.dir, lampPower: lamp.power, len: { value: (POCKET.to - POCKET.from) * R1 } },
    vertexShader: `varying vec2 vUv; varying vec3 vPos, vN; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vPos = w.xyz; vN = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir, sun, sky, ground, lampAt, lampDir; uniform float lampPower, len;
      precision highp sampler2DArray; uniform sampler2DArray surfaceMap, reliefMap;
      varying vec2 vUv; varying vec3 vPos, vN;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      // Dashed thread running along x at height 0.
      float thread(vec2 p, float w, float dash){ float a = smoothstep(w, w*.55, abs(p.y)); float d = fract(p.x/dash); return a * smoothstep(.0,.08,d) * smoothstep(.74,.66,d); }
      void main(){
        vec3 view = normalize(cameraPosition - vPos);
        vec3 nrm = normalize(vN); if (dot(nrm, view) < 0.) nrm = -nrm;
        float inside = step(0., dot(vN, view));
        vec2 p = vUv;
        vec3 photo = texture(surfaceMap, vec3(p.yx * .62, 8.)).rgb;
        vec3 bump = texture(reliefMap, vec3(p.yx * .62, 8.)).xyz;
        float weave = dot(photo, vec3(.33)) * 3.2;
        float edge = min(p.x, len - p.x);
        float worn = smoothstep(.9,.0,edge)*.4 + smoothstep(.55,.8,n(p*1.1))*.18;
        vec3 indigo = photo * vec3(.8,.72,.86) * mix(.55, 1., bump.z);
        indigo = mix(indigo, vec3(.42,.52,.66), worn*(.3+.6*weave));
        // Fold shading from the photo's relief, along and around the pocket.
        vec3 alongT = normalize(dFdx(vPos)*dFdy(p.y) - dFdy(vPos)*dFdx(p.y) + 1e-6), aroundT = cross(nrm, alongT);
        nrm = normalize(nrm + (alongT*(bump.y*2.-1.) + aroundT*(bump.x*2.-1.)) * .9);
        // Felled seams run the length of the pocket; hems sit at both ends.
        float s1 = abs(p.y - 3.25), s2 = abs(p.y - 9.6);
        float seam = min(s1, s2);
        indigo *= 1. - .35*smoothstep(.17,.13,abs(seam-.0))*smoothstep(.02,.14,seam);
        float th = 0.;
        th = max(th, thread(vec2(p.x, seam-.075), .02, .17));
        th = max(th, thread(vec2(p.x+.08, seam-.15), .02, .17));
        th = max(th, thread(vec2(p.y, edge-.16), .024, .19));
        th = max(th, thread(vec2(p.y+.07, edge-.46), .024, .19));
        indigo *= 1. - .3*smoothstep(.05,.0,abs(edge-.54));
        vec3 base = mix(indigo, vec3(.72,.36,.08), th);
        vec3 lit = (sun*max(0.,dot(nrm,sunDir)) + mix(ground, sky, nrm.y*.5+.5)) / 3.14159;
        // Daylight falls off quickly inside each opening.
        float day = exp(-p.x*1.3) * .55 + exp(-(len-p.x)*.95)*1.2;
        vec3 inner = vec3(.75,.86,.95)*day + vec3(.018,.022,.034);
        vec3 toLamp = vPos - lampAt; float dist = length(toLamp); toLamp /= dist;
        float cone = smoothstep(.66,.95, dot(toLamp, lampDir));
        float spill = .16/(1.+dist*dist*.55);
        float fall = 1./(1. + dist*dist*.055);
        inner += vec3(1.,.8,.5) * lampPower * (cone*fall*15.*(.35+.65*max(0.,dot(nrm,-toLamp))) + spill*4.5);
        vec3 c = base * mix(lit, inner, inside) + inside*lampPower*cone*fall*vec3(.26,.17,.07)*(.4+.4*weave);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  group.add(new Mesh(g, denim))

  // Copper rivets at the mouth, a leather patch above it.
  const place = (o: Object3D, u: number, x: number, y: number, turn = 0) => {
    const f = frame(lerp(POCKET.from, POCKET.to, u))
    o.position.copy(f.up).multiplyScalar(R1 + y).addScaledVector(f.right, x)
    o.quaternion.copy(f.quaternion)
    o.rotateY(turn)
    group.add(o)
    return o
  }
  for (const [u, x] of [[0.03, 3.02], [0.03, -3.02], [0.97, 2.85], [0.97, -2.85]]) {
    const r = new Kit().ball(0.17, 0xb8693f, [0, 0, 0], [0.5, 1, 1], 2).add(new TorusGeometry(0.13, 0.03, 6, 18), 0xd08a58, [Math.sign(x) * 0.07, 0, 0], [0, Math.PI / 2, 0]).mesh()
    place(r, u, x, 1.95)
  }
  const patch = new Mesh(
    new PlaneGeometry(1.7, 0.95, 8, 1),
    new MeshLambertMaterial({ side: DoubleSide, map: paint(512, 288, (c) => {
      c.fillStyle = '#a8713d'
      c.fillRect(0, 0, 512, 288)
      for (let i = 0; i < 900; i++) {
        c.fillStyle = `rgba(${i % 2 ? '60,32,12' : '225,170,110'},.07)`
        c.fillRect((i * 97) % 512, (i * 53) % 288, 14, 2)
      }
      c.strokeStyle = '#5c3617'
      c.lineWidth = 5
      c.setLineDash([15, 10])
      c.strokeRect(20, 20, 472, 248)
      c.fillStyle = '#5c3617'
      c.textAlign = 'center'
      c.font = '700 118px "Anek Latin Variable", sans-serif'
      c.fillText('Stride', 256, 184)
    }) })
  )
  place(patch, -0.004, 0, size(0).h - 0.2)
  patch.rotateX(0.1)

  // Stitched figures on the wall: the error before, then after.
  const figure = (text: string, note: string) => new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, map: paint(1024, 512, (c) => {
    c.textAlign = 'center'
    c.lineJoin = 'round'
    c.font = '800 300px "Anek Latin Variable", sans-serif'
    c.setLineDash([24, 11])
    c.lineWidth = 11
    c.strokeStyle = '#e39a3d'
    c.strokeText(text, 512, 290)
    c.setLineDash([])
    c.fillStyle = '#e8dcc1'
    c.font = '600 74px "Anek Latin Variable", sans-serif'
    c.fillText(note, 512, 430)
  }) })
  const signs = [
    { m: figure('45.6%', 'average error, before'), u: 0.25, side: -1 },
    { m: figure('5.5%', 'average error, after'), u: 0.58, side: -1 },
  ].map(({ m, u, side }) => {
    const mesh = new Mesh(new PlaneGeometry(2.1, 1.05), m)
    place(mesh, u, side * 1.42, 1.72, -side * 0.62)
    return { m, u }
  })

  // Footprints: scattered while the count is wrong, a clean left-right line once it is right.
  const sole = new Shape()
  sole.moveTo(0, -0.17)
  sole.bezierCurveTo(0.075, -0.17, 0.06, -0.04, 0.052, 0)
  sole.bezierCurveTo(0.1, 0.1, 0.07, 0.19, 0, 0.19)
  sole.bezierCurveTo(-0.07, 0.19, -0.075, 0.09, -0.045, 0)
  sole.bezierCurveTo(-0.055, -0.05, -0.07, -0.17, 0, -0.17)
  const COUNT = 46
  const prints = new InstancedMesh(new ShapeGeometry(sole, 5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, depthWrite: false }), COUNT)
  prints.frustumCulled = false
  const o = new Object3D()
  const where: number[] = []
  for (let i = 0; i < COUNT; i++) {
    const u = 0.05 + (i / COUNT) * 0.9
    const mess = 1 - smooth(0.36, 0.5, u)
    const j = Math.sin(i * 91.7) * mess
    const f = frame(lerp(POCKET.from, POCKET.to, u + 0.012 * Math.sin(i * 37) * mess))
    o.position.copy(f.up).multiplyScalar(R1 + 0.05).addScaledVector(f.right, 0.62 + (i % 2 ? 0.13 : -0.13) + j * 0.55)
    o.quaternion.copy(f.quaternion)
    o.rotateY(j * 2.4)
    o.updateMatrix()
    prints.setMatrixAt(i, o.matrix)
    prints.setColorAt(i, new Color(0xffffff))
    where.push(u)
  }
  group.add(prints)
  planet.add(group)
  const c = new Color()
  return {
    lamp,
    update(p: number, R: number, t: number) {
      group.visible = p > 0.862 && p < 0.985
      if (!group.visible) return
      const rise = smooth(0.862, 0.888, p)
      group.scale.setScalar((R / R1) * lerp(0.78, 1, rise))
      const u = (t - POCKET.from) / (POCKET.to - POCKET.from)
      const near = (x: number) => Math.exp(-(((x - u - 0.1) / 0.2) ** 2))
      for (const s of signs) {
        s.m.opacity = Math.min(1, near(s.u) * 1.2) * lamp.power.value
        s.m.visible = s.m.opacity > 0.01
      }
      where.forEach((x, i) => prints.setColorAt(i, c.setHex(x > 0.46 ? 0xffd99a : 0x9fb0cc).multiplyScalar(0.08 + near(x) * 0.8)))
      prints.instanceColor!.needsUpdate = true
      prints.visible = lamp.power.value > 0.05
    },
  }
}
