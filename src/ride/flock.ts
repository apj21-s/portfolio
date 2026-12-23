import { BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, SphereGeometry, Vector3 } from 'three'
import { clamp, lerp, smooth } from './track'

/** Seven white egrets, the birds that follow the plough all over Bengal. They fly beside him during the leap. */
const COUNT = 7
/** Where the wing bends, and how far it reaches, in metres from the shoulder. */
const WRIST = 0.24, TIP = 0.62

function egret() {
  const at: number[] = [], normal: number[] = [], color: number[] = [], wing: number[] = []
  const v = new Vector3(), n = new Vector3(), c = new Color()
  const part = (g: BufferGeometry, tone: number, place: Matrix4) => {
    const f = g.index ? g.toNonIndexed() : g
    c.set(tone)
    for (let i = 0; i < f.attributes.position.count; i++) {
      v.fromBufferAttribute(f.attributes.position as BufferAttribute, i).applyMatrix4(place)
      n.fromBufferAttribute(f.attributes.normal as BufferAttribute, i).transformDirection(place)
      at.push(v.x, v.y, v.z); normal.push(n.x, n.y, n.z); color.push(c.r, c.g, c.b); wing.push(0)
    }
  }
  const put = (p: [number, number, number], r: [number, number, number], s: [number, number, number]) => new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(...s))
  // He faces -z, and so do they. The neck is folded back in flight, the legs trail behind.
  part(new SphereGeometry(1, 12, 9), 0xf6f3ea, put([0, 0, 0.02], [0.06, 0, 0], [0.075, 0.07, 0.24]))
  part(new SphereGeometry(1, 9, 7), 0xf6f3ea, put([0, -0.012, -0.21], [-0.25, 0, 0], [0.036, 0.055, 0.075]))
  part(new SphereGeometry(1, 9, 7), 0xfaf8f0, put([0, 0.035, -0.275], [0, 0, 0], [0.03, 0.031, 0.05]))
  part(new ConeGeometry(0.011, 0.1, 6), 0xd9a033, put([0, 0.03, -0.365], [-Math.PI / 2, 0, 0], [1, 1, 1]))
  part(new ConeGeometry(0.06, 0.16, 7), 0xf1eee4, put([0, 0.005, 0.28], [Math.PI / 2, 0, 0], [1, 1, 0.3]))
  for (const s of [-1, 1]) part(new ConeGeometry(0.009, 0.3, 5), 0x2b2a28, put([s * 0.016, -0.02, 0.42], [Math.PI / 2, 0, 0], [1, 1, 1]))
  // Each wing is a sheet: broad at the arm, fingered and swept back at the hand. `wing` is the signed distance from the shoulder.
  const N = 9
  const edge = (u: number) => {
    const t = u / TIP
    return { lead: -0.10 - 0.05 * Math.sin(Math.min(1, t / 0.42) * Math.PI * 0.5) + 0.20 * Math.max(0, t - 0.42) ** 1.4, chord: 0.235 * (1 - 0.18 * t) * Math.sqrt(Math.max(0.015, 1 - t ** 3.2)) }
  }
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
    const p = (a: number, b: number): [number, number, number, number] => {
      const u = (a / N) * TIP, { lead, chord } = edge(u), q = b / 3
      return [s * (0.035 + u), 0.028 + 0.028 * Math.sin(q * Math.PI) * (1 - u / TIP), lead + chord * q, s * Math.max(1e-4, u)]
    }
    const [A, B, C, D] = [p(i, k), p(i + 1, k), p(i, k + 1), p(i + 1, k + 1)]
    for (const q of s > 0 ? [A, C, B, B, C, D] : [A, B, C, B, D, C]) {
      at.push(q[0], q[1], q[2]); normal.push(0, 1, 0); wing.push(q[3])
      c.set(0xfbf9f2).multiplyScalar(k === 2 ? 0.95 : 1); color.push(c.r, c.g, c.b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.setAttribute('wing', new BufferAttribute(new Float32Array(wing), 1))
  g.setAttribute('beat', new InstancedBufferAttribute(new Float32Array(Array.from({ length: COUNT }, (_, i) => (i * 2.39) % 6.283)), 1))
  return g
}

export function createFlock() {
  const clock = { value: 0 }
  const feathers = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.1 })
  feathers.onBeforeCompile = (p) => {
    p.uniforms.uClock = clock
    p.vertexShader = p.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute float wing, beat; uniform float uClock;
        /** A slow, deep beat; the hand of the wing follows the arm a little later. */
        vec2 stroke() { float t = uClock * 7.2 + beat, a = .52 * sin(t) + .10; return vec2(a, a * .55 + .50 * sin(t - 1.05)); }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `vec2 lift = stroke(); float reach = abs(wing), hand = smoothstep(${(WRIST * 0.7).toFixed(3)}, ${(WRIST * 1.3).toFixed(3)}, reach), way = sign(wing), slope = mix(lift.x, lift.y, hand);
        vec3 objectNormal = wing == 0. ? normal : normalize(vec3(-way * sin(slope), cos(slope), 0.));`)
      .replace('#include <begin_vertex>', /* glsl */ `vec3 transformed = position;
        if (wing != 0.) {
          float arm = min(reach, ${WRIST.toFixed(3)}), rest = max(0., reach - ${WRIST.toFixed(3)});
          transformed.x = way * (.035 + arm * cos(lift.x) + rest * cos(lift.y));
          transformed.y += arm * sin(lift.x) + rest * sin(lift.y);
        }
        transformed.y -= .035 * sin(uClock * 7.2 + beat);`)
  }
  const birds = new InstancedMesh(egret(), feathers, COUNT)
  birds.frustumCulled = false
  birds.visible = false
  const m = new Matrix4(), at = new Vector3(), turn = new Quaternion(), e = new Euler(), one = new Vector3()
  return {
    birds,
    /** They come from behind him, draw level at the top of the leap and go on ahead. `y` is his height above the road. */
    update(p: number, y: number, time: number) {
      const t = clamp((p - 0.597) / 0.079)
      birds.visible = t > 0 && t < 1
      if (!birds.visible) return
      clock.value = time
      const z = lerp(9.5, -11, t * 0.72 + 0.28 * smooth(0, 1, t))
      for (let i = 0; i < COUNT; i++) {
        // An uneven V: the leader in front, three on the far side, three on the near one.
        const side = i === 0 ? 0 : i % 2 ? 1 : -1, row = Math.ceil(i / 2)
        const sway = Math.sin(time * 0.8 + i * 1.7), climb = Math.sin(time * 0.6 + i * 2.3)
        at.set(-8.2 + side * row * 0.86 + sway * 0.12, y * 0.95 + 4.0 + row * 0.13 * side + ((i * 0.37) % 0.5) + climb * 0.14, z + row * 0.95 + ((i * 0.61) % 0.5) + Math.sin(time * 0.5 + i) * 0.15)
        turn.setFromEuler(e.set(0.05 * climb, 0, 0.12 * sway))
        birds.setMatrixAt(i, m.compose(at, turn, one.setScalar(1 + ((i * 0.29) % 0.18))))
      }
      birds.instanceMatrix.needsUpdate = true
    },
  }
}
