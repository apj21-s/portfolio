import {
  BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, DataTexture, DynamicDrawUsage, FloatType, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, NearestFilter, Quaternion, RGBAFormat, Vector3, type Material, type Object3D, type WebGLProgramParametersWithUniforms,
} from 'three'
import { seeded } from './kit'
import { lighten } from './lod'
import { heightAt, light } from './terrain'
import { TAU, clamp, frame, lerp, normalAt, roadDistance, smooth, theta, window4 } from './track'
import { LAMPS, ROOMS } from './classrooms'

/**
 * The boys of the school. Three bodies modelled from MakeHuman (CC0), about 2,700 triangles each, hang on sixteen bones;
 * portfolio-assets/scripts/school_students.py makes the file. Each boy is posed here, from p and time alone, and his bones
 * go to the graphics card as one row of a small texture, so every body is one draw call however many boys share it.
 */
const PELVIS = 0, SPINE = 1, CHEST = 2, HEAD = 3, ARM = [4, 7], FORE = [5, 8], HAND = [6, 9], THIGH = [10, 13], CALF = [11, 14], FOOT = [12, 15], BONES = 16
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]
const SLOTS = 14, WIDE = BONES * 3

interface Body { geometry: BufferGeometry; joints: Vector3[]; tall: number }
let bodies: Body[] = []
/** He rides here, and the boys are never far from him. */
const BY = new Vector3(0, 1, 0)
export const studentsHere = () => bodies.length > 0
export async function loadStudents(base: string) {
  const data = await (await fetch(`${base}ride/students.bin`)).arrayBuffer()
  const size = new Uint32Array(data, 0, 1)[0]
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as { size: number; boys: { points: number; corners: number; tall: number; joints: number[][] }[] }
  let at = 4 + size
  const next = (bytes: number) => { const from = at; at += Math.ceil(bytes / 4) * 4; return from }
  bodies = head.boys.map(({ points, corners, tall, joints }) => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(data, next(points * 6), points * 3), (v) => (v / 32767) * head.size), 3))
    const bent = new Int8Array(data, next(points * 4), points * 4)
    g.setAttribute('normal', new BufferAttribute(bent.filter((_, i) => i % 4 < 3), 3, true))
    g.setAttribute('part', new BufferAttribute(Float32Array.from({ length: points }, (_, i) => bent[i * 4 + 3]), 1))
    g.setAttribute('tone', new BufferAttribute(new Uint8Array(data, next(points * 3), points * 3), 3, true))
    g.setAttribute('bone', new BufferAttribute(new Uint8Array(data, next(points * 3), points * 3), 3))
    g.setAttribute('pull', new BufferAttribute(new Uint8Array(data, next(points * 3), points * 3), 3, true))
    g.setIndex(new BufferAttribute(new Uint16Array(data, next(corners * 2), corners), 1))
    return { geometry: g, joints: joints.map((j) => new Vector3(...(j as [number, number, number]))), tall }
  })
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
const rad = Math.PI / 180, READ = 84
/** How the arms hang in the file, and the axes their elbows turn about. */
const HANG = [1, -1].map((s) => new Vector3(s * 0.5, -Math.cos(30 * rad), 0)), HINGE = [1, -1].map((s) => new Vector3(Math.cos(30 * rad), s * 0.5, 0))

interface Arm { out: number; swing: number; bend: number; turn: number; twist: number; reach: Vector3; hold: number }
interface Foot { y: number; z: number; pitch: number }
/** Everything that makes a pose, in degrees and in the boy's own metres. */
const pose = {
  drop: 0, sway: 0, twist: 0, lean: 0, side: 0, chest: 0, yaw: 0, nod: 0, tilt: 0, sit: 0,
  arms: [0, 1].map(() => ({ out: 8, swing: 0, bend: 12, turn: 0, twist: 0, reach: new Vector3(), hold: 0 })) as Arm[],
  feet: [0, 1].map(() => ({ y: 0, z: 0, pitch: 0 })) as Foot[],
}
function rest() {
  pose.drop = pose.sway = pose.twist = pose.lean = pose.side = pose.chest = pose.yaw = pose.nod = pose.tilt = pose.sit = 0
  for (const a of pose.arms) { a.out = 7; a.swing = 2; a.bend = 14; a.turn = a.twist = a.hold = 0 }
  for (const f of pose.feet) f.y = f.z = f.pitch = 0
}

/** Standing with the weight going slowly from one leg to the other. */
function stand(time: number, seed: number) {
  const w = Math.sin(time * 0.55 + seed * 5)
  pose.sway = 0.018 * w
  pose.side = 2.2 * w
  pose.drop = 0.006
  pose.feet[w > 0 ? 0 : 1].z = -0.02
  pose.feet[w > 0 ? 1 : 0].z = 0.05
  pose.lean = 1.5 + Math.sin(time * 1.6 + seed) * 0.8
  pose.arms[0].swing = 3 + Math.sin(time * 1.6 + seed) * 1.5
  pose.arms[1].swing = -2 + Math.sin(time * 1.6 + seed + 1) * 1.5
}

/** One step cycle. `u` counts strides, `long` is the length of one, `v` the speed: slow boys walk, fast ones run. The foot on the ground goes back exactly as fast as he goes forward. */
function gait(u: number, long: number, v: number, amount = 1) {
  const run = smooth(1.35, 2.3, v), duty = lerp(0.6, 0.36, run), reach = duty * long, go = smooth(0.02, 0.5, v) * amount
  for (let i = 0; i < 2; i++) {
    const k = (((u + i * 0.5) % 1) + 1) % 1, f = pose.feet[i]
    if (k < duty) {
      const s = k / duty
      f.z = reach * (0.5 - s)
      const heel = smooth(0.62, 1, s)
      f.pitch = lerp(-14 * (1 - smooth(0, 0.16, s)), lerp(26, 34, run), heel) * go
      f.y = 0.062 * heel * go
    } else {
      const s = (k - duty) / (1 - duty), e = s * s * (3 - 2 * s)
      f.z = reach * (-0.5 + e) + 0.05 * run * Math.sin(s * Math.PI * 2)
      f.y = (0.062 * (1 - smooth(0, 0.6, s)) + lerp(0.055, 0.21, run) * Math.sin(Math.PI * Math.min(1, s * 1.08)) * (1 - 0.25 * s)) * go
      f.pitch = lerp(lerp(26, 34, run) + 24 * run * Math.sin(s * Math.PI), -14, smooth(0.1, 0.95, s)) * go
    }
    const swing = Math.cos((k - duty * 0.5 + 0.25) * TAU - Math.PI / 2)
    const a = pose.arms[i]
    a.swing = lerp(4, 6, run) - swing * lerp(21, 42, run) * go
    a.bend = lerp(lerp(12, 24, 0.5 - 0.5 * swing), 82, run)
    a.out = lerp(7, 12, run)
  }
  const beat = Math.cos((u * 2 - duty) * TAU)
  pose.drop = (lerp(0.028, 0.03, run) + beat * lerp(0.013, 0.03, run)) * go
  pose.sway = Math.sin((u - duty * 0.5 + 0.25) * TAU) * 0.012 * (1 - run) * go
  pose.twist = Math.sin((u - duty * 0.5) * TAU + Math.PI / 2) * lerp(5, 9, run) * go
  pose.lean = lerp(2, 13, run)
  pose.side = Math.sin((u - duty * 0.5 + 0.25) * TAU) * -1.6 * go
}

