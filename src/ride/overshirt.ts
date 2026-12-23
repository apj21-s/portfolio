import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Vector2, Vector3, type IUniform } from 'three'
import { pictures } from './aside'
import type { Woven } from './cloth'
import { smooth } from './track'

/** The wine of his overshirt and the white of the top under it. Change these two to dress him differently. */
export const WINE = '#40141c'
export const TOP = '#f1eee7'
/** Thread a little lighter than the cloth, and buttons of pale shell. */
const THREAD = '#74383f', BUTTON = '#e9dfcc'

/** Places on the pattern, in metres. */
const CUT = { YOKE: 0.448, FRONT: 0.036, HIGH: 0.401, SLEEVE: 0.488, WRIST: 0.139, DIP: 0.026, BAND: 0.052, POCKET: 0.37, TILE: 0.056 }

/** Slope of the upper arm at which the raised shape begins and is complete. */
const LIFT = [-0.62, 0.02]

/** The file holds the shirt as grids of points; portfolio-assets/scripts/shirt_*.py cut it, let it fall on him as he rides, and wrote it. */
function read(data: ArrayBuffer) {
  const [points, grids] = new Uint16Array(data, 0, 2), reach = new Float32Array(data, 8, 2), plan = new Uint16Array(data, 16, grids * 4)
  let at = 16 + grids * 8
  const g = new BufferGeometry(), floats = (from: Int16Array | Int8Array, k: number) => Float32Array.from(from, (v) => v * k)
  const run = (bytes: number) => data.slice(at, (at += points * bytes))
  const place = floats(new Int16Array(run(6)), 0.7 / 32767)
  for (let i = 1; i < place.length; i += 3) place[i] += 1.2
  g.setAttribute('position', new BufferAttribute(place, 3))
  g.setAttribute('uv', new BufferAttribute(floats(new Int16Array(run(4)), 1 / 20000), 2))
  g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(run(4)), 4))
  g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(run(4)), 4, true))
  // How far the nearest seam is, how open the place lies, how far the cloth hangs from him, and which piece it belongs to.
  g.setAttribute('about', new BufferAttribute(new Uint8Array(run(4)), 4))
  g.setAttribute('normal', new BufferAttribute(floats(new Int8Array(run(3)), 1 / 127), 3))
  // What changes on the school body, and with an arm raised.
  g.setAttribute('young', new BufferAttribute(floats(new Int8Array(run(3)), reach[0] / 127), 3))
  g.setAttribute('lifted', new BufferAttribute(floats(new Int8Array(run(3)), reach[1] / 127), 3))
  g.setAttribute('facing', new BufferAttribute(floats(new Int8Array(run(3)), 1 / 127), 3))
  const index: number[] = []
  let first = 0
  for (let k = 0; k < grids; k++) {
    const [rows, cols, flip] = plan.subarray(k * 4, k * 4 + 3)
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = first + r * cols + c, b = a + 1, d = a + cols, e = d + 1
      if (flip) index.push(e, b, a, d, e, a)
      else index.push(a, b, e, a, e, d)
    }
    first += rows * cols
  }
  g.setIndex(index)
  return g
}

/**
 * The bones as the cloth follows them. His forearms roll about their own length from pose to pose, which nobody sees on a bare arm;
 * a sleeve would wind itself up at the elbow. So the cloth has forearms of its own that only swing with the real ones.
 */
class ClothSkeleton extends Skeleton {
  private arms
  constructor(from: Skeleton) {
    const find = (n: string) => from.bones.findIndex((b) => b.name === n), rest = (i: number) => new Quaternion().setFromRotationMatrix(from.boneInverses[i]).invert()
    const arms = ['_l', '_r'].map((e) => {
      const up = find('upperarm' + e), low = find('lowerarm' + e)
      return { up: from.bones[up], low: from.bones[low], hand: from.bones[find('hand' + e)], home: rest(up).invert().multiply(rest(low)), own: new Bone(), i: low }
    })
    // The resting places stay shared, so both change together when he grows.
    super(from.bones.map((b, i) => arms.find((a) => a.i === i)?.own ?? b), from.boneInverses)
    this.arms = arms
  }
  private a = new Vector3()
  private b = new Vector3()
  update() {
    for (const { up, low, hand, home, own } of this.arms) {
      this.a.copy(hand.position).normalize()
      this.b.copy(this.a).applyQuaternion(low.quaternion)
      own.quaternion.setFromUnitVectors(this.a.applyQuaternion(home), this.b).multiply(home)
      own.matrixWorld.multiplyMatrices(up.matrixWorld, own.matrix.compose(low.position, own.quaternion, low.scale))
    }
    super.update()
  }
}

