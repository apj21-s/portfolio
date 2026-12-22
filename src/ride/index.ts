import { CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, WebGLRenderer } from 'three'
import { createTerrain, light } from './terrain'
import { createSky } from './sky'
import { createLandmarks, patches, spots } from './landmarks'
import { createPocket } from './pocket'
import { createRider } from './rider'
import { JUMP, clamp, curve, frame, jumpHeight, lerp, metres, radius, smooth, theta, window4 } from './track'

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
  { p: 0.365, at: [13, 12, 25], to: [0, -5.6, 0], fov: 33, side: 1 },
  { p: 0.415, at: [1.5, 1.8, 7.8], to: [-0.2, 2.1, -3], fov: 40, side: 0.7 },
  { p: 0.45, at: [1.1, 1.6, 6.2], to: [0, 1.9, -3], fov: 42, side: 0.6 },
  { p: 0.495, at: [-0.9, 2.5, 7.6], to: [0, 1.3, -3], fov: 42, side: 0.6 },
  { p: 0.55, at: [-0.9, 2.7, 7.8], to: [0, 1.3, -3], fov: 42, side: 0.6 },
  { p: 0.592, at: [1.2, 2.3, 7], to: [0, 1.7, -4], fov: 42, side: 0.6 },
  { p: 0.625, at: [0.5, 1.75, 3.9], to: [0, 1.15, -3], fov: 52, side: 0.45 },
  { p: 0.755, at: [0.5, 1.7, 3.8], to: [0, 1.2, -3], fov: 52, side: 0.45 },
  { p: 0.79, at: [2.4, 1.5, 4.6], to: [0, 1.4, -1.5], fov: 46, side: 0.5 },
  { p: 0.822, at: [5.2, 3.6, 6.2], to: [0, 0.3, -0.6], fov: 42, side: 0.8 },
  { p: 0.85, at: [7.6, 4.8, 8.4], to: [0, -0.2, -0.8], fov: 38, side: 0.9 },
  { p: 0.905, at: [11.5, 7.4, 14], to: [-1, -2.6, -1], fov: 34, side: 1 },
  { p: 0.935, at: [-3, 6, 36], to: [0, -9, 0], fov: 33, side: 0.95 },
  { p: 0.968, at: [-52, 4, 26], to: [0, -12, 0], fov: 33, side: 1 },
  { p: 1, at: [-76, 0, -4], to: [0, -13, 0], fov: 33, side: 1 },
]
const track = (pick: (s: Shot) => number) => curve(shots.map((s) => [s.p, pick(s)]))
const at = [0, 1, 2].map((i) => track((s) => s.at[i]))
const to = [0, 1, 2].map((i) => track((s) => s.to[i]))
const fov = track((s) => s.fov)
const side = track((s) => s.side)

export interface Ride {
  /** Draws the frame for p. Pass a fixed time for repeatable stills. */
  draw(p: number, time: number): void
  resize(width: number, height: number, ratio: number): void
  /** Screen position of each landmark, or null when it is behind the planet. */
  labels(): Record<string, { x: number; y: number } | null>
  info(): { calls: number; triangles: number }
  dispose(): void
}

export function createRide(canvas: HTMLCanvasElement): Ride {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1.12
  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 420)
  const planet = new Group()
  scene.add(planet)
  const terrain = createTerrain(patches)
  planet.add(terrain.mesh)
  const sky = createSky()
  scene.add(sky.group)
  const landmarks = createLandmarks(planet)
  const pocket = createPocket(planet)
  const sun = new DirectionalLight(0xffffff, 1)
  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1)
  scene.add(sun, hemi)

  const mount = new Group()
  const pose = new Group()
  const rider = createRider()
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
  const inverse = new Quaternion()
  const eye = new Vector3()
  const aim = new Vector3()
  const v = new Vector3()

  return {
    draw(p, time) {
      p = clamp(p)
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
      sun.position.copy(light.sunDir.value).multiplyScalar(50)
      sun.color.copy(light.sun.value)
      hemi.color.copy(light.sky.value)
      hemi.groundColor.copy(light.ground.value)
      landmarks.update(p, R, time)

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
      rider.update(metres(p), open, beam, lerp(0, -0.35, window4(p, 0.16, 0.2, 0.32, 0.36)), time)
      shadow.position.y = 0.035 + 0.035 * inPocket
      const s = 1 + y * 0.35
      shadow.scale.set(s, 1, s)
      shadow.material.opacity = 0.6 / (1 + y * 1.3)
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
      aim.set(to[0](p), to[1](p) + y * 0.72, to[2](p))
      eye.set(at[0](p), at[1](p) + y * 0.45, at[2](p)).sub(aim).multiplyScalar(k).add(aim)
      eye.y += Math.sin(time * 0.5) * 0.02
      camera.position.copy(eye)
      camera.fov = fov(p)
      camera.aspect = aspect
      camera.lookAt(aim)
      const wide = aspect >= 1.1
      const shift = side(p)
      camera.setViewOffset(width, height, wide ? -width * 0.17 * shift : 0, wide ? 0 : height * lerp(-0.17, 0.14, smooth(0.01, 0.07, p)), width, height)
      camera.updateProjectionMatrix()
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
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose: () => renderer.dispose(),
  }
}