/** Lifts one arm and rocks the hand. */
function wave(i: number, up: number, time: number, beat: number) {
  if (up < 0.001) return
  const a = pose.arms[i], s = i ? -1 : 1
  a.out = lerp(a.out, 134, up)
  a.swing = lerp(a.swing, 14, up)
  a.bend = lerp(a.bend, 16, up)
  a.turn = lerp(a.turn, s * (24 + 21 * Math.sin(time * beat)), up)
  a.twist = lerp(a.twist, -s * 74, up)
  pose.side += s * 5 * up
  pose.tilt -= s * 4 * up
}

const q = Array.from({ length: BONES }, () => new Quaternion()), j = Array.from({ length: BONES }, () => new Vector3())
const r1 = new Quaternion(), r2 = new Quaternion(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3()
const spin = (axis: Vector3, a: number) => r1.setFromAxisAngle(axis, a * rad)
/** Turns the pose into bones and writes them to `out`. */
function bend(b: Body, out: Float32Array, at: number) {
  const J = b.joints
  const hang = (i: number) => j[i].copy(J[i]).sub(J[PARENT[i]]).applyQuaternion(q[PARENT[i]]).add(j[PARENT[i]])
  j[PELVIS].copy(J[PELVIS]); j[PELVIS].x += pose.sway; j[PELVIS].y -= pose.drop
  q[PELVIS].copy(spin(Y, pose.twist))
  hang(SPINE); q[SPINE].copy(q[PELVIS]).multiply(spin(X, pose.lean * 0.5)).multiply(spin(Z, pose.side))
  hang(CHEST); q[CHEST].copy(q[SPINE]).multiply(spin(Y, pose.chest - pose.twist * 1.8)).multiply(spin(X, pose.lean * 0.5))
  // His head stays level while his chest turns.
  hang(HEAD); q[HEAD].copy(q[CHEST]).multiply(spin(Y, pose.yaw - pose.chest + pose.twist * 0.8)).multiply(spin(X, pose.nod - pose.lean * 0.6)).multiply(spin(Z, pose.tilt - pose.side))
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, a = pose.arms[i], A = ARM[i], F = FORE[i], H = HAND[i]
    hang(A)
    q[A].copy(q[CHEST]).multiply(spin(X, -a.swing)).multiply(spin(Z, s * (a.out - 30)))
    q[F].copy(q[A]).multiply(spin(Z, a.turn)).multiply(spin(HINGE[i], -a.bend)).multiply(spin(HANG[i], a.twist * 0.5))
    if (a.hold > 0.001) {
      // The hand goes to a place: the elbow falls down and outwards.
      const L1 = J[F].distanceTo(J[A]), L2 = J[H].distanceTo(J[F])
      v1.copy(a.reach).sub(j[A]); const d = Math.min(v1.length(), (L1 + L2) * 0.995); v1.normalize()
      const c = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)
      v2.set(s * 0.55, -0.8, -0.25).addScaledVector(v1, -(v2.dot(v1))).normalize()
      v3.copy(v1).multiplyScalar(c).addScaledVector(v2, Math.sqrt(1 - c * c)) // upper arm
      v4.copy(v1).multiplyScalar(d).addScaledVector(v3, -L1).normalize() // forearm
      r1.copy(q[CHEST]).invert(); v3.applyQuaternion(r1); r2.setFromUnitVectors(HANG[i], v3); r1.copy(q[CHEST]).multiply(r2); q[A].slerp(r1, a.hold)
      r1.copy(q[A]).invert(); v4.applyQuaternion(r1); r2.setFromUnitVectors(HANG[i], v4); r1.copy(q[A]).multiply(r2); q[F].slerp(r1, a.hold)
    }
    hang(F); hang(H)
    q[H].copy(q[F]).multiply(spin(HANG[i], a.twist * 0.5))
    const T = THIGH[i], C = CALF[i], P = FOOT[i], f = pose.feet[i]
    hang(T)
    const L1 = J[T].y - J[C].y, L2 = J[C].y - J[P].y
    const dy = j[T].y - (J[P].y + f.y), dz = f.z + J[P].z - j[T].z, d = clamp(Math.hypot(dy, dz), 0.2, (L1 + L2) * 0.9995)
    const knee = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)), hip = Math.atan2(dz, dy) + Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1))
    const up = lerp(hip / rad, 16, pose.sit), fold = lerp(knee / rad, 104, pose.sit)
    q[T].setFromAxisAngle(X, -up * rad); hang(C)
    q[C].setFromAxisAngle(X, (fold - up) * rad); hang(P)
    q[P].setFromAxisAngle(X, f.pitch * rad)
  }
  for (let i = 0; i < BONES; i++) {
    const { x, y, z, w } = q[i], o = at + i * 12, B = J[i], t = j[i]
    const a = 1 - 2 * (y * y + z * z), b_ = 2 * (x * y - w * z), c = 2 * (x * z + w * y), d = 2 * (x * y + w * z), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - w * x), g = 2 * (x * z - w * y), h = 2 * (y * z + w * x), k = 1 - 2 * (x * x + y * y)
    out[o] = a; out[o + 1] = b_; out[o + 2] = c; out[o + 3] = t.x - a * B.x - b_ * B.y - c * B.z
    out[o + 4] = d; out[o + 5] = e; out[o + 6] = f; out[o + 7] = t.y - d * B.x - e * B.y - f * B.z
    out[o + 8] = g; out[o + 9] = h; out[o + 10] = k; out[o + 11] = t.z - g * B.x - h * B.y - k * B.z
  }
}