/**
 * A short, boxy shirt of ribbed slub cotton with long, straight sleeves, worn open over a plain top. `build` is the rule by which his body changes shape, and
 * `line` the height the change of clothes has come down to; `u` are the body's own uniforms, so shirt and body move as one.
 */
export function createOvershirt(data: ArrayBuffer, woven: Woven, skeleton: Skeleton, u: Record<string, IUniform>, build: string, line: string) {
  const s = new MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: DoubleSide, normalMap: pictures(woven)[0] })
  const own = { uWine: { value: new Color(WINE) }, uThread: { value: new Color(THREAD) }, uButton: { value: new Color(BUTTON) }, uArms: { value: new Vector2() }, uHip: { value: [new Vector3(), new Vector3()] }, uKnee: { value: [new Vector3(), new Vector3()] } }
  s.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, u, own)
    p.vertexShader = p.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 about; attribute vec3 young, lifted, facing; uniform vec2 uArms; uniform vec3 uHip[2], uKnee[2]; varying vec4 vAbout; varying vec2 vCut; varying vec3 vRest; uniform float uTime, uWind, uSchool;
        ${build}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        float raise = mix(uArms.y, uArms.x, smoothstep(-.08, .08, position.x)); vec3 objectNormal = normalize(mix(normal, facing, raise)), puff, held = young * uSchool + lifted * raise;
        { // The wind fills the loose cloth from inside and runs through it in waves; where it lies on him it stays still. All layers of an edge move alike.
          float loose = about.z / 255., side = position.x < 0. ? -1. : 1., arm = step(2.5, mod(about.w + .5, 8.)) * step(mod(about.w + .5, 8.), 4.);
          vec3 out1 = normalize(vec3(position.x * 1.3, 0., position.z - .025)), a = vec3(.195 * side, 1.333, .017), d = vec3(.656 * side, -.755, -.004), b = vec3(.353 * side, 1.151, .016), e = vec3(.505 * side, -.482, .716), r = position - a, s = position - b;
          // Away from the bone: of the upper arm, and past the elbow of the forearm.
          vec3 bone = normalize(mix(normalize(r - d * dot(r, d)), normalize(s - e * dot(s, e)), smoothstep(-.05, .05, dot(s, normalize(d + e)))));
          vec3 way = normalize(mix(out1, bone, arm * smoothstep(0., 255., about.x) * mix(.4, 1., smoothstep(.02, .10, dot(r, d))))), run = vec3(8.5, 13., 6.);
          float at = dot(position, run), gust = .62 + .38 * sin(uTime * .83 + 1.3 * sin(uTime * .37)), t = uTime * 6.3;
          float big = t + at, small = uTime * 13.1 + at * 2.1 + position.x * 9., slow = uTime * 1.7 + at * .6;
          loose *= loose;
          puff = way * loose * (uWind * gust * (.0034 + .0100 * sin(big) + .0026 * sin(small)) + .0022 * sin(slow));
          // Between two shapes, and in the wind, the sleeve stays outside his forearm.
          s += held + puff; float along = dot(s, e), far; s -= e * along; far = length(s);
          held += arm * s / max(far, .001) * max(0., mix(.054, .033, smoothstep(.05, .19, along)) - far) * smoothstep(.03, .08, along);
          // The light runs along with the waves.
          objectNormal = normalize(objectNormal - sign(dot(objectNormal, way)) * run * loose * uWind * gust * (.0100 * cos(big) + .0055 * cos(small)) * .8);
        }`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vAbout = about; vCut = uv; vRest = position;
        transformed = build(transformed + puff + held);`)
      .replace('#include <skinning_vertex>', /* glsl */ `#include <skinning_vertex>
        for (int i = 0; i < 2; i++) { // As he pedals, the front hem rests on the thigh and is carried up by it.
          vec3 d = uKnee[i] - uHip[i], r = transformed - uHip[i]; float l = length(d); d /= l;
          vec3 up = normalize(vec3(0., 1., .05) - d * dot(d, vec3(0., 1., .05))), out_ = cross(d, up) * (i == 0 ? -1. : 1.);
          float t = dot(r, d) / l, h = dot(r, up), w = dot(r, out_), k = w / (w > 0. ? .078 : .115);
          float top = mix(.060, .109, smoothstep(0., .34, t)) * sqrt(max(0., 1. - k * k)) + .008;
          transformed += up * max(0., top - h) * smoothstep(-.05, .01, h) * smoothstep(0., .10, t) * smoothstep(1., .8, abs(k)) * step(t, 1.);
        }`)
    p.fragmentShader = Object.entries(CUT).map(([k, v]) => `#define ${k} ${v.toFixed(4)}\n`).join('') + p.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec4 vAbout; varying vec2 vCut; varying vec3 vRest; uniform vec3 uWine, uThread, uButton, uChest; uniform float uWipe;
        float dash(float d, float t) { // One row of stitches: d away from it, t along it.
          float a = max(fwidth(d), 1e-5), l = fwidth(t) / .0044;
          return (1. - smoothstep(.00048 - a * .5, .00048 + a, abs(d))) * mix(smoothstep(.0, .14, .34 - abs(fract(t / .0044) - .5)), .62, smoothstep(.3, .8, l));
        }
        float groove(float d, float w) { return 1. - smoothstep(0., w + fwidth(d), abs(d)); }
        float hash2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
        float value(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1., 1.)), f.x), f.y); }`)
      .replace('#include <color_fragment>', /* glsl */ `
        if (vRest.y < ${line}) discard;
        int piece = int(vAbout.w + .5); bool turned = piece > 7; if (turned) piece -= 8;
        if (turned && !gl_FrontFacing) discard; // the turned hem is only seen from inside
        vec2 q = vCut; float seam = vAbout.x / 255. * .0255, sky = vAbout.y / 255., dark = 0., sewn = 0., ax = abs(q.x);
        vec3 web = texture2D(normalMap, q / TILE).xyz, c;
        if (piece == 6) {
          // A shell button: rim, dished middle, four holes.
          float r = length(q), a = max(fwidth(r), 1e-5);
          c = uButton * (1. - .25 * smoothstep(.0040, .0050, r) * (1. - smoothstep(.0050, .0062, r)));
          c = mix(c, uWine * .5, 1. - smoothstep(.0008, .0008 + a, length(abs(q) - .0019)));
        } else {
          // Deeper colour in the hollows; uneven yarn makes long pale and dark flecks that still show from far off.
          c = uWine * mix(.66, 1.14, web.z);
          float fleck = .80 * value(vec2(q.x / .0065, q.y / .034) + float(piece) * 7.) + .20 * value(vec2(q.x / .026, q.y / .0085) + float(piece) * 13.);
          c *= .82 + .36 * smoothstep(.2, .8, fleck);
          if (!turned) {
            if (piece < 3) {
              sewn = dash(q.y - .0185, q.x); // hem
              if (piece > 0) {
                sewn = max(sewn, max(dash(ax - FRONT - .0245, q.y), dash(ax - FRONT - .0032, q.y))); dark = max(dark, .35 * groove(ax - FRONT - .0252, .0008));
                if (piece == 1) for (int i = 0; i < 4; i++) { // buttonholes
                  vec2 b = vec2(ax - FRONT - .012, q.y - HIGH + .094 * float(i)); float a = max(fwidth(b.y), 1e-5);
                  sewn = max(sewn, 1. - smoothstep(0., a, max(abs(b.x) - .0011, abs(b.y) - .0078))); dark = max(dark, .8 * (1. - smoothstep(0., a, max(abs(b.x) - .0003, abs(b.y) - .0062))));
                }
              }
              dark = max(dark, .55 * groove(seam, .0012)); sewn = max(sewn, dash(seam - .0050, q.y + q.x) * step(YOKE, q.y));
              if (piece == 0) { dark = max(dark, .60 * groove(q.y - YOKE, .0010)); sewn = max(sewn, dash(q.y - YOKE - .0034, q.x)); }
            } else if (piece == 3) {
              // The seam at the armhole; at the wrist a straight cuff, sewn on and closed at the back over a short slit.
              float cuff = SLEEVE - DIP * (.5 - .5 * cos(3.14159 * q.x / WRIST)) - q.y, slit = abs(q.x - .068); bool open = cuff < .125 && cuff > BAND;
              dark = max(max(.55 * groove(seam, .0012), .60 * groove(cuff - BAND, .0010)), max(open ? .75 * groove(slit, .0010) : 0., cuff < BAND ? .65 * groove(slit, .0010) : 0.));
              sewn = max(max(dash(cuff - .0050, q.x), dash(cuff - BAND + .0046, q.x)), max(dash(cuff - BAND - .0034, q.x), open ? dash(slit - .0058, q.y) : 0.));
            }
            else if (piece == 4) sewn = dash(seam - .0055, q.x + q.y);
            else { sewn = max(max(dash(seam - .0026, q.x + q.y), dash(seam - .0078, q.x + q.y)), dash(q.y - POCKET + .0200, q.x)); dark = max(.35 * groove(q.y - POCKET + .0206, .0008), .5 * (1. - smoothstep(0., .0012, seam))); }
          }
          c = mix(c * (1. - dark), uThread, sewn * .75);
        }
        // Folds and the places under collar and arms get less of the sky.
        c *= mix(vec3(.34, .28, .30), vec3(1.), smoothstep(.10, .92, sky));
        if (!gl_FrontFacing) c *= .50;
        diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        if (piece != 6) { vec3 n = vec3((web.xy * 2. - 1.) * 1.1, 0.); n.z = sqrt(max(.05, 1. - dot(n.xy, n.xy))); normal = normalize(tbn * n); }
        { vec3 V = normalize(vViewPosition); normal = normalize(normal + V * max(0., .12 - dot(normal, V))); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (piece == 6) roughnessFactor = .32;')
      // Dry cotton hardly shines; without this the sun would bleach the wine to pink.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (piece != 6) { reflectedLight.directSpecular *= .15; reflectedLight.indirectSpecular *= .15; }')
      // Brushed cotton: the nap catches light where the cloth turns away, and never goes quite black at night.
      .replace('#include <opaque_fragment>', `{ float rim = 1. - abs(dot(normal, normalize(vViewPosition))); outgoingLight += diffuseColor.rgb * (.60 * pow(rim, 2.6) + .95 * (.30 + .70 * smoothstep(-.7, .9, normal.y))) * sky; }\n#include <opaque_fragment>`)
  }
  const mesh = new SkinnedMesh(read(data), s)
  mesh.name = 'overshirt'
  mesh.bind(new ClothSkeleton(skeleton), new Matrix4())
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  // How high each upper arm is lifted, seen from the chest.
  const bone = (n: string) => skeleton.bones.findIndex((b) => b.name === n), chest = new Quaternion().setFromRotationMatrix(skeleton.boneInverses[bone('spine_03')]).invert(), way = new Vector3()
  const arms = ['_l', '_r'].map((e) => ['lowerarm', 'upperarm', 'clavicle'].map((n) => skeleton.bones[bone(n + e)]))
  const legs = ['_l', '_r'].map((e) => ['thigh', 'calf'].map((n) => skeleton.bones[bone(n + e)])), home = new Matrix4()
  mesh.onBeforeRender = () => {
    home.copy(mesh.matrixWorld).invert()
    legs.forEach(([hip, knee], i) => { own.uHip.value[i].setFromMatrixPosition(hip.matrixWorld).applyMatrix4(home); own.uKnee.value[i].setFromMatrixPosition(knee.matrixWorld).applyMatrix4(home) })
    const [l, r] = arms.map(([low, up, collar]) => smooth(LIFT[0], LIFT[1], way.copy(low.position).applyQuaternion(up.quaternion).applyQuaternion(collar.quaternion).applyQuaternion(chest).normalize().y))
    own.uArms.value.set(l, r)
  }
  return mesh
}
