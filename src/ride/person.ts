import { createHead, SEAM } from './head'
import { BufferAttribute, CanvasTexture, Color, DoubleSide, Line3, Matrix4, Quaternion, SRGBColorSpace, TextureLoader, Vector2, Vector3, Vector4, type BufferGeometry, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createFeet } from './feet'
import { aside } from './aside'
import type { Woven } from './cloth'
import { createHair, type HairParts } from './hair'
import { createOvershirt, TOP } from './overshirt'
import { clamp, lerp, smooth } from './track'

type V3 = [number, number, number]
/** Landmarks of the grown face, in metres; brows and beard are drawn from these. */
interface Face { tones: [V3, V3]; scalp: V3; eye: V3; r: number; lip: V3; top: number; half: number; chin: number; tip: V3; neck: number }
interface Shape { iris: number; face: Face; scalps: [V3, V3, V3]; mouths: [number, number, number, number][]; balls: V3; eye: [V3, V3][]; kurta: { band: [V3, V3][]; bib: V3[][] }; size: V3; joints: Record<string, [V3, V3, V3]>; man: { eye: [number, number, number, number]; face: Face } }
export interface PersonParts { scene: Object3D; shape: Shape; cloth: Texture; faces: [Texture, Texture, Texture]; hair: HairParts; feet: ArrayBuffer; wear: { overshirt: ArrayBuffer | null; cord: Woven | null; check: Woven | null; head: ArrayBuffer | null; man: Texture | null }; later: () => Promise<void> }

/** One moment of a life. Ages run 0 (small boy), 1 (school), 2 (now). */
export interface Life {
  age: number
  /** 0 the scattered hair of a small boy, 1 neatly parted for school, 2 the long hair he has now. */
  hair: number
  beard: number
  /** 0 red-bordered panjabi, 1 uniform of class 5 to 10, 2 uniform of class 11 and 12, 3 an open overshirt over a white top, jeans and a check scarf. Between two, the new one is drawn down from the collar. */
  outfit: number
  /** 1 when he weighs 85 kg, in classes 10 to 12. */
  stout: number
  /** 1 when he is lean and trained, as he is now. */
  trained: number
}

/** With `whole` false the hair of his later years is left out until `later` is called. */
export async function loadPerson(base: string, whole = true): Promise<PersonParts> {
  const picture = (n: string) => new TextureLoader().loadAsync(`${base}ride/${n}.webp`)
  const file = (n: string) => fetch(`${base}ride/${n}.bin`).then((r) => r.arrayBuffer())
  const locks = fetch(`${base}ride/mane.json`).then((r) => r.json())
  const hairs = async (n: 'tufts' | 'crop' | 'mane') => { const [data, shape] = await Promise.all([file(n), locks]); return aside(n, data, shape) }
  const [g, shape, cloth, boy, now, school, tufts, hairShape, feet] = await Promise.all([
    new GLTFLoader().loadAsync(`${base}ride/person.glb`),
    fetch(`${base}ride/person.json`).then((r) => r.json()),
    picture('cloth'), picture('face_boy'), picture('face_now'), picture('face_school'),
    hairs('tufts'), locks, file('feet'),
  ])
  const skin = (t: Texture) => {
    t.flipY = false
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 8
  }
  for (const t of [boy, now, school]) skin(t)
  cloth.flipY = false
  cloth.anisotropy = 4
  const hair: HairParts = { mane: null, crop: null, tufts, shape: hairShape }
  const wear: PersonParts['wear'] = { overshirt: null, cord: null, check: null, head: null, man: null }
  const later = async () => { 
    [hair.crop, hair.mane, wear.overshirt, wear.cord, wear.check, wear.head, wear.man] = await Promise.all([hairs('crop'), hairs('mane'), file('overshirt'), aside('cord'), aside('check'), file('head'), picture('face_man')])
    skin(wear.man)
  }
  if (whole) await later()
  return { scene: g.scene, shape, cloth, faces: [boy, now, school], hair, feet, wear, later }
}

/** The age from which he has the head fitted to photographs of him. */
const TURN = 1.6
const weights = (a: number): V3 => (a < 1 ? [1 - a, a, 0] : [0, 2 - a, a - 1])
const blend = (v: [V3, V3, V3], w: V3, out: Vector3) =>
  out.set(v[0][0] * w[0] + v[1][0] * w[1] + v[2][0] * w[2], v[0][1] * w[0] + v[1][1] * w[1] + v[2][1] * w[2], v[0][2] * w[0] + v[1][2] * w[1] + v[2][2] * w[2])

/** The middle line of a trouser leg in the rest pose, as (|x|, z) at a height, measured from the model. */
const LEG = /* glsl */ `
vec2 leg(float y) { return y < .44 ? vec2(mix(.194, .156, pow(clamp((y - .08) / .36, 0., 1.), 1.7)), mix(.012, .015, smoothstep(.30, .44, y))) : vec2(mix(.156, .100, smoothstep(.40, .78, y)), mix(.015, .035, smoothstep(.42, .60, y))); }`

/** How far each point of the collar is, in metres, from its long outer edge and from its two front edges, so a tipping line can follow them. */
function tipping(g: BufferGeometry) {
  const at = g.getAttribute('position'), part = g.getAttribute('uv1'), index = g.getIndex()!
  const key = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map((v) => v.toFixed(5)).join()
  const sides = new Map<string, [string, string, number]>(), where = new Map<string, Vector3>(), next = new Map<string, string[]>()
  for (let t = 0; t < index.count; t += 3) {
    if (part.getX(index.getX(t)) < 0.75) continue
    for (let e = 0; e < 3; e++) {
      const i = index.getX(t + e), a = key(i), b = key(index.getX(t + ((e + 1) % 3))), k = [a, b].sort().join('|')
      where.set(a, new Vector3().fromBufferAttribute(at, i))
      sides.set(k, [a, b, (sides.get(k)?.[2] ?? 0) + 1])
    }
  }
  for (const [a, b, n] of sides.values()) if (n === 1) for (const [u, v] of [[a, b], [b, a]]) next.set(u, [...(next.get(u) ?? []), v])
  // From the nape, walk the free edge both ways: down to the point of the collar, then up its front.
  const nape = [...next.keys()].reduce((m, k) => (where.get(k)!.z < where.get(m)!.z ? k : m)), long: Line3[] = [], front: Line3[] = []
  for (const first of next.get(nape)!) {
    const path = [nape, first]
    while (path.length < next.size / 2) path.push(next.get(path.at(-1)!)!.find((k) => k !== path.at(-2))!)
    const y = path.map((k) => where.get(k)!.y), point = y.indexOf(Math.min(...y))
    for (let i = 1; i < path.length && (i <= point || y[i] > y[i - 1]); i++) (i <= point ? long : front).push(new Line3(where.get(path[i - 1])!, where.get(path[i])!))
  }
  const p = new Vector3(), near = new Vector3(), out = new Float32Array(at.count * 2).fill(1)
  for (let i = 0; i < at.count; i++) {
    if (part.getX(i) < 0.75) continue
    p.fromBufferAttribute(at, i)
    ;[long, front].forEach((lines, k) => { for (const l of lines) out[i * 2 + k] = Math.min(out[i * 2 + k], l.closestPointToPoint(p, true, near).distanceTo(p)) })
  }
  g.setAttribute('tip', new BufferAttribute(out, 2))
}

