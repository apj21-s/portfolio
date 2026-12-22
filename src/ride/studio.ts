import { ACESFilmicToneMapping, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createRider, loadRider } from './rider'
import type { Life } from './person'
import { clamp, lerp, smooth } from './track'

/** The whole life on one dial: 0 small boy, 1 school, 2 now. */
export const lifeAt = (a: number): Life & { training: number; big: number } => ({
  age: a, hair: a < 1 ? a : 1 + smooth(1.46, 2, a), beard: smooth(1.6, 2, a), outfit: smooth(0.64, 0.86, a) + smooth(1.12, 1.3, a) + smooth(1.5, 1.76, a),
  mouth: 0.75 - 0.35 * smooth(0.6, 1, a) + 0.1 * smooth(1.5, 2, a), smile: 1 - 0.25 * smooth(0.6, 1, a), training: 1 - smooth(0.18, 0.3, a),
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
  const sun = new DirectionalLight(0xffe9cc, 3.1)
  sun.position.set(-3, 5, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 4
  sun.shadow.normalBias = 0.02
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.4, bottom: -1, near: 1, far: 12 })
  const fill = new DirectionalLight(0xbfd4ff, 0.7)
  fill.position.set(4, 2, -3)
  scene.add(sun, fill, new HemisphereLight(0xdfe9f5, 0xb79468, 1.5))
  const camera = new PerspectiveCamera(28, 1, 0.1, 60)
  let near = 0
  return {
    rider,
    draw(age: number, turn: number, time: number, close = near) {
      const { training, big, ...life } = lifeAt(clamp(age, 0, 2))
      rider.live(life, training, big)
      rider.update(time * 0.9, 0, 0.12 * Math.sin(time * 0.5), 0, 1, time)
      stand.rotation.y = turn
      const s = rider.size(life.age)
      const y = lerp(0.95, 1.70 * s, close)
      camera.position.set(0, lerp(1.15, 1.72 * s, close), lerp(4.9, 2.2, close))
      camera.lookAt(new Vector3(0, y, 0))
      renderer.render(scene, camera)
    },
    zoom: (v: number) => (near = v),
    resize(w: number, h: number, ratio: number) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    },
  }
}
