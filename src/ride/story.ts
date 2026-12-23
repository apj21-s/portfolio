import { Group, Scene, SpotLight, Vector3, type PerspectiveCamera } from 'three'
import { createFlock } from './flock'
import { createLaunch } from './launch'
import { cord, his, kite, plainKite, rain, table, trunk } from './props'
import { clamp, lerp, smooth, window4 } from './track'
import { wetAt } from './storm'

/** Things that belong to the story and not to the ground: his kite, the rain, the exhibition table, the cycle lamp. */
export function createStory(scene: Scene, rider: Group) {
  const mine = kite(his)
  mine.tail.color.setHex(0xa10f26)
  const string = cord(0xb3122b, 0.006)
  scene.add(mine.group, string.mesh)
  const others = Array.from({ length: 8 }, (_, i) => plainKite(i))
  others.forEach((o) => scene.add(o.group))
  const shower = rain()
  scene.add(shower.mesh)
  const flock = createFlock()
  scene.add(flock.birds)
  // The exhibition table is laid when he is on his way to it.
  const stand = new Group()
  scene.add(stand)
  let launch: ReturnType<typeof createLaunch> | null = null
  const lay = () => {
    launch = createLaunch()
    stand.add(table(), launch.group)
  }
  const box = trunk()
  rider.add(box)
  const beam = new SpotLight(0xffd9a0, 0, 26, 0.46, 0.6, 1.1)
  beam.layers.enable(1)
  scene.add(beam, beam.target)

  const at = new Vector3(), hand = new Vector3(), lap = new Vector3(), basket = new Vector3(), sky = new Vector3(), flat = new Vector3()
  return {
    beam, stand,
    /** Lays the exhibition table ahead of time. True if there was something to do. */
    prepare() {
      if (launch) return false
      lay()
      return true
    },
    /** `size` is his height compared with now, `knees` the middle of his lap and `grip` his hands, both in scene space. */
    update(p: number, R: number, y: number, size: number, knees: Vector3, time: number, camera: PerspectiveCamera) {
      const sway = (k: number, a = 1) => Math.sin(time * k) * a
      // Scene 1 on his knees; lap one behind him; folded away at school; up again; lost in the rain; ahead of him at the end.
      const up1 = smooth(0.058, 0.082, p) * (1 - smooth(0.142, 0.158, p))
      const up2 = smooth(0.338, 0.366, p) * (1 - smooth(0.396, 0.41, p))
      // In the storm the wind takes it out of the basket.
      const gone = smooth(0.499, 0.531, p)
      const up3 = smooth(0.95, 0.968, p)
      lap.copy(knees)
      basket.set(0.02, y + 1.16 * size, -0.62 * size)
      hand.set(0.1, y + 1.24 * size, -0.42 * size)
      if (p < 0.2) {
        sky.set(-1.7 + sway(0.7, 0.3), 2.9 + sway(1.1, 0.2), 1.6 + sway(0.5, 0.3))
        at.copy(p < 0.1 ? lap : basket).lerp(sky, up1)
      } else if (p < 0.6) {
        sky.set(1.5 + sway(0.6, 0.5), 6.4 + sway(0.9, 0.4), -9)
        at.copy(basket).lerp(sky, up2)
        at.x += gone * -6 + Math.sin(gone * 11) * 0.9 * gone
        at.y += gone * 5.5 + Math.sin(gone * 7) * 0.8 * gone
        at.z -= gone * 11
      } else {
        sky.set(-2.6 + sway(0.5, 0.6), 6.2 + sway(0.8, 0.4), -9.5)
        at.copy(basket).lerp(sky, up3)
      }
      const air = p < 0.2 ? up1 : p < 0.6 ? Math.max(up2, smooth(0, 0.3, gone)) : up3
      mine.group.visible = p < 0.53 || p > 0.95
      mine.group.position.copy(at)
      mine.group.scale.setScalar(lerp(p < 0.1 ? 0.5 : 0.36, p < 0.2 ? 1.05 : 1.7, air))
      // In the air it faces whoever is watching, nose up; at rest it lies flat.
      mine.group.lookAt(camera.position)
      mine.group.rotateX(lerp(p < 0.1 ? -0.95 : -1.1, -0.25, air))
      mine.group.rotateZ(air * (sway(1.3, 0.14) + 0.12) + gone * 9)
      string.mesh.visible = mine.group.visible && air > 0.02 && gone === 0
      if (string.mesh.visible) string.set(hand, at, 0.5 * air, camera.position)

      const many = window4(p, 0.332, 0.352, 0.394, 0.406)
      others.forEach((o, i) => {
        o.group.visible = many > 0.01
        if (!o.group.visible) return
        flat.set(-11 + ((i * 5.3) % 23) + sway(0.5 + i * 0.07, 0.7), 4.2 + ((i * 2.9) % 6.5) + sway(0.8 + i * 0.05, 0.35) - (1 - many) * 9, -10 - ((i * 3.7) % 12))
        o.group.position.copy(flat)
        o.group.scale.setScalar(1.25)
        o.group.lookAt(camera.position)
        o.group.rotateZ(sway(1 + i * 0.1, 0.25) + (i % 3) * 0.2 - 0.2)
      })

      const wet = wetAt(p)
      shower.mesh.visible = wet > 0.01
      shower.u.amount.value = wet
      shower.u.time.value = time

      flock.update(p, y, time)

      stand.visible = p > 0.437 && p < 0.494
      stand.position.y = -2 * R + 0.35 - 46 * (1 - window4(p, 0.437, 0.452, 0.48, 0.492))
      stand.scale.setScalar(R / 9)
      if (stand.visible && !launch) lay()
      launch?.update(p, time)

      box.visible = p > 0.156 && p < 0.244
      box.position.set(0, 0.93 * size, 0.7 * size)
      box.scale.setScalar(0.78 * size * smooth(0.156, 0.162, p) * (1 - smooth(0.238, 0.244, p)))

      // The lamp nearly goes out once, in the worst of the rain.
      const gutter = 1 - 0.85 * window4(p, 0.536, 0.54, 0.545, 0.55) * clamp(0.6 + 0.5 * Math.sin(time * 31))
      beam.intensity = 46 * window4(p, 0.486, 0.502, 0.572, 0.588) * gutter
      beam.position.set(0, y + 0.86 * size, -0.62 * size)
      beam.target.position.set(0, y - 0.9, -7)
    },
  }
}
