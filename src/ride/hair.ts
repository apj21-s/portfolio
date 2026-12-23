import { BufferAttribute, BufferGeometry, DoubleSide, MeshStandardMaterial, SkinnedMesh, Vector2, Vector3, type Camera, type WebGLRenderer } from 'three'
import { geometry } from './aside'
import type { Grown, HairShape } from './strands'
import { clamp, smooth } from './track'

export interface HairParts { mane: Grown | null; crop: Grown | null; tufts: Grown; shape: HairShape }
type Uniforms = Record<string, { value: unknown }>

function onHead(cap: SkinnedMesh, g: BufferGeometry, name: string, material: MeshStandardMaterial) {
  const n = g.attributes.position.count
  const from = cap.geometry.attributes.skinIndex, weight = cap.geometry.attributes.skinWeight
  const bone = [0, 1, 2, 3].reduce((a, i) => (weight.getComponent(0, i) > weight.getComponent(0, a) ? i : a), 0)
  const index = new Uint8Array(n * 4), w = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { index[i * 4] = from.getComponent(0, bone); w[i * 4] = 255 }
  g.setAttribute('skinIndex', new BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new BufferAttribute(w, 4, true))
  const m = new SkinnedMesh(g, material)
  m.name = name
  m.frustumCulled = false
  m.receiveShadow = true
  m.position.copy(cap.position)
  m.quaternion.copy(cap.quaternion)
  m.scale.copy(cap.scale)
  m.bind(cap.skeleton, cap.bindMatrix)
  cap.parent!.add(m)
  return m
}

/** Draws fewer hairs the smaller his head is on screen, and none when they could not be seen. */
function thin(m: SkinnedMesh, tall: { value: number }, points: number, least: number, most: number) {
    const size = new Vector2(), head = new Vector3(), eye = new Vector3()
    const bone = m.skeleton.bones.find((b) => b.name === 'head')!
    const all = m.geometry.index!.count, step = (points - 1) * 6
    m.onBeforeRender = (renderer: WebGLRenderer, _scene: unknown, camera: Camera) => {
      tall.value = renderer.getDrawingBufferSize(size).y
      // Height of his head on screen, in pixels, decides how many hairs are worth drawing.
      const px = (tall.value * 0.3 * camera.projectionMatrix.elements[5]) / (2 * head.setFromMatrixPosition(bone.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)))
      m.geometry.setDrawRange(0, Math.floor((clamp(0.25 * smooth(least, least * 1.2, px) + 0.75 * smooth(least, most, px)) * all) / step) * step)
    }
}

const MOVE = /* glsl */ `
  uniform float uTime, uWind, uBig, uGrow, uTidy; uniform vec3 uScalp, uScalp0, uScalp2;
  /** Loose hair moves in the wind. Hair of one age keeps to the size his head is at this moment. Each new head of hair grows out from the skull as the last one sinks into it. */
  vec3 blown(vec3 p, float free) {
    #ifdef LONG
      vec3 h = p * 22.; free *= smoothstep(.095, .165, length(p - vec3(0., 1.585, -.035)));
      p += free * (vec3(sin(uTime * 2.1 + h.y + h.z), .5 * sin(uTime * 2.7 + h.x), sin(uTime * 1.7 + h.x + h.y)) * (.0016 + .0042 * uWind) + vec3(0., .003, -.010) * uWind);
      return (p - uScalp2) * uBig * mix(.72, 1., uGrow) + uScalp;
    #elif defined(TUFT)
      vec3 h = p * 26.;
      p += free * (vec3(sin(uTime * 2.1 + h.y + h.z), .5 * sin(uTime * 2.7 + h.x), sin(uTime * 1.7 + h.x + h.y)) * (.0022 + .0030 * uWind) + vec3(0., .010, -.026) * uWind);
      return (p - uScalp0) * uBig * mix(1., .72, uTidy) + uScalp;
    #else
      return mix(uScalp, p, mix(1., .88, max(smoothstep(.5, 1., uGrow), smoothstep(.5, 0., uTidy))));
    #endif
  }`
const TURNED = 'mat3(bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix)'

