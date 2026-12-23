import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, Sphere, Vector3 } from 'three'
import { U, V, type Ground } from './ground'
import { maps } from './surface'
import { clamp } from './track'

export const light = {
  sunDir: { value: new Vector3(0.6, 0.5, 0.4) },
  sun: { value: new Color() },
  sky: { value: new Color() },
  ground: { value: new Color() },
  haze: { value: new Color() },
}

export { banks, grassAt, heightAt, ponds, setPatches, type Patch } from './ground'

export function createTerrain({ pos, info, mask, tone, moonNormal, lifeNormal, index }: Ground) {
  const shared = { position: new BufferAttribute(pos, 3), normal: new BufferAttribute(moonNormal, 3), lifeNormal: new BufferAttribute(lifeNormal, 3), info: new BufferAttribute(info, 4), mask: new BufferAttribute(mask, 4), tone: new BufferAttribute(tone, 2) }
  const uniforms = { uLife: { value: 0 }, uGreen: { value: 0 }, haze: light.haze }
  const material = new MeshLambertMaterial()
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, maps)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 lifeNormal; attribute vec4 info, mask; attribute vec2 tone; uniform float uLife, uGreen;
        varying vec4 vMask; varying vec2 vTone; varying vec3 vAt, vWay; varying float vAlive;`)
      .replace('#include <beginnormal_vertex>', `
        vAlive = smoothstep(info.z - .035, info.z + .035, uLife * 1.1 - .05);
        vec3 objectNormal = normalize(mix(normal, lifeNormal, vAlive)); vWay = objectNormal;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position * (1. + mix(info.x, info.y, vAlive));
        vAt = transformed; vTone = tone;
        float green = smoothstep(info.w - .06, info.w + .06, uGreen * 1.12 - .06);
        vMask = vec4(mask.x * green, mask.yzw);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray surfaceMap, reliefMap; uniform vec3 haze; uniform mat3 normalMatrix;
        varying vec4 vMask; varying vec2 vTone; varying vec3 vAt, vWay; varying float vAlive;
        vec3 bend;
        // Two best-facing projections of a layer. Cheaper than three, and seams are hidden by the blend.
        vec4 layerAt(float id, float scale, vec3 px, vec3 py, vec3 n, out vec3 tilt) {
          vec3 a = abs(n); vec3 p = vAt * scale; px *= scale; py *= scale;
          ivec3 hi = a.x > a.y && a.x > a.z ? ivec3(0,1,2) : a.y > a.z ? ivec3(1,2,0) : ivec3(2,0,1);
          ivec3 lo = a.x < a.y && a.x < a.z ? ivec3(0,1,2) : a.y < a.z ? ivec3(1,2,0) : ivec3(2,0,1);
          ivec3 md = ivec3(3) - hi - lo;
          vec2 w = clamp((vec2(a[hi.x], a[md.x]) - .5773) / .4227, 0., 1.); w = pow(w, vec2(.6)); w /= max(w.x + w.y, .001); if (w.x + w.y < .5) w = vec2(1., 0.);
          vec3 u = vec3(p[hi.y], p[hi.z], id), v = vec3(p[md.y], p[md.z], id);
          vec2 ux = vec2(px[hi.y], px[hi.z]), uy = vec2(py[hi.y], py[hi.z]), vx = vec2(px[md.y], px[md.z]), vy = vec2(py[md.y], py[md.z]);
          vec4 r = vec4(textureGrad(surfaceMap, u, ux, uy).rgb, 1.) * w.x;
          vec3 b = textureGrad(reliefMap, u, ux, uy).xyz; tilt = vec3(0.); tilt[hi.y] += (b.x * 2. - 1.) * w.x; tilt[hi.z] += (b.y * 2. - 1.) * w.x; r.a = b.z * w.x;
          if (w.y > .02) {
            r.rgb += textureGrad(surfaceMap, v, vx, vy).rgb * w.y;
            b = textureGrad(reliefMap, v, vx, vy).xyz; tilt[md.y] += (b.x * 2. - 1.) * w.y; tilt[md.z] += (b.y * 2. - 1.) * w.y; r.a += b.z * w.y;
          }
          return r;
        }`)
      .replace('#include <color_fragment>', `
        vec3 px = dFdx(vAt), py = dFdy(vAt), nn = normalize(vWay), t1, t2; bend = vec3(0.);
        vec4 c = vec4(0.);
        if (vAlive < .995) { c = layerAt(0., 3.1, px, py, nn, bend); c.rgb = mix(vec3(dot(c.rgb, vec3(.33))), c.rgb, .45) * 1.55 * vTone.x; }
        if (vAlive > .005) {
          vec4 e = layerAt(1., 5.2, px, py, nn, t1);
          e.rgb = e.rgb * vec3(1.75, 1.6, 1.5);
          float lum = dot(e.rgb, vec3(.33)) * 2.4 - .35;
          float rock = smoothstep(.3, .7, vMask.y + lum * .35);
          if (rock > .01) { vec4 r = layerAt(4., 2.6, px, py, nn, t2); r.rgb *= 1.35; e = mix(e, r, rock); t1 = mix(t1, t2 * 1.3, rock); }
          float road = smoothstep(.35, .65, vMask.z + lum * .3);
          if (road > .01) { vec4 r = layerAt(2., 4.6, px, py, nn, t2); r.rgb *= vec3(1.02, .9, .8); e = mix(e, r, road); t1 = mix(t1, t2 * .7, road); }
          float grass = smoothstep(.36, .62, vMask.x + lum * .3);
          if (grass > .01) { vec4 r = layerAt(3., 5.5, px, py, nn, t2); r.rgb = mix(r.rgb, vec3(dot(r.rgb, vec3(.34))) , .35) * vec3(.62, .84, .3); e = mix(e, r, grass); t1 = mix(t1, t2, grass); }
          e.rgb *= vTone.y * mix(1., .42, vMask.w);
          c = mix(c, e, vAlive); bend = mix(bend, t1, vAlive);
        }
        diffuseColor.rgb = c.rgb * mix(.5, 1., c.a);`)
      .replace('#include <normal_fragment_maps>', `normal = normalize(normal + normalMatrix * bend / length(normalMatrix[0]) * 1.15);`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += haze * pow(1. - max(0., dot(normalize(vViewPosition), normalize(vNormal))), 4.) * .14;
        #include <opaque_fragment>`)
  }
  // The ground is one set of corners drawn in 85 fields. A field out of view or behind the horizon costs nothing.
  const mesh = new Group(), WIDE = 20, TALL = 34, at = new Vector3()
  let low = 0
  for (let k = 1; k < info.length; k += 4) low = Math.min(low, info[k])
  const fields: { field: Mesh; mid: Vector3; reach: number; high: number }[] = []
  for (let v = 0; v < V; v += TALL) for (let u = 0; u < U; u += WIDE) {
    const list = new Uint16Array(WIDE * TALL * 6), mid = new Vector3()
    for (let j = 0; j < TALL; j++) for (let i = 0; i < WIDE; i++) { const q = ((v + j) * U + u + i) * 6; list.set(index.subarray(q, q + 6), (j * WIDE + i) * 6) }
    const g = new BufferGeometry()
    for (const [name, a] of Object.entries(shared)) g.setAttribute(name, a)
    g.setIndex(new BufferAttribute(list, 1))
    const corners = new Set(list)
    for (const k of corners) mid.add(at.fromArray(pos, k * 3))
    mid.normalize()
    let reach = 0, high = 0, wide = 0
    for (const k of corners) {
      at.fromArray(pos, k * 3)
      reach = Math.max(reach, mid.angleTo(at))
      for (const h of [info[k * 4], info[k * 4 + 1]]) { high = Math.max(high, h); wide = Math.max(wide, at.clone().multiplyScalar(1 + h).distanceTo(mid)) }
    }
    g.boundingSphere = new Sphere(mid, wide)
    const field = new Mesh(g, material)
    field.receiveShadow = true
    fields.push({ field, mid, reach, high })
    mesh.add(field)
  }
  return {
    mesh, uniforms,
    /** `eye` is the camera in the planet's own frame, `R` the size of the planet. */
    face(eye: Vector3, R: number) {
      const floor = 1 + low, horizon = Math.acos(clamp((R * floor) / eye.length()))
      for (const { field, mid, reach, high } of fields) field.visible = mid.angleTo(eye) - reach < horizon + Math.acos(floor / (1 + high)) + 0.02
    },
  }
}