/** A closed path walked at one speed. */
class Loop {
  at: number[] = []
  long = 0
  points: [number, number][]
  constructor(corners: [number, number][], round = 0.5) {
    // Corners are cut and curved, so that nobody turns on the spot.
    const pts: [number, number][] = []
    corners.forEach((c, i) => {
      const a = corners[(i + corners.length - 1) % corners.length], b = corners[(i + 1) % corners.length]
      const near = (o: [number, number]): [number, number] => { const d = Math.hypot(o[0] - c[0], o[1] - c[1]), t = Math.min(round, d / 2) / d; return [lerp(c[0], o[0], t), lerp(c[1], o[1], t)] }
      const s = near(a), e = near(b)
      for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; pts.push([u * u * s[0] + 2 * u * t * c[0] + t * t * e[0], u * u * s[1] + 2 * u * t * c[1] + t * t * e[1]]) }
    })
    pts.push(pts[0])
    this.points = pts
    pts.forEach((c, i) => { if (i) this.long += Math.hypot(c[0] - pts[i - 1][0], c[1] - pts[i - 1][1]); this.at.push(this.long) })
  }
  /** Place and direction after `s` metres. */
  read(s: number, to: Spot) {
    s = ((s % this.long) + this.long) % this.long
    let a = 0, b = this.at.length - 1
    while (b - a > 1) { const m = (a + b) >> 1; if (this.at[m] <= s) a = m; else b = m }
    const [x0, z0] = this.points[a], [x1, z1] = this.points[b], t = (s - this.at[a]) / Math.max(1e-6, this.at[b] - this.at[a])
    const [x2, z2] = this.points[Math.min(b + 1, this.points.length - 1)]
    to.x = lerp(x0, x1, t); to.z = lerp(z0, z1, t)
    to.face = Math.atan2(lerp(x1 - x0, x2 - x0, 0.5), lerp(z1 - z0, z2 - z0, 0.5))
    return to
  }
}
interface Spot { x: number; z: number; face: number }
const near = (a: number, b: number) => { const d = (b - a) % TAU; return a + (d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d) }

/** Six boys and a ball: five pass it round, one runs after it. Metres along the road and to its left; the whole thing repeats. */
const ROUND = 14, FRAMES = 420
/** When, who, and where his foot meets the ball: `got` it arrives, `gone` he plays it on, `high` how the pass flies. */
const PASSES = [
  { who: 0, got: 12.4, from: [-2.0, 1.3], gone: 0, to: [-1.3, 1.4], high: 0.14 }, { who: 1, got: 0.95, from: [0.9, 2.1], gone: 2, to: [1.9, 1.85], high: 0.1 },
  { who: 2, got: 2.75, from: [3.6, 1.4], gone: 4.1, to: [2.2, 1.3], high: 0.16 }, { who: 3, got: 4.95, from: [0.55, 1.7], gone: 5.35, to: [0.35, 1.65], high: 0.95 },
  { who: 4, got: 6.5, from: [-1.75, 1.45], gone: 8.3, to: [0.35, 1.25], high: 0.12 }, { who: 2, got: 9.35, from: [3.0, 1.9], gone: 10.2, to: [2.5, 2.05], high: 0.6 },
  { who: 1, got: 11.05, from: [0.85, 2.25], gone: 11.55, to: [0.6, 2.15], high: 0.12 },
]
/** Where each likes to be when he has nothing to do. */
const HOMES = [[-1.7, 1.45], [1.2, 2.25], [3.1, 1.65], [0.3, 1.5], [-1.2, 1.95]]
interface Track { a: Float32Array; b: Float32Array; face: Float32Array; step: Float32Array; pace: Float32Array; long: Float32Array }
function kickabout() {
  const ball = { a: new Float32Array(FRAMES), b: new Float32Array(FRAMES), up: new Float32Array(FRAMES), roll: new Float32Array(FRAMES) }
  const wrap = (t: number) => ((t % ROUND) + ROUND) % ROUND
  for (let i = 0; i < FRAMES; i++) {
    const t = (i / FRAMES) * ROUND
    PASSES.forEach((k, n) => {
      const next = PASSES[(n + 1) % PASSES.length], held = wrap(k.gone - k.got), flown = wrap(next.got - k.gone), since = wrap(t - k.got)
      if (since < held) {
        // He takes it along with small touches.
        const u = since / held, e = u * u * (3 - 2 * u)
        ball.a[i] = lerp(k.from[0], k.to[0], e); ball.b[i] = lerp(k.from[1], k.to[1], e)
      } else if (since < held + flown) {
        const u = (since - held) / flown, e = 1 - (1 - u) ** 1.35
        ball.a[i] = lerp(k.to[0], next.from[0], e); ball.b[i] = lerp(k.to[1], next.from[1], e)
        ball.up[i] = k.high * 4 * u * (1 - u) + 0.05 * Math.abs(Math.sin(u * Math.PI * 3)) * u * (1 - u) * 4
      }
    })
  }
  const ways = Array.from({ length: 6 }, (_, w) => {
    const a = new Float32Array(FRAMES), b = new Float32Array(FRAMES)
    for (let i = 0; i < FRAMES; i++) {
      const t = (i / FRAMES) * ROUND
      if (w === 5) {
        // The one in the middle is always a little late.
        let x = 0, z = 0, sum = 0
        for (let k = -60; k <= 60; k++) { const g = Math.exp(-((k / 27) ** 2)), n = (i - 21 + k + FRAMES * 2) % FRAMES; x += ball.a[n] * g; z += ball.b[n] * g; sum += g }
        a[i] = lerp(0.8, x / sum, 0.78); b[i] = lerp(1.75, z / sum, 0.4) + 0.12
        continue
      }
      // Drawn to the ball before it comes, then back towards his own place.
      let x = HOMES[w][0] + 0.75 * Math.sin((t / ROUND) * TAU * 2 + w * 2.1), z = HOMES[w][1] + 0.2 * Math.sin((t / ROUND) * TAU * 3 + w), sum = 1
      for (const k of PASSES) if (k.who === w) {
        const held = wrap(k.gone - k.got), since = wrap(t - k.got + 3) - 3, u = clamp(since / held), e = u * u * (3 - 2 * u)
        const g = 40 * Math.exp(-((Math.max(0, -since, since - held) / 0.85) ** 2)) + 0.0001
        x += g * (lerp(k.from[0], k.to[0], e) - 0.13 * Math.sign(k.to[0] - k.from[0])); z += g * (lerp(k.from[1], k.to[1], e) - 0.04); sum += g
      }
      a[i] = x / sum; b[i] = z / sum
    }
    return [a, b]
  })
  // Nobody runs through anybody: they step aside, the one in the middle most of all.
  for (let round = 0; round < 50; round++) {
    for (let i = 0; i < FRAMES; i++) for (let m = 0; m < 6; m++) for (let n = m + 1; n < 6; n++) {
      const da = ways[n][0][i] - ways[m][0][i], db = ways[n][1][i] - ways[m][1][i] + 0.001, d = Math.hypot(da, db), push = Math.max(0, 0.66 - d) / d, share = n === 5 ? 0.85 : 0.5
      ways[n][0][i] += da * push * share; ways[n][1][i] += db * push * share; ways[m][0][i] -= da * push * (1 - share); ways[m][1][i] -= db * push * (1 - share)
    }
    for (const w of ways) for (const c of w) { const o = c.slice(); for (let i = 0; i < FRAMES; i++) c[i] = (o[(i + FRAMES - 1) % FRAMES] + 2 * o[i] + o[(i + 1) % FRAMES]) / 4 }
  }
  const boys: Track[] = ways.map(([a, b]) => {
    const pace = new Float32Array(FRAMES), face = new Float32Array(FRAMES), step = new Float32Array(FRAMES + 1), long = new Float32Array(FRAMES)
    let last = 0
    for (let i = 0; i < FRAMES; i++) {
      const n = (i + 1) % FRAMES, da = a[n] - a[i], db = b[n] - b[i], v = (Math.hypot(da, db) * FRAMES) / ROUND
      pace[i] = v
      long[i] = 0.34 + 0.52 * Math.min(v, 2.8)
      step[i + 1] = step[i] + Math.hypot(da, db) / long[i]
      // Eyes on the ball when slow, on the way ahead when fast. Seen from the road, left is -x.
      const see = Math.atan2(-(ball.b[i] - b[i]), -(ball.a[i] - a[i])), go = Math.atan2(-db, -da)
      const want = near(see, go) - see
      last = i ? near(last, see + want * smooth(0.5, 1.7, v)) : see + want * smooth(0.5, 1.7, v)
      face[i] = last
    }
    // Whole strides in one round, and no sudden turns.
    const whole = Math.max(1, Math.round(step[FRAMES])) / step[FRAMES]
    for (let i = 0; i <= FRAMES; i++) step[i] *= whole
    for (let i = 0; i < FRAMES; i++) long[i] /= whole
    const turnsOver = face[0] - near(face[FRAMES - 1], face[0]) + (face[FRAMES - 1] - face[0])
    for (let round = 0; round < 90; round++) { const o = face.slice(); for (let i = 0; i < FRAMES; i++) face[i] = ((i ? o[i - 1] : o[FRAMES - 1] - turnsOver) + 2 * o[i] + (i < FRAMES - 1 ? o[i + 1] : o[0] + turnsOver)) / 4 }
    for (let round = 0; round < 6; round++) { const o = pace.slice(); for (let i = 0; i < FRAMES; i++) pace[i] = (o[(i + FRAMES - 1) % FRAMES] + 2 * o[i] + o[(i + 1) % FRAMES]) / 4 }
    return { a, b, face, step, pace, long }
  })
  for (let i = 1; i < FRAMES; i++) ball.roll[i] = ball.roll[i - 1] + (ball.a[i] - ball.a[i - 1])
  return { ball, boys }
}