export function createPerson({ scene, shape, cloth, faces, hair, feet, wear }: PersonParts) {
  const j = shape.joints
  const u = {
    uFaceBoy: { value: faces[0] }, uFaceNow: { value: faces[1] }, uFaceSchool: { value: faces[2] }, uGrown: { value: 0 },
    uFaceMan: { value: null as Texture | null }, uScan: { value: 0 }, uReach: { value: 0 }, uHome: { value: new Vector3().fromArray(shape.scalps[2]) }, uBig: { value: 1 }, uEyeTo: { value: new Vector4() }, uBeard: { value: 0 }, uYoung: { value: 0 }, uScalp: { value: new Vector3() },
    // Living face: eyelids and mouth corners move in the shader. uEye is one eye's centre and radius, uMouth the mouth's centre and half width.
    uEye: { value: new Vector4() }, uMouth: { value: new Vector4() }, uGaze: { value: new Vector2() }, uBlink: { value: 0 }, uSmile: { value: 0 }, uLift: { value: 0 }, uSmirk: { value: 0 }, uTime: { value: 0 }, uWind: { value: 0 }, uOutfit: { value: 0 }, uWipe: { value: 1 },
    uTail: { value: 0 }, uStout: { value: 0 }, uTrained: { value: 0 }, uSchool: { value: 0 }, uTop: { value: new Color(TOP) }, uCloth: { value: cloth },
    uChest: { value: new Vector3(j.spine_03[2][1], j.neck_01[2][1], j.neck_01[2][2]) },
  }
  const wrist = Math.abs(j.hand_l[2][0]) - 0.012
  const short = lerp(Math.abs(j.upperarm_l[2][0]), Math.abs(j.lowerarm_l[2][0]), 0.72)
  /** Under the overshirt his arm is only drawn from here on: the wrist, which shows inside the open cuff. */
  const inside = lerp(Math.abs(j.lowerarm_l[2][0]), Math.abs(j.hand_l[2][0]), 0.7)
  const ankle = j.foot_l[2][1] - 0.02
  const knee = j.calf_l[2][1] + 0.07
  const meshes: SkinnedMesh[] = []
  scene.traverse((o) => (o as Mesh).isMesh && meshes.push(o as SkinnedMesh))
  // The cap only lends its skinning to the hair; the scalp itself is painted dark.
  const cap = meshes.find((m) => m.name === 'hair')!
  cap.visible = false
  const locks = createHair(cap, hair, u, shape.scalps)
  const shoes = meshes.find((m) => m.name === 'shoes')!
  const flipflops = createFeet(feet, shape.face.tones[1], shoes.skeleton)
  const shirtBottom = () => {
    const m = meshes.find((o) => o.name === 'suit')!, p = m.geometry.attributes.position, q = m.geometry.attributes.uv1
    let y = 9
    for (let i = 0; i < p.count; i++) if (q.getX(i) < 0.25) y = Math.min(y, p.getY(i))
    return y
  }
  u.uTail.value = shirtBottom()
  const f = shape.face
  const n3 = (v: number) => v.toFixed(5)
  /** Where the coloured part of the eye ends, as a share of the ball. */
  const IRIS = n3(shape.iris * 1.12)
  // Which outfit covers this height, and where its sleeves and trousers end.
  /** The height a change of clothes has come down to. */
  const WIPE = `mix(uChest.y + .12, ${(ankle - 0.05).toFixed(3)}, uWipe)`
  /** The same for the overshirt, which comes down faster than the jeans. */
  const LINE = `(uChest.y + .12 - uWipe * 2.1)`
  const CUT = /* glsl */ `
    uniform float uOutfit, uWipe; uniform vec3 uChest, uTop;
    float outfitAt(float y) { return y > ${WIPE} ? floor(uOutfit) + 1. : floor(uOutfit); }
    /** The same for what covers his chest and arms. The last change comes down faster there, so that no blazer is left below the overshirt. On the arms one sleeve takes over from the other. */
    float shirtAt(vec3 r) { if (uOutfit < 2.) return outfitAt(r.y); float l = ${LINE}; return r.y > l - .12 * smoothstep(1.10, .98, l) * step(abs(r.x), .25) ? 3. : 2.; }
    /** Above zero where his neck shows: outside the round neckline of the top. */
    float bare(vec3 r) { float x = min(abs(r.x) / .084, 1.); return r.y - uChest.y - mix(.004, -.064 + .066 * (1. - sqrt(1. - x * x)), smoothstep(-.01, .04, r.z - uChest.z)); }
    /** The plain top: fine ribs that follow the body, and a narrow band round the neck. */
    vec3 ribbed(vec3 r) {
      float q = atan(r.x, r.z - .030) * .150 / .0046, seen = smoothstep(.75, .25, fwidth(q)), band = -bare(r);
      return uTop * (1. + .10 * seen * sin(q * 6.283)) * (1. - .30 * (1. - smoothstep(.0008, .0008 + fwidth(band), abs(band - .0150))));
    }
    float sleeveOf(float k) {
      if (k > 2.5) return .2820;
      return k < .5 || k > 1.5 ? ${wrist.toFixed(4)} : ${short.toFixed(4)};
    }
    float hemOf(float k) { return k < 1.5 ? ${knee.toFixed(4)} : ${ankle.toFixed(4)}; }`
  const rest = (s: { vertexShader: string }) =>
    (s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying vec2 vMark; varying vec2 vPart;\n#ifdef PART\nattribute vec2 uv1;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vMark = uv;\n#ifdef PART\nvPart = uv1;\n#endif'))
  const point = (k: string) => `vec3(${j[k][2].map((v: number) => v.toFixed(4)).join(', ')})`
  /**
   * His weight, as a rule that skin and cloth both follow. STOUT is 85 kg, classes 10 to 12; TRAINED is now, 62 to 65 kg with a V from
   * wide shoulders to a narrow waist. The amounts were set by comparing the volume of the two bodies (portfolio-assets/scripts/weigh.py).
   */
  const BUILD = /* glsl */ `
uniform float uStout, uTrained;
// Away from the bone of the arm: \`up\` over the upper arm, \`peak\` more at its middle, \`fore\` on the forearm, nothing at the wrist.
vec3 limb(vec3 q, float up, float peak, float fore) {
  vec3 a = ${point('upperarm_l')}, b = ${point('lowerarm_l')}, c = ${point('hand_l')};
  float t = dot(q - a, b - a) / dot(b - a, b - a), f = dot(q - b, c - b) / dot(c - b, c - b);
  vec3 bone = f > 0. && t > .9 ? b + (c - b) * clamp(f, 0., 1.) : a + (b - a) * clamp(t, 0., 1.);
  return (q - bone) * smoothstep(.185, .235, q.x) * (t < 1. ? up + peak * exp(-pow((t - .48) / .30, 2.)) : fore * (1. - smoothstep(.25, .85, f)));
}
vec3 trained(vec3 p) {
  float side = p.x < 0. ? -1. : 1.; vec3 q = vec3(abs(p.x), p.yz), arm = limb(q, .13, .13, .13);
  float ax = q.x, h = q.y - ${j.spine_03[2][1].toFixed(4)}, body = 1. - smoothstep(.185, .215, ax);
  float waist = smoothstep(-.235, -.110, h) * (1. - smoothstep(-.090, .130, h)), back = smoothstep(-.010, .140, h) * (1. - smoothstep(.235, .310, h));
  float hip = (1. - smoothstep(-.235, -.110, h)) * step(-.270, h);
  q.x += min(ax, .185) * (-.135 * waist * body + .125 * back * (1. - smoothstep(.215, .420, ax))) - .075 * ax * body * hip;
  q.z -= .070 * waist * body * (q.z - .036);
  float pec = exp(-pow((ax - .078) / .055, 2.) - pow((h - .135) / .065, 2.)), lat = exp(-pow((ax - .105) / .060, 2.) - pow((h - .120) / .090, 2.));
  q.z += p.z > .036 ? .016 * pec * smoothstep(.036, .090, p.z) : -.012 * lat * (1. - smoothstep(-.020, .036, p.z));
  q += arm;
  return vec3(q.x * side, q.yz);
}
vec3 stout(vec3 p) {
  float side = p.x < 0. ? -1. : 1.; vec3 q = vec3(abs(p.x), p.yz), arm = limb(q, .24, .0, .18);
  float ax = q.x, y = q.y, h = y - ${j.spine_03[2][1].toFixed(4)}, body = 1. - smoothstep(.185, .215, ax);
  float belly = exp(-pow((h + .080) / .150, 2.)), chest = smoothstep(-.02, .10, h) * (1. - smoothstep(.20, .31, h)), front = smoothstep(-.02, .10, p.z);
  if (y < .95) { vec2 c = leg(y); q.xz = c + (q.xz - c) * (1. + (.20 * smoothstep(.30, .62, y) + .09 * smoothstep(.10, .25, y)) * (1. - smoothstep(.84, .95, y))); }
  q.x += min(ax, .185) * (.14 * belly * body + .08 * chest * (1. - smoothstep(.215, .420, ax)));
  q.z += body * (.098 * belly * front * (1. - .55 * pow(ax / .17, 2.)) - .022 * belly * (1. - front) + .020 * chest * front * (1. - smoothstep(.10, .24, h)));
  // A fuller neck.
  float neck = smoothstep(.27, .33, h) * (1. - smoothstep(.40, .46, h)) * (1. - smoothstep(.080, .120, p.z)) * (1. - smoothstep(.10, .14, ax));
  q.xz += (q.xz - vec2(0., .015)) * .08 * neck;
  q += arm;
  return vec3(q.x * side, q.yz);
}
vec3 build(vec3 p) { if (uStout > 0.) p = mix(p, stout(p), uStout); if (uTrained > 0.) p = mix(p, trained(p), uTrained); return p; }`
  /** How the skin of the face moves. */
  const EXPRESS = /* glsl */ `
              // Brows ride on the skin, so lifting them moves the skin.
              { vec3 b = (transformed - vec3(sign(transformed.x) * uEye.x, uEye.y + uEye.w * 1.25, uEye.z)) / uEye.w; transformed.y += (uLift + uSmirk * (transformed.x > 0. ? .42 : -.10)) * uEye.w * .20 * exp(-b.x * b.x * .45 - b.y * b.y * 2.6) * smoothstep(-.4, .5, b.z); }
              // Mouth corners rise into the cheeks.
              vec3 q = transformed - uMouth.xyz; float w = uMouth.w, m = abs(q.x) / w;
              float g = (m < 1. ? m * m : exp(-pow((m - 1.) / .55, 2.))) * exp(-pow(q.y / (w * 1.05), 2.)) * smoothstep(-w * 1.6, -w * .6, q.z) * (uSmile + uSmirk * (q.x > 0. ? .46 : .06));
              transformed += vec3(sign(q.x) * .16, .30, -.10) * w * g;
              // Each lid slides over the ball, round the line through the corners of the eye.
              vec3 d = transformed - vec3(sign(transformed.x) * uEye.x, uEye.yz); float r = length(d) / uEye.w, el = degrees(atan(d.y, d.z));
              float near = (1. - smoothstep(1.16, 1.75, r)) * step(-.2 * uEye.w, d.z) * (1. - smoothstep(.85, 1.2, abs(d.x) / uEye.w));
              float shut = el > 0. ? -uBlink * 44. * smoothstep(2., 14., el) * (1. - smoothstep(38., 88., el)) : (uBlink * 9. + uSmile * 9.) * smoothstep(-4., -16., el) * (1. - smoothstep(40., 80., -el));
              float a = radians(shut * near), ca = cos(a), sa = sin(a);
              transformed.yz += vec2(d.y * ca + d.z * sa, d.z * ca - d.y * sa) - d.yz;`
  const head = 'varying vec3 vRest; varying vec2 vMark; varying vec2 vPart;'

  /** Skin, drawn with the measures of one head: the one that grows with him, or the one he has now. */
  let flesh: (f: Face) => MeshStandardMaterial['onBeforeCompile']
  for (const m of meshes) {
    const s = (m.material = (m.material as MeshStandardMaterial).clone())
    m.frustumCulled = false
    m.receiveShadow = true
    // Hair shades itself and the brow in its own colours; drawing it again for shadows halves the speed and blacks out the eyes.
    m.castShadow = m.name !== 'hair'
    s.metalness = 0
    s.color.set(0xffffff)
    s.vertexColors = true
    if (m.name === 'body') {
      s.roughness = 0.56
      s.side = DoubleSide
      s.defines = { ...s.defines, PART: '' }
      flesh = (f) => (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        p.vertexShader = p.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec4 uEye, uMouth; uniform float uBlink, uSmile, uLift, uSmirk, uReach, uBig; uniform vec3 uHome; varying vec3 vFacing; uniform vec3 uScalp;\n#ifdef SCAN\nattribute vec3 blink, smile, raise;\n#endif\n' + LEG + BUILD)
          .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\nvec3 own = normalize(objectNormal);')
          .replace('#include <skinning_vertex>', `if (color.b > .5) {
              // The painting already holds the small forms, so the light only needs the big one.
              vec3 round = normalize((transformed - uScalp + vec3(0., .035, .02)) * vec3(1., .72, .92)); own = normalize(mix(own, round, .36 * smoothstep(.05, .45, vFacing.z)));
            }
            #include <skinning_vertex>
            vNormal = normalize(normalMatrix * (bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(own, 0.)).xyz);`)
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvFacing = objectNormal;')
          .replace('#include <morphtarget_vertex>', /* glsl */ `#include <morphtarget_vertex>
            #ifdef SCAN
              vMark = uv * 2.;
              transformed += (blink * mix(-.10, 1., uBlink) + smile * (uSmile + .10) + raise * (uLift + .10)) * uReach; // at rest his face is soft, never stern
              transformed = (build(transformed) - uHome) * uBig + uScalp;
            #else
            if (color.b > .5) {
              ${EXPRESS}
              transformed = build(transformed);
            if (uv1.x < .25) transformed += normalize(objectNormal) * .004 * uStout; // The shirt hangs clear of the trousers over a bigger waist.
              if (uStout > 0.) { // Rounder cheeks and a softer jaw. Eyes, nose and mouth stay where they are.
                vec3 m = transformed - uMouth.xyz; float w = uMouth.w, side = m.x < 0. ? -1. : 1., ax = abs(m.x);
                float cheek = exp(-pow((m.y - .55 * w) / (1.9 * w), 2.)) * smoothstep(.6 * w, 2.0 * w, ax) * smoothstep(-.170, -.060, m.z);
                float jowl = exp(-pow((m.y + 1.6 * w) / (1.2 * w), 2.)) * smoothstep(-.170, -.070, m.z);
                transformed += uStout * w * vec3(side * (.30 * cheek + .26 * jowl * smoothstep(.2 * w, 1.5 * w, ax)), -.14 * jowl, .10 * cheek);
              }
            }
            #endif`)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', /* glsl */ `#include <common>
            ${head} ${CUT} uniform float uBeard, uYoung, uGrown; uniform sampler2D uFaceBoy, uFaceNow, uFaceSchool, uFaceMan; uniform float uScan; varying vec3 vFacing;
            ${SEAM}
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
              return a < 25. ? mix(37., 36., a / 25.) : a < 46. ? mix(36., 31., (a - 25.) / 21.) : a < 58. ? mix(31., 14., (a - 46.) / 12.) : a < 72. ? mix(14., -14., (a - 58.) / 14.)
                : a < 84. ? -14. : a < 94. ? mix(-14., 14., (a - 84.) / 10.) : a < 112. ? mix(14., -4., (a - 94.) / 18.) : a < 140. ? mix(-4., -26., (a - 112.) / 28.) : mix(-26., -36., (a - 140.) / 40.);
            }
            /** The painted chin ends a little above the modelled one: below the lip the picture is stretched to reach it. */
            vec2 chin(vec2 q) { float d = max(0., q.y - .715); return vec2(q.x, q.y - .20 * d * smoothstep(0., .07, d)); }
            /** Lowest hair on the grown head: its height by degrees round from the middle of the face. */
            float roots(float a) {
              return a < 30. ? mix(1.655, 1.647, a / 30.) : a < 45. ? mix(1.647, 1.636, (a - 30.) / 15.) : a < 60. ? mix(1.636, 1.598, (a - 45.) / 15.) : a < 75. ? mix(1.598, 1.560, (a - 60.) / 15.)
                : a < 90. ? mix(1.560, 1.601, (a - 75.) / 15.) : a < 110. ? mix(1.601, 1.563, (a - 90.) / 20.) : a < 140. ? mix(1.563, 1.536, (a - 110.) / 30.) : mix(1.536, 1.515, (a - 140.) / 40.);
            }
            /** Tilts the surface by the slope of a height, as fine relief does. */
            vec3 relief(vec3 n, vec3 at, float h) {
              vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
              return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
            }
            /** Beard along the jaw and up to the ear, where the picture of his face does not reach. */
            float beard(vec3 r) {
              float x = abs(r.x), D = ${n3(f.lip[1] - f.chin)}, low = (r.y - ${n3(f.lip[1])}) / D, back = (${n3(f.lip[2])} - r.z) / 1.14;
              float under = smoothstep(-1.75, -1.15, low - 3.6 * max(0., back - .02)), over = smoothstep(.45, -.35, low - 26. * max(0., back - .058));
              return under * over * (1. - smoothstep(.108, .126, back)) * mix(.55, .80, smoothstep(.03, .08, back)) * mix(.55, 1., hairs(vec2(x + back * .8, r.y), -1.35));
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float ax = abs(vRest.x), on = outfitAt(vRest.y), over = shirtAt(vRest), uSleeve = over > 2.5 ? ${inside.toFixed(4)} : sleeveOf(over), uHem = hemOf(on);
            bool face = vColor.b > .5;
            #ifdef SCAN
              if (vRest.y < seam(vRest) - .0015) discard;
            #else
              if (uScan > .5 && face && vRest.y > seam(vRest) + .0015) discard; // the grown head stands here
            #endif
            if (!face && (vRest.y > ${(j.pelvis[2][1] - 0.1).toFixed(3)} ? (ax > .125 && ax < uSleeve - .012) : vRest.y > uHem + .012)) discard;
            vec3 skin = mix(vec3(${f.tones[1].map((v) => (v ** 2.2).toFixed(4)).join(', ')}), vec3(${f.tones[0].map((v) => (v ** 2.2).toFixed(4)).join(', ')}), clamp(uYoung * 1.6, 0., 1.));
            if (!face) skin *= mix(vec3(.62, .58, .56), vec3(0.683, 0.680, 0.505), uBeard);
            float gloss = 0., dull = 0., painted = 0., oily = 0., thin = 0., under = 0.;
            if (face) {
              float hairy = beard(vRest) * uBeard * .10;
              skin = mix(skin, vec3(.020, .013, .011), clamp(hairy, 0., .9));
              // His own face, lifted from his avatar pictures: the boy, the schoolboy, the man. Never two eye shapes at once.
              vec4 a = texture2D(uFaceBoy, vPart), b = mix(texture2D(uFaceSchool, vMark), texture2D(uFaceNow, chin(vMark)), uBeard), pic = mix(a, b, uGrown);
              painted = pic.a * smoothstep(.12, .50, vFacing.z) * step(.0, vRest.z);
              #ifdef SCAN
                pic = texture2D(uFaceMan, vMark); painted = pic.a * smoothstep(.62, .98, vColor.b) * (1. - vColor.a);
              #endif
              skin = mix(skin, pic.rgb, painted);
              // The picture is already lit once; the scene must not brighten it a second time.
              skin = pow(skin, vec3(1.06)) * mix(vec3(.74), vec3(0.820, 0.875, 0.680), uBeard);
              #ifdef SCAN
                skin *= mix(vec3(.92, .72, .62), vec3(1.), smoothstep(.015, .07, dot(pic.rgb, vec3(.33)))); // painted hair stays warm and dark
              #endif
              hairy = max(hairy * (1. - painted), painted * smoothstep(.075, .02, dot(pic.rgb, vec3(.33))));
              // Blood nearer the surface at the nose, cheeks and ears; a little unevenness everywhere.
              vec2 fq = vRest.xy / ${n3(f.eye[0])}; float mid = ${n3(f.tip[1] / f.eye[0])}, ear = smoothstep(2.05, 2.35, abs(fq.x));
              #ifdef SCAN
                ear = vColor.a * .55;
              #endif
              float flush = max(max(exp(-dot(vec2(fq.x, (fq.y - mid) * 1.1), vec2(fq.x, (fq.y - mid) * 1.1)) * 4.), .8 * exp(-pow((abs(fq.x) - 1.15) * 1.9, 2.) - pow((fq.y - mid - .10) * 2.1, 2.))), ear);
              skin *= mix(vec3(1.), vec3(1.10, .93, .90), flush * mix(.75, .40, uBeard)) * (1. + .10 * (value(vRest.xy * 210. + vRest.z * 90.) - .5) + .07 * (value(vRest.xy * 900.) - .5));
              // Bone under the cheek and along the jaw.
              float cheek = exp(-pow((abs(fq.x) - 1.42) * 2.4, 2.) - pow((fq.y - mid + .50 - (abs(fq.x) - 1.42) * .9) * 2.5, 2.)); skin *= 1. - .20 * cheek * (1. - .6 * uYoung);
              skin *= 1. + .13 * exp(-pow((abs(fq.x) - 1.38) * 2.6, 2.) - pow((fq.y - mid - .34) * 3.6, 2.));
              oily = max(exp(-pow(fq.x * 3.2, 2.)) * smoothstep(mid - .35, mid + .1, fq.y), exp(-pow((abs(fq.x) - 1.3) * 2.4, 2.) - pow((fq.y - mid - .36) * 3., 2.)));
              thin = ear;
              gloss = smoothstep(.5, 1., vColor.r) * step(vRest.y, ${n3((f.top + f.lip[1]) / 2)}) * .7;
              dull = hairy;
              vec3 s = normalize(vRest - vec3(0., ${n3(f.scalp[1])}, ${n3(f.scalp[2])}));
              float el = degrees(asin(s.y)), az = degrees(atan(abs(s.x), s.z));
              float scalp = smoothstep(-2.5, 6.5, el - hairline(az) + 5. * (hairs(vec2(az * .0019, vRest.y), -1.45) - .5) - 3. * smoothstep(66., 74., az) * (1. - smoothstep(84., 92., az)));
              #ifdef SCAN
                vec2 at = vec2(az * .0019, vRest.y); float up = vRest.y - roots(az) + (value(vec2(az * .42, 3.)) - .5) * .009 + (value(vec2(az * 1.7, 9.)) - .5) * .005;
                // Skin shows between the first hairs, and less and less further back.
                scalp = smoothstep(-.005, .026, up) * mix(.80 + .20 * value(at * vec2(900., 700.)), 1., smoothstep(.01, .03, up)) * (1. - ear);
                skin *= mix(.06, 1., smoothstep(.0, .22, vColor.g)); // inside the mouth and behind the lids
              #endif
              skin = mix(skin, vec3(.011, .008, .007), scalp * .97);
              dull = max(dull, scalp);
            }
            skin *= mix(mix(vec3(.46, .30, .26), vec3(1.), smoothstep(.0, .72, vColor.g)), vec3(1.), painted * .75);
            { // Inside the open front of the old shirt, the top carries on up to its round neckline.
              float neck = bare(vRest), on3 = step(2.5, on) * step(neck, 0.) * step(ax, .2);
              if (on3 > .5 && ax > .105) discard; // under the overshirt
              if (on3 > .5) { skin = ribbed(vRest) * mix(.45, 1., smoothstep(.0, .8, vColor.g)); dull = 1.; gloss = oily = 0.; }
              else if (on > 2.5 && neck > 0. && ax < .2) skin *= mix(.55, 1., smoothstep(.0, .012, neck));
            }
            { // The jaw keeps its own shade: darkest just beneath the chin, gone again lower on the neck.
              float below = ${n3(f.chin + 0.010)} - vRest.y, front = smoothstep(${n3(j.neck_01[2][2] - 0.02)}, ${n3(j.neck_01[2][2] + 0.03)}, vRest.z);
              under = max(smoothstep(.10, .80, -vFacing.y), smoothstep(-.002, .012, below)) * (1. - smoothstep(.030, .075, below)) * front * (1. - uYoung) * step(ax, .1) * (on > 2.5 ? step(0., bare(vRest)) : 1.);
              skin *= mix(vec3(1.), vec3(.56, .47, .44), under); }
            diffuseColor.rgb = skin;`)
          .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
            if (vColor.b > .5) { // Pores: only where the camera is near enough to see them.
              float near = 1. - smoothstep(.0002, .0009, fwidth(vRest.x) + fwidth(vRest.y));
              if (near > 0.) normal = relief(normal, -vViewPosition, near * .00010 * (value(vRest.xy * 1500. + vRest.z * 700.) * .6 + value(vRest.yx * 2900.) * .4));
            }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(mix(roughnessFactor, .47, oily), .30, gloss), .95, dull) + (vColor.b > .5 ? .16 * (value(vRest.xy * 2300.) - .5) : 0.);')
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
            #ifdef SCAN
              { float seen = smoothstep(.12, .62, vColor.g) * (1. - .8 * dull); reflectedLight.directSpecular *= .75 * seen; reflectedLight.indirectSpecular *= seen; }
            #endif`)
          .replace('#include <opaque_fragment>', /* glsl */ `
            { vec3 V = normalize(vViewPosition); float rim = 1. - abs(dot(normal, V)), airy = smoothstep(.1, .8, vColor.g) * (1. - .9 * uBeard * step(.5, vColor.b) * smoothstep(.35, .9, vColor.r));
              outgoingLight += diffuseColor.rgb * (vec3(.50, .34, .28) * (1. - under) * pow(rim, 2.2) + vec3(.05, .024, .014)) * airy;
              // Light goes a little way into skin and comes out redder: past the edge of shade, and right through an ear.
              #if NUM_DIR_LIGHTS > 0
              for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
                vec3 L = directionalLights[i].direction; float d = dot(normal, L), edge = smoothstep(-.50, .02, d) * (1. - smoothstep(.02, .55, d));
                outgoingLight += diffuseColor.rgb * directionalLights[i].color * (vec3(.066, .019, .008) * edge * airy * (1. - dull) + vec3(.17, .036, .014) * mix(1., .45, uBeard) * thin * (.25 + pow(max(0., dot(V, -L)), 2.)));
              }
              #endif
            }
            #include <opaque_fragment>`)
      }
      s.onBeforeCompile = flesh(f)
    } else if (m.name === 'suit') {
      s.roughness = 0.88
      s.side = DoubleSide
      s.normalMap = cloth
      s.defines = { ...s.defines, PART: '' }
      tipping(m.geometry)
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        // The shirt lies a little lower on the shoulders, clear of the scarf round his neck.
        p.vertexShader = p.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uOutfit; uniform vec3 uChest; attribute vec2 tip; varying vec2 vTip;' + LEG + BUILD)
          .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvTip = tip;\nif (uOutfit > 2.9 && uv1.x < .25) transformed -= normalize(objectNormal) * .010 * smoothstep(-.045, -.010, transformed.y - uChest.y) * smoothstep(.150, .110, abs(transformed.x));' + /* glsl */ `
            // The plain top lies close under the overshirt; at the waist it turns into the waistband.
            if (uv1.x < .25) transformed -= normalize(vec3(position.x, 0., position.z)) * smoothstep(2.20, 2.28, uOutfit) * (.006 + .009 * smoothstep(.040, .085, abs(position.x)) * smoothstep(.950, .985, position.y));
            transformed = build(transformed);
            // Straight-fit jeans: from the thigh to the hem the leg keeps one width instead of following the calf.
            if (uv1.x > .25 && uv1.x < .75) {
              float y = transformed.y, cut = smoothstep(2.4, 2.95, uOutfit) * (1. - smoothstep(.56, .74, y)); vec2 c = leg(y), side = vec2(transformed.x < 0. ? -1. : 1., 1.);
              vec2 q = transformed.xz * side - c; float slim = mix(1.36, 1.10, smoothstep(.10, .60, y));
              transformed.xz = (c + q * mix(vec2(1.), vec2(slim, 1. + (slim - 1.) * .62), cut)) * side;
            }`)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', /* glsl */ `#include <common>
            ${head}
            ${CUT} uniform float uTail; varying vec2 vTip;
            ${LEG}
            float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
            const vec3 RED = vec3(.315, .010, .024), CREAM = vec3(.74, .67, .53);
            float line(float d, float w) { float a = max(fwidth(d), 1e-5); return 1. - smoothstep(w - a, w + a, abs(d)); }
            float linen(vec2 q) { q /= .0016; float f = smoothstep(.9, .25, fwidth(q.x)); return 1. + f * (.10 * sin(q.x * 6.283) * sin(q.y * 6.283) + .10 * (hash1(floor(q.y)) - .5) + .08 * (hash1(floor(q.x) + 91.) - .5)); }
            /** Rows of small running stitches across the whole cloth: the ripple that gives kantha its surface. */
            float running(vec2 q) {
              float row = floor(q.y / .0085); vec2 f = vec2(fract((q.x + hash1(row) * .01) / .0105), fract(q.y / .0085));
              return smoothstep(.62, .52, f.x) * smoothstep(.08, .16, f.x) * smoothstep(.17, .08, abs(f.y - .5)) * (1. - smoothstep(.25, .7, fwidth(q.y) / .0085));
            }
            /** How far a place is below the upper edge of the jeans; the top is tucked in there. */
            float waist(vec3 r) { return .951 - .015 * clamp((r.z - .02) / .10, -1., 1.) - r.y; }
            /** Sewing thread: short stitches along a seam. d is the distance from the seam, t the way along it. */
            float thread(float d, float t) { float a = fwidth(t) / .0052; return line(d, .00085) * mix(smoothstep(.0, .12, abs(fract(t / .0052) - .5) - .12), .7, smoothstep(.3, .8, a)); }
            /** Washed blue straight-fit jeans: twill, double-sewn side seams, scooped front pockets, a coin pocket, patch pockets behind, copper rivets. */
            vec3 jeans() {
              float ax = abs(vRest.x), y = vRest.y; vec2 c0 = leg(y), q = vec2(ax, vRest.z) - c0;
              float turn = atan(q.y, q.x), s = turn * .088, back = step(q.y, 0.); // s: 0 at the outer seam, positive to the front.
              vec3 sew = vec3(.470, .245, .085), rivet = vec3(.42, .185, .080);
              vec2 tw = vec2(s + y, y) / .0026; float seen = smoothstep(.9, .3, max(fwidth(tw.x), fwidth(tw.y)));
              // Blue warp over white weft: the slanted line of the twill, with uneven yarns running down the leg.
              float yarn = (hash1(floor(s / .0014) + 17.) - .5) * smoothstep(1., .3, fwidth(s) / .0014);
              vec3 c = vec3(.053, .094, .176) * (1. + .30 * seen * sin(tw.x * 6.283) + .22 * yarn);
              // Washed paler down the front of the thigh, on the knee and along the seams.
              float worn = smoothstep(.080, .0, abs(s - .13)) * (1. - back) * smoothstep(.30, .50, y) * smoothstep(.88, .70, y) * .75 + smoothstep(.10, .0, abs(s + .13)) * back * smoothstep(.62, .76, y) * .45;
              c = mix(c, vec3(.165, .232, .340) * (1. + .16 * seen * sin(tw.x * 6.283) + .14 * yarn), worn * .62);
              float mark = 0., dark = 0., stud = 0.;
              // Outer and inner side seams.
              float in_ = (3.14159 - abs(turn)) * .088;
              dark = max(dark, max(line(s, .0010) , line(in_, .0010) * step(y, .77)) * step(y, .885));
              mark = max(mark, max(thread(s + .0045, y), thread(s + .0100, y)));
              mark = max(mark, thread(in_ - .0045, y) * step(y, .77));
              if (back < .5) {
                // Front pocket: the opening scoops from the side seam up to the waistband.
                float f = max(s, 0.) / .078, yc = .800 + .165 * pow(f, 2.1), slope = .165 * 2.1 * pow(f, 1.1) / .078, d = (y - yc) / sqrt(1. + slope * slope), way = s + y;
                if (s > 0. && s < .080) {
                  c *= 1. - .34 * smoothstep(.016, .0, d) * step(0., d);
                  dark = max(dark, line(d, .0012));
                  mark = max(mark, max(thread(d + .0050, way), thread(d + .0110, way)));
                  // Coin pocket, on his right hip only.
                  if (vRest.x < 0. && d > .004) { float e = y - .868; dark = max(dark, line(e, .0010) * step(s, .060)); mark = max(mark, thread(e + .0045, s) * step(s, .060)); }
                }
                stud = max(stud, 1. - smoothstep(.0036, .0044, length(vec2(s - .0075, y - .797))));
                // The fly, sewn in a J.
                vec2 j = vec2(vRest.x, y - .835); float curve = j.y > 0. ? j.x - .034 : length(j * vec2(1., .8)) - .034;
                dark = max(dark, line(vRest.x, .0011) * step(.785, y));
                mark = max(mark, max(thread(curve, y), thread(curve + .0055, y)) * step(0., vRest.x) * step(ax, .05));
              } else {
                // Patch pocket: five sides, sewn twice round, with a turned top edge.
                vec2 p = vec2(ax - .096, y - .822); float w = .058 + .07 * p.y;
                float d = max(max(abs(p.x) - w, p.y - .060), -(p.y + .076 - abs(p.x) * .34) * .947), along = abs(p.x) > w - .012 ? p.y : p.x;
                if (d < .012) {
                  c *= d < 0. ? 1.045 : 1. - .26 * smoothstep(.007, .0, d);
                  dark = max(dark, line(d, .0011));
                  mark = max(mark, max(thread(d + .0042, along), thread(d + .0098, along) * step(p.y, .050)));
                  mark = max(mark, thread(p.y - .044, p.x) * step(d, -.004));
                  stud = max(stud, 1. - smoothstep(.0034, .0042, length(vec2(abs(p.x) - w + .0075, p.y - .0525))));
                }
              }
              { // Waistband: a turned strip with loops, sewn along both edges.
                float w = waist(vRest), along = turn * .088; dark = max(dark, line(w - .034, .0011)); mark = max(mark, max(thread(w - .0040, along), thread(w - .0300, along)) );
                if (w > .034) c *= 1. - .22 * smoothstep(.041, .034, w);
              }
              float h = y - hemOf(3.); mark = max(mark, thread(h - .0165, turn * .088)); 
              c = mix(c, vec3(.150, .215, .330), smoothstep(.0085, .002, abs(s)) * .35 * step(y, .80)); c *= 1. - .55 * dark;
              c = mix(c, sew, mark * .85);
              return mix(c, rivet, stud);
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
              if (!top) return jeans();
              // Below the waist line the same surface is the waistband, so the edge between them is one clean line.
              float w = waist(vRest); if (w > 0.) return outfitAt(vRest.y) > 2.5 ? jeans() : vec3(.285, .285, .290);
              return ribbed(vRest) * (1. - .55 * smoothstep(-.007, 0., w));
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float shirt = step(vPart.x, .25), trouser = step(.25, vPart.x) * step(vPart.x, .75), collar = step(.75, vPart.x);
            float ax = abs(vRest.x), k = trouser > .5 ? outfitAt(vRest.y) : shirtAt(vRest), uSleeve = sleeveOf(k), uHem = hemOf(k);
            if (shirt > .5 && ax > uSleeve) discard;
            if (collar > .5 && (k < .5 || k > 2.5)) discard;
            // The top ends at its neckline. Only what the open front shows of it is drawn.
            if (shirt > .5 && k > 2.5 && (bare(vRest) > 0. || waist(vRest) > .037 || (vRest.y > (ax > .118 ? .978 : 1.) && (vRest.z < .03 || ax > .118)))) discard;
            if (trouser > .5 && uOutfit > 2. && shirtAt(vRest) > 2.5 && waist(vRest) < .022) discard;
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
    } else if (m.name === 'shoes') {
      s.roughness = 0.6
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head} uniform float uOutfit;`)
          .replace('#include <color_fragment>', /* glsl */ `
            float sole = step(vRest.y, .021), sock = step(${(j.foot_l[2][1] + 0.012).toFixed(3)}, vRest.y);
            bool school = uOutfit > .6 && uOutfit < 2.95;
            bool heel = vRest.z < ${(j.foot_l[2][2] - 0.018).toFixed(3)};
            vec3 shoe = school ? vec3(.016) : uOutfit < 1. || heel ? vec3(.30, .012, .028) : vec3(.72, .70, .66);
            diffuseColor.rgb = sock > .5 ? (school ? vec3(.018, .028, .070) : vec3(.76, .75, .72)) : sole > .5 ? (school ? vec3(.010) : vec3(.80, .78, .73)) : shoe;`)
      }
    } else {
      // Eyes: wet, shaded by the lid above, with one small window of light.
      s.roughness = 0.07
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        // Each ball turns in its socket, so he can meet your eyes.
        p.vertexShader = p.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec4 uEye, uEyeTo; uniform vec2 uGaze; uniform float uScan;')
          .replace('#include <morphtarget_vertex>', /* glsl */ `#include <morphtarget_vertex>
            { vec3 o = vec3(sign(transformed.x) * uEye.x, uEye.yz), d = transformed - o; float a = uGaze.x * uScan, b = uGaze.y * uScan;
              d.yz = vec2(d.y * cos(b) - d.z * sin(b), d.z * cos(b) + d.y * sin(b));
              d.xz = vec2(d.x * cos(a) + d.z * sin(a), d.z * cos(a) - d.x * sin(a));
              transformed = o + d;
              if (uScan > .5) transformed = vec3(sign(o.x) * uEyeTo.x, uEyeTo.yz) + d * uEyeTo.w / uEye.w; }`)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head} uniform float uScan;`)
          .replace('#include <color_fragment>', /* glsl */ `
            #include <color_fragment>
            diffuseColor.rgb *= vec3(.80, .74, .68);
            vec3 e = (vec3(vRest.x - sign(vRest.x) * ${n3(f.eye[0])}, vRest.y - ${n3(f.eye[1])}, vRest.z - ${n3(f.eye[2])})) / ${n3(f.r)};
            diffuseColor.rgb *= mix(1., .38, smoothstep(.16, .62, e.y)) * mix(1., .60, smoothstep(.50, .98, abs(e.x)));
            { // Iris: dark rim, fine spokes, warmer where light pools at the bottom.
              float iris = length(e.xy), edge = fwidth(iris) + .008, a = atan(e.y, e.x), R0 = ${IRIS}, k = iris / R0;
              float spokes = .5 + .28 * sin(a * 23. + sin(a * 5.) * 2.) + .22 * sin(a * 41. + 1.7);
              vec3 brown = mix(mix(vec3(.040, .014, .006), vec3(.022, .009, .004), uScan), mix(vec3(.180, .066, .022), vec3(.082, .032, .013), uScan), smoothstep(.95, .45, k) * (.55 + .45 * spokes)) * mix(.55, 1.45, smoothstep(.20, -.32, e.y / R0 * .4));
              brown *= 1. - .82 * smoothstep(.78, 1., k); brown = mix(vec3(.0035), brown, smoothstep(.40 - edge, .40 + edge + .03, k));
              vec3 white = mix(vec3(.60, .545, .50), vec3(.47, .41, .36), uScan) * mix(vec3(1.), vec3(.86, .60, .54), smoothstep(.55, .95, abs(e.x))) * mix(1., .34, smoothstep(.10, .58, e.y)) * mix(1., .70, smoothstep(.55, .98, abs(e.x)));
              diffuseColor.rgb = mix(brown * mix(1., .45, smoothstep(.10, .50, e.y)), white, smoothstep(R0 - edge, R0 + edge + .012, iris)); }`)
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= mix(1., .20, uScan); reflectedLight.indirectSpecular *= mix(1., .10, uScan);')
          .replace('#include <opaque_fragment>', `{ vec2 w = abs(e.xy - vec2(.115, .125)) - vec2(.038, .046); float pane = 1. - smoothstep(.010, .030, length(max(w, 0.))); outgoingLight += vec3(1., .97, .92) * (pane * 1.15 + (1. - smoothstep(.02, .045, length(e.xy + vec2(.13, .15)))) * .32) + vec3(.10, .085, .07) * smoothstep(.30, .36, length(e.xy)) * 0.; }\n#include <opaque_fragment>`)
      }
    }
  }

  /** Sewn when he is first about to wear it. */
  let shirt: SkinnedMesh | null = null, dress = (_: Object3D) => {}
  const sew = () => {
    if (shirt || !wear.overshirt || !wear.cord) return false
    const suit = meshes.find((m) => m.name === 'suit')!
    shirt = createOvershirt(wear.overshirt, wear.cord, suit.skeleton, u, LEG + BUILD, LINE)
    shirt.visible = false
    suit.parent!.add(shirt)
    dress(shirt)
    return true
  }

  /** Put on his neck when he is first about to be grown. */
  let man: ReturnType<typeof createHead> | null = null
  const grown = () => {
    if (man || !wear.head || !wear.man) return false
    const body = meshes.find((m) => m.name === 'body')!, from = body.material as MeshStandardMaterial, s = from.clone()
    s.defines = { ...s.defines, SCAN: '' }
    s.onBeforeCompile = flesh(shape.man.face)
    u.uFaceMan.value = wear.man
    man = createHead(wear.head, body, s)
    u.uReach.value = man.reach
    man.mesh.visible = false
    body.parent!.add(man.mesh)
    return true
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
    wear(o: Object3D) { meshes[0].skeleton.bones[spine].add(o); o.matrixAutoUpdate = false; o.matrix.copy(meshes[0].skeleton.boneInverses[spine]); worn.push(o) },
    /** `dress` finishes every head of hair that is grown later; `grow` makes the next one and says whether it did. */
    hair: locks,
    /** Makes the overshirt, if its data has come and it is not made yet; `onSew` says what to do with it then. */
    sew, grown, onSew(f: (o: Object3D) => void) { dress = f },
    size: (age: number) => { const w = weights(clamp(age, 0, 2)); return shape.size[0] * w[0] + shape.size[1] * w[1] + shape.size[2] * w[2] },
    /** Joint positions at an age, in the model's own space. */
    joint: (name: string, age: number, out: Vector3) => blend(j[name], weights(clamp(age, 0, 2)), out),
    has: (name: string) => name in j,
    /** Reshapes skin, clothes, hair and skeleton. `turn` holds each bone's resting orientation. */
    live(life: Life, turn: Record<string, Quaternion>) {
      const w = weights(clamp(life.age, 0, 2))
      const o = clamp(life.outfit, 0, 2.9999)
      locks.show(w, clamp(life.hair, 0, 2))
      for (const m of meshes) {
        const i = m.morphTargetInfluences
        if (!i?.length) continue
        i[0] = w[0]
        i[1] = w[1]
      }
      if (life.age !== bound) {
        bound = life.age
        for (const m of meshes) m.skeleton.bones.forEach((b, i) => {
          if (j[b.name]) m.skeleton.boneInverses[i].copy(M.compose(blend(j[b.name], w, at), turn[b.name], one)).invert()
        })
        for (const o of worn) o.matrix.copy(meshes[0].skeleton.boneInverses[spine])
      }
      u.uBeard.value = life.beard
      u.uGrown.value = smooth(1.14, 1.28, life.age)
      blend(shape.scalps, w, u.uScalp.value)
      const mix4 = (f: (i: number) => number) => f(0) * w[0] + f(1) * w[1] + f(2) * w[2]
      u.uMouth.value.set(0, mix4((i) => shape.mouths[i][1]), mix4((i) => shape.mouths[i][2]), mix4((i) => shape.mouths[i][3]))
      u.uEye.value.set(mix4((i) => Math.abs(shape.eye[i][0][0])), mix4((i) => shape.eye[i][0][1]), mix4((i) => shape.eye[i][0][2]), mix4((i) => shape.balls[i]))
      u.uYoung.value = w[0] + w[1] * 0.35
      u.uOutfit.value = o
      u.uStout.value = life.stout
      u.uTrained.value = life.trained
      u.uWipe.value = o % 1
      u.uSchool.value = w[0] + w[1]
      if (o > 2 && !shirt) sew()
      // The head he has now takes over in the leap, with his long hair, while the camera is still behind him. Until he is grown it keeps to the size of the body.
      const now = life.age > TURN
      if (now && !man) grown()
      if (man) man.mesh.visible = now
      u.uScan.value = now && man ? 1 : 0
      const big = locks.size(w), [x, y, z, r] = shape.man.eye, home = u.uHome.value
      u.uBig.value = big
      u.uEyeTo.value.set((x - home.x) * big, (y - home.y) * big + u.uScalp.value.y, (z - home.z) * big + u.uScalp.value.z, r * big)
      if (shirt) shirt.visible = o > 2
      // Flip-flops take the place of shoes at the moment the new trousers have come down to the ankle.
      shoes.visible = o < 2.94
      for (const f of flipflops) f.visible = !shoes.visible
    },
    /** Eyelids, smile and wind in the hair; all run from 0 to 1. */
    face(blink: number, smile: number, wind: number, time: number, lift = 0) {
      u.uLift.value = lift
      // Grown, he looks out from under relaxed lids and smiles a little more on one side.
      const calm = smooth(1.5, 2, bound)
      u.uSmirk.value = calm
      u.uBlink.value = Math.max(blink, 0.02 * calm * (1 - lift))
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
