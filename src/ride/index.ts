import { BackSide, CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer } from 'three'
import { createTerrain, light, setPatches } from './terrain'
import { loadSurfaces } from './surface'
import { createSky, loadSky } from './sky'
import { createLandmarks, patches } from './landmarks'
import { createStory } from './story'
import { createPocket } from './pocket'
import { createRider, loadRider, type RiderParts } from './rider'
import { loadVegetation } from './vegetation'
import { lifeAt } from './studio'
import { createDust } from './dust'
import { JUMP, LAP3, TAU, clamp, flow, frame, jumpHeight, lerp, metres, radius, smooth, theta, window4 } from './track'

/** Camera shots in the rider's own frame: x right, y up, z behind. Third row is how far the subject sits off centre. */
type Shot = { p: number; at: [number, number, number]; to: [number, number, number]; fov: number; side: number }
const shots: Shot[] = [
  // 1. The step of the house, close enough to see his face.
  { p: 0, at: [2.7, 1.35, 3.1], to: [-1.0, 0.72, -0.1], fov: 31, side: 1 },
  { p: 0.04, at: [3.0, 1.5, 3.4], to: [-0.9, 0.72, -0.1], fov: 31, side: 1 },
  // 2. The whole world, once round.
  { p: 0.078, at: [8.6, 5.4, 15.4], to: [0, -2.0, 0], fov: 33, side: 1 },
  { p: 0.138, at: [9.6, 5.8, 14.2], to: [0, -1.9, 0], fov: 33, side: 1 },
  // 3. The gate, from behind; then his face, with them behind him.
  { p: 0.166, at: [0.6, 2.0, 6.8], to: [0, 1.5, -3], fov: 38, side: 0.5 },
  { p: 0.184, at: [-1.5, 1.75, 5.2], to: [0.4, 1.25, -2.5], fov: 38, side: 0.4 },
  { p: 0.1915, at: [-2.6, 1.75, 1.4], to: [0.4, 1.15, -0.6], fov: 42, side: 0.4 },
  { p: 0.1975, at: [-1.5, 1.65, -3.0], to: [0.3, 1.1, 0.4], fov: 42, side: 0.6 },
  { p: 0.205, at: [-0.55, 1.45, -4.4], to: [0.3, 1.0, 1.0], fov: 36, side: 0.8 },
  { p: 0.223, at: [-0.35, 1.4, -4.2], to: [0.3, 1.0, 1.0], fov: 36, side: 0.8 },
  // 4. Pillars, and more pillars.
  { p: 0.25, at: [7.6, 1.9, -1.2], to: [0, 1.2, -0.7], fov: 34, side: 0.9 },
  { p: 0.32, at: [7.4, 1.7, 1.0], to: [0, 1.2, -0.7], fov: 34, side: 0.9 },
  // 5. The moon under his wheels, then the table it stands on.
  { p: 0.345, at: [6.4, 2.6, 6.4], to: [-1.2, 0.8, -1.4], fov: 36, side: 0.9 },
  { p: 0.364, at: [6.8, 3.4, 8.4], to: [-1.0, 0.4, -1.4], fov: 36, side: 0.9 },
  { p: 0.389, at: [9, 5, 56], to: [0, -9.5, 0], fov: 33, side: 0.8 },
  { p: 0.402, at: [9, 5, 52], to: [0, -9, 0], fov: 33, side: 0.8 },
  // 6. Heads up.
  { p: 0.432, at: [2.2, 1.0, 5.4], to: [-0.2, 3.0, -4], fov: 44, side: 0.6 },
  { p: 0.472, at: [1.7, 0.8, 5.2], to: [0, 3.3, -4], fov: 44, side: 0.6 },
  // 7. Rain, signs that say nothing, one small lamp.
  { p: 0.506, at: [1.4, 1.9, 5.4], to: [0, 1.2, -3], fov: 40, side: 0.6 },
  { p: 0.55, at: [0.9, 1.7, 4.7], to: [0, 1.2, -3], fov: 40, side: 0.6 },
  // 8. The leap: from behind, then from the front as he comes out of it.
  { p: 0.59, at: [1.5, 1.0, 5.8], to: [0, 1.5, -2.4], fov: 42, side: 0.6 },
  { p: 0.612, at: [4.8, 0.6, 4.6], to: [0, 1.3, -0.8], fov: 42, side: 0.7 },
  { p: 0.638, at: [4.6, 0.9, -4.4], to: [0, 1.25, 0], fov: 40, side: 0.8 },
  { p: 0.662, at: [3.4, 1.3, -4.8], to: [0, 1.2, 0], fov: 38, side: 0.85 },
  // 9. A look at him now, then what he builds.
  { p: 0.688, at: [1.15, 1.75, -2.35], to: [0, 1.6, 0], fov: 32, side: 0.9 },
  { p: 0.703, at: [1.35, 1.75, -2.3], to: [0, 1.6, 0], fov: 32, side: 0.9 },
  { p: 0.73, at: [7.2, 3.0, 5.6], to: [-2.2, 1.1, -1.4], fov: 37, side: 0.8 },
  { p: 0.752, at: [7.4, 3.0, 6.6], to: [-2.2, 1.1, -1.4], fov: 37, side: 0.8 },
  // 10. The street.
  { p: 0.778, at: [2.2, 2.1, 6.4], to: [-0.2, 1.4, -3], fov: 42, side: 0.7 },
  { p: 0.8, at: [1.2, 1.7, 5.8], to: [0, 1.4, -3], fov: 43, side: 0.6 },
  // 11. The puja.
  { p: 0.822, at: [2.0, 1.2, 6.6], to: [0, 1.8, -3], fov: 42, side: 0.6 },
  { p: 0.848, at: [0.5, 0.85, 6.3], to: [0, 1.9, -3], fov: 43, side: 0.5 },
  { p: 0.874, at: [0.9, 1.7, 6.2], to: [0, 1.3, -3], fov: 43, side: 0.5 },
  // 12. Inside the pocket.
  { p: 0.897, at: [0.5, 1.75, 4.0], to: [0, 1.15, -3], fov: 52, side: 0.45 },
  { p: 0.938, at: [0.5, 1.7, 3.8], to: [0, 1.2, -3], fov: 52, side: 0.45 },
  // 13. The road that is not finished.
  { p: 0.956, at: [1.6, 2.1, 5.4], to: [0, 1.6, -3], fov: 46, side: 0.6 },
  { p: 0.978, at: [8.6, 3.4, 9.6], to: [-0.6, 1.5, -2.6], fov: 40, side: 0.85 },
  { p: 1, at: [9.6, 3.6, 10.6], to: [-0.6, 1.5, -2.8], fov: 40, side: 0.9 },
]
const track = (pick: (s: Shot) => number) => flow(shots.map((s) => [s.p, pick(s)]), 0.011)
const at = [0, 1, 2].map((i) => track((s) => s.at[i]))
const to = [0, 1, 2].map((i) => track((s) => s.to[i]))
const fov = track((s) => s.fov)
const side = track((s) => s.side)

