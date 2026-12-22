import { CanvasTexture, Color, DoubleSide, Matrix4, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp, lerp } from './track'

type V3 = [number, number, number]
interface Shape { size: V3; joints: Record<string, [V3, V3, V3]> }
export interface PersonParts { scene: Object3D; shape: Shape; cloth: Texture }

/** One moment of a life. Ages and hair run 0 (small boy), 1 (school), 2 (now). */
export interface Life {
  age: number
  hair: number
  beard: number
  /** 0 kurta, 1 school uniform, 2 ikat shirt. Between two, the new one is drawn down from the collar. */
  outfit: number
  /** Where the sleeve ends, 0 wrist to 1 above the elbow; where the trousers end, 0 ankle to 1 above the knee. */
  sleeve: number
  shorts: number
  /** The race number pinned on the back. */
  bib: number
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

function numberPlate() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 208
  const g = c.getContext('2d')!
  g.fillStyle = '#fbf9f2'
  g.fillRect(0, 0, 256, 208)
  g.fillStyle = '#c3142d'
  g.fillRect(0, 0, 256, 16)
  g.font = '800 178px "Anek Latin Variable", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('09', 128, 122)
  g.fillStyle = '#6d7076'
  for (const x of [14, 242]) for (const y of [28, 194]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill() }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function createPerson({ scene, shape, cloth }: PersonParts) {
  const j = shape.joints
  const u = {
    uBeard: { value: 0 }, uOutfit: { value: 0 }, uWipe: { value: 1 }, uSleeve: { value: 1 }, uHem: { value: 0 }, uBib: { value: 0 },
    uPlate: { value: numberPlate() as Texture }, uCloth: { value: cloth },
    uChest: { value: new Vector3(j.spine_03[2][1], j.neck_01[2][1], j.neck_01[2][2]) },
  }
  const wrist = Math.abs(j.hand_l[2][0]) - 0.012
  const short = lerp(Math.abs(j.upperarm_l[2][0]), Math.abs(j.lowerarm_l[2][0]), 0.72)
  const ankle = j.foot_l[2][1] - 0.02
  const knee = j.calf_l[2][1] + 0.07
  const meshes: SkinnedMesh[] = []
  scene.traverse((o) => (o as Mesh).isMesh && meshes.push(o as SkinnedMesh))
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
        p.fragmentShader = p.fragmentShader
          .replace('#include <common>', `#include <common>\n${head} uniform float uBeard, uSleeve, uHem;`)
          .replace('#include <color_fragment>', /* glsl */ `
            float ax = abs(vRest.x);
            if (vRest.y > ${(j.pelvis[2][1] - 0.1).toFixed(3)} ? (ax > .2 && ax < uSleeve - .012) : vRest.y > uHem + .012) discard;
            vec3 skin = vec3(.262, .104, .046);
            skin = mix(skin, vec3(.36, .090, .050), vColor.b * .32);
            skin = mix(skin, vec3(.030, .018, .014), vColor.g * uBeard * .86);
            skin = mix(skin, vec3(.200, .058, .042), vColor.r * .8);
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
            uniform float uOutfit, uWipe, uSleeve, uHem, uBib; uniform vec3 uChest; uniform sampler2D uPlate;
            float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
            // Threads are dyed before weaving, so every edge steps from thread to thread.
            vec3 ikat(vec2 q) {
              float thread = floor(q.x * 460.);
              q.y += (hash1(thread) - .5) * .011 + (hash1(floor(thread / 5.)) - .5) * .010;
              vec2 cell = vec2(.078, .118); float col = floor(q.x / cell.x); q.y += mod(col, 2.) * cell.y * .5;
              vec2 f = abs(fract(q / cell) - .5) * 2.; float d = f.x * .92 + f.y;
              vec3 red = vec3(.30, .010, .020), cream = vec3(.70, .60, .43), ink = vec3(.016, .015, .036);
              vec3 c = red;
              c = mix(c, cream, step(d, .93) * step(.72, d));
              c = mix(c, ink, step(d, .50) * step(.26, d));
              c = mix(c, cream, step(d, .20));
              c = mix(c, cream, step(1.50, d) * step(d, 1.62));
              return c;
            }
            vec3 dress(float k, float shirt, float collar) {
              float ax = abs(vRest.x), y = vRest.y, front = step(uChest.z, vRest.z);
              bool top = shirt + collar > .5;
              if (k < .5) {
                vec3 c = vec3(.76, .73, .65);
                if (!top) return vec3(.105, .115, .15);
                c *= 1. - .22 * front * step(ax, .0165) * step(.0145, ax);
                float button = length(vec2(vRest.x, fract((y - uChest.x) / .075) * .075 - .0375));
                return c * (1. - .45 * front * step(button, .0062));
              }
              if (k < 1.5) {
                if (!top) return vec3(.27, .175, .082);
                float open = (y - uChest.x - .075) * .72;
                vec3 white = vec3(.78, .78, .76), navy = vec3(.012, .017, .052);
                float knit = .82 + .18 * sin(vMark.x * 900.);
                vec3 c = navy * knit;
                if (collar > .5 || (front > .5 && ax < open && ax < .105)) c = white;
                else if (front > .5 && abs(ax - open) < .009 && y > uChest.x + .06) c = navy * .55;
                if (ax > uSleeve - .024) c = white;
                float strap = abs(ax - (y - uChest.x + .10) * .42);
                if (front > .5 && strap < .0065 && y > uChest.x - .10 && ax < .1 && collar < .5) c = vec3(.05, .10, .27);
                return c;
              }
              if (!top) return vec3(.050, .078, .150) * (.9 + .2 * sin(vMark.x * 1400. + vMark.y * 1400.));
              return ikat(ax > .19 ? vMark.yx * vec2(1., 1.) : vMark);
            }`)
          .replace('#include <color_fragment>', /* glsl */ `
            float shirt = step(vPart.x, .25), trouser = step(.25, vPart.x) * step(vPart.x, .75), collar = step(.75, vPart.x);
            float ax = abs(vRest.x);
            if (shirt > .5 && ax > uSleeve) discard;
            if (trouser > .5 && vRest.y < uHem) discard;
            float edge = mix(uChest.y + .12, ${(ankle - 0.05).toFixed(3)}, uWipe);
            float k = vRest.y > edge ? floor(uOutfit) + 1. : floor(uOutfit);
            vec3 c = dress(k, shirt, collar);
            float ao = texture2D(normalMap, vMark).b;
            c *= mix(1., mix(.5, 1.06, ao), step(.1, ao));
            // A turned and stitched hem wherever the cloth has been cut.
            float hem = trouser > .5 ? vRest.y - uHem : uSleeve - ax;
            if (hem < .022 && collar < .5) c *= hem > .017 ? .62 : .93;
            // The number, pinned flat on the back.
            vec2 b = vec2(-vRest.x / .215, (vRest.y - uChest.x - .035) / .175) + .5;
            if (vRest.z < uChest.z && shirt > .5 && ax < .16 && abs(b.x - .5) < .5 && b.y > 1. - uBib && b.y < 1. && b.y > 0.) c = texture2D(uPlate, b).rgb * .92;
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
            vec3 shoe = uOutfit > .5 && uOutfit < 1.5 ? vec3(.018) : uOutfit < .5 ? vec3(.50, .035, .045) : vec3(.74, .72, .67);
            diffuseColor.rgb = sock > .5 ? vec3(.76, .75, .72) : sole > .5 ? (uOutfit > .5 && uOutfit < 1.5 ? vec3(.012) : vec3(.80, .78, .73)) : shoe;`)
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
  const one = new Vector3(1, 1, 1)
  const at = new Vector3()
  let bound = -1
  return {
    scene, meshes,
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
      }
      u.uBeard.value = life.beard
      const o = clamp(life.outfit, 0, 1.9999)
      u.uOutfit.value = o
      u.uWipe.value = o % 1
      u.uSleeve.value = lerp(wrist, short, life.sleeve)
      u.uHem.value = lerp(ankle, knee, life.shorts)
      u.uBib.value = life.bib
    },
    tint: new Color(),
  }
}
export type Person = ReturnType<typeof createPerson>
