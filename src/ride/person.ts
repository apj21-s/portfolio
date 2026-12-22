import { CanvasTexture, Color, DoubleSide, Matrix4, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp, lerp } from './track'

type V3 = [number, number, number]
interface Face { lip: V3; top: number; half: number; r: number; chin: number; tip: V3 }
interface Shape { face: Face; size: V3; joints: Record<string, [V3, V3, V3]> }
export interface PersonParts { scene: Object3D; shape: Shape; cloth: Texture }

/** One moment of a life. Ages and hair run 0 (small boy), 1 (school), 2 (now). */
export interface Life {
  age: number
  hair: number
  beard: number
  /** 0 red-bordered panjabi, 1 uniform of class 5 to 10, 2 uniform of class 11 and 12, 3 kantha shirt. Between two, the new one is drawn down from the collar. */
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

/** Kantha work for the shirt: a lotus at the centre, fish and leaves round it, all in running stitch. Second half: the fish border. */
function kantha() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1280
  const g = c.getContext('2d')!
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const thread = (path: Path2D, w = 7, dash: number[] = [17, 11]) => { g.lineWidth = w; g.setLineDash(dash); g.stroke(path) }
  const petal = (r0: number, r1: number, w: number) => new Path2D(`M0 ${-r0} C ${-w} ${-lerp(r0, r1, 0.35)}, ${-w * 0.8} ${-lerp(r0, r1, 0.8)}, 0 ${-r1} C ${w * 0.8} ${-lerp(r0, r1, 0.8)}, ${w} ${-lerp(r0, r1, 0.35)}, 0 ${-r0}`)
  const fish = (scale: number) => {
    g.save()
    g.scale(scale, scale)
    thread(new Path2D('M-78 0 C -40 -46, 30 -42, 62 0 C 30 42, -40 46, -78 0'), 7 / scale, [15 / scale, 9 / scale])
    thread(new Path2D('M60 0 L 104 -34 M 60 0 L 104 34 M 104 -34 Q 84 0 104 34'), 7 / scale, [15 / scale, 9 / scale])
    thread(new Path2D('M-34 -30 Q -16 0 -34 30 M 0 -34 Q 18 0 0 34 M 30 -24 Q 42 0 30 24'), 5 / scale, [9 / scale, 8 / scale])
    g.beginPath(); g.arc(-54, -7, 6, 0, 7); g.fill()
    g.restore()
  }
  g.strokeStyle = g.fillStyle = '#ffffff'
  g.save()
  g.translate(512, 512)
  for (const [n, r0, r1, w, turn] of [[8, 74, 214, 62, 0], [8, 150, 292, 66, 0.5], [16, 262, 352, 34, 0.25]] as const)
    for (let i = 0; i < n; i++) {
      g.save()
      g.rotate(((i + turn) / n) * Math.PI * 2)
      thread(petal(r0, r1, w))
      if (n === 8) thread(petal(r0 + 26, r1 - 38, w * 0.5), 5, [10, 9])
      g.restore()
    }
  for (const [rad, w, dash] of [[58, 7, [14, 10]], [36, 6, [10, 9]], [374, 6, [17, 11]], [478, 7, [17, 11]], [494, 5, [10, 10]]] as const) { const a = new Path2D(); a.arc(0, 0, rad, 0, Math.PI * 2); thread(a, w, [...dash]) }
  g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill()
  for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * Math.PI * 2); g.translate(0, -427); fish(0.62); g.restore() }
  g.restore()
  // Mach paar, the fish border: eight fish nose to tail, repeating across.
  g.setLineDash([])
  for (let i = 0; i < 4; i++) { g.save(); g.translate(128 + i * 256, 1152); fish(0.98); g.restore() }
  const t = new CanvasTexture(c)
  t.anisotropy = 8
  return t
}

