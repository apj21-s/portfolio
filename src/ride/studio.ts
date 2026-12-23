import { ACESFilmicToneMapping, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createRider, loadRider } from './rider'
import type { Life } from './person'
import { clamp, lerp, smooth } from './track'

/** The whole life on one dial: 0 small boy, 1 school, 2 now. */
export const lifeAt = (a: number): Life & { training: number; big: number } => ({
  age: a, hair: smooth(0.64, 0.86, a) + smooth(1.5, 1.76, a), beard: smooth(1.6, 2, a), outfit: smooth(0.64, 0.86, a) + smooth(1.12, 1.3, a) + smooth(1.5, 1.76, a), training: 1 - smooth(0.18, 0.3, a),
  // Heavy from class 10; all of it goes in the leap between school and college.
  stout: smooth(1, 1.06, a) * (1 - smooth(1.44, 1.86, a)), trained: smooth(1.6, 1.96, a),
  // The small bicycle lasts until he leaves home; the uniform comes after.
  big: clamp((a - 0.42) / 0.2),
})

export async function createStudio(canvas: HTMLCanvasElement, base: string) {
  const parts = await loadRider(base)
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.98
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  scene.background = new Color(0xe9dcc6)
  const pmrem = new PMREMGenerator(renderer)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  const rider = createRider(parts, env)
  rider.shine(0.42)
  const stand = new Group()
  stand.add(rider.root)
  const floor = new Mesh(new CircleGeometry(30, 48).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0xe2cfae, roughness: 1 }))
  floor.receiveShadow = true
  scene.add(stand, floor)
  const sun = new DirectionalLight(0xffe6c8, 3.3)
  sun.position.set(-3.6, 4.2, 3.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 4
  sun.shadow.normalBias = 0.02
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.4, bottom: -1, near: 1, far: 12 })
  const fill = new DirectionalLight(0xc9dcff, 2.4)
  fill.position.set(3.4, 3.2, -4)
  scene.add(sun, fill, new HemisphereLight(0xdfe9f5, 0xb79468, 1.05))
  const camera = new PerspectiveCamera(28, 1, 0.1, 60)
  let near = 0, rolled = 0, then = 0, away = 4.9
  return {
    rider,
    draw(age: number, turn: number, time: number, close = near, act: number | null = null) {
      const { training, big, ...life } = lifeAt(clamp(age, 0, 2))
      rider.live(life, training, big)
      // He rides for a while, then stops and turns to whoever is watching.
      const beat = time % 11, pause = act ?? smooth(4.5, 5.4, beat) * (1 - smooth(10, 10.8, beat))
      if (act === null) rolled += Math.max(0, Math.min(0.05, time - then)) * 0.9 * (1 - pause)
      else rolled = time * 0.9
      then = time
      // The camera sits on +z; undo the turntable to find it from his side.
      const yaw = clamp(Math.atan2(Math.sin(Math.PI - turn), Math.cos(Math.PI - turn)), -3.05, 3.05)
      const hello = act === null ? beat : 7
      rider.update(rolled, 0, 0.12 * Math.sin(time * 0.5), 0, 1, time, 0, 0, { idle: pause, yaw, pitch: 0.05, wave: pause * smooth(5.6, 6.2, hello) * (1 - smooth(8.6, 9.2, hello)), foot: pause, wind: lerp(1, 0.25, pause) })
      stand.rotation.y = turn
      const s = rider.size(life.age)
      const y = lerp(0.9, 1.62 * s + 0.03, close)
      camera.position.set(0, lerp(1.15, 1.60 * s, close), lerp(away, 1.62, close))
      camera.lookAt(new Vector3(0, y, 0))
      renderer.render(scene, camera)
    },
    zoom: (v: number) => (near = v),
    /** `lift` raises the picture by that many pixels, clear of the panel below. */
    resize(w: number, h: number, ratio: number, lift = 0) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      if (lift) { camera.setViewOffset(w, h, 0, lift, w, h); away = 5.8 }
      camera.updateProjectionMatrix()
    },
  }
}
