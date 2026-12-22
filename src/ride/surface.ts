import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, RGBAFormat, SRGBColorSpace, NoColorSpace, type MeshLambertMaterialParameters } from 'three'

/** Photographed materials, stored as layers of two array textures. Order matches scripts in portfolio-assets. */
export const LAYERS = ['moon', 'earth', 'road', 'grass', 'rock', 'plaster', 'wood', 'cloth', 'denim', 'tiles', 'cane', 'leather'] as const
export type Layer = (typeof LAYERS)[number]
export const layerId = (l: Layer) => LAYERS.indexOf(l)
/** Average linear colour of each layer, so a wall can keep its own paint and still show the photo's detail. */
const MEAN = [
  [0.2079, 0.1837, 0.1523], [0.2208, 0.0956, 0.0398], [0.4724, 0.2625, 0.1282], [0.3176, 0.2337, 0.1044], [0.2317, 0.1449, 0.0832], [0.4068, 0.3657, 0.3507],
  [0.159, 0.1369, 0.1097], [0.5401, 0.405, 0.337], [0.0804, 0.1691, 0.2725], [0.1138, 0.0371, 0.0131], [0.2413, 0.1523, 0.0902], [0.0828, 0.0271, 0.0054],
]
const SIZE = 512

export const maps = { surfaceMap: { value: null as DataArrayTexture | null }, reliefMap: { value: null as DataArrayTexture | null } }

async function strip(url: string, color: boolean) {
  const blob = await (await fetch(url)).blob()
  const image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  c.drawImage(image, 0, 0)
  const t = new DataArrayTexture(new Uint8Array(c.getImageData(0, 0, image.width, image.height).data.buffer), SIZE, SIZE, LAYERS.length)
  t.format = RGBAFormat
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
export async function loadSurfaces(base: string) {
  const [a, b] = await Promise.all([strip(`${base}ride/surface.webp`, true), strip(`${base}ride/relief.webp`, false)])
  maps.surfaceMap.value = a
  maps.reliefMap.value = b
}

export const meanGlsl = `const vec3 MEAN[${LAYERS.length}] = vec3[](${MEAN.map((m) => `vec3(${m.join(',')})`).join(',')});`

/**
 * Lambert material whose detail comes from the array textures. Geometry carries `color` (paint), `uv` in metres
 * and `layer`. Paint tints the photo, so one draw call can hold plaster, wood and cloth together.
 */
export function detailMaterial(options: MeshLambertMaterialParameters = {}) {
  const m = new MeshLambertMaterial({ vertexColors: true, ...options })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, maps)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float layer; attribute vec2 metre; varying vec2 vMetre; flat varying float vLayer;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetre = metre; vLayer = layer;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray surfaceMap, reliefMap; varying vec2 vMetre; flat varying float vLayer; ${meanGlsl}
        vec3 relief;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        relief = texture(reliefMap, vec3(vMetre, vLayer)).xyz;
        if (vLayer < 0.) relief = vec3(.5, .5, 1.);
        else {
          vec3 photo = texture(surfaceMap, vec3(vMetre, vLayer)).rgb / MEAN[int(vLayer + .5)];
          diffuseColor.rgb *= mix(vec3(1.), min(photo, vec3(2.2)), .85) * mix(.5, 1., relief.z);
        }`)
      .replace('#include <normal_fragment_maps>', `
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMetre), s1 = dFdy(vMetre);
        vec3 r1 = cross(q1, normal), r0 = cross(normal, q0);
        vec3 T = r1 * s0.x + r0 * s1.x, B = r1 * s0.y + r0 * s1.y; float det = max(dot(T, T), dot(B, B));
        float k = det == 0. ? 0. : inversesqrt(det) * faceDirection; vec2 nn = relief.xy * 2. - 1.;
        normal = normalize(T * nn.x * k + B * nn.y * k + normal);`)
  }
  m.customProgramCacheKey = () => 'detail'
  return m
}
