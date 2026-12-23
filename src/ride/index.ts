import { BackSide, CanvasTexture, DataTexture, DirectionalLight, DoubleSide, Euler, Group, HemisphereLight, Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, Vector3, WebGLRenderer, type Object3D } from 'three'
import { createTerrain, heightAt, light, setPatches } from './terrain'
import { shapeGround, type Ground } from './ground'
import { loadSurfaces } from './surface'
import { createSky, loadSky } from './sky'
import { createLandmarks, patches } from './landmarks'
import { loadFamily } from './family'
import { loadPrint } from './props'
import { loadStudents } from './students'
import { createStory } from './story'
import { lighter } from './lod'
import { stroll } from './launch'
import { createPocket } from './pocket'
import { createRider, loadRider, type RiderParts } from './rider'
import { loadVegetation } from './vegetation'
import { lifeAt } from './studio'
import { createDust, loadDust } from './dust'
import { createStorm, soakedAt } from './storm'
import { createAmbience } from './ambience'
import { JUMP, LAP3, TAU, clamp, flow, frame, jumpHeight, lerp, metres, normalAt, radius, smooth, theta, window4 } from './track'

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
  { p: 0.163, at: [0.5, 1.6, 7.4], to: [0, 2.7, -3], fov: 45, side: 0.45 },
  { p: 0.175, at: [0.3, 1.5, 7.0], to: [0, 2.9, -3], fov: 45, side: 0.45 },
  { p: 0.184, at: [-1.5, 1.75, 5.2], to: [0.2, 1.25, -2.5], fov: 38, side: 0.4 },
  { p: 0.1915, at: [-2.1, 1.7, -0.3], to: [-0.1, 1.15, 1.3], fov: 46, side: 0.5 },
  { p: 0.1975, at: [-0.7, 1.7, -3.3], to: [-0.2, 1.1, 0.9], fov: 46, side: 0.6 },
  { p: 0.205, at: [0.2, 1.55, -4.5], to: [0.35, 1.0, 1.0], fov: 36, side: 0.8 },
  // Stay on the gate until it has shut behind him.
  { p: 0.221, at: [0.7, 1.95, -4.6], to: [0.45, 1.0, 1.4], fov: 38, side: 0.75 },
  { p: 0.238, at: [-1.1, 1.85, -5.6], to: [0.1, 1.2, 2.2], fov: 38, side: 0.7 },
  // 4. Pillars, and more pillars.
  // Round to the side before the corridor begins.
  { p: 0.249, at: [3.6, 3.2, -4.0], to: [0.1, 1.3, 0.2], fov: 38, side: 0.75 },
  { p: 0.262, at: [7.6, 1.9, -1.2], to: [0, 1.2, -0.7], fov: 34, side: 0.9 },
  { p: 0.32, at: [7.4, 1.7, 1.0], to: [0, 1.2, -0.7], fov: 34, side: 0.9 },
  // 5. Heads up.
  { p: 0.347, at: [2.2, 1.0, 5.4], to: [-0.2, 3.0, -4], fov: 44, side: 0.6 },
  { p: 0.39, at: [1.7, 0.8, 5.2], to: [0, 3.3, -4], fov: 44, side: 0.6 },
  // 6. The moon under his wheels, then the exhibition table it stands on.
  { p: 0.417, at: [6.2, 2.4, 5.8], to: [-1.2, 0.8, -1.4], fov: 36, side: 0.9 },
  { p: 0.436, at: [6.6, 3.0, 7.6], to: [-1.0, 0.4, -1.4], fov: 36, side: 0.9 },
  { p: 0.4525, at: [1, 5, 69], to: [-6.6, -5, 0], fov: 40, side: 0.6 },
  { p: 0.483, at: [-0.4, 4.8, 68], to: [-6.6, -5, 0], fov: 40, side: 0.6 },
  // 7. Rain, signs that say nothing, one small lamp.
  { p: 0.506, at: [1.4, 1.9, 5.4], to: [0, 1.2, -3], fov: 40, side: 0.6 },
  { p: 0.55, at: [0.9, 1.7, 4.7], to: [0, 1.2, -3], fov: 40, side: 0.6 },
  // 8. The leap: from behind, beside him while he goes over, then from the front as he lands.
  { p: 0.59, at: [1.5, 1.0, 5.8], to: [0, 1.5, -2.4], fov: 42, side: 0.6 },
  { p: 0.603, at: [4.9, 0.5, 3.4], to: [0, 1.2, -0.3], fov: 42, side: 0.7 },
  { p: 0.616, at: [6.1, 1.1, 0.7], to: [0, 1.2, -0.1], fov: 41, side: 0.72 },
  { p: 0.635, at: [6.2, 1.9, -0.3], to: [0, 1.25, 0], fov: 39, side: 0.75 },
  { p: 0.65, at: [5.3, 1.6, -2.6], to: [0, 1.2, 0], fov: 39, side: 0.8 },
  { p: 0.662, at: [2.6, 1.4, -5.2], to: [0, 1.25, 0], fov: 37, side: 0.8 },
  { p: 0.67, at: [-0.3, 1.6, -4.6], to: [0, 1.4, 0], fov: 35, side: 0.8 },
  // 9. A look at him now, then what he builds.
  { p: 0.676, at: [-1.0, 1.75, -3.7], to: [0, 1.45, 0], fov: 33, side: 0.8 },
  { p: 0.686, at: [-4.2, 1.8, -0.7], to: [-0.3, 1.4, 0.35], fov: 43, side: 0.4 },
  // 10. The gate of the institute: the name on the wall, then in behind him, then up and round for the campus.
  { p: 0.696, at: [-2.7, 1.9, 4.2], to: [1.5, 1.25, -1.6], fov: 47, side: 0.35 },
  { p: 0.707, at: [-1.5, 1.9, 5.2], to: [1.9, 1.3, -2.6], fov: 47, side: 0.5 },
  { p: 0.718, at: [0.4, 2.1, 5.2], to: [0.1, 1.4, -2.8], fov: 44, side: 0.6 },
  { p: 0.731, at: [0.2, 2.5, 5.0], to: [-0.7, 1.3, -3], fov: 44, side: 0.7 },
  // Through the gate behind him before it swings out to the side.
  { p: 0.7425, at: [-0.5, 2.8, 4.8], to: [-1.1, 1.15, -2.2], fov: 43, side: 0.75 },
  { p: 0.753, at: [5.4, 3.4, 4.8], to: [-2.1, 1.1, -1.5], fov: 40, side: 0.8 },
  { p: 0.757, at: [7.4, 3.0, 6.6], to: [-2.2, 1.1, -1.4], fov: 37, side: 0.8 },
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
const years = flow([[0, 0], [0.075, 0], [0.105, 0.14], [0.14, 0.36], [0.153, 0.41], [0.167, 0.9], [0.24, 0.94], [0.33, 1.04], [0.398, 1.1], [0.412, 1.32], [0.613, 1.4], [0.655, 2], [1, 2]], 0.004)

