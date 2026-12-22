import { CanvasTexture, Color, DoubleSide, Matrix4, Quaternion, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp, lerp } from './track'

type V3 = [number, number, number]
/** Landmarks of the grown face, in metres; brows and beard are drawn from these. */
interface Face { scalp: V3; eye: V3; r: number; lip: V3; top: number; half: number; chin: number; tip: V3; neck: number }
interface Shape { face: Face; scalps: [V3, V3, V3]; mouths: [number, number, number, number][]; balls: V3; eye: [V3, V3][]; kurta: { band: [V3, V3][]; bib: V3[][] }; size: V3; joints: Record<string, [V3, V3, V3]> }
export interface PersonParts { scene: Object3D; shape: Shape; cloth: Texture }

/** One moment of a life. Ages and hair run 0 (small boy), 1 (school), 2 (now). */
export interface Life {
  age: number
  hair: number
  beard: number
  /** 0 red-bordered panjabi, 1 uniform of class 5 to 10, 2 uniform of class 11 and 12, 3 printed shirt over a navy polo, and a scarf. Between two, the new one is drawn down from the collar. */
  outfit: number
}

export async function loadPerson(base: string): Promise<PersonParts> {
  const [g, shape, cloth] = await Promise.all([
    new GLTFLoader().loadAsync(`${base}ride/person.glb`),
    fetch(`${base}ride/person.json`).then((r) => r.json()),
    new TextureLoader().loadAsync(`${base}ride/cloth.webp`),
  ])
  cloth.flipY = false
  cloth.anisotropy = 4
  return { scene: g.scene, shape, cloth }
}

const weights = (a: number): V3 => (a < 1 ? [1 - a, a, 0] : [0, 2 - a, a - 1])
const blend = (v: [V3, V3, V3], w: V3, out: Vector3) =>
  out.set(v[0][0] * w[0] + v[1][0] * w[1] + v[2][0] * w[2], v[0][1] * w[0] + v[1][1] * w[1] + v[2][1] * w[2], v[0][2] * w[0] + v[1][2] * w[1] + v[2][2] * w[2])

/** A lotus in one fine thread: the centre of every Bengal kantha, drawn large and quiet. */
function lotus() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')!
  g.lineCap = g.lineJoin = 'round'
  g.strokeStyle = g.fillStyle = '#ffffff'
  g.translate(512, 512)
  const petal = (r0: number, r1: number, w: number, line: number) => {
    g.lineWidth = line
    g.stroke(new Path2D(`M0 ${-r0} C ${-w} ${-lerp(r0, r1, 0.3)}, ${-w * 0.9} ${-lerp(r0, r1, 0.74)}, 0 ${-r1} C ${w * 0.9} ${-lerp(r0, r1, 0.74)}, ${w} ${-lerp(r0, r1, 0.3)}, 0 ${-r0}`))
  }
  for (const [n, r0, r1, w, turn, line] of [[8, 60, 232, 74, 0, 9], [8, 176, 356, 92, 0.5, 9], [16, 330, 452, 50, 0.25, 7]] as const)
    for (let i = 0; i < n; i++) {
      g.save()
      g.rotate(((i + turn) / n) * Math.PI * 2)
      petal(r0, r1, w, line)
      if (n === 8) {
        // Rows of running stitch inside each petal.
        g.setLineDash([12, 13])
        petal(r0 + 30, r1 - 46, w * 0.5, 6)
        g.setLineDash([])
      } else { g.beginPath(); g.arc(0, -486, 7, 0, 7); g.fill() }
      g.restore()
    }
  for (const rad of [46, 24]) { g.lineWidth = 7; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.stroke() }
  const t = new CanvasTexture(c)
  t.anisotropy = 8
  return t
}

/** Four sheets of hairs, side by side: three full, one with only a few stray hairs. Red is each hair's own shade. */
function strandSheet() {
  const W = 1024, H = 1024, Q = W / 4
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let b = 0; b < 4; b++) {
    const x0 = b * Q, stray = b === 3, N = stray ? 9 : 120
    g.save()
    g.beginPath(); g.rect(x0 + 2, 0, Q - 4, H); g.clip()
    for (let i = 0; i < N; i++) {
      const u = stray ? 0.12 + 0.76 * rnd() : (i + rnd()) / N, e = Math.abs(u * 2 - 1)
      const end = H * (stray ? 0.7 + 0.3 * rnd() : 1 - 0.30 * e * e - 0.42 * rnd() ** 1.6), pull = 0.55 + 0.4 * rnd()
      const xa = x0 + 10 + u * (Q - 20), xb = x0 + Q / 2 + (u - 0.5) * (Q - 20) * pull + (rnd() - 0.5) * 34
      const v = Math.round(60 + 195 * rnd())
      g.fillStyle = `rgb(${v},${v},${v})`
      const w = stray ? 1.6 : 2 + 2.4 * rnd(), bow = (rnd() - 0.5) * 26, y0 = rnd() ** 2 * 90 - 4
      g.beginPath()
      g.moveTo(xa, y0)
      g.bezierCurveTo(xa - w + bow, H * 0.35, xb - w - bow, H * 0.62, xb, end)
      g.bezierCurveTo(xb + w - bow, H * 0.62, xa + w + bow, H * 0.35, xa, y0)
      g.fill()
    }
    g.restore()
  }
  const t = new CanvasTexture(c)
  t.flipY = false
  t.anisotropy = 8
  return t
}

