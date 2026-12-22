import { BackSide, CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer } from 'three'
import { createTerrain, light, setPatches } from './terrain'
import { loadSurfaces } from './surface'
import { createSky, loadSky } from './sky'
import { createLandmarks, patches, spots } from './landmarks'
import { createPocket } from './pocket'
import { createRider, loadRider, type RiderParts } from './rider'
import { loadVegetation } from './vegetation'
import { lifeAt } from './studio'
import { createDust } from './dust'
import { JUMP, clamp, flow, frame, jumpHeight, lerp, metres, radius, smooth, theta, window4 } from './track'

/** Camera shots in the rider's own frame: x right, y up, z behind. Third row is how far the subject sits off centre. */
type Shot = { p: number; at: [number, number, number]; to: [number, number, number]; fov: number; side: number }
const shots: Shot[] = [
  { p: 0, at: [2.5, 1.15, 3.7], to: [-0.25, 1.0, 0], fov: 33, side: 1 },
  { p: 0.035, at: [3, 1.6, 4.6], to: [-0.25, 0.8, 0], fov: 33, side: 1 },
  { p: 0.085, at: [8.5, 6.2, 15.5], to: [0, -3.4, 0], fov: 33, side: 1 },
  { p: 0.14, at: [10, 6.4, 13], to: [-1.4, -1.6, -1.2], fov: 33, side: 1 },
  { p: 0.2, at: [8.2, 3.6, 8.2], to: [-2.2, 0.4, -1.6], fov: 34, side: 0.9 },
  { p: 0.255, at: [9.5, 5.2, 11.5], to: [-1.2, -0.6, -2], fov: 33, side: 1 },
  { p: 0.315, at: [7.6, 2.9, 7], to: [-1.9, 1.2, -1], fov: 34, side: 0.9 },
  { p: 0.36, at: [7.5, 6.6, 15], to: [0, -1.6, -1], fov: 34, side: 0.95 },
  { p: 0.415, at: [1.5, 1.8, 7.8], to: [-0.2, 2.1, -3], fov: 40, side: 0.7 },
  { p: 0.45, at: [1.1, 1.6, 6.2], to: [0, 1.9, -3], fov: 42, side: 0.6 },
  // Seven metres back on a small planet is well below the rider's horizon, so the camera ducks to clear the gate.
  { p: 0.49, at: [-0.3, 0.75, 6.2], to: [0, 1.35, -3], fov: 42, side: 0.5 },
  { p: 0.522, at: [-0.3, 0.7, 6], to: [0, 1.35, -3], fov: 42, side: 0.5 },
  { p: 0.556, at: [-0.9, 2.5, 7.4], to: [0, 1.3, -3], fov: 42, side: 0.6 },
  { p: 0.592, at: [1.2, 2.3, 7], to: [0, 1.7, -4], fov: 42, side: 0.6 },
  { p: 0.625, at: [0.5, 1.75, 3.9], to: [0, 1.15, -3], fov: 52, side: 0.45 },
  { p: 0.755, at: [0.5, 1.7, 3.8], to: [0, 1.2, -3], fov: 52, side: 0.45 },
  // The camera trails by four metres, so it stays inside the pocket well after the rider has left it.
  { p: 0.79, at: [0.5, 1.6, 3.6], to: [0, 1.3, -2.4], fov: 50, side: 0.45 },
  { p: 0.813, at: [0.8, 1.7, 3.8], to: [0, 0.9, -1.2], fov: 48, side: 0.5 },
  { p: 0.838, at: [6, 3.6, 6.6], to: [0, 0.2, -0.6], fov: 41, side: 0.85 },
  { p: 0.86, at: [8.4, 5.2, 9.2], to: [0, -0.3, -0.8], fov: 37, side: 0.95 },
  { p: 0.905, at: [11.5, 7.4, 14], to: [-1, -2.6, -1], fov: 34, side: 1 },
  { p: 0.935, at: [-3, 6, 36], to: [0, -9, 0], fov: 33, side: 0.95 },
  { p: 0.968, at: [-52, 4, 26], to: [0, -12, 0], fov: 33, side: 1 },
  { p: 1, at: [-76, 0, -4], to: [0, -13, 0], fov: 33, side: 1 },
]
const track = (pick: (s: Shot) => number) => flow(shots.map((s) => [s.p, pick(s)]), 0.011)
const at = [0, 1, 2].map((i) => track((s) => s.at[i]))
const to = [0, 1, 2].map((i) => track((s) => s.to[i]))
const fov = track((s) => s.fov)
const side = track((s) => s.side)

/** Where he is in his life at p. Stand-in timing until the new script is agreed. */
const years = flow([[0, 0], [0.07, 0.1], [0.13, 0.8], [0.2, 1.1], [0.25, 1.4], [0.34, 2], [1, 2]], 0.012)