/** What he does when the reader stops: `idle` 0..1 turns him round, `wave` 0..1 lifts his hand. */
/** `idle` is how far he has turned to the reader, `wave` how far his hand is up, `foot` how firmly he has stopped. */
export interface Greeting { idle: number; wave: number; foot?: number }

type Step = 'more' | 'wait' | 'there'
export interface Ride {
  /** Draws the frame for p. Pass a fixed time for repeatable stills. */
  /** `patient` leaves out what would hold the frame up, until `prepare` has made it ready, and says how many such things there are. */
  draw(p: number, time: number, greeting?: Greeting, patient?: boolean): number
  /** Moves everything to p without drawing it. */
  place(p: number, time: number, greeting?: Greeting): void
  resize(width: number, height: number, ratio: number): void
  info(): { calls: number; triangles: number }
  /** Where the rider is on screen and how tall, for close-up checks. */
  focus(): { x: number; y: number; h: number }
  /** Gets the picture at p ready without holding up the page. Await it before the first draw. */
  open(p: number): Promise<void>
  /** One small step of getting the other scenes ready. False when nothing is left to do. */
  prepare(p: number, still?: boolean): Step
  /** One small step towards a place not seen yet, until the first picture there no longer holds the page up. `wait` leaves the next step to a later frame. */
  reach(p: number): Step
  dispose(): void
}

