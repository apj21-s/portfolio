import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, MaxEquation, MeshDepthMaterial, MeshStandardMaterial, OneFactor, SkinnedMesh, Vector2, Vector3, ZeroFactor, type Camera, type WebGLRenderer } from 'three'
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

  const sculpted = () => {
    const s = new MeshStandardMaterial({ roughness: 0.72, side: DoubleSide })
    s.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, u, own, { uBig: big.mane })
      p.vertexShader = p.vertexShader
        .replace('#include <common>', `#include <common>\n${MOVE} attribute vec4 kind; varying vec4 vKind; varying vec3 vRest; attribute vec2 comb; varying vec2 vComb;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vRest = position; vComb = comb;')
        .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\ntransformed = blown(transformed, kind.x);')
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
        varying vec4 vKind; varying vec3 vRest; float shade = 1.;
        float hash2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
        float value(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1., 1.)), f.x), f.y); }
        varying vec2 vComb; float streak = .5;
        /** The marks a comb leaves: fine lines that run away from the parting. */
        float combed(vec2 c) {
          float f = fwidth(c.x), a = c.x + step(0., c.x) * 9.;
          return .5 + (value(vec2(a * 22., c.y * 2.2)) - .5) * smoothstep(.040, .012, f) * .9 + (value(vec2(a * 71. + 3., c.y * 4.)) - .5) * smoothstep(.014, .004, f) * .7;
        }
        vec3 relief(vec3 n, vec3 at, float h) {
          vec3 sx = dFdx(at), sy = dFdy(at), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
          return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`)
        .replace('#include <color_fragment>', /* glsl */ `
        streak = combed(vComb); shade = smoothstep(-.0005, .0075, vKind.x * .030);
        vec3 c = vec3(.0190, .0122, .0086) * (.42 + 1.15 * smoothstep(.15, .85, streak)); c *= mix(vec3(.50, .42, .38), vec3(1.), shade);
        if (!gl_FrontFacing) c *= .35;
        diffuseColor.rgb = c;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = relief(normal, -vViewPosition, streak * .0011);')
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

  /** Single hairs; the boy's solid locks and the cards of the long hair, which are lit the same way. */
  const single = (kind: 'LONG' | 'TUFT' | '', solid = false) => {
    const s = new MeshStandardMaterial({ roughness: 0.9, side: DoubleSide, vertexColors: true })
    if (kind) s.defines = { ...s.defines, [kind]: '' }
    if (solid) s.defines = { ...s.defines, SOLID: '' }
    if (kind === 'LONG') {
      // Hairs thinner than a pixel cover part of it. The picture itself stays solid: its alpha only ever rises.
      s.alphaToCoverage = true
      Object.assign(s, { blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendEquationAlpha: MaxEquation })
      if (solid) s.defines = { ...s.defines, CARD: '' }
    }
    s.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, u, own, { uBig: kind === 'TUFT' ? big.tufts : big.mane })
      p.vertexShader = p.vertexShader
        .replace('#include <common>', `#include <common>\n${MOVE} attribute vec2 uv1;\n#ifndef SOLID\nattribute float aHalf;\n#endif\n uniform float uTall; varying vec3 vAlong; varying vec2 vMark; varying float vThin;`)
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
            vec3 across = normalize(cross(vAlong, mvPosition.xyz)); float px = -mvPosition.z * 2. / (projectionMatrix[1][1] * uTall); vThin = clamp(abs(aHalf) / (px * .30), 0., 1.);
            mvPosition.xyz += across * sign(aHalf) * max(abs(aHalf), px * .30); gl_Position = projectionMatrix * mvPosition; }
          #endif`)
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAlong; varying vec2 vMark; varying float vThin; float dice(float n) { return fract(sin(n * 91.345) * 47453.5453); }')
        .replace('#include <color_fragment>', /* glsl */ `
        #if defined(CARD) // The hairs of a lock: together near the head, apart towards the ends, each with its own length.
        float id = floor(vMark.x), across = fract(vMark.x), q = (vMark.x - id) * 9. + .30 * sin(vMark.y * 9. + id * 2.4), k = floor(q), hue = dice(k + id * 13.7), small = fwidth(vMark.x) * 9.;
        float end = mix(.84, 1.06, dice(hue * 57. + k)) - .10 * pow(abs(across * 2. - 1.), 2.), full = mix(1.40, .82, smoothstep(.30, .92, vMark.y)) * (1. - smoothstep(end - .16, end, vMark.y));
        float cover = mix(1. - smoothstep(full - small, full + small, abs(fract(q) - .5) * 2.), smoothstep(.45, .95, full), smoothstep(.45, 1.1, small)) * smoothstep(.0, .05, vMark.y - .06 * hue)
          * smoothstep(.04, .30, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition)))); // A card seen from its edge is not there.
        if (cover < .10) discard;
        hue = mix(hue, .5, smoothstep(.6, 2., small));
        #elif defined(SOLID) // Hairs drawn along the lock, gone when they are too fine to see.
        float at = vMark.x * 480., hue = mix(mix(dice(floor(at)), dice(floor(at) + 1.), smoothstep(0., 1., fract(at))), .5, smoothstep(.6, 2., fwidth(at)));
        #else
        float hue = vMark.x;
        #endif
        float open = smoothstep(-.10, .52, vColor.g);
        vec3 c = mix(vec3(.0075, .0050, .0038), vec3(.0330, .0205, .0140), clamp(.22 + .40 * smoothstep(.1, 1., vMark.y) + (hue - .5) * .50, 0., 1.)) * vColor.b;
        #ifdef TUFT
        c *= .80;
        #endif
        diffuseColor.rgb = c * mix(.28, 1.15, open);
        #ifdef CARD
        diffuseColor.a = cover;
        #elif defined(LONG)
        diffuseColor.a = max(.51, vThin);
        #endif`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); { vec3 V = normalize(vViewPosition); normal = normalize(normal + V * max(0., .30 - dot(normal, V))); } vec3 nonPerturbedNormal = normal;')
        .replace('#include <opaque_fragment>', /* glsl */ `
        outgoingLight -= totalSpecular * .92;
        { // Light glances off hair in bands that run across the strands.
          vec3 T = normalize(vAlong);
          #ifdef CARD // The hairs of one lock catch the light together.
          T = normalize(T + normal * ((hue - .5) * .26 + (dice(id) - .5) * .16 - .08));
          #else
          T = normalize(T + normal * ((hue - .5) * .42 - .08));
          #endif
          vec3 V = normalize(vViewPosition);
          #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            vec3 L = directionalLights[i].direction, H = normalize(L + V);
            float th = dot(T, H), s0 = max(0., 1. - th * th), lit = smoothstep(-.1, .7, dot(normal, L));
            #ifdef TUFT
            lit *= .55;
            #endif
            #ifdef LONG // Smoother hair: a narrow bright band and only a trace of the wide one.
            vec3 sheen = vec3(.052, .046, .041) * pow(s0, 90.) * (.25 + 1.0 * hue * hue) + vec3(.0095, .0062, .0042) * pow(s0, 14.);
            #ifndef CARD
            sheen *= .55; // Single hairs must not outshine the lock they lie on.
            #endif
            #else
            vec3 sheen = vec3(.040, .036, .034) * pow(s0, 60.) * (.15 + 1.1 * hue * hue) + vec3(.0190, .0128, .0090) * pow(s0, 9.);
            #endif
            outgoingLight += directionalLights[i].color * lit * open * (sheen + vec3(.030, .016, .008) * pow(max(0., dot(V, -L)), 3.) * (1. - lit));
          }
          #endif
          #if defined(LONG) && NUM_HEMI_LIGHTS > 0
          { // The open sky above gives a soft sheen of its own.
            float th = dot(T, normalize(hemisphereLights[0].direction + V));
            outgoingLight += hemisphereLights[0].skyColor * open * vec3(.0230, .0215, .0205) * pow(max(0., 1. - th * th), 30.) * (.30 + 1. * hue);
          }
          #endif
        }
        #include <opaque_fragment>`)
    }
    return s
  }

  type Head = [SkinnedMesh, SkinnedMesh]
  let long: Head | null = null, short: Head | null = null, dress = (_: SkinnedMesh) => {}
  const finish = ([mass, hairs]: Head, name: string, points: number): Head => {
    thin(hairs, own.uTall, points, 46, 210)
    mass.castShadow = true
    // Shadows of soft edged hair would be tested point by point, with a program of their own; the plain shadow will do.
    if (name === 'mane') mass.customDepthMaterial = hairs.customDepthMaterial = Object.defineProperty(new MeshDepthMaterial(), 'alphaTest', { get: () => 0, set: () => {} })
    if (name === 'mane') mass.renderOrder = hairs.renderOrder = 1 // After the head, so that hair behind it is never painted.
    mass.visible = hairs.visible = false
    dress(mass); dress(hairs)
    return [mass, hairs]
  }

  const head = ({ mass, hairs, points }: Grown, name: string, kind: 'LONG' | '') =>
    finish([onHead(cap, geometry(mass), name, kind ? single(kind, true) : sculpted()), onHead(cap, geometry(hairs), `${name}-hairs`, single(kind))], name, points)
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
    /** How large his head is, by the weights of the three ages, against the one he has now. */
    size: (w: number[]) => (w[0] * shape.tops[0] + w[1] * shape.tops[1] + w[2] * shape.tops[2]) / shape.tops[2],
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