export function createHair(cap: SkinnedMesh, parts: HairParts, u: Uniforms, scalps: number[][]) {
  const { shape } = parts
  const at0 = (i: number) => ({ value: new Vector3().fromArray(scalps[i]) })
  const own = { uGrow: { value: 0 }, uTidy: { value: 1 }, uTall: { value: 900 }, uScalp0: at0(0), uScalp2: at0(2) }, big = { mane: { value: 1 }, tufts: { value: 1 } }

  const sculpted = (long: boolean) => {
    const s = new MeshStandardMaterial({ roughness: 0.72, side: DoubleSide })
    if (long) s.defines = { ...s.defines, LONG: '' }
    s.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, u, own, { uBig: big.mane })
      p.vertexShader = p.vertexShader
        .replace('#include <common>', `#include <common>\n${MOVE} attribute vec4 kind; varying vec4 vKind; varying vec3 vRest;\n#ifndef LONG\nattribute vec2 comb; varying vec2 vComb;\n#endif`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vRest = position;\n#ifndef LONG\nvComb = comb;\n#endif')
        .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\ntransformed = blown(transformed, kind.x);')
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
        varying vec4 vKind; varying vec3 vRest; float shade = 1.;
        float hash2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
        float value(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1., 1.)), f.x), f.y); }
        #ifndef LONG
        varying vec2 vComb; float streak = .5;
        /** The marks a comb leaves: fine lines that run away from the parting. */
        float combed(vec2 c) {
          float f = fwidth(c.x), a = c.x + step(0., c.x) * 9.;
          return .5 + (value(vec2(a * 22., c.y * 2.2)) - .5) * smoothstep(.040, .012, f) * .9 + (value(vec2(a * 71. + 3., c.y * 4.)) - .5) * smoothstep(.014, .004, f) * .7;
        }
        vec3 relief(vec3 n, vec3 at, float h) {
          vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
          return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }
        #endif`)
        .replace('#include <color_fragment>', /* glsl */ `
        #ifdef LONG
          if (vKind.x < .40) discard;
          float lum = vKind.y * vKind.y * .25; shade = vKind.z;
          vec3 c = vec3(.0190, .0122, .0086) * (.60 + 1.10 * smoothstep(.004, .060, lum)) + vec3(1.16, .96, .78) * lum * .26 * min(1., .055 / max(lum, .001));
          c *= mix(vec3(.40, .27, .24), vec3(1.), smoothstep(.10, .78, shade));
        #else
          streak = combed(vComb); shade = smoothstep(-.0005, .0075, vKind.x * .030);
          vec3 c = vec3(.0190, .0122, .0086) * (.42 + 1.15 * smoothstep(.15, .85, streak)); c *= mix(vec3(.50, .42, .38), vec3(1.), shade);
        #endif
        if (!gl_FrontFacing) c *= .35;
        diffuseColor.rgb = c;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef LONG\nnormal = relief(normal, -vViewPosition, streak * .0011);\n#endif')
        .replace('#include <opaque_fragment>', /* glsl */ `
        { vec3 V = normalize(vViewPosition); float rim = 1. - abs(dot(normal, V)), airy = smoothstep(.15, .8, shade);
          outgoingLight -= totalSpecular * .75;
          outgoingLight += (diffuseColor.rgb * .55 + .008) * pow(rim, 2.6) * airy;
          #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            // Sheen along the crests of the locks.
            vec3 l = directionalLights[i].direction; float s = pow(max(0., dot(normal, normalize(l + V))), 14.);
            outgoingLight += directionalLights[i].color * airy * smoothstep(-.1, .6, dot(normal, l)) * s * vec3(.020, .015, .012);
          }
          #endif
        }
        #include <opaque_fragment>`)
    }
    return s
  }

  /** Single hairs, and the boy's solid locks, which are lit the same way. */
  const single = (kind: 'LONG' | 'TUFT' | '', solid = false) => {
    const s = new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, vertexColors: true })
    if (kind) s.defines = { ...s.defines, [kind]: '' }
    if (solid) s.defines = { ...s.defines, SOLID: '' }
    s.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, u, own, { uBig: kind === 'TUFT' ? big.tufts : big.mane })
      p.vertexShader = p.vertexShader
        .replace('#include <common>', `#include <common>\n${MOVE} attribute vec2 uv1;\n#ifndef SOLID\nattribute float aHalf;\n#endif\n uniform float uTall; varying vec3 vAlong; varying vec2 vMark;`)
        .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\nvec3 lean = normalize(objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = uv;')
        .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n#ifdef TUFT\ntransformed = blown(transformed, uv.y * uv.y);\n#else\ntransformed = blown(transformed, 1.);\n#endif\nvec3 away = normalize(transformed - uScalp); if (dot(lean, away) < 0.) lean = -lean; lean = normalize(mix(lean, away, .40));')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
          mat3 turned = ${TURNED}; vNormal = normalize(normalMatrix * (turned * lean));
          vec2 o2 = uv1 * 2. - 1.; vec3 al = vec3(o2, 1. - abs(o2.x) - abs(o2.y)); if (al.z < 0.) al.xy = (1. - abs(al.yx)) * vec2(al.x >= 0. ? 1. : -1., al.y >= 0. ? 1. : -1.);
          vAlong = normalMatrix * (turned * al);`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          #ifndef SOLID
          { // Open the line into a ribbon facing the camera, never thinner than half a pixel.
            vec3 across = normalize(cross(vAlong, mvPosition.xyz)); float px = -mvPosition.z * 2. / (projectionMatrix[1][1] * uTall);
            mvPosition.xyz += across * sign(aHalf) * max(abs(aHalf), px * .30); gl_Position = projectionMatrix * mvPosition; }
          #endif`)
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAlong; varying vec2 vMark; float dice(float n) { return fract(sin(n * 91.345) * 47453.5453); }')
        .replace('#include <color_fragment>', /* glsl */ `
        #ifdef SOLID // Hairs drawn along the lock, gone when they are too fine to see.
        float at = vMark.x * 480., hue = mix(mix(dice(floor(at)), dice(floor(at) + 1.), smoothstep(0., 1., fract(at))), .5, smoothstep(.6, 2., fwidth(at)));
        #else
        float hue = vMark.x;
        #endif
        float open = smoothstep(-.10, .52, vColor.g);
        vec3 c = mix(vec3(.0075, .0050, .0038), vec3(.0330, .0205, .0140), clamp(.22 + .40 * smoothstep(.1, 1., vMark.y) + (hue - .5) * .50, 0., 1.)) * vColor.b;
        #ifdef TUFT
        c *= .80;
        #endif
        diffuseColor.rgb = c * mix(.28, 1.15, open);`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); { vec3 V = normalize(vViewPosition); normal = normalize(normal + V * max(0., .30 - dot(normal, V))); } vec3 nonPerturbedNormal = normal;')
        .replace('#include <opaque_fragment>', /* glsl */ `
        outgoingLight -= totalSpecular * .92;
        { // Light glances off hair in bands that run across the strands.
          vec3 T = normalize(vAlong); T = normalize(T + normal * ((hue - .5) * .42 - .08)); vec3 V = normalize(vViewPosition);
          #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            vec3 L = directionalLights[i].direction, H = normalize(L + V);
            float th = dot(T, H), s0 = max(0., 1. - th * th), lit = smoothstep(-.1, .7, dot(normal, L));
            #ifdef TUFT
            lit *= .55;
            #endif
            outgoingLight += directionalLights[i].color * lit * open * (vec3(.040, .036, .034) * pow(s0, 60.) * (.15 + 1.1 * hue * hue) + vec3(.0190, .0128, .0090) * pow(s0, 9.) + vec3(.030, .016, .008) * pow(max(0., dot(V, -L)), 3.) * (1. - lit));
          }
          #endif
        }
        #include <opaque_fragment>`)
    }
    return s
  }

  type Head = [SkinnedMesh, SkinnedMesh]
  let long: Head | null = null, short: Head | null = null, dress = (_: SkinnedMesh) => {}
  const finish = ([mass, hairs]: Head, points: number): Head => {
    thin(hairs, own.uTall, points, 46, 210)
    mass.castShadow = true
    mass.visible = hairs.visible = false
    dress(mass); dress(hairs)
    return [mass, hairs]
  }

  const head = ({ mass, hairs, points }: Grown, name: string, kind: 'LONG' | '') =>
    finish([onHead(cap, geometry(mass), name, sculpted(kind === 'LONG')), onHead(cap, geometry(hairs), `${name}-hairs`, single(kind))], points)
  const growLong = (mane: Grown) => head(mane, 'mane', 'LONG')
  const growShort = (crop: Grown) => head(crop, 'crop', '')

  // The boy's hair.
  const solid = onHead(cap, geometry(parts.tufts.mass), 'tufts', single('TUFT', true)), loose = onHead(cap, geometry(parts.tufts.hairs), 'tufts-hairs', single('TUFT'))
  thin(loose, own.uTall, parts.tufts.points, 46, 210)
  return {
    dress(f: (m: SkinnedMesh) => void) { dress = f },
    /** Makes the next head of hair, if its data has come. False when there is nothing to do now. */
    grow(all: boolean) {
      if (!short && parts.crop) short = growShort(parts.crop)
      else if (all && !long && parts.mane) long = growLong(parts.mane)
      else return false
      return true
    },
    /** `w` weighs the three ages; `style` runs from 0, scattered, through 1, neatly parted, to 2, long. */
    show(w: number[], style: number) {
      if (style > 0 && !short) { if (parts.crop) short = growShort(parts.crop); else style = 0 }
      if (style > 1 && !long) { if (parts.mane) long = growLong(parts.mane); else style = 1 }
      const top = w[0] * shape.tops[0] + w[1] * shape.tops[1] + w[2] * shape.tops[2]
      big.mane.value = top / shape.tops[2]
      big.tufts.value = top / shape.tops[0]
      own.uTidy.value = smooth(0, 1, style)
      own.uGrow.value = smooth(1, 2, style)
      solid.visible = loose.visible = style < 1
      for (const m of long ?? []) m.visible = style > 1
      for (const m of short ?? []) {
        m.visible = style > 0 && style < 2
        m.morphTargetInfluences![0] = w[0]; m.morphTargetInfluences![1] = w[1] }
    },
  }
}