export interface Ride {
  /** Draws the frame for p. Pass a fixed time for repeatable stills. */
  draw(p: number, time: number): void
  resize(width: number, height: number, ratio: number): void
  /** Screen position of each landmark, or null when it is behind the planet. */
  labels(): Record<string, { x: number; y: number } | null>
  info(): { calls: number; triangles: number }
  /** Where the rider is on screen and how tall, for close-up checks. */
  focus(): { x: number; y: number; h: number }
  dispose(): void
}

/** Fetches the photographed surfaces and models. Call before createRide. */
let parts: RiderParts
export async function loadRide(base: string) {
  const [r] = await Promise.all([loadRider(base), loadSurfaces(base), loadVegetation(base), loadSky(base)])
  parts = r
}

export function createRide(canvas: HTMLCanvasElement): Ride {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 420)
  const planet = new Group()
  scene.add(planet)
  setPatches(patches)
  const terrain = createTerrain()
  planet.add(terrain.mesh)
  const sky = createSky()
  scene.add(sky.group)
  const landmarks = createLandmarks(planet)
  const pocket = createPocket(planet)
  const sun = new DirectionalLight(0xffffff, 1)
  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.radius = 2.2
  sun.shadow.normalBias = 0.05
  sun.shadow.bias = -0.0006
  scene.add(sun, sun.target, hemi)

  const mount = new Group()
  const pose = new Group()
  // A small painted sky, only used for reflections on chrome, paint and skin.
  const studio = new Scene()
  studio.add(new Mesh(new SphereGeometry(10, 24, 16), new ShaderMaterial({ side: BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 d; void main(){ vec3 n = normalize(d); vec3 c = mix(vec3(.95,.86,.74), vec3(.32,.5,.8), smoothstep(0.,.6,n.y)); c = mix(vec3(.3,.17,.1), c, smoothstep(-.08,.05,n.y)); c += vec3(9.,7.8,6.) * smoothstep(.93,.97,dot(n, normalize(vec3(.6,.6,.5)))); gl_FragColor = vec4(c, 1.); }' })))
  const pmrem = new PMREMGenerator(renderer)
  const env = pmrem.fromScene(studio, 0.02).texture
  pmrem.dispose()
  const rider = createRider(parts, env)
  // Small wheels turn more often: add up the turning along the way instead of reading it from the distance.
  const TURNS = 600
  const turned = [0]
  for (let i = 1; i <= TURNS; i++) turned.push(turned[i - 1] + (metres(i / TURNS) - metres((i - 1) / TURNS)) / rider.size(years((i - 0.5) / TURNS)))
  const rolled = (p: number) => { const x = p * TURNS, i = Math.min(TURNS - 1, Math.floor(x)); return lerp(turned[i], turned[i + 1], x - i) }
  const dust = createDust()
  scene.add(dust.points)
  pose.add(rider.root)
  mount.add(pose)
  scene.add(mount)
  const spot = document.createElement('canvas')
  spot.width = spot.height = 64
  const g = spot.getContext('2d')!
  const fade = g.createRadialGradient(32, 32, 2, 32, 32, 32)
  fade.addColorStop(0, 'rgba(0,0,0,.95)')
  fade.addColorStop(0.5, 'rgba(0,0,0,.45)')
  fade.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = fade
  g.fillRect(0, 0, 64, 64)
  const shadow = new Mesh(new PlaneGeometry(0.8, 2.1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(spot), transparent: true, depthWrite: false }))
  scene.add(shadow)

  let width = 1
  let height = 1
  let R = 1
  let last = 0
  const inverse = new Quaternion()
  const eye = new Vector3()
  const aim = new Vector3()
  const v = new Vector3()

  return {
    draw(p, time) {
      p = clamp(p)
      last = p
      const t = theta(p)
      R = radius(p)
      const f = frame(t)
      inverse.copy(f.quaternion).invert()
      planet.quaternion.copy(inverse)
      planet.position.set(0, -R, 0)
      terrain.mesh.scale.setScalar(R)
      terrain.uniforms.uLife.value = smooth(0.095, 0.21, p)
      terrain.uniforms.uGreen.value = smooth(0.16, 0.34, p)
      sky.update(p, time)
      sun.color.copy(light.sun.value)
      hemi.color.copy(light.sky.value)
      hemi.groundColor.copy(light.ground.value)

      const air = smooth(JUMP.from, JUMP.from + 0.008, p) * (1 - smooth(JUMP.to - 0.006, JUMP.to, p))
      const flight = clamp((p - JUMP.from) / (JUMP.to - JUMP.from))
      const climb = 0.52 * smooth(0.781, JUMP.from, p)
      const y = p < JUMP.from ? climb : jumpHeight(p) + 0.52 * (1 - flight)
      const tilt = p < JUMP.from ? 0.34 * window4(p, 0.781, 0.79, 0.9, 1) : lerp(0.34, -0.3, flight) * air
      const lean = clamp((frame(t + 0.03).right.dot(f.back)) * -7, -0.22, 0.22) * (1 - air)
      const inPocket = window4(p, 0.6, 0.62, 0.762, 0.785)
      mount.position.y = y + 0.03 + 0.03 * inPocket
      pose.rotation.set(tilt, 0, lean)
      const beam = window4(p, 0.585, 0.615, 0.775, 0.79)
      const open = window4(p, JUMP.from + 0.008, JUMP.from + 0.026, JUMP.to - 0.026, JUMP.to - 0.008)
      const drive = 1 - open
      const { training, big, ...life } = lifeAt(years(p))
      rider.live(life, training, big)
      rider.update(rolled(p), open, lerp(0, 0.35, window4(p, 0.16, 0.2, 0.32, 0.36)), clamp(lean * -0.5, -0.12, 0.12) * drive, drive, time)
      rider.shine(clamp((light.sun.value.r + light.sky.value.b) * 0.28, 0.12, 1))
      shadow.position.y = 0.035 + 0.035 * inPocket
      const s = 1 + y * 0.35
      shadow.scale.set(s, 1, s)
      shadow.material.opacity = 0.35 / (1 + y * 1.3)
      mount.updateMatrixWorld(true)
      rider.lamp.getWorldPosition(pocket.lamp.at.value)
      pocket.lamp.dir.value.set(Math.sin(p * 90) * 0.12, -0.17, -1).normalize()
      pocket.lamp.power.value = beam
      pocket.update(p, R, t)

      // Narrow screens stand further back so the same composition fits.
      const aspect = width / height
      const back = aspect < 1.1 ? lerp(1.6, 1, clamp((aspect - 0.45) / 0.65)) : 1
      const inside = window4(p, 0.6, 0.625, 0.77, 0.8)
      const k = lerp(back, 1, inside) * (aspect < 1.1 ? lerp(1.45, 1, smooth(0.01, 0.07, p)) : 1)
      aim.set(to[0](p), to[1](p) + y * (0.72 + 0.3 * window4(p, 0.782, 0.8, 0.826, 0.855)), to[2](p))
      eye.set(at[0](p), at[1](p) + y * 0.45 * (1 - smooth(0.779, 0.8, p) + smooth(0.812, 0.84, p)), at[2](p)).sub(aim).multiplyScalar(k).add(aim)
      eye.y += Math.sin(time * 0.5) * 0.02
      camera.position.copy(eye)
      camera.fov = fov(p)
      camera.aspect = aspect
      camera.lookAt(aim)
      const wide = aspect >= 1.1
      const shift = side(p)
      camera.setViewOffset(width, height, wide ? -width * 0.17 * shift : 0, wide ? 0 : height * lerp(-0.17, 0.14, smooth(0.01, 0.07, p)), width, height)
      camera.updateProjectionMatrix()
      // Shadows cover what the camera is looking at: sharp around the rider, wide for the whole planet.
      const far = eye.distanceTo(aim)
      const cover = clamp(far * 0.95 + 3, 8, R + 5)
      sun.target.position.set(0, -R * smooth(9, R + 5, cover), -2 * (1 - smooth(9, R + 5, cover)))
      sun.position.copy(light.sunDir.value).multiplyScalar(60).add(sun.target.position)
      const lens = sun.shadow.camera
      lens.left = lens.bottom = -cover
      lens.right = lens.top = cover
      lens.near = 10
      lens.far = 110
      lens.updateProjectionMatrix()
      sun.castShadow = sun.color.r > 0.05
      // The camera in the planet's own frame, for skipping what lies beyond the horizon.
      v.copy(eye).sub(planet.position).applyQuaternion(f.quaternion)
      landmarks.update(p, R, time, v)
      dust.update(metres(p), smooth(0.12, 0.2, p) * (1 - air) * (1 - inPocket * 0.55), light, R, f.right, camera)
      renderer.render(scene, camera)
    },
    resize(w, h, ratio) {
      width = w
      height = h
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      sky.setRatio(ratio)
    },
    labels() {
      const out: Record<string, { x: number; y: number } | null> = {}
      for (const [name, s] of Object.entries(spots)) {
        const up = frame(s.t, s.off / R).up.applyQuaternion(planet.quaternion)
        v.copy(up).multiplyScalar(R + (name === 'next' ? 4.6 : name === 'stride' ? 5.2 : 7.6)).add(planet.position)
        const facing = up.dot(eye.clone().sub(planet.position).normalize())
        v.project(camera)
        out[name] = facing > -0.05 ? { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height } : null
      }
      return out
    },
    focus() {
      const h = 1.95 * rider.size(years(last))
      const a = v.set(0, 0, 0).applyMatrix4(mount.matrixWorld).project(camera).clone()
      const b = v.set(0, h, 0).applyMatrix4(mount.matrixWorld).project(camera)
      return { x: ((a.x + b.x) / 4 + 0.5) * width, y: (-(a.y + b.y) / 4 + 0.5) * height, h: Math.abs(b.y - a.y) * 0.5 * height }
    },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose: () => renderer.dispose(),
  }
}
