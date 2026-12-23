import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { shadowed } from './kit'
import { clamp, lerp, radius, smooth, theta, window4 } from './track'

/** Five people modelled from MakeHuman bases (CC0), painted per vertex, with one hand up. The morph `wave` rocks that hand, `rest` lets the arm hang. */
let models: Mesh[] = []
export async function loadFamily(base: string) {
  const { scene } = await new GLTFLoader().loadAsync(`${base}ride/family.glb`)
  models = []
  scene.traverse((o) => { if (o instanceof Mesh) models.push(o) })
  models.sort((a, b) => (a.name < b.name ? -1 : 1))
}

/** When the gate has shut and they turn for home. */
const HOME = 0.231
/** Where each stands: metres to the right of the road, and metres behind (+) or ahead (-) of the middle of the row. */
const PLACES = [[1.42, 0.02], [1.3, 0.66], [2.45, -0.5], [1.66, -0.56], [1.2, -0.42]] as const

/** His family at the school gate. They watch him pass, wave him in, and walk home once the gate is shut. */
export function family(T: number) {
  if (!models.length) return null
  const g = new Group()
  const people = models.map((source, i) => {
    const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: DoubleSide })
    // The day is grey and the light is behind them: a little of their own colour keeps the faces readable.
    paint.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * .16;') }
    const m = shadowed(new Mesh(source.geometry, paint))
    m.morphTargetDictionary = { ...source.morphTargetDictionary }
    m.morphTargetInfluences = source.morphTargetInfluences?.map(() => 0)
    g.add(m)
    return { m, x: PLACES[i][0], z: PLACES[i][1], beat: 4.6 + ((i * 1.7) % 2.3), late: ((i * 0.37) % 1) * 0.005 }
  })
  return Object.assign(g, {
    act(p: number, time: number) {
      const R = radius(p), his = -(theta(p) - T) * R
      for (const [i, o] of people.entries()) {
        // They follow him with their eyes and shoulders, from the road to the gate.
        const watch = clamp(Math.atan2(-o.x, his - o.z), -2.78, -0.75)
        const turn = smooth(HOME + o.late, HOME + 0.007 + o.late, p)
        const step = smooth(HOME + 0.004, HOME + 0.008, p)
        o.m.position.set(o.x, -(o.x * o.x + o.z * o.z) / (2 * R) + Math.abs(Math.sin(p * 900 + i)) * 0.03 * step, o.z)
        o.m.rotation.set(0, lerp(watch, 0.06 * Math.sin(i * 2.4), turn), Math.sin(p * 900 + i) * 0.025 * step)
        const up = window4(p, 0.194 + o.late, 0.2 + o.late, HOME - 0.006 + o.late, HOME + o.late)
        const { morphTargetDictionary: name, morphTargetInfluences: pull } = o.m
        if (!name || !pull) continue
        pull[name.wave] = up * (0.5 + 0.5 * Math.sin(time * o.beat + i * 1.9))
        pull[name.rest] = 1 - up
      }
    },
  })
}
