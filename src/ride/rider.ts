import { Group, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Bone, type Object3D, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Matrix4 } from 'three'
import { clamp, lerp, smooth } from './track'
import { lighten } from './lod'
import { createKidBike } from './kidbike'
import { createKurta } from './kurta'
import { createScarf } from './scarf'
import { createPerson, loadPerson, type Life, type PersonParts } from './person'

/** What he does while nobody scrolls: `idle` stops and turns to you, `yaw` and `pitch` point at you, `wave` lifts a hand. */
export interface Alive { idle: number; yaw: number; pitch: number; wave: number; foot: number; wind: number; mood?: number; /** 0..1 up on the pedals, and 0..1 folded down over the handlebar. */ stand?: number; tuck?: number; /** 0..1 shuts his eyes for a moment, on top of the ordinary blinks. */ blink?: number }
const riding: Alive = { idle: 0, yaw: 0, pitch: 0, wave: 0, foot: 0, wind: 1 }
const chance = (k: number, j: number) => { const x = Math.sin(k * 91.7 + j * 47.3) * 43758.5453; return x - Math.floor(x) }
/** Eyelids: down fast, up slower. Gaps run from about 1.2 to 3.5 seconds; now and then two in a row, or a slow one. */
const blinkAt = (t: number) => {
  const beat = Math.floor(t / 2.35), x = t - beat * 2.35 - chance(beat, 1) * 1.15 - 0.1, kind = chance(beat, 2), slow = kind > 0.86 ? 2.1 : 1
  const one = (d: number) => smooth(0, 0.07 * slow, d) * (1 - smooth(0.1 * slow, 0.27 * slow, d))
  return Math.max(one(x), kind < 0.24 ? one(x - 0.34) : 0)
}
/** Between blinks the eyes hop: a quick jump, then they rest. Small jumps while he looks at you, wider ones on the road. */
const lookAt = (t: number, axis: number) => {
  const beat = Math.floor(t / 0.94), x = t - beat * 0.94 - chance(beat, 3) * 0.45
  const spot = (k: number) => (chance(k, 4) < 0.3 ? 0 : chance(k, 5 + axis) * 2 - 1)
  return lerp(spot(beat - 1), spot(beat), smooth(0, 0.055, x))
}

export interface RiderParts { person: PersonParts; bike: Object3D }
export async function loadRider(base: string, whole = true): Promise<RiderParts> {
  const loader = new GLTFLoader()
  const [person, b] = await Promise.all([loadPerson(base, whole), loader.loadAsync(`${base}ride/bike.glb`)])
  return { person, bike: b.scene }
}

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const turn = (axis: Vector3, a: number) => new Quaternion().setFromAxisAngle(axis, a)
/** Orientation whose y runs along `dir` and whose z leans towards `pole`. */
function basis(dir: Vector3, pole: Vector3) {
  const y = dir.clone().normalize()
  const x = new Vector3().crossVectors(y, pole).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)))
}
/** Middle joint of a two-part limb, pushed towards `pole`. Pulls the target in when it is out of reach. */
function joint(a: Vector3, b: Vector3, la: number, lb: number, pole: Vector3) {
  const d = b.clone().sub(a)
  const len = clamp(d.length(), 0.05, (la + lb) * 0.998)
  d.normalize()
  b.copy(a).addScaledVector(d, len)
  const x = (la * la - lb * lb + len * len) / (2 * len)
  const h = Math.sqrt(Math.max(0, la * la - x * x))
  const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
  return a.clone().addScaledVector(d, x).addScaledVector(side, h)
}

const WHEEL = 0.357
const CRANK = new Vector3(0, 0.289, -0.1)
const FINGERS = ['index', 'middle', 'ring', 'pinky']

/**
 * A real person on a real bicycle. The model faces +z, so the whole thing is turned once to face -z.
 * The skeleton is posed from contact points: seat, grips and pedals.
 */