/** Where he is in his life at p: small until the end of lap one, class five at the gate, the leap into college. */
const years = flow([[0, 0], [0.075, 0], [0.105, 0.14], [0.14, 0.36], [0.153, 0.41], [0.167, 0.9], [0.24, 0.94], [0.33, 1.04], [0.47, 1.1], [0.497, 1.32], [0.6, 1.4], [0.655, 2], [1, 2]], 0.004)

/** What he does when the reader stops: `idle` 0..1 turns him round, `wave` 0..1 lifts his hand. */
export interface Greeting { idle: number; wave: number }

export interface Ride {
  /** Draws the frame for p. Pass a fixed time for repeatable stills. */
  draw(p: number, time: number, greeting?: Greeting): void
  resize(width: number, height: number, ratio: number): void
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
  const story = createStory(scene, pose)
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
  const knees = new Vector3()
  let way = 1

  return {
    draw(p, time, greeting = { idle: 0, wave: 0 }) {
      p = clamp(p)
      last = p
      const t = theta(p)
      R = radius(p)
      const f = frame(t)
      inverse.copy(f.quaternion).invert()
      planet.quaternion.copy(inverse)
      planet.position.set(0, -R, 0)
      terrain.mesh.scale.setScalar(R)
      // Colour arrives ahead of him on the first lap; the moon takes it away for one scene.
      const moon = 1 - window4(p, 0.334, 0.348, 0.408, 0.42)
      terrain.uniforms.uLife.value = clamp((t + 1.5) / (TAU + 0.4)) * moon
      terrain.uniforms.uGreen.value = clamp((t + 1.1) / (TAU + 0.4)) * moon
      sky.update(p, time)
      sun.color.copy(light.sun.value)
      hemi.color.copy(light.sky.value)
      hemi.groundColor.copy(light.ground.value)

      const air = smooth(JUMP.from, JUMP.from + 0.008, p) * (1 - smooth(JUMP.to - 0.006, JUMP.to, p))
      const flight = clamp((p - JUMP.from) / (JUMP.to - JUMP.from))
      const climb = 0.52 * smooth(0.5915, JUMP.from, p)
      const y = p < JUMP.from ? climb : jumpHeight(p) + 0.52 * (1 - flight)
      const tilt = p < JUMP.from ? 0.34 * smooth(0.59, JUMP.from, p) : lerp(0.34, -0.26, flight) * air
      const lean = clamp((frame(t + 0.03).right.dot(f.back)) * -7, -0.22, 0.22) * (1 - air)
      const inPocket = window4(p, 0.898, 0.904, 0.942, 0.948)
      mount.position.y = y + 0.03 + 0.03 * inPocket
      pose.rotation.set(tilt, 0, lean)
      const beam = window4(p, 0.886, 0.9, 0.942, 0.952)
      const open = window4(p, JUMP.from + 0.008, JUMP.from + 0.026, JUMP.to - 0.026, JUMP.to - 0.008)
      const drive = 1 - open
      const age = years(p)
      const { training, big, ...life } = lifeAt(age)
      const tall = rider.size(age)
      rider.live(life, training, big)
      const sit = 1 - smooth(0.05, 0.066, p)

      // Narrow screens stand further back so the same composition fits.
      const aspect = width / height
      const back = aspect < 1.1 ? lerp(1.6, 1, clamp((aspect - 0.45) / 0.65)) : 1
      const inside = window4(p, 0.89, 0.9, 0.945, 0.955)
      // When he stops for you, the camera leans in a little.
      const idle = greeting.idle * (1 - air)
      const k = lerp(back, 1, inside) * (aspect < 1.1 ? lerp(1.45, 1, smooth(0.01, 0.06, p)) : 1) * (1 - 0.1 * smooth(0, 1, idle) * (1 - inside))
      aim.set(to[0](p), to[1](p) + y * 0.95, to[2](p))
      eye.set(at[0](p), at[1](p) + y * 0.85, at[2](p)).sub(aim).multiplyScalar(k).add(aim)
      eye.y += Math.sin(time * 0.5) * 0.02

      // Where the viewer is, seen from his shoulders. He faces -z; his model faces +z.
      const lx = -eye.x - 1.35 * sit, lz = -eye.z
      let yaw = Math.atan2(lx, lz) + (Math.PI / 2) * sit
      if (yaw > Math.PI) yaw -= TAU
      // Straight behind him either shoulder would do: keep the one he started with.
      if (idle < 0.02) way = Math.sign(yaw) || 1
      if (Math.abs(yaw) > 2.5 && Math.sign(yaw) !== way) yaw += way * TAU
      const alive = { idle, yaw: clamp(yaw, -3.2, 3.2), pitch: Math.atan2(eye.y - y - 1.62 * tall, Math.hypot(eye.x, eye.z)), wave: greeting.wave * idle, foot: idle * (1 - inPocket * 0.4), wind: lerp(1, 0.25, idle),
        // Smiles for the kites, the leap and you; not at the gate, and not in the rain.
        mood: 0.5 * window4(p, 0.07, 0.085, 0.14, 0.16) + 0.55 * window4(p, 0.42, 0.44, 0.485, 0.5) + 0.6 * window4(p, 0.655, 0.68, 0.715, 0.73) + 0.4 * smooth(0.95, 0.97, p) - 0.55 * window4(p, 0.165, 0.18, 0.24, 0.26) - 0.5 * window4(p, 0.49, 0.51, 0.57, 0.6) }
      const glance = 0.35 * window4(p, 0.105, 0.112, 0.125, 0.132) - 0.5 * window4(p, 0.676, 0.688, 0.703, 0.712) + 0.5 * window4(p, 0.716, 0.724, 0.746, 0.757) + 0.7 * window4(p, 0.212, 0.22, 0.226, 0.234)
      const nod = 0.55 * window4(p, 0.425, 0.44, 0.478, 0.495) - 0.35 * window4(p, 0.52, 0.532, 0.548, 0.562) + 0.3 * window4(p, 0.83, 0.84, 0.855, 0.865) + 0.25 * smooth(0.955, 0.975, p)
      rider.update(rolled(p), open, glance, clamp(lean * -0.5, -0.12, 0.12) * drive, drive * (1 - sit), time, nod, sit, alive)
      rider.shine(clamp((light.sun.value.r + light.sky.value.b) * 0.28, 0.12, 1))
      shadow.position.y = 0.035 + 0.035 * inPocket
      const s = 1 + y * 0.35
      shadow.scale.set(s, 1, s)
      shadow.material.opacity = 0.35 / (1 + y * 1.3)
      mount.updateMatrixWorld(true)
      rider.lamp.getWorldPosition(pocket.lamp.at.value)
      pocket.lamp.dir.value.set(Math.sin(p * 90) * 0.12, -0.17, -1).normalize()
      pocket.lamp.power.value = beam
      pocket.update(p, R, t - LAP3)
      camera.position.copy(eye)
      camera.fov = fov(p)
      camera.aspect = aspect
      camera.lookAt(aim)
      const wide = aspect >= 1.1
      const shift = side(p)
      camera.setViewOffset(width, height, wide ? -width * 0.17 * shift : 0, wide ? 0 : height * lerp(-0.17, 0.14, smooth(0.01, 0.06, p)), width, height)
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
      rider.human.localToWorld(knees.set(0, 0.66, 0.2))
      story.update(p, R, y, tall, knees, time, camera)
      dust.update(metres(p), smooth(0.075, 0.1, p) * (0.35 + 0.65 * moon) * (1 - air) * (1 - inPocket * 0.55), light, R, f.right, camera)
      renderer.render(scene, camera)
    },
    resize(w, h, ratio) {
      width = w
      height = h
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      sky.setRatio(ratio)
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