export function createPerson({ scene, shape, cloth }: PersonParts) {
  const j = shape.joints
  const u = {
    uBeard: { value: 0 }, uOutfit: { value: 0 }, uWipe: { value: 1 }, 
    uKantha: { value: kantha() as Texture }, uTail: { value: 0 }, uCloth: { value: cloth },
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
    float sleeveOf(float k) { return k < .5 || (k > 1.5 && k < 2.5) ? ${wrist.toFixed(4)} : ${short.toFixed(4)}; }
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
      s.roughness = 0.50
      s.side = DoubleSide
      s.onBeforeCompile = (p) => {
        Object.assign(p.uniforms, u)
        rest(p)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head} ${CUT} uniform float uBeard;
            float grain(vec2 q) { return fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453); }
            /** Moustache, soul patch, chin and jaw, drawn in the resting face so the edge stays soft and even. */
            float beard(vec3 r) {
              float R = ${n3(f.r)};
              float x = abs(r.x) / ${n3(f.half)}, back = (${n3(f.lip[2])} - r.z) / R;
              float up = (r.y - ${n3(f.top)}) / R, low = (r.y - ${n3(f.lip[1])}) / R;
              // Full across the lip, a small gap under the nose, ends resting just past the corners of the mouth.
              float mid = mix(.40, .30, smoothstep(0., .7, x)) - .62 * smoothstep(.72, 1.30, x);
              float thick = mix(.30, .36, smoothstep(.05, .4, x)) * (1. - .62 * smoothstep(.80, 1.34, x));
              float tache = (1. - smoothstep(thick - .10, thick + .14, abs(up - mid))) * (1. - smoothstep(1.16, 1.42, x)) * mix(.70, 1., smoothstep(.02, .2, x)) * step(back, 1.8);
              float soul = (1. - smoothstep(.08, .30, x)) * smoothstep(-.9, -.6, low) * (1. - smoothstep(-.30, -.08, low)) * .55;
              // Chin, then a thinner line that follows the jaw up to the ear.
              float edge = -.40 - .16 * smoothstep(.45, 1.2, x) + .20 * max(0., back - 1.4);
              float full = 1. - smoothstep(-.42, .20, low - edge);
              float under = smoothstep(-3.3, -2.5, low - .26 * back);
              float jaw = full * under * mix(.92, .60, smoothstep(.9, 3.4, back)) * (1. - smoothstep(5.0, 6.6, back));
              return max(max(tache, soul), jaw);
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float ax = abs(vRest.x), on = outfitAt(vRest.y), uSleeve = sleeveOf(on), uHem = hemOf(on);
            if (vRest.y > ${(j.pelvis[2][1] - 0.1).toFixed(3)} ? (ax > .2 && ax < uSleeve - .012) : vRest.y > uHem + .012) discard;
            vec3 skin = vec3(.238, .099, .049);
            skin = mix(skin, vec3(.36, .090, .050), vColor.b * .32);
            skin = mix(skin, vec3(.165, .054, .042), vColor.r * .8);
            float hairs = beard(vRest) * uBeard;
            skin = mix(skin, vec3(.020, .013, .011), hairs * (.80 + .14 * grain(vRest.xy * 1900.)));
            diffuseColor.rgb = skin;`)
          // Light bleeds a little past the shadow edge, as it does in real skin.
          .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vec3(.10, .030, .016) * pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.);\n#include <opaque_fragment>`)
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
            /** Rows of small running stitches across the whole cloth: the ripple that gives kantha its surface. */
            float running(vec2 q) {
              float row = floor(q.y / .0085); vec2 f = vec2(fract((q.x + hash1(row) * .01) / .0105), fract(q.y / .0085));
              return smoothstep(.62, .52, f.x) * smoothstep(.08, .16, f.x) * smoothstep(.17, .08, abs(f.y - .5)) * (1. - smoothstep(.25, .7, fwidth(q.y) / .0085));
            }
            vec3 stitched(float shirt, float collar, float front, float uSleeve) {
              float ax = abs(vRest.x), y = vRest.y, body = 1. - smoothstep(.172, .182, ax);
              vec2 q = ax > .18 ? vRest.yx : vRest.xy;
              vec3 c = RED * (1. + .20 * running(q));
              if (collar > .5) return mix(RED, CREAM, 0.);
              // The lotus, large across the back; a small one over the heart.
              vec2 b = front < .5 ? vec2(-vRest.x, y - uChest.x - .052) / .275 : vec2(vRest.x - .082, y - uChest.x - .118) / .078;
              if (body > 0. && max(abs(b.x), abs(b.y)) < .5) c = mix(c, CREAM, body * texture2D(uKantha, vec2(b.x + .5, .2 + (b.y + .5) * .8)).r);
              // Mach paar along the sleeve ends and the hem.
              float d = ax > .18 ? uSleeve - ax : y - uTail; float along = ax > .18 ? atan(vRest.z - uChest.z, vRest.y - 1.31) * .062 : (vRest.x + (front > .5 ? 0. : .5));
              float band = smoothstep(.0, .001, d - .008) * smoothstep(.0, .001, .050 - d);
              vec3 fish = mix(CREAM, RED, texture2D(uKantha, vec2(fract(along / .168), clamp((d - .008) / .042, .02, .98) * .2)).r);
              c = mix(c, fish, band);
              c = mix(c, CREAM, line(d - .056, .0011) * step(.25, fract(along * 95.)));
              // Placket
              if (front > .5 && ax < .18) {
                c = mix(c, CREAM, line(ax - .0165, .0011) * step(.3, fract(y * 95.)) * step(uTail + .056, y));
                c = mix(c, CREAM, smoothstep(.0068, .0056, length(vec2(vRest.x, fract((y - uChest.x) / .075) * .075 - .0375))));
              }
              return c;
            }
            vec3 dress(float k, float shirt, float collar, float uSleeve) {
              float ax = abs(vRest.x), y = vRest.y, front = step(uChest.z, vRest.z);
              bool top = shirt + collar > .5;
              if (k < .5) {
                // Cream panjabi with a red border, the colours of a Bengal puja morning.
                if (!top) return vec3(.045, .052, .105);
                vec3 c = vec3(.76, .72, .62);
                if (collar > .5) return RED;
                float d = ax > .18 ? uSleeve - ax : y - uTail;
                c = mix(c, RED, smoothstep(.0, .001, d - .006) * smoothstep(.0, .001, .024 - d) + line(d - .031, .0018));
                if (front > .5 && ax < .1) {
                  c = mix(c, RED, line(ax - .0175, .0034) * step(uChest.x - .13, y) + line(y - uChest.x + .13, .0034) * step(ax, .0205));
                  c = mix(c, RED, smoothstep(.0072, .0060, length(vec2(vRest.x, fract((y - uChest.x) / .052) * .052 - .026))) * step(uChest.x - .115, y));
                }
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
                if (!top) return vec3(.285, .285, .290) * (.95 + .08 * sin(vMark.x * 1300.));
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
              if (!top) return vec3(.050, .078, .150) * (.9 + .2 * sin(vMark.x * 1400. + vMark.y * 1400.));
              return stitched(shirt, collar, front, uSleeve);
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float shirt = step(vPart.x, .25), trouser = step(.25, vPart.x) * step(vPart.x, .75), collar = step(.75, vPart.x);
            float ax = abs(vRest.x), k = outfitAt(vRest.y), uSleeve = sleeveOf(k), uHem = hemOf(k);
            if (shirt > .5 && ax > uSleeve) discard;
            if (trouser > .5 && vRest.y < uHem) discard;
            vec3 c = dress(k, shirt, collar, uSleeve);
            float ao = texture2D(normalMap, vMark).b;
            c *= mix(1., mix(.5, 1.06, ao), step(.1, ao));
            // A turned and stitched hem wherever the cloth has been cut.
            float hem = trouser > .5 ? vRest.y - uHem : uSleeve - ax;
            if (hem < .022 && collar < .5) c *= hem > .017 ? .62 : .93;
            if (!gl_FrontFacing) c *= .42;
            diffuseColor.rgb = c;`)
          .replace('#include <normal_fragment_maps>', /* glsl */ `
            vec3 fold = vec3(texture2D(normalMap, vNormalMapUv).xy * 2. - 1., 0.);
            fold.xy *= 1.15; fold.z = sqrt(max(.05, 1. - dot(fold.xy, fold.xy)));
            normal = normalize(tbn * fold);`)
      }
    } else if (m.name === 'hair') {
      s.roughness = 0.46
      s.side = DoubleSide
      s.onBeforeCompile = (p) => {
        rest(p)
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head}
            float strands(vec2 q) { float a = abs(q.x * 2. - 1.); return .7 * sin(a * 19. + q.y * 2.5) + .3 * sin(a * 41. - q.y * 4.); }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float st = strands(vMark);
            vec3 c = mix(vec3(.012, .008, .007), vec3(.030, .018, .013), vMark.y * .7 + st * .10);
            diffuseColor.rgb = mix(vec3(.009, .006, .0055), c, vColor.r);`)
          .replace('#include <normal_fragment_maps>', /* glsl */ `
            { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
              float det = dot(dx, r1); float h = st * .0011 * vColor.r * (1. - smoothstep(.10, .45, fwidth(vMark.x) * 18.));
              vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); normal = normalize(abs(det) * normal - grad); }`)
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
            vec3 shoe = school ? vec3(.016) : uOutfit < 1. ? vec3(.36, .020, .034) : vec3(.72, .70, .64);
            diffuseColor.rgb = sock > .5 ? (school ? vec3(.018, .028, .070) : vec3(.76, .75, .72)) : sole > .5 ? (school ? vec3(.010) : vec3(.80, .78, .73)) : shoe;`)
      }
    } else {
      // Eyes, lids and brows carry their own colours.
      s.roughness = 0.34
      s.side = DoubleSide
      s.onBeforeCompile = (p) => {
        p.fragmentShader = p.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += step(.97, min(vColor.r, min(vColor.g, vColor.b))) * .9;\n#include <opaque_fragment>')
      }
    }
  }

  const M = new Matrix4()
  const spine = meshes[0].skeleton.bones.findIndex((b) => b.name === 'spine_03')
  const one = new Vector3(1, 1, 1)
  const at = new Vector3()
  let bound = -1
  let worn: Object3D | null = null
  return {
    scene, meshes,
    neck: new Vector3(...j.neck_01[2]),
    /** Hangs something on the chest, given in the resting body's own space. */
    wear(o: Object3D) { meshes[0].skeleton.bones[spine].add(o); o.matrixAutoUpdate = false; worn = o },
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
        worn?.matrix.copy(meshes[0].skeleton.boneInverses[spine])
      }
      u.uBeard.value = life.beard
      const o = clamp(life.outfit, 0, 2.9999)
      u.uOutfit.value = o
      u.uWipe.value = o % 1
    },
    tint: new Color(),
  }
}
export type Person = ReturnType<typeof createPerson>