export function createRider({ person: source, bike }: RiderParts, env: Texture) {
  const person = createPerson(source)
  const human = person.scene
  const root = new Group()
  const inner = new Group()
  inner.rotation.y = Math.PI
  inner.scale.setScalar(1.1)
  inner.position.z = -0.08
  root.add(inner)
  inner.add(human, bike)

  const metals: MeshStandardMaterial[] = []
  const dress = (o: Object3D) => {
    const m = o as Mesh
    if (!m.isMesh) return
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    lighten(m)
    const s = m.material as MeshStandardMaterial
    s.envMap = env
    metals.push(s)
  }
  for (const model of [human, bike]) model.traverse(dress)
  person.hair.dress(dress)
  person.onSew(dress)

  // --- Bicycle parts that move.
  const part = (n: string) => bike.getObjectByName(n)!
  const fork = part('Fork'), front = part('Front_Wheel'), rear = part('Rear_Wheel'), crank = part('Crank')
  const pedals = [part('Pedal_L'), part('Pedal_R')]
  const forkRest = fork.quaternion.clone(), frontRest = front.quaternion.clone(), rearRest = rear.quaternion.clone(), crankRest = crank.quaternion.clone()

  // --- Skeleton, measured once in its rest pose.
  human.updateMatrixWorld(true)
  const inverse = human.matrixWorld.clone().invert()
  const bones: Record<string, Bone> = {}
  human.traverse((o) => { if ((o as Bone).isBone) bones[o.name] = o as Bone })
  const P0: Record<string, Vector3> = {}
  const Q0: Record<string, Quaternion> = {}
  for (const [n, b] of Object.entries(bones)) {
    const m = inverse.clone().multiply(b.matrixWorld)
    P0[n] = new Vector3()
    Q0[n] = new Quaternion()
    m.decompose(P0[n], Q0[n], new Vector3())
  }
  const parentOf = (n: string) => bones[n].parent!.name
  const local: Record<string, Vector3> = {}
  const relative: Record<string, Quaternion> = {}
  /** Moves the resting joints to an age, so limb lengths and proportions grow with the body. */
  const measure = (age: number) => {
    for (const n of Object.keys(bones)) if (person.has(n)) person.joint(n, age, P0[n])
    for (const n of Object.keys(bones)) {
      const p = parentOf(n)
      if (!bones[p]) continue
      local[n] = P0[n].clone().sub(P0[p]).applyQuaternion(Q0[p].clone().invert())
      relative[n] = Q0[p].clone().invert().multiply(Q0[n])
      bones[n].position.copy(local[n])
    }
  }
  measure(2)
  const P: Record<string, Vector3> = {}
  const Q: Record<string, Quaternion> = {}
  P.Root = P0.Root
  Q.Root = Q0.Root.clone()
  /** Moves a bone with its parent; `q` overrides its orientation in model space. */
  const place = (n: string, q?: Quaternion) => {
    const p = parentOf(n)
    P[n] = local[n].clone().applyQuaternion(Q[p]).add(P[p])
    Q[n] = q ?? Q[p].clone().multiply(relative[n])
    bones[n].quaternion.copy(Q[p]).invert().multiply(Q[n])
  }
  const aim = (n: string, dir: Vector3, pole: Vector3, dir0: Vector3, pole0: Vector3) =>
    basis(dir, pole).multiply(basis(dir0, pole0).invert()).multiply(Q0[n])
  const between = (a: string, b: string) => P0[b].clone().sub(P0[a])
  const length = (a: string, b: string) => P0[a].distanceTo(P0[b])
  const pelvisLocal = bones.pelvis.parent!

  const limb = (side: number) => {
    const e = side > 0 ? '_l' : '_r'
    const hand0 = between(`hand${e}`, `middle_01${e}`).normalize()
    const across = between(`index_01${e}`, `pinky_01${e}`).normalize()
    // Palms face down and inwards at rest; pick the normal on that side.
    const palm0 = new Vector3().crossVectors(hand0, across).normalize()
    if (palm0.y > 0) palm0.negate()
    const curl = new Vector3().crossVectors(hand0, palm0).normalize()
    return {
      side, e, hand0, palm0, curl,
      upper: length(`upperarm${e}`, `lowerarm${e}`), fore: length(`lowerarm${e}`, `hand${e}`),
      thigh: length(`thigh${e}`, `calf${e}`), shin: length(`calf${e}`, `foot${e}`),
      d: {
        upper: between(`upperarm${e}`, `lowerarm${e}`), fore: between(`lowerarm${e}`, `hand${e}`),
        thigh: between(`thigh${e}`, `calf${e}`), shin: between(`calf${e}`, `foot${e}`), foot: between(`foot${e}`, `ball${e}`),
      },
    }
  }
  let limbs = [limb(1), limb(-1)]
  let age = 2
  let size = 1
  const back = new Vector3(0, 0, -1)
  const ahead = new Vector3(0, 0, 1)

  const lamp = new Group()
  lamp.position.set(0, 0.757, 0.46)
  inner.add(lamp)

  // Woven when he is first about to wear it.
  let scarf: ReturnType<typeof createScarf> | null = null
  const weave = () => {
    if (scarf || !source.wear.check) return scarf
    scarf = createScarf(person.neck, env, source.wear.check)
    person.wear(scarf.root)
    return scarf
  }
  const kurta = createKurta(person.kurta, env)
  person.wear(kurta.root)
  metals.push(...kurta.materials)
  let drape = 0
  const first = createKidBike(env)
  metals.push(first.material)
  inner.add(first.root)
  // Both bicycles shrink towards the crank, so the swap happens between his feet.
  const sized = (o: Object3D, k: number) => {
    o.visible = k > 0.01
    o.scale.setScalar(Math.max(k, 0.01))
    o.position.set(0, CRANK.y * (1 - k), CRANK.z * (1 - k))
  }
  let learn = 0
  let grown = -1

  return {
    root, lamp, human,
    /** Makes one thing he will wear later: his school hair, and with `all` also what he wears now. False when nothing can be made now. */
    prepare: (all: boolean) => person.hair.grow(all) || (all && (person.sew() || person.grown() || (!scarf && !!weave()))),
    /** How tall he is compared with now. */
    size: (a: number) => person.size(a),
    /** Sets age, hair, clothes and which bicycle he is on: `training` wheels 0 to 1, `big` 0 first bicycle to 1 full size. */
    live(life: Life, training: number, big: number) {
      person.live(life, Q0)
      drape = smooth(2.45, 2.85, life.outfit)
      if (life.age !== age) {
        age = life.age
        measure(age)
        limbs = [limb(1), limb(-1)]
        size = person.size(age)
        inner.scale.setScalar(1.1 * size)
        inner.position.z = -0.08 * size
      }
      learn = training
      kurta.root.visible = life.outfit < 0.5
      if (big !== grown) {
        grown = big
        sized(first.root, 1 - clamp((big - 0.44) / 0.1))
        sized(bike, smooth(0.4, 0.6, big))
        // He hops, and lands on the new one.
        inner.position.y = 0.34 * size * Math.sin(Math.PI * clamp(big))
      }
    },
    /** Sky brightness, so chrome and skin follow the colour script. */
    shine(level: number) {
      for (const m of metals) m.envMapIntensity = level
    },
    /** turned: wheel travel in metres at full size; open 0..1 spreads the arms; look turns the head; steer turns the bars; work 0..1 is pedalling effort. */
    /** The next distance after `turned` at which both pedals stand level. */
    level: (turned: number) => { const unit = 1.1 * WHEEL * 2.6; return (Math.ceil((turned / unit + 0.6) / Math.PI - 0.1) * Math.PI - 0.6) * unit },
    update(turned: number, open: number, look: number, steer: number, work: number, time: number, nod = 0, sit = 0, alive: Alive = riding) {
      const d = turned / 1.1
      front.quaternion.copy(frontRest).multiply(turn(X, d / WHEEL))
      rear.quaternion.copy(rearRest).multiply(turn(X, d / WHEEL))
      fork.quaternion.copy(forkRest).multiply(turn(Y, steer))
      const a = d / WHEEL / 2.6 + 0.6
      crank.quaternion.copy(crankRest).multiply(turn(X, a))

      if (first.root.visible) first.update(d, a, steer, learn)
      if (scarf || drape > 0) (scarf ?? weave())?.update(drape, 0.72 + 0.28 * open, d, time)

      const { idle, foot } = alive
      // A look over the shoulder is shared out: hips, chest, neck, head, and the eyes finish it.
      const twist = alive.yaw * idle
      const far = Math.abs(twist), way = Math.sign(twist)
      const hips = way * smooth(0.4, 2.8, far) * 0.8
      const chest = way * Math.min(1.05, far * 0.36)
      const eyes = way * Math.min(0.34, Math.max(0, far - 0.25) * 0.15)
      const crown = twist - hips - chest - eyes
      person.gaze(eyes + lookAt(time, 0) * lerp(0.15, 0.045, idle), alive.pitch * idle * 0.35 + lookAt(time, 1) * lerp(0.055, 0.025, idle))
      // His face already smiles in the painting, so only a trace is added on top.
      // He blinks as he turns to you, and again as he turns back to the road.
      const turning = smooth(0.12, 0.32, idle) * (1 - smooth(0.42, 0.66, idle))
      person.face(Math.max(blinkAt(time), turning, alive.blink ?? 0), clamp(0.10 * idle + 0.30 * alive.wave + 0.35 * open + 0.4 * (alive.mood ?? 0), -0.5, 1), alive.wind, time, clamp(0.30 * alive.wave + 0.4 * open))
      nod += alive.pitch * idle
      look *= 1 - idle
      work *= 1 - idle
      // On the doorstep he sits facing the road, a kite across his knees.
      human.position.set(1.98 * sit, 0.02 * sit, 0.3 * sit)
      human.rotation.y = -Math.PI * 0.5 * sit
      const push = Math.sin(a) * work
      const breath = Math.sin(time * 1.7)
      const { stand = 0, tuck = 0 } = alive
      P.pelvis = new Vector3(push * 0.006, 0.985 + open * 0.07 + stand * 0.17 - tuck * 0.10 + 0.004 * Math.cos(a * 2) * work, -0.3 + open * 0.03 + stand * 0.12 - tuck * 0.09)
      P.pelvis.lerp(new Vector3(0, 0.47, -0.12), sit)
      // Stopped: off the saddle, one foot on the ground, weight shifting a little.
      const down = foot * (1 - sit) * (1 - open)
      P.pelvis.lerp(new Vector3(0.05 + Math.sin(time * 0.9) * 0.008, 0.90, -0.13), down)
      Q.pelvis = turn(Y, hips * (1 - sit)).multiply(turn(X, lerp(lerp(0.16, 0.02, open), 0.1, sit) + stand * 0.10 + tuck * 0.22)).multiply(turn(new Vector3(0, 0, 1), push * 0.035)).multiply(Q0.pelvis)
      bones.pelvis.position.copy(P.pelvis).sub(P[pelvisLocal.name] ?? new Vector3()).applyQuaternion((Q[pelvisLocal.name] ?? new Quaternion()).clone().invert())
      bones.pelvis.quaternion.copy(Q[pelvisLocal.name] ?? new Quaternion()).invert().multiply(Q.pelvis)
      // On the step he is bent over his kite. When he greets the reader he sits up and lifts his whole face to them.
      const kite = sit * (1 - idle)
      const bow = lerp(lerp(0.05, -0.06, open), 0.13 * (1 - idle) - 0.02 * idle - nod * 0.08, sit) + stand * 0.09 + tuck * 0.19
      for (const n of ['spine_01', 'spine_02', 'spine_03']) {
        place(n)
        place(n, turn(Y, chest / 3).multiply(turn(X, bow * (1 - 0.6 * idle) + breath * 0.006)).multiply(turn(Y, -push * 0.018)).multiply(turn(new Vector3(0, 0, 1), -push * 0.02)).multiply(Q[n]))
      }
      // Grown up he rides with his face up; the boy leans into the road.
      const proud = smooth(1.62, 1.9, age) * (1 - idle) * (1 - sit) * (1 - tuck)
      place('neck_01')
      place('neck_01', turn(Y, crown * 0.42).multiply(turn(X, lerp(-0.1, -0.08, open) + 0.22 * kite + 0.03 * sit * idle - nod * 0.3 - 0.07 * proud)).multiply(turn(Y, look * 0.4)).multiply(Q.neck_01))
      place('head')
      place('head', turn(Y, look * 0.6 + crown * 0.58 + Math.sin(time * 0.7) * 0.02).multiply(turn(X, lerp(-0.08, -0.16, open) + 0.24 * kite - 0.02 * sit * idle - nod * 0.4 - 0.13 * proud)).multiply(turn(new Vector3(0, 0, 1), -way * 0.11 * alive.wave)).multiply(Q.head))

      limbs.forEach((L, i) => {
        const { side: s, e } = L
        // Arms: from the shoulder to the grip, or out into the wind.
        place(`clavicle${e}`)
        if (open > 0) place(`clavicle${e}`, turn(new Vector3(0, 0, 1), s * 0.14 * open).multiply(Q[`clavicle${e}`]))
        const up = `upperarm${e}`, low = `lowerarm${e}`, hand = `hand${e}`
        place(up)
        const grip = new Vector3(s * 0.362, 1.145, 0.075).applyAxisAngle(Y, steer * 0.8)
        const wide = P[up].clone().add(new Vector3(s * 0.485, 0.13 + Math.sin(time * 4 + s) * 0.012, 0.0))
        const brush = new Vector3(s * 0.13 + (s < 0 ? Math.sin(time * 2.1) * 0.05 : 0.05), 0.66, 0.30 + (s < 0 ? Math.cos(time * 1.7) * 0.03 : 0))
        const wrist = grip.lerp(wide, open).lerp(brush, sit)
        const hello = alive.wave * (Math.sign(alive.yaw || 1) === s ? 1 : 0)
        const facing = turn(Y, alive.yaw)
        // The hand goes up beside his face as you see it, never across it.
        if (hello > 0) wrist.lerp(P[up].clone().add(new Vector3(s * 0.27, 0.27, 0.12).applyQuaternion(facing)), hello)
        const elbow = joint(P[up], wrist, L.upper, L.fore, new Vector3(s * lerp(0.75, 0.1, open), lerp(-0.8, -1, open), lerp(-0.45, -0.2, open)).lerp(new Vector3(s * 0.7, -1, -0.1).applyQuaternion(facing), hello))
        const upDir = elbow.clone().sub(P[up])
        const foreDir = wrist.clone().sub(elbow)
        const hinge = (dir: Vector3) => (open > 0.5 ? new Vector3(0, -1, -0.2) : back).clone().addScaledVector(dir.clone().normalize(), -0.001)
        place(up, aim(up, upDir, hinge(upDir), L.d.upper, back))
        place(low, aim(low, foreDir, hinge(foreDir), L.d.fore, back))
        const palm = new Vector3(-s * lerp(0.35, -0.25, open), -1, lerp(-0.1, 0.3, open)).normalize()
        const reach = new Vector3(s * lerp(-0.7, 0.97, open), lerp(-0.2, 0.24, open), lerp(0.7, 0.06, open)).normalize()
        if (hello > 0) {
          // Palm to you, fingers up, rocking from the wrist.
          palm.lerp(new Vector3(0, 0, 1).applyQuaternion(facing), hello).normalize()
          reach.lerp(new Vector3(Math.sin(time * 7.5) * 0.42, 1, 0).applyQuaternion(facing), hello).normalize()
        }
        place(hand, aim(hand, reach, palm, L.hand0, L.palm0))
        const inHand = Q[hand].clone().multiply(Q0[hand].clone().invert())
        const bend = lerp(lerp(0.78, 0.07, open), 0.05, hello)
        for (const f of FINGERS) for (let k = 1; k <= 3; k++) {
          const n = `${f}_0${k}${e}`
          if (bones[n]) place(n, inHand.clone().multiply(turn(L.curl, bend * k)).multiply(Q0[n]))
        }
        // Legs: the sole of each foot stays flat on its pedal, and the pedal tips with it. `sole` is the height of the ball of the foot above the axle.
        const sole = lerp(0.052, 0.0376, clamp(grown))
        const phase = a + (i === 0 ? 0 : Math.PI)
        const pedal = new Vector3(s * 0.128, CRANK.y + Math.sin(phase) * 0.17, CRANK.z - Math.cos(phase) * 0.17)
        pedal.lerp(new Vector3(s * 0.12, 0.102 - sole, 0.52), sit)
        if (s > 0) pedal.lerp(new Vector3(0.27, 0.024 - sole, 0.02), down)
        const heel = (0.18 + 0.2 * Math.sin(phase + 0.5)) * (1 - sit) * (1 - (s > 0 ? down : 0)) // toes dip as the pedal comes up
        const thigh = `thigh${e}`, calf = `calf${e}`, foot = `foot${e}`
        place(thigh)
        pedals[i].rotation.x = heel - a
        const ball = pedal.add(new Vector3(0, sole, 0).applyAxisAngle(X, heel))
        const dirFoot = new Vector3(s * 0.03, L.d.foot.y, L.d.foot.z).applyAxisAngle(X, heel)
        const ankle = ball.clone().sub(dirFoot)
        const knee = joint(P[thigh], ankle, L.thigh, L.shin, new Vector3(s * 0.1, 0.35, 1))
        const thighDir = knee.clone().sub(P[thigh])
        const shinDir = ankle.clone().sub(knee)
        place(thigh, aim(thigh, thighDir, ahead.clone().add(new Vector3(0, 0.6, 0)), L.d.thigh, ahead))
        place(calf, aim(calf, shinDir, ahead, L.d.shin, ahead))
        place(foot, aim(foot, dirFoot, Y, L.d.foot, Y))
      })
    },
  }
}