/** Fetches the photographed surfaces and models. Call before createRide. */
let parts: RiderParts
let ground: Ground
/** The ground is worked out beside the downloads, on its own thread where that is possible. */
const digGround = () => new Promise<Ground>((done) => {
  const here = () => { setPatches(patches); done(shapeGround()) }
  try {
    const worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<Ground>) => { done(e.data); worker.terminate() }
    worker.onerror = here
    worker.postMessage(patches)
  } catch { here() }
})
export async function loadRide(base: string, whole = true) {
  const [r, dug] = await Promise.all([loadRider(base, false), digGround(), loadSurfaces(base), loadVegetation(base), loadSky(base)])
  // His family, his later hair, the boys at school and the dust are not in the first scene: unless the reader starts further on, they follow it.
  const later = Promise.all([r.person.later(), loadFamily(base), loadPrint(base), loadDust(base), loadStudents(base)]).then(() => {}, () => {})
  if (whole) await later
  ground = dug
  parts = r
  return { later }
}

/** Lets the page answer the reader between two long steps. */
const nap = () => new Promise<void>((done) => setTimeout(done))

export async function createRide(canvas: HTMLCanvasElement): Promise<Ride> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  // Asking for error reports makes the page wait for the graphics card once per material.
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 420)
  const planet = new Group()
  scene.add(planet)
  setPatches(patches)
  const terrain = createTerrain(ground)
  planet.add(terrain.mesh)
  await nap()
  const sky = createSky()
  scene.add(sky.group)
  const landmarks = createLandmarks(planet)
  await nap()
  const storm = createStorm(scene, planet, sky)
  const ambience = createAmbience(planet)
  const pocket = createPocket(planet)
  await nap()
  const sun = new DirectionalLight(0xffffff, 1)
  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.radius = 2.2
  sun.shadow.normalBias = 0.05
  sun.shadow.bias = -0.0006
  scene.add(sun, sun.target, hemi)
  // Layer 1 is for looking at a single thing, in the same light.
  sun.layers.enable(1)
  hemi.layers.enable(1)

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
  await nap()
  const rider = createRider(parts, env)
  await nap()
  // Small wheels turn more often: add up the turning along the way instead of reading it from the distance.
  const TURNS = 600
  const turned = [0]
  for (let i = 1; i <= TURNS; i++) turned.push(turned[i - 1] + (metres(i / TURNS) - metres((i - 1) / TURNS)) / rider.size(years((i - 0.5) / TURNS)))
  const rolled = (p: number) => { const x = p * TURNS, i = Math.min(TURNS - 1, Math.floor(x)); return lerp(turned[i], turned[i + 1], x - i) }
  // He stops pedalling on the ramp, with the pedals level, and starts again after the landing.
  const LEVEL = rider.level(rolled(JUMP.from - 0.004)), LANDED = rolled(JUMP.to)
  const pedalled = (p: number) => p < JUMP.to ? lerp(rolled(p), LEVEL, smooth(JUMP.from - 0.022, JUMP.from - 0.004, p)) : LEVEL + (rolled(p) - LANDED) * smooth(JUMP.to, JUMP.to + 0.014, p)
  const dust = createDust()
  scene.add(dust.cloud)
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
  const about = new Quaternion(), sway = new Quaternion(), twist = new Euler(), middle = new Vector3(0, 0.95, 0)
  const eye = new Vector3()
  const aim = new Vector3()
  const v = new Vector3()
  const knees = new Vector3()
  let way = 1

  // Shaders are the slow part of a first picture. They are handed over in a batch and finish on their own while the page stays free.
  const known = new Set<string>()
  const version = (o: Mesh, m: Material) => [m.uuid, 'isInstancedMesh' in o, 'isSkinnedMesh' in o, Object.keys(o.geometry.attributes), Object.keys(o.geometry.morphAttributes)].join()
  const blank = new DataTexture(new Uint8Array(4).fill(255), 1, 1)
  blank.colorSpace = SRGBColorSpace
  blank.needsUpdate = true
  /** Painted and woven things look the same with a blank picture and both sides on, and then need one shader instead of eight. */
  const plain = (m: Material) => {
    if (!(m instanceof MeshLambertMaterial) || m.transparent || m.alphaTest || m.onBeforeCompile !== Material.prototype.onBeforeCompile) return
    m.map ??= blank
    m.emissiveMap ??= blank
    m.shadowSide ??= m.side === DoubleSide ? DoubleSide : BackSide
    m.side = DoubleSide
  }
  const fresh = (from: Object3D, all: boolean) => {
    const found: Object3D[] = []
    from[all ? 'traverse' : 'traverseVisible']((o) => {
      if (!(o as Mesh).material) return
      ;[(o as Mesh).material].flat().forEach(plain)
      const all = kinds(o)
      if (all.every((k) => known.has(k))) return
      for (const k of all) known.add(k)
      found.push(o)
    })
    return found
  }
  const drawn = new Set<string>()
  const kinds = (o: Object3D) => [(o as Mesh).material].flat().map((m) => version(o as Mesh, m))
  /** Something in sight made of a material that has not been drawn yet. */
  const first = (from: Object3D) => {
    let found: Object3D | undefined
    from.traverseVisible((o) => {
      if (!found && (o as Mesh).material && o.layers.test(camera.layers) && !kinds(o).every((k) => drawn.has(k))) found = o
    })
    return found
  }
  const batch = (list: Object3D[]) => ({ traverseVisible() {}, traverse: (f: (o: Object3D) => void) => list.forEach(f) }) as unknown as Object3D
  /** Draws into one corner of the picture, which the next frame paints over. */
  const corner = () => {
    renderer.setViewport(0, 0, 32, 20)
    renderer.render(scene, camera)
    renderer.setViewport(0, 0, width, height)
  }
  /** The driver finishes a material only when it is first drawn, so each is drawn once alone, before it is wanted. */
  const glance = (o: Object3D) => {
    for (const k of kinds(o)) drawn.add(k)
    const hidden: Object3D[] = [], culled = o.frustumCulled
    for (let up: Object3D | null = o; up; up = up.parent) if (!up.visible) { up.visible = true; hidden.push(up) }
    o.frustumCulled = false
    o.layers.enable(1)
    camera.layers.set(1)
    corner()
    camera.layers.set(0)
    o.layers.disable(1)
    o.frustumCulled = culled
    for (const up of hidden) up.visible = false
    for (const q of programs(o)) tried.add(q)
  }
  /** Things known to be finished, and the looks that are wanted in the picture now but are not. */
  const seen = new WeakSet<Object3D>(), wanted = new Set<string>()
  const unfinished = () => {
    const held: Object3D[] = []
    wanted.clear()
    const look = (o: Object3D) => {
      if (!o.visible) return
      if ((o as Mesh).material && !seen.has(o)) {
        const mine = kinds(o).filter((k) => !drawn.has(k))
        if (!mine.length) seen.add(o)
        else {
          held.push(o)
          for (const k of mine) { wanted.add(k); if (!known.has(k)) { known.add(k); made.push(o) } }
          return
        }
      }
      for (const c of o.children) look(c)
    }
    // He himself is never left out.
    for (const c of scene.children) if (c !== mount) look(c)
    return held
  }
  /** Takes the next one from a queue, first of all what is wanted now. */
  const pick = (from: Object3D[], fit: (o: Object3D) => boolean) => {
    let i = wanted.size ? from.findIndex((o) => fit(o) && kinds(o).some((k) => wanted.has(k))) : -1
    if (i < 0) i = from.findIndex(fit)
    return i < 0 ? null : from.splice(i, 1)[0]
  }
  /** What has been built goes through two short queues: `made` waits to be handed to the driver, `young` for its first look. */
  const made: Object3D[] = [], young: Object3D[] = []
  type Program = { isReady(): boolean; getUniforms(): unknown }
  const programs = (o: Object3D) => [(o as Mesh).material].flat().flatMap((m) => (renderer.properties.get(m) as { currentProgram?: Program }).currentProgram ?? [])
  /** Shaders that have been drawn once. Another thing of the same kind needs nothing more. */
  const tried = new WeakSet<Program>()
  const hand = (o: Object3D) => {
    renderer.compile(batch([o]), camera, scene)
    if (programs(o).every((q) => tried.has(q))) for (const k of kinds(o)) drawn.add(k)
    else young.push(o)
  }
  const met = new WeakSet<Object3D>()
  /** The first question about a finished shader waits until the graphics card has done all it was given, so they are asked about together. */
  const ready = (o: Object3D) => programs(o).every((q) => q.isReady())
  const meet = (least: number) => {
    const done = young.filter((o) => !met.has(o) && ready(o))
    if (done.length < least) return false
    for (const o of done) { met.add(o); for (const q of programs(o)) q.getUniforms() }
    return done.length > 0
  }
  let whole = false, calm = false, missing = 0
  let heading = -1
  const todo: (() => void)[] = []
  const handed = new Set<Texture>()
  const visits = [0.08, 0.15, 0.17, 0.2, 0.262, 0.29, 0.306, 0.36, 0.42, 0.442, 0.46, 0.52, 0.548, 0.628, 0.65, 0.68, 0.71, 0.75, 0.8, 0.86, 0.93, 0.985]

  const ride: Ride = {
    async open(p) {
      ride.place(p, 0)
      const now = fresh(scene, false)
      let waiting = true
      const all = renderer.compileAsync(batch(now), camera, scene).finally(() => { waiting = false })
      // Plants come first: they stand all over the planet, and it is seen whole soon after the start.
      made.push(...fresh(planet, true))
      // While the driver works on the first picture, the scenes that follow are modelled.
      for (let next = landmarks.prepare(p); waiting && next; next = landmarks.prepare(p)) {
        made.push(...fresh(next, true))
        await nap()
      }
      await all
      for (const o of now) for (const q of programs(o)) q.getUniforms()
      // A look at nothing sets up the lights, so the shadow shaders are made once and not twice.
      camera.layers.set(1)
      corner()
      camera.layers.set(0)
      for (const o of now) { await nap(); glance(o) }
      // One whole picture under the still one, and it goes live when the graphics card has caught up.
      ride.draw(p, 0)
      const gl = renderer.getContext() as WebGL2RenderingContext, sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      while (sent && !gl.isContextLost() && gl.getSyncParameter(sent, gl.SYNC_STATUS) !== gl.SIGNALED) await nap()
      gl.deleteSync(sent)
    },
    prepare(p, still = true) {
      const done = pick(young, (o) => met.has(o))
      if (done) return glance(done), 'more'
      if (meet(wanted.size ? 1 : 4)) return 'more'
      // The driver works on one shader at a time, and holds the picture up meanwhile.
      if (young.filter((o) => !ready(o)).length > (still ? 2 : 0)) return 'wait'
      const one = pick(made, () => true)
      if (one) return hand(one), 'more'
      if (meet(1)) return 'more'
      // His school hair is wanted soon, what he wears now much later.
      if (rider.prepare(p > 0.4)) return made.push(...fresh(mount, true)), 'more'
      // The exhibition table holds more new things than any other place.
      if (p > 0.2 && story.prepare()) return made.push(...fresh(story.stand, true)), 'more'
      const next = landmarks.prepare(p)
      if (next) return made.push(...fresh(next, true)), 'more'
      if (rider.prepare(true) || story.prepare() || lighter()) return 'more'
      if (!whole) return (whole = true), made.push(...fresh(scene, true)), 'more'
      // Last, a look at each place, from here on. Only while nobody scrolls.
      if (!visits.length) return 'there'
      if (!still || young.length) return 'wait'
      const k = Math.max(0, visits.findIndex((v) => v > p))
      const step = ride.reach(visits[k])
      if (step === 'there') visits.splice(k, 1)
      return step === 'wait' ? 'wait' : 'more'
    },
    reach(p) {
      if (rider.prepare(p > 0.5)) return made.push(...fresh(mount, true)), 'more'
      const next = landmarks.prepare(p, true)
      if (next) return made.push(...fresh(next, true)), 'more'
      if (story.prepare()) return 'more'
      if (heading !== p) {
        heading = p
        ride.place(p, 0)
        for (const o of [...made.splice(0), ...fresh(scene, false)]) todo.push(() => hand(o))
        scene.traverseVisible((o) => {
          for (const m of [(o as Mesh).material ?? []].flat()) for (const t of Object.values(m)) {
            if (!(t instanceof Texture) || t.isRenderTargetTexture || handed.has(t)) continue
            handed.add(t)
            todo.push(() => renderer.initTexture(t))
          }
        })
        return 'more'
      }
      const step = todo.pop()
      if (step) return step(), 'more'
      if (!renderer.info.programs!.every((one) => (one as unknown as { isReady(): boolean }).isReady())) return 'wait'
      ride.place(p, 0)
      // One by one, and then all together.
      const one = first(scene)
      if (one) return glance(one), 'more'
      corner()
      return (heading = -1), 'there'
    },
    draw(p, time, greeting, patient = false) {
      calm = patient
      ride.place(p, time, greeting)
      calm = false
      // New things join the picture one after the other, each when it can be drawn at once.
      const held = patient ? unfinished() : []
      for (const o of held) o.visible = false
      renderer.render(scene, camera)
      for (const o of held) o.visible = true
      return missing + held.length
    },
    place(p, time, greeting = { idle: 0, wave: 0 }) {
      p = clamp(p)
      last = p
      const t = theta(p)
      R = radius(p)
      const f = frame(t)
      inverse.copy(f.quaternion).invert()
      planet.quaternion.copy(inverse)
      // On lap two the pocket is not there yet, but the hollow it will sit in is: raise the ground to meet his wheels.
      planet.position.set(0, p < 0.6 ? -R * (1 + heightAt(normalAt(t, 0, v))) : -R, 0)
      terrain.mesh.scale.setScalar(R)
      // Living earth all the way, except for the one scene on the model moon.
      const moon = 1 - window4(p, 0.406, 0.418, 0.482, 0.492)
      terrain.uniforms.uLife.value = moon
      terrain.uniforms.uGreen.value = moon
      sky.update(p, time)
      storm.update(p, time, R, greeting.foot ?? greeting.idle, light, camera)
      sun.color.copy(light.sun.value)
      hemi.color.copy(light.sky.value)
      hemi.groundColor.copy(light.ground.value)

      const air = smooth(JUMP.from, JUMP.from + 0.008, p) * (1 - smooth(JUMP.to - 0.006, JUMP.to, p))
      const flight = clamp((p - JUMP.from) / (JUMP.to - JUMP.from))
      const climb = 0.52 * smooth(0.5915, JUMP.from, p)
      const y = p < JUMP.from ? climb : jumpHeight(p) + 0.52 * (1 - flight)
      const tilt = p < JUMP.from ? 0.34 * smooth(0.59, JUMP.from, p) : 0.34 * (1 - smooth(0, 0.45, flight))
      // One backflip, rider and bicycle together: quick on the way up, slowest upside down at the top, level again before the wheels touch.
      const turn = smooth(0.03, 0.95, flight), over = TAU * turn + 0.55 * Math.sin(TAU * turn), loose = Math.sin(turn * Math.PI)
      // The landing: down, a small rebound, still.
      const squash = window4(p, JUMP.to - 0.0002, JUMP.to + 0.0014, JUMP.to + 0.0024, JUMP.to + 0.0075) - 0.3 * window4(p, JUMP.to + 0.0055, JUMP.to + 0.0095, JUMP.to + 0.0105, JUMP.to + 0.016)
      const lean = clamp((frame(t + 0.03).right.dot(f.back)) * -7, -0.22, 0.22) * (1 - air)
      const inPocket = window4(p, 0.898, 0.904, 0.942, 0.948)
      mount.position.y = y + 0.03 + 0.03 * inPocket
      pose.rotation.set(tilt, 0, lean)
      // He turns about his own middle, not about the wheels.
      about.setFromEuler(twist.set(over, 0, 0)).premultiply(sway.setFromEuler(twist.set(0, -0.20 * loose, 0.10 * Math.sin(turn * TAU))))
      pose.quaternion.premultiply(about)
      pose.position.copy(middle).applyQuaternion(about).negate().add(middle)
      pose.scale.set(1 + 0.045 * squash, 1 - 0.1 * squash, 1 + 0.045 * squash)
      const beam = window4(p, 0.886, 0.9, 0.942, 0.952)
      const open = 0
      // Down on the ramp, up as he leaves it, folded while he goes over, long again to meet the ground, and down with the landing.
      const stand = window4(p, 0.585, 0.594, JUMP.to + 0.002, JUMP.to + 0.012)
      const tuck = 0.85 * window4(p, 0.587, 0.5945, 0.597, 0.602) + 0.68 * window4(flight, 0.14, 0.3, 0.62, 0.84) + 0.45 * window4(p, JUMP.to - 0.0008, JUMP.to + 0.0014, JUMP.to + 0.0024, JUMP.to + 0.008)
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
      const idle = greeting.idle * (1 - air), stopped = (greeting.foot ?? greeting.idle) * (1 - air)
      const k = lerp(back, 1, inside) * (aspect < 1.1 ? lerp(1.45, 1, smooth(0.01, 0.06, p)) : 1) * (1 - 0.1 * smooth(0, 1, stopped) * (1 - inside))
      aim.set(to[0](p), to[1](p) + y * 0.95, to[2](p))
      eye.set(at[0](p), at[1](p) + y * 0.85, at[2](p)).sub(aim).multiplyScalar(k).add(aim)
      eye.y += Math.sin(time * 0.5) * 0.02
      if (aspect < 1.1) stroll(p, eye, aim)

      // Where the viewer is, seen from his shoulders. He faces -z; his model faces +z.
      const lx = -eye.x - 1.35 * sit, lz = -eye.z
      let yaw = Math.atan2(lx, lz) + (Math.PI / 2) * sit
      if (yaw > Math.PI) yaw -= TAU
      // Straight behind him either shoulder would do: keep the one he started with.
      if (idle < 0.02) way = Math.sign(yaw) || 1
      if (Math.abs(yaw) > 2.5 && Math.sign(yaw) !== way) yaw += way * TAU
      const alive = { idle, yaw: clamp(yaw, -3.2, 3.2), pitch: Math.atan2(eye.y - y - lerp(1.62, 1.12, sit) * tall, Math.hypot(eye.x, eye.z)), wave: greeting.wave * idle, stand, tuck, blink: window4(p, JUMP.to - 0.0006, JUMP.to + 0.0002, JUMP.to + 0.0012, JUMP.to + 0.0034) * (1 - idle), foot: stopped * (1 - inPocket * 0.4), wind: lerp(1, 0.25, idle),
        // Smiles for the kites, the leap and you; not at the gate, and not in the rain.
        mood: 0.5 * window4(p, 0.07, 0.085, 0.14, 0.16) + 0.55 * window4(p, 0.335, 0.35, 0.396, 0.408) + 0.35 * window4(p, 0.415, 0.43, 0.478, 0.49) + 0.6 * window4(p, 0.655, 0.68, 0.715, 0.73) + 0.4 * smooth(0.95, 0.97, p) - 0.55 * window4(p, 0.165, 0.18, 0.24, 0.26) - 0.5 * window4(p, 0.49, 0.51, 0.57, 0.6) }
      const glance = 0.35 * window4(p, 0.105, 0.112, 0.125, 0.132) - 0.05 * window4(p, 0.664, 0.672, 0.684, 0.692) + 0.5 * window4(p, 0.728, 0.736, 0.754, 0.764) + 0.7 * window4(p, 0.212, 0.22, 0.226, 0.234)
      const nod = 0.55 * window4(p, 0.338, 0.352, 0.39, 0.402) - 0.35 * window4(p, 0.52, 0.532, 0.548, 0.562) + 0.3 * window4(p, 0.83, 0.84, 0.855, 0.865) + 0.25 * smooth(0.955, 0.975, p)
      rider.update(pedalled(p), open, glance, clamp(lean * -0.5, -0.12, 0.12) * drive, drive * (1 - sit), time, nod + 1.1 * window4(flight, 0.05, 0.25, 0.7, 0.94) + 0.5 * window4(p, JUMP.to - 0.004, JUMP.to, JUMP.to + 0.004, JUMP.to + 0.013), sit, alive)
      rider.shine(clamp((light.sun.value.r + light.sky.value.b) * 0.28, 0.12, 1))
      shadow.position.y = 0.035 + 0.035 * inPocket
      const s = 1 + y * 0.35
      shadow.scale.set(s, 1, s)
      shadow.material.opacity = 0.35 / (1 + y * 1.3)
      mount.updateMatrixWorld(true)
      rider.lamp.getWorldPosition(pocket.lamp.at.value)
      pocket.lamp.dir.value.set(Math.sin(p * 90) * 0.12, -0.17, -1).normalize()
      pocket.lamp.power.value = beam
      pocket.update(p, R)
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
      // Always a shadow light, so no material needs a second version; at night the map is left as it was.
      sun.shadow.autoUpdate = sun.color.r > 0.05
      // The camera in the planet's own frame, for skipping what lies beyond the horizon.
      v.copy(eye).sub(planet.position).applyQuaternion(f.quaternion)
      terrain.face(v, R)
      missing = landmarks.update(p, R, time, v, calm)
      rider.human.localToWorld(knees.set(0, 0.66, 0.2))
      story.update(p, R, y, tall, knees, time, camera)
      ambience.update(p, time, R, light, camera)
      dust.update(p, time, R, tall, air, stopped, soakedAt(p), inPocket, light, camera)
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
  return ride
}