/** Light brown to dark brown. */
const SKINS = [0.1, 0.55, 0.3, 0.85, 0.45, 0.7, 0.2, 0.95, 0.6, 0.38]
type Job =
  | { kind: 'loop'; loop: Loop; from: number; pace: number; floor: number; aside?: number; chat?: number; read?: number }
  | { kind: 'rail'; x: number; z: number; floor: number; wave?: number; rain?: number }
  | { kind: 'edge'; x: number; z: number; wave: number }
  | { kind: 'bell' }
  | { kind: 'play'; n: number }
  | { kind: 'watch'; a: number; b: number; wave: number }
  | { kind: 'desk'; x: number; z: number; floor: number; room: number }
interface Boy { body: number; size: number; skin: number; bag: number; book: number; seed: number; job: Job; spans: [number, number, number, number][]; late: number }

/** Day one, day two: [from, out, back, gone] in p. The third row is an evening at the desks. */
const DAY1: [number, number, number, number] = [0.2488, 0.2528, 0.2715, 0.2755], DAY2: [number, number, number, number] = [0.2965, 0.3005, 0.3135, 0.3175]
const GAME: [number, number, number, number] = [0.2965, 0.3015, 0.3145, 0.3195]
const NIGHT1: [number, number, number, number] = [0.27, 0.276, 0.2935, 0.2945], NIGHT2: [number, number, number, number] = [0.3135, 0.318, 0.34, 0.341]
const OPEN = 0.24, SHUT = 0.336
const LONG1: [number, number, number, number] = [0.2488, 0.2528, 0.2865, 0.29], LONG2: [number, number, number, number] = [0.2965, 0.3005, 0.34, 0.341]
/** Where the ball game is: an angle on the second lap. */
const FIELD = 2.72, DOOR = 1.98
/** Where the garden wall opens, in front of the main door. */
const GAP = 3.4

const skinGlsl = /* glsl */ `
  uniform highp sampler2D uBones; uniform float uRow; attribute vec3 bone, pull; attribute float part; attribute vec4 look;
  mat4 boneAt(float b) {
    ivec2 at = ivec2(int(b + .5) * 3, int(uRow + .5) + gl_InstanceID);
    vec4 r0 = texelFetch(uBones, at, 0), r1 = texelFetch(uBones, at + ivec2(1, 0), 0), r2 = texelFetch(uBones, at + ivec2(2, 0), 0);
    return mat4(vec4(r0.x, r1.x, r2.x, 0.), vec4(r0.y, r1.y, r2.y, 0.), vec4(r0.z, r1.z, r2.z, 0.), vec4(r0.w, r1.w, r2.w, 1.));
  }`
const placeGlsl = /* glsl */ `
  vec3 transformed = (posed * vec4(position, 1.)).xyz;
  if ((part > 2.5 && part < 3.5 && look.y < 0.) || (part > 3.5 && look.z < 0.)) transformed = vec3(0.);`
const poseGlsl = 'mat4 posed = boneAt(bone.x) * pull.x; if (pull.y > .004) posed += boneAt(bone.y) * pull.y; if (pull.z > .004) posed += boneAt(bone.z) * pull.z;'