export function createPerson({ scene, shape, cloth }: PersonParts) {
  const j = shape.joints
  const u = {
    uBeard: { value: 0 }, uYoung: { value: 0 }, uScalp: { value: new Vector3() },
    // Living face: eyelids and mouth corners move in the shader. uEye is one eye's centre and radius, uMouth the mouth's centre and half width.
    uEye: { value: new Vector4() }, uMouth: { value: new Vector4() }, uGaze: { value: new Vector2() }, uBlink: { value: 0 }, uSmile: { value: 0 }, uLift: { value: 0 }, uTime: { value: 0 }, uWind: { value: 0 }, uOutfit: { value: 0 }, uWipe: { value: 1 }, 
    uKantha: { value: lotus() as Texture }, uTail: { value: 0 }, uCloth: { value: cloth },
    uChest: { value: new Vector3(j.spine_03[2][1], j.neck_01[2][1], j.neck_01[2][2]) },
  }
  const wrist = Math.abs(j.hand_l[2][0]) - 0.012
  const short = lerp(Math.abs(j.upperarm_l[2][0]), Math.abs(j.lowerarm_l[2][0]), 0.72)
  const ankle = j.foot_l[2][1] - 0.02
  const knee = j.calf_l[2][1] + 0.07
  const meshes: SkinnedMesh[] = []
  scene.traverse((o) => (o as Mesh).isMesh && meshes.push(o as SkinnedMesh))
  const shirtBottom = () => {
    const m = meshes.find((o) => o.name === 'suit')!, p = m.geometry.attributes.position, q = m.geometry.attributes.uv1
    let y = 9
    for (let i = 0; i < p.count; i++) if (q.getX(i) < 0.25) y = Math.min(y, p.getY(i))
    return y
  }
  u.uTail.value = shirtBottom()
  const f = shape.face
  const n3 = (v: number) => v.toFixed(5)
  // Which outfit covers this height, and where its sleeves and trousers end.
  const CUT = /* glsl */ `
    uniform float uOutfit, uWipe; uniform vec3 uChest;
    float outfitAt(float y) { return y > mix(uChest.y + .12, ${(ankle - 0.05).toFixed(3)}, uWipe) ? floor(uOutfit) + 1. : floor(uOutfit); }
    float sleeveOf(float k) { return k > 2.5 ? ${(short + 0.012).toFixed(4)} : k < .5 || k > 1.5 ? ${wrist.toFixed(4)} : ${short.toFixed(4)}; }
    float hemOf(float k) { return k < 1.5 ? ${knee.toFixed(4)} : ${ankle.toFixed(4)}; }`
  const rest = (s: { vertexShader: string }) =>
    (s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec2 vMark; varying vec2 vPart;\n#ifdef PART\nattribute vec2 uv1;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vMark = uv;\n#ifdef PART\nvPart = uv1;\n#endif'))
  const head = 'varying vec3 vRest; varying vec2 vMark; varying vec2 vPart;'

  for (const m of meshes) {
    const s = (m.material = (m.material as MeshStandardMaterial).clone())
    m.frustumCulled = false
    m.castShadow = m.receiveShadow = true
    s.metalness = 0
    s.color.set(0xffffff)
    s.vertexColors = true
    if (m.name === 'body') {
      s.roughness = 0.56
      s.side = DoubleSide
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        p.vertexShader = p.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec4 uEye, uMouth; uniform float uBlink, uSmile;')
          .replace('#include <morphtarget_vertex>', /* glsl */ `#include <morphtarget_vertex>
            if (color.b > .5) {
              // Mouth corners rise into the cheeks.
              vec3 q = transformed - uMouth.xyz; float w = uMouth.w, m = abs(q.x) / w;
              float g = (m < 1. ? m * m : exp(-pow((m - 1.) / .55, 2.))) * exp(-pow(q.y / (w * 1.05), 2.)) * smoothstep(-w * 1.6, -w * .6, q.z) * uSmile;
              transformed += vec3(sign(q.x) * .16, .30, -.10) * w * g;
              // Each lid slides over the ball, round the line through the corners of the eye.
              vec3 d = transformed - vec3(sign(transformed.x) * uEye.x, uEye.yz); float r = length(d) / uEye.w, el = degrees(atan(d.y, d.z));
              float near = (1. - smoothstep(1.16, 1.75, r)) * step(-.2 * uEye.w, d.z) * (1. - smoothstep(.85, 1.2, abs(d.x) / uEye.w));
              float shut = el > 0. ? -uBlink * 44. * smoothstep(2., 14., el) * (1. - smoothstep(38., 88., el)) : (uBlink * 9. + uSmile * 9.) * smoothstep(-4., -16., el) * (1. - smoothstep(40., 80., -el));
              float a = radians(shut * near), ca = cos(a), sa = sin(a);
              transformed.yz += vec2(d.y * ca + d.z * sa, d.z * ca - d.y * sa) - d.yz;
            }`)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', /* glsl */ `#include <common>
            ${head} ${CUT} uniform float uBeard, uYoung, uLift;
            float soft(float d, float w) { return 1. - smoothstep(-w, w, d); }
            float hash2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
            float value(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1., 1.)), f.x), f.y); }
            /** Short hairs lying along a direction. Fades to an even tone when they are too small to see. */
            float hairs(vec2 q, float angle) {
              vec2 d = vec2(cos(angle), sin(angle)); vec2 s = vec2(dot(q, vec2(-d.y, d.x)) / .00085, dot(q, d) / .0075);
              float n = value(s) * .65 + value(s * vec2(1.9, 1.3) + 7.) * .35;
              return mix(smoothstep(.30, .66, n), .60, smoothstep(.5, 1.3, fwidth(s.x)));
            }
            float hairline(float a) {
              return a < 25. ? mix(37., 36., a / 25.) : a < 48. ? mix(36., 30., (a - 25.) / 23.) : a < 62. ? mix(30., 12., (a - 48.) / 14.) : a < 78. ? mix(12., -4., (a - 62.) / 16.)
                : a < 92. ? mix(-4., 16., (a - 78.) / 14.) : a < 112. ? mix(16., -2., (a - 92.) / 20.) : a < 140. ? mix(-2., -26., (a - 112.) / 28.) : mix(-26., -36., (a - 140.) / 40.);
            }
            float brow(vec3 r) {
              vec2 e = vec2(abs(r.x) - ${n3(f.eye[0])}, r.y - ${n3(f.eye[1])}) / ${n3(f.r)};
              float t = clamp((e.x + 1.0) / 2.70, 0., 1.);
              // A relaxed brow: soft where it starts, highest past the middle, thin at the end.
              float mid = 1.05 + .18 * uYoung + uLift * mix(.30, .20, t) + .17 * sin(min(1., t / .62) * 1.5708) - .36 * smoothstep(.60, 1., t);
              float thick = mix(.17, .33, smoothstep(0., .28, t)) * (1. - .84 * smoothstep(.50, 1., t));
              float body = soft(abs(e.y - mid) - thick, .17) * smoothstep(-1.15, -.50, e.x) * (1. - smoothstep(1.36, 1.76, e.x));
              float lay = mix(1.15, -.25, smoothstep(.0, .55, t));
              return body * mix(.72, 1., hairs(vec2(abs(r.x), r.y), lay)) * step(0., r.z);
            }
            float beard(vec3 r) {
              float x = abs(r.x), M = ${n3(f.half)}, k = x / M, D = ${n3(f.lip[1] - f.chin)};
              float up = (r.y - ${n3(f.top)}) / 1.14 - .0085 * smoothstep(.3, 1.1, k) + .001, low = (r.y - ${n3(f.lip[1])}) / D, back = (${n3(f.lip[2])} - r.z) / 1.14;
              float mid = .0052 - .0030 * smoothstep(.2, .8, k) - .0085 * smoothstep(.75, 1.30, k);
              float thick = mix(.0042, .0054, smoothstep(.04, .34, k)) * (1. - .70 * smoothstep(.60, 1.32, k));
              float tache = soft(abs(up - mid) - thick, .0024) * (1. - smoothstep(1.12, 1.34, k)) * mix(.60, .94, smoothstep(.02, .22, k)) * step(back, .040);
              float soul = soft(k - .10, .24) * soft(abs(low + .30) - .06, .16) * .42 * step(back, .03);
              // Chin beard: full under the lip of the chin, thinning along the jaw up to the ear.
              float top = -.60 + .14 * smoothstep(.7, 2.4, k) + 3.4 * max(0., back - .030) + 16. * max(0., back - .088);
              float jaw = soft(low - top, .12 + 1.2 * max(0., back - .02)) * smoothstep(-1.55, -1.18, low - 3.6 * max(0., back - .02)) * mix(.88, .58, smoothstep(.010, .060, back)) * (1. - smoothstep(.100, .122, back));
              float n = max(tache * mix(.70, 1., hairs(vec2(x, r.y), -.95 + .5 * smoothstep(.2, 1.2, k))), max(soul, jaw) * mix(.60, 1., hairs(vec2(x + back * .8, r.y), -1.25)));
              return n;
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float ax = abs(vRest.x), on = outfitAt(vRest.y), uSleeve = sleeveOf(on), uHem = hemOf(on);
            bool face = vColor.b > .5;
            if (!face && (vRest.y > ${(j.pelvis[2][1] - 0.1).toFixed(3)} ? (ax > .125 && ax < uSleeve - .012) : vRest.y > uHem + .012)) discard;
            vec3 skin = mix(vec3(.305, .134, .066), vec3(.440, .200, .104), uYoung);
            float gloss = 0., dull = 0.;
            if (face) {
              vec3 e = (vec3(ax, vRest.yz) - vec3(${f.eye.map(n3).join(', ')})) / ${n3(f.r)};
              float d = length(e);
              // Warmer where blood runs close to the surface, deeper round the eyes.
              float cheek = 1. - smoothstep(0., .034, length((vec3(ax, vRest.yz) - vec3(.047, ${n3(f.tip[1] + 0.004)}, .128)) * vec3(1., 1.15, .6)));
              float nose = 1. - smoothstep(0., .019, length(vRest - vec3(${f.tip.map(n3).join(', ')})));
              skin = mix(skin, skin * vec3(1.22, .80, .74), cheek * mix(.75, .45, uBeard) + nose * .45);
              float hairy = 0.;
              skin *= 1. - .10 * smoothstep(1.95, 1.05, d);
              float over = smoothstep(-.10, .22, e.y);
              skin *= 1. - .16 * over * soft(abs(d - 1.30) - .035, .055) * smoothstep(1.2, .5, abs(e.x));
              skin = mix(skin, vec3(.012, .008, .007), (1. - smoothstep(1.035, 1.115, d)) * mix(.42, .96, over) * step(0., e.z));
              // Lips: two soft masses, darker along the edge, with a dry shine on the lower one.
              float lip = vColor.r;
              skin = mix(skin, vec3(.250, .082, .056), smoothstep(.12, .75, lip) * .85);
              // The line where the lips meet, carried out into the corners of the smile.
              skin *= 1. - .55 * smoothstep(.62, .95, 1. - abs(vRest.y - ${n3((f.top + f.lip[1]) / 2)}) / .0016) * step(.4, lip) * 0.;
              gloss = smoothstep(.5, 1., lip) * step(vRest.y, ${n3((f.top + f.lip[1]) / 2)});
              { float b = clamp(brow(vRest) * 1.05, 0., .96); skin = mix(skin, vec3(.020, .012, .009), b); hairy = max(b, beard(vRest) * uBeard); }
              skin = mix(skin, vec3(.018, .012, .011), clamp(beard(vRest) * uBeard, 0., .93));
              dull = hairy;
              vec3 s = normalize(vRest - vec3(0., ${n3(f.scalp[1])}, ${n3(f.scalp[2])}));
              float el = degrees(asin(s.y)), az = degrees(atan(abs(s.x), s.z));
              float scalp = smoothstep(-3., 4., el - hairline(az));
              skin = mix(skin, vec3(.011, .008, .007), scalp * .97);
              dull = max(dull, scalp);
            }
            skin *= mix(vec3(.46, .30, .26), vec3(1.), smoothstep(.0, .72, vColor.g));
            diffuseColor.rgb = skin;`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, .34, gloss), .95, dull);')
          .replace('#include <opaque_fragment>', /* glsl */ `
            { float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
              outgoingLight += diffuseColor.rgb * (vec3(.62, .30, .20) * pow(rim, 2.2) + vec3(.10, .025, .010)) * smoothstep(.1, .8, vColor.g); }
            #include <opaque_fragment>`)
      }
    } else if (m.name === 'suit') {
      s.roughness = 0.88
      s.side = DoubleSide
      s.normalMap = cloth
      s.defines = { ...s.defines, PART: '' }
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', /* glsl */ `#include <common>
            ${head}
            ${CUT} uniform float uTail; uniform sampler2D uKantha;
            float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
            const vec3 RED = vec3(.315, .010, .024), CREAM = vec3(.74, .67, .53);
            float line(float d, float w) { float a = max(fwidth(d), 1e-5); return 1. - smoothstep(w - a, w + a, abs(d)); }
            float linen(vec2 q) { q /= .0016; float f = smoothstep(.9, .25, fwidth(q.x)); return 1. + f * (.10 * sin(q.x * 6.283) * sin(q.y * 6.283) + .10 * (hash1(floor(q.y)) - .5) + .08 * (hash1(floor(q.x) + 91.) - .5)); }
            /** Rows of small running stitches across the whole cloth: the ripple that gives kantha its surface. */
            float running(vec2 q) {
              float row = floor(q.y / .0085); vec2 f = vec2(fract((q.x + hash1(row) * .01) / .0105), fract(q.y / .0085));
              return smoothstep(.62, .52, f.x) * smoothstep(.08, .16, f.x) * smoothstep(.17, .08, abs(f.y - .5)) * (1. - smoothstep(.25, .7, fwidth(q.y) / .0085));
            }
            /** Nested diamonds and small marks, scattered like a block print. Returns 0 to 1. */
            float print(vec2 q) {
              q /= .030; vec2 cell = floor(q), g = fract(q) - .5; float r = hash1(cell.x * 7. + cell.y * 31.), a = (hash1(r * 50.) - .5) * 1.1;
              g = mat2(cos(a), sin(a), -sin(a), cos(a)) * (g - vec2(hash1(r * 9.) - .5, hash1(r * 23.) - .5) * .14);
              float d = abs(g.x) * 1.12 + abs(g.y), w = max(fwidth(q.x), fwidth(q.y)) * .9;
              float rings = d < .40 ? smoothstep(.10 - w, .10 + w, abs(fract(d / .155 + .1) - .5) * .5 + .02) : 0.;
              float dash = step(max(abs(g.x) - .05, abs(g.y) - .30), 0.) + step(max(abs(g.x - .16) - .04, abs(g.y + .1) - .16), 0.);
              return mix(r < .62 ? rings : dash, .30, smoothstep(.10, .40, w));
            }
            /** Printed charcoal shirt worn open over a navy polo; collar tipped in white and red. */
            vec3 casual(float collar, float front, float cut) {
              float ax = abs(vRest.x), y = vRest.y, h = y - uChest.x;
              vec3 navy = vec3(.0140, .0185, .0400), coal = vec3(.0220, .0235, .0320);
              if (collar > .5) {
                return navy * 1.15;
              }
              float open = mix(.030, .074, smoothstep(.17, -.16, h));
              if (front > .5 && ax < open) {
                vec3 c = navy * mix(.45, 1., smoothstep(.0, .020, open - ax)) * (.92 + .16 * running(vRest.xy * 1.4));
                c *= 1. - .5 * line(ax - .0155, .0009) * step(h, .16) * step(.02, h);
                c = mix(c, vec3(.05, .055, .075), smoothstep(.0062, .0050, length(vec2(vRest.x, fract(h / .052) * .052 - .026))) * step(h, .16) * step(.02, h));
                return c;
              }
              vec2 q = ax > .18 ? vec2(vRest.z * 1.0, ax) : vec2(vRest.x + (front > .5 ? 0. : .5), y);
              vec3 c = mix(coal, vec3(.120, .122, .138), print(q) * (.72 + .28 * hash1(floor(q.x * 900.) + floor(q.y * 900.) * 7.)));
              if (front > .5 && ax < .2 && ax < open + .013) c = coal * (1. - .5 * line(ax - open - .012, .0009));
              float d = ax > .18 ? cut - ax : y - uTail;
              if (d < .026) c = coal * .9 * (1. - .22 * step(.5, fract((ax > .18 ? vRest.z : vRest.x) / .0052)));
              return c;
            }
            vec3 dress(float k, float shirt, float collar, float uSleeve) {
              float ax = abs(vRest.x), y = vRest.y, front = step(uChest.z, vRest.z);
              bool top = shirt + collar > .5;
              if (k < .5) {
                // Plain cream linen kurta. Its band collar and buttoned panel are a separate piece.
                if (!top) return vec3(.62, .56, .45);
                vec3 c = vec3(.72, .665, .555) * linen(vRest.xy);
                float d = ax > .18 ? uSleeve - ax : y - uTail;
                c *= 1. - .30 * line(d - .030, .0010);
                return c;
              }
              vec3 white = vec3(.78, .79, .78);
              if (k < 1.5) {
                // Class 5 to 10: white half-sleeve shirt, grey-brown shorts, dark belt.
                if (!top) return y > uTail + .012 ? vec3(.030, .022, .018) : vec3(.150, .118, .094);
                vec3 c = white;
                c *= 1. - .20 * front * line(ax - .0165, .0009);
                if (front > .5 && ax < .02) c *= 1. - .40 * smoothstep(.0068, .0056, length(vec2(vRest.x, fract((y - uChest.x) / .075) * .075 - .0375)));
                vec2 pocket = vec2(vRest.x - .080, y - uChest.x - .098);
                float seam = max(abs(pocket.x) - .036, abs(pocket.y) - .040);
                return c * (1. - .20 * front * line(seam, .0008) * step(collar, .5));
              }
              if (k < 2.5) {
                // Class 11 and 12: navy blazer with a badge, white shirt, identity card on a blue ribbon, grey trousers.
                if (!top) return vec3(.285, .285, .290);
                if (collar > .5) return white;
                vec3 navy = vec3(.0125, .0235, .066);
                vec3 c = navy * (.92 + .10 * running(vRest.xy * 1.6));
                float h = y - uChest.x, open = (h - .030) * .46;
                if (front > .5 && ax < .16) {
                  float lapel = open + .040 * smoothstep(.030, .15, h) * smoothstep(.262, .235, h - ax * .22);
                  if (h > .030 && ax < open) c = white * (1. - .16 * line(vRest.x, .0009));
                  else {
                    c *= 1. - .55 * step(.030, h) * line(ax - lapel, .0011);
                    c *= 1. - .50 * step(h, .030) * line(vRest.x - .010, .0010);
                    c = mix(c, vec3(.20, .17, .10), smoothstep(.0090, .0078, min(length(vec2(vRest.x, h - .012)), length(vec2(vRest.x, h + .070)))));
                    vec2 q = vec2(vRest.x - .094, h - .112);
                    c = mix(c, navy * .5, line(q.y + .034, .0011) * step(abs(q.x), .036));
                    float shield = length(q * vec2(1.12, 1.));
                    c = mix(c, vec3(.70, .62, .42), smoothstep(.0205, .0192, shield) * (1. - .75 * line(shield - .0145, .0014)) * (1. - .7 * smoothstep(.0068, .0056, length(q))));
                  }
                  if (abs(ax - (h - .052) * .36) < .0052 && h > .052) c = vec3(.055, .19, .44);
                  vec2 card = vec2(vRest.x, h - .018);
                  float edge = max(abs(card.x) - .025, abs(card.y) - .036);
                  if (edge < 0.) c = card.y > .020 ? vec3(.055, .19, .44) : (card.x < -.004 && card.x > -.019 && card.y > -.012 && card.y < .012) ? vec3(.23, .17, .14) : vec3(.80, .82, .83) * (1. - .5 * step(-.001, card.x) * step(card.x, .019) * step(abs(card.y), .010) * step(.5, fract(card.y * 160.)));
                }
                if (ax > uSleeve - .013) c = white;
                return c;
              }
              if (!top) return vec3(.0165, .0170, .0205) * (1. + .55 * smoothstep(.075, .0, abs(ax - .10)) * step(${(j.calf_l[2][1]).toFixed(3)}, y));
              return casual(collar, front, uSleeve);
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float shirt = step(vPart.x, .25), trouser = step(.25, vPart.x) * step(vPart.x, .75), collar = step(.75, vPart.x);
            float ax = abs(vRest.x), k = outfitAt(vRest.y), uSleeve = sleeveOf(k), uHem = hemOf(k);
            if (shirt > .5 && ax > uSleeve) discard;
            if (collar > .5 && k < .5) discard;
            if (trouser > .5 && vRest.y < uHem) discard;
            vec3 c = dress(k, shirt, collar, uSleeve);
            float ao = texture2D(normalMap, vMark).b;
            c *= mix(1., mix(.72, 1.04, ao), step(.1, ao)) * mix(.38, 1., smoothstep(.0, .85, vColor.g));
            // A turned and stitched hem wherever the cloth has been cut.
            float hem = trouser > .5 ? vRest.y - uHem : uSleeve - ax;
            if (hem < .022 && collar < .5) c *= hem > .017 ? .62 : .93;
            if (!gl_FrontFacing) c *= .42;
            diffuseColor.rgb = c;`)
          .replace('#include <normal_fragment_maps>', /* glsl */ `
            vec3 fold = vec3(texture2D(normalMap, vNormalMapUv).xy * 2. - 1., 0.);
            fold.xy *= .55; fold.z = sqrt(max(.05, 1. - dot(fold.xy, fold.xy)));
            normal = normalize(tbn * fold);`)
          .replace('#include <opaque_fragment>', `{ float rim = 1. - abs(dot(normal, normalize(vViewPosition))); outgoingLight += (diffuseColor.rgb * .55 + .010) * pow(rim, 2.6); }\n#include <opaque_fragment>`)
      }
    } else if (m.name === 'hair') {
      s.roughness = 0.78
      s.side = DoubleSide
      s.map = strandSheet()
      s.alphaTest = 0.38
      s.alphaToCoverage = true
      s.onBeforeCompile = (p) => {
        rest(p)
        Object.assign(p.uniforms, { uYoung: u.uYoung, uScalp: u.uScalp, uTime: u.uTime, uWind: u.uWind })
        // Light the hair as soft volume: each thin sheet borrows half its direction from the head beneath it.
        p.vertexShader = p.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uScalp; uniform float uTime, uWind; attribute vec2 uv1; varying vec3 vAlong;')
          .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\nvec3 own = normalize(objectNormal);')
          .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvec3 away = normalize(transformed - uScalp); if (dot(own, away) < 0.) own = -own; own = normalize(mix(own, away, .42));\n{ float free = color.r * uv.y * uv.y; vec3 h = transformed * 26.; transformed += free * (vec3(sin(uTime * 2.1 + h.y + h.z), .5 * sin(uTime * 2.7 + h.x), sin(uTime * 1.7 + h.x + h.y)) * (.0022 + .0030 * uWind) + vec3(0., .010, -.026) * uWind); }')
          .replace('#include <skinning_vertex>', `#include <skinning_vertex>
vNormal = normalize(normalMatrix * (bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(own, 0.)).xyz);
            vec2 o2 = uv1 * 2. - 1.; vec3 al = vec3(o2, 1. - abs(o2.x) - abs(o2.y)); if (al.z < 0.) al.xy = (1. - abs(al.yx)) * vec2(al.x >= 0. ? 1. : -1., al.y >= 0. ? 1. : -1.);
            vAlong = normalMatrix * (bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(al, 0.)).xyz;`)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head} uniform float uYoung; varying vec3 vAlong;`)
          .replace('#include <map_fragment>', '')
          .replace('#include <color_fragment>', /* glsl */ `
            vec4 st = texture2D(map, vMark);
            float cap = 1. - step(.5, vColor.r), along = vMark.y, open = smoothstep(.02, .60, vColor.g);
            vec3 c = mix(vec3(.0075, .0046, .0034), vec3(.0320, .0172, .0108), clamp(.18 + .42 * smoothstep(.1, 1., along) + (st.r - .5) * .55, 0., 1.)) * vColor.b;
            c *= mix(vec3(1.), vec3(.50, .56, .64), min(1., uYoung * 1.6)) * mix(.20, 1.15, open);
            diffuseColor.rgb = mix(c, vec3(.0070, .0048, .0040), cap);
            // Far away the gaps between hairs are smaller than a pixel, so only the tips stay ragged.
            float far = smoothstep(.012, .035, fwidth(vMark.x)) * (1. - smoothstep(.55, .85, along));
            diffuseColor.a = max(mix(st.a, 1., cap), far);`)
          .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); { vec3 V = normalize(vViewPosition); normal = normalize(normal + V * max(0., .30 - dot(normal, V))); } vec3 nonPerturbedNormal = normal;`)
          .replace('#include <opaque_fragment>', /* glsl */ `
            outgoingLight -= totalSpecular * .92;
            { // Light glances off hair in bands that run across the strands.
              vec3 T = normalize(vAlong);
              T = normalize(T + normal * ((st.r - .5) * .42 - .08)); vec3 V = normalize(vViewPosition);
              #if NUM_DIR_LIGHTS > 0
              for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
                vec3 L = directionalLights[i].direction, H = normalize(L + V);
                float th = dot(T, H), s0 = max(0., 1. - th * th), lit = smoothstep(-.1, .7, dot(normal, L));
                outgoingLight += directionalLights[i].color * lit * open * (1. - cap) * (vec3(.020, .0155, .0125) * pow(s0, 40.) * (.25 + st.r) + vec3(.022, .0112, .0063) * pow(s0, 7.)) * mix(1., .45, min(1., uYoung * 1.6));
              }
              #endif
            }
            #include <opaque_fragment>`)
      }
    } else if (m.name === 'shoes') {
      s.roughness = 0.6
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head} uniform float uOutfit;`)
          .replace('#include <color_fragment>', /* glsl */ `
            float sole = step(vRest.y, .021), sock = step(${(j.foot_l[2][1] + 0.012).toFixed(3)}, vRest.y);
            bool school = uOutfit > .6 && uOutfit < 2.5;
            bool heel = vRest.z < ${(j.foot_l[2][2] - 0.018).toFixed(3)};
            vec3 shoe = school ? vec3(.016) : uOutfit < 1. || heel ? vec3(.30, .012, .028) : vec3(.72, .70, .66);
            diffuseColor.rgb = sock > .5 ? (school ? vec3(.018, .028, .070) : vec3(.76, .75, .72)) : sole > .5 ? (school ? vec3(.010) : vec3(.80, .78, .73)) : shoe;`)
      }
    } else {
      // Eyes: wet, shaded by the lid above, with one small window of light.
      s.roughness = 0.12
      s.onBeforeCompile = (p) => {
        rest(p)
        // Each ball turns in its socket, so he can meet your eyes.
        p.vertexShader = p.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec4 uEye; uniform vec2 uGaze;')
          .replace('#include <morphtarget_vertex>', /* glsl */ `#include <morphtarget_vertex>
            { vec3 o = vec3(sign(transformed.x) * uEye.x, uEye.yz), d = transformed - o; float a = uGaze.x, b = uGaze.y;
              d.yz = vec2(d.y * cos(b) - d.z * sin(b), d.z * cos(b) + d.y * sin(b));
              d.xz = vec2(d.x * cos(a) + d.z * sin(a), d.z * cos(a) - d.x * sin(a));
              transformed = o + d; }`)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head}`)
          .replace('#include <color_fragment>', /* glsl */ `
            #include <color_fragment>
            vec3 e = (vec3(vRest.x - sign(vRest.x) * ${n3(f.eye[0])}, vRest.y - ${n3(f.eye[1])}, vRest.z - ${n3(f.eye[2])})) / ${n3(f.r)};
            diffuseColor.rgb *= mix(1., .38, smoothstep(.16, .62, e.y)) * mix(1., .60, smoothstep(.50, .98, abs(e.x)));
            float iris = length(e.xy); if (diffuseColor.r < .30 && iris > .24) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.215, .078, .024), smoothstep(.22, -.42, e.y) * smoothstep(.62, .40, iris) * .75);`)
          .replace('#include <opaque_fragment>', `outgoingLight += vec3(1., .97, .92) * ((1. - smoothstep(.085, .115, length(e.xy - vec2(.16, .21)))) * 1.1 + (1. - smoothstep(.03, .06, length(e.xy + vec2(.17, .20)))) * .28);\n#include <opaque_fragment>`)
      }
    }
  }

  const M = new Matrix4()
  const spine = meshes[0].skeleton.bones.findIndex((b) => b.name === 'spine_03')
  const one = new Vector3(1, 1, 1)
  const at = new Vector3()
  let bound = -1
  const worn: Object3D[] = []
  return {
    scene, meshes, kurta: shape.kurta,
    neck: new Vector3(...j.neck_01[2]),
    /** Hangs something on the chest, given in the resting body's own space. */
    wear(o: Object3D) { meshes[0].skeleton.bones[spine].add(o); o.matrixAutoUpdate = false; worn.push(o) },
    size: (age: number) => { const w = weights(clamp(age, 0, 2)); return shape.size[0] * w[0] + shape.size[1] * w[1] + shape.size[2] * w[2] },
    /** Joint positions at an age, in the model's own space. */
    joint: (name: string, age: number, out: Vector3) => blend(j[name], weights(clamp(age, 0, 2)), out),
    has: (name: string) => name in j,
    /** Reshapes skin, clothes, hair and skeleton. `turn` holds each bone's resting orientation. */
    live(life: Life, turn: Record<string, Quaternion>) {
      const w = weights(clamp(life.age, 0, 2))
      const h = weights(clamp(life.hair, 0, 2))
      for (const m of meshes) {
        const i = m.morphTargetInfluences!
        // The head keeps its own age; only the locks follow the length of the hair.
        const v = m.name === 'hair' ? h : w
        i[0] = v[0]
        i[1] = v[1]
      }
      if (life.age !== bound) {
        bound = life.age
        for (const m of meshes) m.skeleton.bones.forEach((b, i) => {
          if (j[b.name]) m.skeleton.boneInverses[i].copy(M.compose(blend(j[b.name], w, at), turn[b.name], one)).invert()
        })
        for (const o of worn) o.matrix.copy(meshes[0].skeleton.boneInverses[spine])
      }
      u.uBeard.value = life.beard
      blend(shape.scalps, h, u.uScalp.value)
      const mix4 = (f: (i: number) => number) => f(0) * w[0] + f(1) * w[1] + f(2) * w[2]
      u.uMouth.value.set(0, mix4((i) => shape.mouths[i][1]), mix4((i) => shape.mouths[i][2]), mix4((i) => shape.mouths[i][3]))
      u.uEye.value.set(mix4((i) => Math.abs(shape.eye[i][0][0])), mix4((i) => shape.eye[i][0][1]), mix4((i) => shape.eye[i][0][2]), mix4((i) => shape.balls[i]))
      u.uYoung.value = w[0] + w[1] * 0.35
      const o = clamp(life.outfit, 0, 2.9999)
      u.uOutfit.value = o
      u.uWipe.value = o % 1
    },
    /** Eyelids, smile and wind in the hair; all run from 0 to 1. */
    face(blink: number, smile: number, wind: number, time: number, lift = 0) {
      u.uLift.value = lift
      u.uBlink.value = blink
      u.uSmile.value = smile
      u.uWind.value = wind
      u.uTime.value = time
    },
    /** Turns the eyes, in radians: sideways and up. */
    gaze(yaw: number, pitch: number) { u.uGaze.value.set(yaw, -pitch) },
    tint: new Color(),
  }
}
export type Person = ReturnType<typeof createPerson>
