import { CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, TorusGeometry, Vector3, type Object3D } from 'three'
import { Kit, capsule, paint } from './kit'
import { clamp, lerp } from './track'

const SKIN = 0x9a6140
const JERSEY = 0xf3efe6
const RED = 0xc3142d
const TROUSER = 0x2b3a55
const INK = 0x17191d
const UP = new Vector3(0, 1, 0)

function span(mesh: Object3D, a: Vector3, b: Vector3) {
  const d = b.clone().sub(a)
  mesh.position.copy(a).addScaledVector(d, 0.5)
  mesh.scale.set(1, d.length(), 1)
  mesh.quaternion.setFromUnitVectors(UP, d.normalize())
}
/** Middle joint of a two-part limb, pushed towards `pole`. */
function joint(a: Vector3, b: Vector3, la: number, lb: number, pole: Vector3) {
  const d = b.clone().sub(a)
  const len = clamp(d.length(), 0.05, la + lb - 0.002)
  d.normalize()
  const x = (la * la - lb * lb + len * len) / (2 * len)
  const h = Math.sqrt(Math.max(0, la * la - x * x))
  const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
  return a.clone().addScaledVector(d, x).addScaledVector(side, h)
}

/** An upright roadster and its rider. Origin on the ground between the wheels, facing -Z. */
export function createRider() {
  const root = new Group()
  const wheelKit = () => {
    const k = new Kit()
    k.add(new TorusGeometry(0.34, 0.028, 6, 28), INK, [0, 0, 0], [0, Math.PI / 2, 0])
    k.add(new TorusGeometry(0.31, 0.012, 4, 28), 0xb9bec4, [0, 0, 0], [0, Math.PI / 2, 0])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI
      const y = Math.cos(a) * 0.31
      const z = Math.sin(a) * 0.31
      k.rod([0, y, z], [0, -y, -z], 0.005, 0xb9bec4, 3)
    }
    k.drum(0.03, 0.03, 0.09, 0x8b9198, [0, 0, 0], [0, 0, Math.PI / 2], 8)
    return k.mesh()
  }
  const front = wheelKit()
  const rear = wheelKit()
  front.position.set(0, 0.365, -0.6)
  rear.position.set(0, 0.365, 0.52)

  const f = new Kit()
  const seat: [number, number, number] = [0, 0.93, 0.24]
  const crank: [number, number, number] = [0, 0.37, 0.05]
  const head: [number, number, number] = [0, 0.93, -0.4]
  f.rod(seat, crank, 0.019, INK).rod(crank, head, 0.02, INK).rod(seat, head, 0.018, INK)
  f.rod(crank, [0, 0.365, 0.52], 0.013, INK).rod(seat, [0, 0.365, 0.52], 0.012, INK)
  f.rod(head, [0, 0.365, -0.6], 0.016, INK).rod(head, [0, 1.09, -0.36], 0.014, 0xb9bec4)
  f.tube([[-0.29, 1.08, -0.2], [-0.24, 1.12, -0.32], [0, 1.09, -0.38], [0.24, 1.12, -0.32], [0.29, 1.08, -0.2]], 0.013, 0xb9bec4)
  f.box([0.17, 0.06, 0.26], 0x6b4226, [0, 0.98, 0.27])
  f.box([0.2, 0.015, 0.36], 0x2a2d33, [0, 0.79, 0.58])
  f.rod([0.08, 0.79, 0.7], [0.03, 0.365, 0.54], 0.008, INK).rod([-0.08, 0.79, 0.7], [-0.03, 0.365, 0.54], 0.008, INK)
  f.box([0.3, 0.2, 0.22], 0xa9793f, [0, 0.98, -0.6])
  for (const [y, z, s] of [[0.365, -0.6, 1], [0.365, 0.52, -1]]) {
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 8; i++) {
      const a = lerp(s > 0 ? -0.5 : -1.5, s > 0 ? 1.5 : 0.6, i / 8)
      pts.push([0, y + Math.cos(a) * 0.4, z - Math.sin(a) * 0.4])
    }
    f.tube(pts, 0.022, RED, 14, 5)
  }
  const bike = f.mesh()
  const lampLens = new Mesh(new CircleGeometry(0.06, 14), new MeshBasicMaterial({ color: 0x6a5a40 }))
  lampLens.position.set(0, 0.9, -0.76)
  lampLens.rotation.y = Math.PI
  const lamp = new Group()
  lamp.position.set(0, 0.9, -0.77)

  const crankset = new Kit()
    .rod([0.09, 0, 0], [0.09, -0.17, 0], 0.012, 0xb9bec4).rod([-0.09, 0, 0], [-0.09, 0.17, 0], 0.012, 0xb9bec4)
    .add(new TorusGeometry(0.085, 0.01, 4, 20), 0x8b9198, [0.05, 0, 0], [0, Math.PI / 2, 0]).mesh()
  crankset.position.set(...crank)

  // Upper body: a loose football jersey, white with a red border.
  const body = new Group()
  body.position.set(0, 1.03, 0.25)
  const t = new Kit()
  t.drum(0.185, 0.17, 0.5, JERSEY, [0, 0.3, 0], [0, 0, 0], 12)
  t.drum(0.178, 0.181, 0.05, RED, [0, 0.045, 0], [0, 0, 0], 12)
  t.ball(0.19, JERSEY, [0, 0.55, 0], [1.08, 0.45, 1], 2)
  t.drum(0.066, 0.075, 0.14, SKIN, [0, 0.66, -0.01], [0, 0, 0], 8)
  t.drum(0.085, 0.09, 0.03, RED, [0, 0.625, 0], [0, 0, 0], 10)
  const torso = t.mesh(new MeshLambertMaterial({ vertexColors: true }))
  torso.scale.z = 0.68
  const number = new Mesh(
    new PlaneGeometry(0.27, 0.27),
    new MeshLambertMaterial({
      transparent: true,
      map: paint(256, 256, (c) => {
        c.fillStyle = '#c3142d'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = '800 190px "Anek Latin Variable", sans-serif'
        c.fillText('09', 128, 140)
      }),
    })
  )
  number.position.set(0, 0.35, 0.132)
  const h = new Kit()
  h.ball(0.135, SKIN, [0, 0, 0], [0.9, 1.08, 0.98], 2)
  h.ball(0.03, SKIN, [0, -0.01, -0.135])
  h.ball(0.03, SKIN, [0.122, -0.01, 0.01]).ball(0.03, SKIN, [-0.122, -0.01, 0.01])
  h.ball(0.148, INK, [0, 0.045, 0.024], [0.96, 0.98, 1], 2)
  for (const [x, y, z, r] of [[0.05, 0.15, -0.07, 0.06], [-0.05, 0.155, -0.06, 0.065], [0, 0.17, 0.02, 0.07], [0.08, 0.11, 0.05, 0.06], [-0.08, 0.11, 0.05, 0.06]])
    h.ball(r, INK, [x, y, z])
  h.ball(0.016, INK, [0.045, 0.012, -0.124]).ball(0.016, INK, [-0.045, 0.012, -0.124])
  const headMesh = h.mesh(new MeshLambertMaterial({ vertexColors: true }))
  headMesh.position.set(0, 0.83, -0.02)
  body.add(torso, number, headMesh)

  // Cloth shoulder bag.
  const bag = new Kit().box([0.07, 0.24, 0.28], 0xc78a3b, [0.215, 0.06, 0.05])
    .tube([[0.2, 0.17, -0.06], [0.1, 0.45, -0.13], [-0.13, 0.6, 0], [0, 0.42, 0.15], [0.2, 0.17, 0.14]], 0.014, 0xc78a3b).mesh()
  body.add(bag)

  const limbs = [1, -1].map((side) => {
    const thigh = capsule(0.078, TROUSER)
    const shin = capsule(0.058, TROUSER)
    const shoe = new Kit().box([0.09, 0.07, 0.24], 0xf1f1ec, [0, 0, -0.04]).box([0.092, 0.022, 0.25], RED, [0, -0.035, -0.04]).mesh()
    const sleeve = capsule(0.06, JERSEY)
    const upper = capsule(0.043, SKIN)
    const fore = capsule(0.037, SKIN)
    const hand = new Kit().ball(0.05, SKIN).mesh()
    // Capsule ends stretch with the segment, so keep their unit length short.
    for (const m of [thigh, shin, sleeve, upper, fore]) m.geometry.scale(1, 1 / 1.12, 1)
    root.add(thigh, shin, shoe, sleeve, upper, fore, hand)
    return { side, thigh, shin, shoe, sleeve, upper, fore, hand }
  })
  root.add(front, rear, bike, lampLens, lamp, crankset, body)

  const dim = new Color(0x6a5a40)
  const lit = new Color(0xfff0c8)
  return {
    root,
    lamp,
    /** distance in metres; open 0..1 spreads the arms; beam 0..1 lights the lamp. */
    update(distance: number, open: number, beam: number, look: number, time: number) {
      front.rotation.x = rear.rotation.x = -distance / 0.365
      const a = -distance / 0.95
      const coast = a * (1 - open) // pedals ease to level in the air
      crankset.rotation.x = coast
      const breathe = Math.sin(time * 1.6) * 0.006
      body.rotation.x = lerp(-0.2, 0.06, open)
      body.position.y = 1.03 + 0.012 * Math.sin(coast * 2) + breathe + open * 0.05
      headMesh.rotation.set(lerp(0.14, -0.12, open), look, 0)
      lampLens.material.color.copy(dim).lerp(lit, beam)
      body.updateMatrix()
      for (const L of limbs) {
        const s = L.side
        const turn = coast + (s > 0 ? Math.PI : 0)
        const pedal = new Vector3(s * 0.12, crank[1] + Math.cos(turn) * 0.17, crank[2] + Math.sin(turn) * 0.17)
        const hip = new Vector3(s * 0.085, body.position.y - 0.01, 0.23)
        const ankle = pedal.clone().add(new Vector3(0, 0.09, 0.05))
        const knee = joint(hip, ankle, 0.46, 0.45, new Vector3(s * 0.12, 0.25, -1))
        span(L.thigh, hip, knee)
        span(L.shin, knee, ankle)
        L.shoe.position.copy(pedal).add(new Vector3(0, 0.04, -0.01))
        const shoulder = new Vector3(s * 0.185, 0.54, 0).applyMatrix4(body.matrix)
        const grip = new Vector3(s * 0.28, 1.11, -0.2)
        const wide = new Vector3(s * 0.7, 1.86 + Math.sin(time * 5 + s) * 0.02, 0.06)
        const hand = grip.lerp(wide, open)
        const elbow = joint(shoulder, hand, 0.3, 0.29, new Vector3(s * 0.7, -0.6, 0.35))
        span(L.upper, shoulder, elbow)
        span(L.fore, elbow, hand)
        span(L.sleeve, shoulder, shoulder.clone().lerp(elbow, 0.62))
        L.hand.position.copy(hand)
      }
    },
  }
}