/** The boys of the school, on the planet but placed by the building. */
export function students(planet: Group, T: number, building: Object3D, rooms: { lit: Float32Array; ring(p: number, time: number): number }) {
  const table = new Float32Array(WIDE * 4 * SLOTS * bodies.length)
  const bones = new DataTexture(table, WIDE, SLOTS * bodies.length, RGBAFormat, FloatType)
  bones.minFilter = bones.magFilter = NearestFilter
  const meshes = bodies.map((b, i) => {
    const uniforms = { uBones: { value: bones }, uRow: { value: i * SLOTS } }
    const m = new MeshLambertMaterial()
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${skinGlsl}\nattribute vec3 tone; varying vec3 vTone; varying vec2 vWarm; varying float vFlesh;`)
        .replace('#include <beginnormal_vertex>', `${poseGlsl}\nvec3 objectNormal = mat3(posed) * normal;`)
        .replace('#include <begin_vertex>', /* glsl */ `${placeGlsl}
          vTone = pow(tone, vec3(2.2)); vFlesh = 0.;
          if (part < .5) { vTone *= mix(vec3(.285, .142, .080), vec3(.560, .318, .200), look.x); vFlesh = 1.; }
          else if (part > 3.5) vTone *= look.z < .25 ? vec3(.36, .045, .035) : look.z < .5 ? vec3(.05, .13, .30) : look.z < .75 ? vec3(.48, .33, .16) : vec3(.05, .20, .10);
          else if (part > 2.5) vTone *= look.y < .2 ? vec3(.022, .036, .095) : look.y < .4 ? vec3(.13, .018, .022) : look.y < .6 ? vec3(.052, .064, .032) : look.y < .8 ? vec3(.034, .034, .038) : vec3(.030, .110, .165);
          vWarm = vec2(look.w, objectNormal.y);`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying vec2 vWarm; varying float vFlesh;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;')
        .replace('#include <opaque_fragment>', /* glsl */ `
          { // The same soft rim as on him, and the light of a lamp overhead after dark.
            float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
            outgoingLight += vTone * (vec3(.42, .36, .34) + vec3(.12, .0, -.04) * vFlesh) * pow(rim, 2.4) * uDay + vTone * uDay * (.05 + vec3(.15, .06, .02) * vFlesh);
            outgoingLight += vTone * vec3(1.22, .82, .46) * vWarm.x * (.42 + .58 * smoothstep(-.7, 1., vWarm.y));
          }
          #include <opaque_fragment>`)
        .replace('#include <common>', '#include <common>\nuniform float uDay;')
      s.uniforms.uDay = day
    }
    m.customProgramCacheKey = () => 'student'
    const mesh = new InstancedMesh(b.geometry.clone(), m, SLOTS)
    mesh.geometry.setAttribute('look', new InstancedBufferAttribute(new Float32Array(SLOTS * 4), 4).setUsage(DynamicDrawUsage))
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    // Only the boys on the ground throw a shadow: they fill the first places.
    const depth = new MeshDepthMaterial()
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${skinGlsl}`).replace('#include <begin_vertex>', `${poseGlsl}\n${placeGlsl}`)
    }
    depth.customProgramCacheKey = () => 'student-depth'
    mesh.customDepthMaterial = depth
    mesh.castShadow = true
    let all = 0
    mesh.onBeforeShadow = () => { all = mesh.count; mesh.count = mesh.userData.ground }
    mesh.onAfterShadow = () => { mesh.count = all }
    lighten(mesh, { cells: [0.01, 0.018, 0.032], place: BY, apart: 'bone' })
    planet.add(mesh)
    return mesh
  })
  const day = { value: 1 }

  // Soft contact under the feet, for those on the ground.
  const spot = document.createElement('canvas')
  spot.width = spot.height = 32
  const c = spot.getContext('2d')!, fade = c.createRadialGradient(16, 16, 1, 16, 16, 16)
  fade.addColorStop(0, 'rgba(0,0,0,.75)'); fade.addColorStop(0.5, 'rgba(0,0,0,.36)'); fade.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = fade; c.fillRect(0, 0, 32, 32)
  const pads = new InstancedMesh(new CircleGeometry(0.27, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(spot), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 24)
  pads.frustumCulled = false
  planet.add(pads)

  const game = kickabout()
  const leather = new IcosahedronGeometry(0.1, 3), patches: number[] = [], P = new IcosahedronGeometry(1, 0).attributes.position
  for (let i = 0; i < leather.attributes.position.count; i += 3) {
    v1.set(0, 0, 0)
    for (let k = 0; k < 3; k++) v1.add(v2.fromBufferAttribute(leather.attributes.position, i + k))
    v1.normalize()
    let best = 0
    for (let k = 0; k < P.count; k++) best = Math.max(best, v1.dot(v2.fromBufferAttribute(P, k)))
    const t = best > 0.93 ? 0.03 : 0.74
    for (let k = 0; k < 3; k++) patches.push(t, t, t)
  }
  leather.setAttribute('color', new BufferAttribute(new Float32Array(patches), 3))
  leather.setAttribute('normal', new BufferAttribute(Float32Array.from(leather.attributes.position.array, (v) => v * 10), 3))
  const ball = new Mesh(leather, new MeshLambertMaterial({ vertexColors: true }))
  ball.castShadow = true
  planet.add(ball)

  // Who does what. Each boy keeps his size, colour and pace.
  const r = seeded(77)
  const upstairs = new Loop([[-3.95, 0.33], [3.95, 0.33], [3.95, 0.75], [-3.95, 0.75]], 0.22), downstairs = new Loop([[-3.9, 0.38], [3.9, 0.38], [3.9, 0.82], [-3.9, 0.82]], 0.21)
  const yard = new Loop([[0.08, 1.32], [0.08, 3.45], [0.7, 4.3], [2.3, 4.46], [4.0, 4.5], [4.0, 3.8], [2.2, 3.75], [1.0, 3.72], [0.5, 3.1], [0.5, 1.32]], 0.36)
  const boys: Boy[] = []
  const add = (job: Job, spans: Boy['spans'], o: Partial<Boy> = {}) => {
    const n = boys.length, body = o.body ?? [1, 0, 2, 1, 2, 0][n % 6]
    boys.push({ body, size: ([1.17, 1.27, 1.36][body] * lerp(0.965, 1.035, r())) / bodies[body].tall, skin: SKINS[n % SKINS.length], bag: -1, book: -1, seed: r() * 10, late: r(), job, spans, ...o })
  }
  const both = [DAY1, DAY2]
  // Along the upper veranda: three together, two the other way, one with books on his own.
  for (const [from, body, book, late] of [[0, 1, -1, 1], [0.62, 2, 0.1, 0.45], [1.3, 0, -1, 0], [8.4, 2, -1, 0.75], [9.05, 1, 0.6, 0.1], [12.6, 0, 0.3, 0.3]]) add({ kind: 'loop', loop: upstairs, from, pace: 0.86, floor: 1, chat: from < 1 ? 1 : from > 8 && from < 9 ? 1 : 0 }, both, { body, book, late, bag: from === 1.3 ? 0.1 : from === 8.4 ? 0.5 : -1 })
  // Three of those at the railing stay out until the lights go, and watch the rain.
  for (const [x, body, w, late] of [[-2.78, 2, 0, 0], [-1.17, 1, 1, 1], [-0.76, 0, 0, 1], [1.86, 1, 0, 1], [2.95, 2, 1, 0], [3.98, 0, 0, 0]]) add({ kind: 'rail', x, z: 1.12, floor: 1, wave: w, rain: late * (1 + w) }, late ? [LONG1, LONG2] : both, { body, late: (x + 4) / 8 })
  // One learns his lesson walking up and down.
  add({ kind: 'loop', loop: upstairs, from: 3.1, pace: 0.55, floor: 1, read: 1 }, [[0.2705, 0.2745, 0.2865, 0.29], [0.3125, 0.3165, 0.34, 0.341]], { body: 2, book: 0.1 })
  for (const [from, body] of [[1.2, 1], [1.85, 0], [9.3, 2]]) add({ kind: 'loop', loop: downstairs, from, pace: 0.82, floor: 0, chat: from < 1.5 ? 1 : 0 }, [[0.2488, 0.2528, 0.258, 0.2615]], { body, bag: from > 9 ? 0.7 : -1, book: body ? -1 : 0.3 })
  for (const [from, aside, body, bag, late] of [[2.2, 0.05, 0, 0.1, 0.9], [2.68, -0.09, 1, 0.5, 0.65], [8.6, 0, 2, -1, 0], [9.35, 0.05, 1, 0.9, 0.45]]) add({ kind: 'loop', loop: yard, from, pace: 0.9, floor: -1, aside, chat: aside < 0 ? 1 : 0 }, [DAY1], { body, bag, late, book: bag < 0 ? 0.6 : -1 })
  add({ kind: 'edge', x: -0.98, z: 3.72, wave: 0 }, [DAY1], { body: 0, bag: 0.9, late: 0.05 })
  add({ kind: 'edge', x: -1.42, z: 3.86, wave: 1 }, [DAY1], { body: 2, late: 0.3 })
  add({ kind: 'bell' }, [[0.2455, 0.2475, 0.262, 0.265]], { body: 0 })
  for (let n = 0; n < 6; n++) add({ kind: 'play', n }, [GAME], { body: [1, 2, 0, 1, 0, 2][n], late: [0.45, 0.15, 0, 0.6, 0.75, 0.3][n] })
  add({ kind: 'watch', a: -2.75, b: 1.3, wave: 1 }, [GAME], { body: 0, bag: 0.1, late: 0.88 })
  add({ kind: 'watch', a: -3.2, b: 1.42, wave: 0 }, [GAME], { body: 1, book: 0.1, late: 1 })
  for (const [i, x] of [-3.91, -1.955, -0.978, 0.978, 1.955, 3.91].entries()) for (const [n, dx] of [[0, -0.13], [1, 0.17]]) add({ kind: 'desk', x: x + dx, z: -0.12 - 0.12 * ((i + n) % 2), floor: 1, room: 3 + (i >> 1) }, [NIGHT1, NIGHT2], { body: [0, 1, 1, 2, 0][(i * 2 + n) % 5] })

  const here: Spot = { x: 0, z: 0, face: 0 }
  const m = new Matrix4(), local = new Matrix4(), turnTo = new Quaternion(), upright = new Quaternion(), place = new Vector3(), n = new Vector3(), size = new Vector3(), him = new Vector3(), back = new Matrix4()
  const FLOOR = [0.145, 1.925], DOORS = [-2.93, 0, 2.93]
  const used = bodies.map(() => 0)

  /** Height of the ground under a point of the building's own plan. */
  const ground = (x: number, z: number, R: number) => {
    place.set(x, 0, z).applyMatrix4(building.matrix)
    n.copy(place).normalize()
    return R * (1 + heightAt(n)) - place.length()
  }
  /** The same point measured along the road from the middle of the ball game. */
  const seat = (x: number, z: number, R: number): [number, number] => {
    n.set(x, 0, z).applyMatrix4(building.matrix).normalize()
    const l = -roadDistance(n)
    return [(Math.atan2(-n.z, n.y) - FIELD) * R * Math.cos(l), l * R]
  }
  /** Lamp light that reaches a boy on the veranda. */
  const lamp = (x: number, floor: number) => { let s = 0; for (let i = 0; i < LAMPS.length; i++) s += rooms.lit[ROOMS + floor * LAMPS.length + i] / (1 + 1.6 * (x - LAMPS[i]) ** 2); return Math.min(1, s) }

  return {
    update(p: number, R: number, time: number) {
      const on = p > OPEN && p < SHUT && building.visible
      for (const o of [...meshes, pads, ball]) o.visible = on
      if (!on) return
      building.updateMatrix()
      back.copy(building.matrix).invert()
      him.copy(frame(theta(p)).up).multiplyScalar(R + 0.9).applyMatrix4(back)
      day.value = clamp((light.sun.value.r + light.sky.value.b) * 0.3, 0.05, 1)
      used.fill(0)
      let pad = 0
      const ringing = rooms.ring(p, time)

      for (const pass of [0, 1]) {
        if (pass) meshes.forEach((o, i) => (o.userData.ground = used[i]))
        for (const b of boys) {
          const k = b.job.kind, low = k === 'play' || k === 'watch' || k === 'edge' || k === 'bell' || (k === 'loop' && b.job.floor < 0)
          if (low === !!pass) continue
          let out = 0, going = 1
          for (const [a, o, c, e] of b.spans) {
            const late = b.late * 0.0028, w = clamp(Math.min((p - a - late) / (o - a), (e + late - p) / (e - c)))
            if (w > out) { out = w; going = p > (o + c) / 2 ? -1 : 1 }
          }
          if (out <= 0.002 || used[b.body] >= SLOTS) continue
          const s = b.size
          rest()
          let warm = 0, high = 0, onField = false, onGround = false
          if (b.job.kind === 'desk') {
            const { x, z, floor, room } = b.job
            warm = rooms.lit[room] * 0.32
            if (warm < 0.013) continue
            here.x = x; here.z = z; here.face = 0.22 * Math.sin(b.seed * 3)
            // Bent over a book; now and then one looks up or turns a page.
            const look = smooth(0.86, 0.97, Math.sin(time * 0.31 + b.seed * 2)), page = smooth(0.9, 0.99, Math.sin(time * 0.47 + b.seed))
            pose.sit = 1
            pose.drop = bodies[b.body].joints[PELVIS].y - 0.58 / s
            pose.lean = lerp(19, 6, look) + Math.sin(time * 1.3 + b.seed) * 0.6
            pose.nod = lerp(30, 2, look)
            pose.yaw = lerp(6 * Math.sin(time * 0.8 + b.seed), 30 * Math.sin(b.seed * 7), look)
            const write = Math.sin(time * 5.2 + b.seed) * 0.012
            pose.arms[0].hold = pose.arms[1].hold = 1
            pose.arms[0].reach.set(0.15, 0.78 / s, 0.24); pose.arms[1].reach.set(-0.12 + write + 0.16 * page, 0.78 / s + 0.05 * page, 0.25 + write * 0.6)
            high = FLOOR[floor]
          } else if (b.job.kind === 'play' || b.job.kind === 'watch') {
            onField = true
            const { ball: B } = game, t = (((time % ROUND) + ROUND) % ROUND) / ROUND * FRAMES, i = Math.floor(t) % FRAMES, e = t - Math.floor(t), o = (i + 1) % FRAMES
            const ba = lerp(B.a[i], B.a[o], e), bb = lerp(B.b[i], B.b[o], e)
            let a: number, l: number, u = 0, v = 0, stride = 0.9
            if (b.job.kind === 'play') {
              const w = game.boys[b.job.n]
              a = lerp(w.a[i], w.a[o], e); l = lerp(w.b[i], w.b[o], e); here.face = lerp(w.face[i], o ? w.face[o] : near(w.face[i], w.face[0]), e)
              u = lerp(w.step[i], w.step[i + 1], e); v = lerp(w.pace[i], w.pace[o], e); stride = w.long[i]
            } else {
              a = b.job.a; l = b.job.b
              // Turned to the game until he comes by.
              const hisA = (theta(p) - T - (FIELD - DOOR)) * R
              here.face = lerp(Math.atan2(-(bb - l), -(ba - a)), near(Math.atan2(-(bb - l), -(ba - a)), Math.atan2(l, -(hisA - a))), b.job.wave ? window4(p, 0.3015, 0.3035, 0.3095, 0.312) : 0)
            }
            const eyes = Math.atan2(-(bb - l), -(ba - a))
            const far = clamp((1 - out) / 0.72)
            if (out < 0.28) {
              // Out of the main door and through the gap in the wall.
              onField = false
              const t = out / 0.28, side = (b.late - 0.5) * 0.7
              here.x = side * t; here.z = lerp(0.05, GAP, t); here.face = going > 0 ? 0 : Math.PI
              gait((here.z / 1.5) * going, 1.5 / s, 2.2)
            } else {
              if (far > 0.001) {
                // From the gate of the building along the road, and back the same way.
                const [a0, l0] = seat((b.late - 0.5) * 0.7, GAP, R), d = Math.hypot(a - a0, l - l0) * far
                here.face = near(here.face, going > 0 ? Math.atan2(-(l - l0), -(a - a0)) : Math.atan2(l - l0, a - a0)) * smooth(0, 0.08, far) + here.face * (1 - smooth(0, 0.08, far))
                a = lerp(a, a0, far); l = lerp(l, l0, far)
                u += (d / 1.7) * -going; v = lerp(v, 2.7, smooth(0, 0.08, far)); stride = lerp(stride, 1.7, smooth(0, 0.08, far))
              }
              here.x = a; here.z = l
              if (v > 0.12) gait(u, stride / s, v / s, smooth(0.12, 0.45, v)); else stand(time, b.seed)
              pose.yaw = clamp((near(here.face, eyes) - here.face) / rad, -65, 65) * (1 - far)
              pose.chest = pose.yaw * 0.25
              pose.nod = 9 * (1 - far)
              if (b.job.kind === 'play' && far < 0.02) {
                const w = b.job.n
                for (const kick of PASSES) if (kick.who === w) {
                  // The leg goes back, through the ball, and up after it.
                  const tk = ((time - kick.gone + ROUND * 100.5) % ROUND) - ROUND / 2
                  const act = window4(tk, -0.42, -0.2, 0.16, 0.5)
                  if (act <= 0) continue
                  const f = pose.feet[1], swing = smooth(-0.13, 0.13, tk)
                  f.z = lerp(f.z, lerp(-0.3, 0.42, swing) / s, act); f.y = lerp(f.y, (0.05 + 0.16 * Math.abs(swing - 0.45) * 2 * (swing > 0.45 ? 1.15 : 0.7)) / s, act); f.pitch = lerp(f.pitch, lerp(48, 18, swing), act)
                  pose.feet[0].z = lerp(pose.feet[0].z, 0.03, act); pose.feet[0].y *= 1 - act; pose.feet[0].pitch *= 1 - act
                  pose.lean = lerp(pose.lean, lerp(9, -7, swing), act); pose.drop = lerp(pose.drop, 0.035, act); pose.twist = lerp(pose.twist, lerp(-16, 14, swing), act)
                  pose.arms[0].swing = lerp(pose.arms[0].swing, lerp(-28, 46, swing), act); pose.arms[0].out = lerp(pose.arms[0].out, 34, act); pose.arms[1].swing = lerp(pose.arms[1].swing, lerp(20, -34, swing), act); pose.arms[1].out = lerp(pose.arms[1].out, 26, act)
                }
                // An arm goes up for the ball now and then.
                if (w === 2 || w === 4) wave(0, 0.8 * window4(((time + w * 1.7) % 6), 0.3, 0.7, 1.4, 1.9) * (1 - smooth(1.2, 2, v)), time, 7)
              }
              if (b.job.kind === 'watch') {
                if (b.job.wave) wave(1, window4(p, 0.302, 0.304, 0.3095, 0.3115) * (1 - far), time, 8.2)
                else { pose.arms[0].hold = pose.arms[1].hold = 0.96 * (1 - far); pose.arms[0].reach.set(0.1, 0.62 * bodies[b.body].tall, 0.17); pose.arms[1].reach.set(-0.11, 0.6 * bodies[b.body].tall, 0.18) }
              }
            }
          } else {
            // Somewhere by the building: a place, and a way to it from a door.
            let u = 0, v = 0, floor = -1
            const far = 1 - out, stride = 0.88
            if (b.job.kind === 'loop') {
              const { loop, from, pace, aside = 0 } = b.job
              floor = b.job.floor
              const s0 = from + pace * time
              loop.read(s0, here)
              if (aside) { here.x += Math.cos(here.face) * aside; here.z -= Math.sin(here.face) * aside }
              u = s0 / stride; v = pace
              if (b.job.chat) { pose.yaw = 34 * smooth(-0.2, 0.6, Math.sin(time * 0.5 + b.seed)) }
            } else if (b.job.kind === 'bell') { here.x = -0.45; here.z = 2.13; here.face = Math.PI / 2 }
            else { here.x = b.job.x; here.z = b.job.z; here.face = 0; if (b.job.kind === 'rail') floor = b.job.floor }
            const his = Math.atan2(him.x - here.x, him.z - here.z)
            if (k === 'edge') here.face = clamp(his, -1.25, 1.35)
            let walking = k === 'loop' ? 1 : 0
            if (far > 0.001) {
              const door = floor === 1 ? DOORS.reduce((a, d) => (Math.abs(d - here.x) < Math.abs(a - here.x) ? d : a)) : 0, turned = smooth(0, 0.1, far)
              // Those outside the wall go through the gap in it.
              const viaX = 0.1 + (b.late - 0.5) * 0.7, viaZ = GAP, over = floor < 0 && here.z > viaZ, d1 = over ? Math.hypot(viaX - door, viaZ - 0.05) : 0, d2 = over ? Math.hypot(here.x - viaX, here.z - viaZ) : Math.hypot(here.x - door, here.z - 0.05)
              const left = (d1 + d2) * out
              let x: number, z: number, dx: number, dz: number
              if (over && left < d1) { const t = left / d1; x = lerp(door, viaX, t); z = lerp(0.05, viaZ, t); dx = viaX - door; dz = viaZ } else if (over) { const t = (left - d1) / d2; x = lerp(viaX, here.x, t); z = lerp(viaZ, here.z, t); dx = here.x - viaX; dz = here.z - viaZ } else { x = lerp(door, here.x, out); z = lerp(0.05, here.z, out); dx = here.x - door; dz = here.z - 0.05 }
              here.face = lerp(here.face, near(here.face, Math.atan2(dx * going, dz * going)), turned)
              here.x = x; here.z = z
              u -= ((d1 + d2) * far * going) / stride; walking = Math.max(walking, turned); v = lerp(v, 1.15, turned)
            }
            if (walking > 0.01) gait(u, stride / s, v / s, walking); else stand(time, b.seed)
            if (b.job.kind === 'loop') { if (!far && !b.job.chat) pose.yaw = 8 * Math.sin(time * 0.7 + b.seed * 3); pose.chest = pose.yaw * 0.15 }
            const calm = 1 - smooth(0, 0.1, far)
            if (b.job.kind === 'rail' || b.job.kind === 'edge') {
              // They follow him along the road with their heads and shoulders.
              const see = clamp((near(here.face, his) - here.face) / rad, -78, 78) * calm, close = smooth(9.5, 5.5, Math.abs(him.x - here.x))
              pose.yaw = lerp(26 * Math.sin(time * 0.35 + b.seed * 4), see, close)
              pose.chest = pose.yaw * 0.42
              if (b.job.kind === 'rail') {
                const lean = calm * (0.8 + 0.2 * Math.sin(b.seed * 9)), H = (0.545 / s), far_ = (1.4 - here.z) / s
                pose.lean = 20 * lean; pose.nod = 6 * calm; pose.feet[0].z = -0.06; pose.feet[1].z = 0.03
                for (const i of [0, 1]) { pose.arms[i].hold = lean; pose.arms[i].reach.set((i ? -1 : 1) * 0.17, H + 0.02, far_) }
                const up = b.job.wave ? window4(him.x - here.x, -4.2, -3, 1.9, 3.1) * calm : 0
                pose.arms[1].hold *= 1 - up
                pose.lean -= 9 * up
                wave(1, up, time, 7.4 + b.seed * 0.2)
                // A hand held out to feel the rain, palm up.
                const wet = (b.job.rain ? window4(p, 0.279, 0.282, 0.2855, 0.287) : 0) * calm * (b.job.rain === 1 ? 1 : 0)
                if (wet > 0.01) { const a = pose.arms[1]; a.reach.lerp(v1.set(-0.13, (1.0 + 0.02 * Math.sin(time * 1.7)) / s, (1.78 - here.z) / s), wet); pose.nod = lerp(pose.nod, -8, wet); pose.yaw = lerp(pose.yaw, -14 + 6 * Math.sin(time * 0.6), wet) }
              } else { pose.nod = 3; wave(b.job.wave ? 1 : 0, window4(him.x - here.x, -3.6, -2.2, b.job.wave ? 2.2 : 0.8, b.job.wave ? 3.6 : 2) * calm, time, 7 + b.seed * 0.25) }
            }
            if (b.job.kind === 'bell') {
              // The rope runs through his hands with the bell.
              const pull = ringing * 0.055
              for (const i of [0, 1]) { pose.arms[i].hold = calm; pose.arms[i].reach.set(i ? -0.02 : 0.03, (0.98 + pull + i * 0.075) / s, 0.28 / s) }
              pose.lean = 4 - ringing * 7; pose.nod = -14 * calm; pose.drop += 0.03 - ringing * 0.03
            }
            if (b.job.kind === 'loop' && b.job.read) {
              // The book open in front of him, one finger on the line.
              const a = pose.arms
              a[0].swing = 24; a[0].bend = 82; a[0].out = 4; a[0].twist = READ; a[0].turn = -8
              a[1].hold = 1; a[1].reach.set(0.02 + 0.03 * Math.sin(time * 1.1), 0.98 / s, 0.3 / s)
              pose.nod = 20; pose.yaw = 5 * Math.sin(time * 1.1)
            } else if (b.book >= 0 && k === 'loop') { pose.arms[0].swing *= 0.3; pose.arms[0].bend = 10; pose.arms[0].out = 9 }
            // Off the ground, onto the red plinth, up one step.
            if (floor < 0) onGround = true; else { high = FLOOR[floor]; warm = lamp(here.x, floor) }
          }
          if ((k === 'play' || k === 'watch') && !onField) onGround = true
          if (onGround) high = lerp(FLOOR[0], ground(here.x, here.z, R), smooth(1.55, 2.0, here.z))

          // Where that is on the planet.
          const i = used[b.body]++, mesh = meshes[b.body], wide = 0.96 + 0.09 * ((b.seed * 7.3) % 1)
          size.set(s * wide, s, s * wide)
          if (onField) {
            const at = T + (FIELD - DOOR) + here.x / (R * Math.cos(here.z / R)), f = frame(at, -here.z / R)
            place.copy(f.up).multiplyScalar(R * (1 + heightAt(normalAt(at, -here.z / R, n))))
            m.compose(place, upright.copy(f.quaternion).multiply(turnTo.setFromAxisAngle(Y, here.face)), size)
          } else {
            m.compose(place.set(here.x, high, here.z), turnTo.setFromAxisAngle(Y, here.face), size)
            m.premultiply(building.matrix)
            if (!pass) {
              // On open ground he stands as straight as the ground does, not as the wall.
              const up = v1.setFromMatrixColumn(m, 1).normalize(), want = v2.setFromMatrixPosition(m).normalize(), straight = smooth(1.7, 2.6, here.z)
              place.setFromMatrixPosition(m); upright.setFromUnitVectors(up, want); turnTo.identity().slerp(upright, straight)
              m.setPosition(0, 0, 0).premultiply(local.makeRotationFromQuaternion(turnTo)).setPosition(place)
            }
          }
          mesh.setMatrixAt(i, m)
          ;(mesh.geometry.attributes.look as InstancedBufferAttribute).setXYZW(i, b.skin, b.bag, b.book, warm)
          bend(bodies[b.body], table, (b.body * SLOTS + i) * WIDE * 4)
          if (!pass && pad < 24) pads.setMatrixAt(pad++, m)
        }
      }
      meshes.forEach((o, i) => { o.count = used[i]; o.visible = used[i] > 0; o.instanceMatrix.needsUpdate = true; o.geometry.attributes.look.needsUpdate = true })
      bones.needsUpdate = true
      pads.count = pad
      pads.visible = pad > 0
      pads.instanceMatrix.needsUpdate = true
      ;(pads.material as Material).opacity = 0.35 + 0.5 * day.value

      const fun = window4(p, GAME[0] + 0.0022, GAME[1], GAME[2], GAME[3] - 0.002)
      ball.visible = fun > 0.02
      if (ball.visible) {
        const B = game.ball, t = (((time % ROUND) + ROUND) % ROUND) / ROUND * FRAMES, i = Math.floor(t) % FRAMES, o = (i + 1) % FRAMES, e = t - Math.floor(t)
        // It comes and goes under the arm of the first boy, so to speak: along the same way as they do.
        const [a0, l0] = seat(0, GAP, R), a = lerp(a0, lerp(B.a[i], B.a[o], e), fun), l = lerp(l0, lerp(B.b[i], B.b[o], e), fun)
        const at = T + (FIELD - DOOR) + a / (R * Math.cos(l / R)), f = frame(at, -l / R)
        ball.position.copy(f.up).multiplyScalar(R * (1 + heightAt(normalAt(at, -l / R, n))) + 0.1 + lerp(B.up[i], B.up[o], e))
        ball.quaternion.copy(f.quaternion).multiply(turnTo.setFromAxisAngle(X, -a / 0.1))
      }
    },
  }
}
