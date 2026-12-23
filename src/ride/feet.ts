import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, type Skeleton } from 'three'
import { lighten } from './lod'

/**
 * His bare feet in black flip-flops, from feet.bin; scripts/feet_shoe.py describes the file.
 * The file holds the left foot in the resting body's space. The right one is the same foot in a mirror.
 * Each hangs whole on its foot bone, because the toes never bend.
 */
export function createFeet(data: ArrayBuffer, tone: number[], skeleton: Skeleton) {
  const [points, corners] = new Uint32Array(data, 0, 2), size = new Float32Array(data, 8, 1)[0]
  let at = 12
  const next = (bytes: number) => { const from = at; at += Math.ceil(bytes / 4) * 4; return from }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(data, next(points * 6), points * 3), (v) => (v / 32767) * size), 3))
  g.setAttribute('normal', new BufferAttribute(new Int8Array(data, next(points * 3), points * 3), 3, true))
  g.setAttribute('tone', new BufferAttribute(new Uint8Array(data, next(points * 3), points * 3), 3, true))
  g.setIndex(new BufferAttribute(new Uint16Array(data, next(corners * 2), corners), 1))

  const s = new MeshStandardMaterial({ roughness: 0.56, metalness: 0 })
  s.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tone; varying vec3 vTone, vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = tone; vRest = position;')
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTone, vRest;')
      .replace('#include <color_fragment>', /* glsl */ `
        bool flesh = vTone.x < .25, sole = vTone.x < .75; float nail = flesh ? vTone.z : 0.;
        vec3 c;
        if (flesh) {
          // The same skin as his arms and hands.
          c = vec3(${tone.map((v) => (v ** 2.2).toFixed(4)).join(', ')}) * vec3(.62, .58, .56);
          c = mix(c, c * vec3(1.45, 1.62, 1.75) + .012, nail);
          c *= mix(vec3(.46, .30, .26), vec3(1.), smoothstep(.0, .72, vTone.y));
        } else {
          c = vec3(.0120, .0120, .0124);
          if (sole) {
            // Fine ribs across the footbed, dark sides, and one pale line all the way round.
            float h = vTone.z, a = max(fwidth(h), 1e-4), r = vRest.z / .0026;
            c = mix(vec3(.0170, .0170, .0176), vec3(.0080) * (1. + .30 * sin(r * 6.283) * smoothstep(.6, .2, fwidth(r))), smoothstep(.96, 1., h));
            c = mix(c, vec3(.66, .63, .56), 1. - smoothstep(.075 - a, .075 + a, abs(h - .50)));
          }
          c *= mix(.35, 1., smoothstep(.0, .8, vTone.y));
        }
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = flesh ? mix(roughnessFactor, .34, nail) : sole ? .94 : .62;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        if (flesh) { // Warm rim, and light that goes a little way in and comes out redder, as on the rest of his skin.
          vec3 V = normalize(vViewPosition); float rim = 1. - abs(dot(normal, V)), airy = smoothstep(.1, .8, vTone.y);
          outgoingLight += diffuseColor.rgb * (vec3(.50, .34, .28) * pow(rim, 2.2) + vec3(.05, .024, .014)) * airy;
          #if NUM_DIR_LIGHTS > 0
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            float d = dot(normal, directionalLights[i].direction), edge = smoothstep(-.50, .02, d) * (1. - smoothstep(.02, .55, d));
            outgoingLight += diffuseColor.rgb * directionalLights[i].color * vec3(.066, .019, .008) * edge * airy;
          }
          #endif
        }
        #include <opaque_fragment>`)
  }

  return ['foot_l', 'foot_r'].map((name, i) => {
    const m = new Mesh(g, s), bone = skeleton.bones.findIndex((b) => b.name === name)
    m.name = name.replace('foot', 'flipflop')
    m.castShadow = m.receiveShadow = true
    lighten(m)
    m.frustumCulled = false
    m.visible = false
    m.matrixAutoUpdate = false
    m.matrix.copy(skeleton.boneInverses[bone])
    if (i) m.matrix.multiply(m.matrixWorld.makeScale(-1, 1, 1))
    skeleton.bones[bone].add(m)
    return m
  })
}
