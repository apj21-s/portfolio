import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, Euler, Group, IcosahedronGeometry,
  InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, Quaternion, SphereGeometry, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, VideoTexture, type Texture,
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Kit, paint, seeded, solid } from './kit'
import { heightAt } from './terrain'
import { LAP2, TAU, clamp, frame, lerp, normalAt, radius, smooth, theta, window4 } from './track'

/**
 * His exhibition video: a file under public/ride/, for example 'exhibition.mp4'. It plays on the laptop, without sound.
 * While this is empty the laptop shows a slide about the launcher.
 */
export const EXHIBITION_VIDEO: string = ''

/*
 * The mission model on the exhibition table, from left to right: launch pad, Earth with its orbits, the wire to the Moon.
 * Lengths are those of `table()`, about 2 cm each. Rocket and pad follow ISRO's figures: 43.4 m tall, core 4 m, strap-ons 3.2 m,
 * fairing 5 m wide; the pad's masts and tower are kept shorter than they are. Pages used are in CREDITS.md.
 */
type P3 = [number, number, number]
const LATIN = '"Anek Latin Variable", sans-serif'
const CREAM = '#f3ecda', INKY = '#24476b', PEN = '#b8322b'

/** What happens when, in p. The lander and rover belong to his ride over the Moon, the rest to the table. */
const WHEN = { land: [0.4115, 0.4235], roll: [0.425, 0.44], light: [0.4465, 0.4515], lift: [0.4505, 0.4625], part: [0.4565, 0.4625], fly: [0.4605, 0.476] } as const
const during = (w: readonly [number, number], p: number) => clamp((p - w[0]) / (w[1] - w[0]))
const ease = (t: number) => t * t * (3 - 2 * t)

// ---------------------------------------------------------------- One painted sheet for everything made of paper and card

const W = 2048, H = 1024
type Region = [number, number, number, number]
const SHEET = {
  chart: [0, 0, 720, 580], ground: [0, 592, 420, 380], keys: [432, 592, 420, 250], name: [432, 854, 420, 66],
  orbit: [432, 932, 190, 60], transfer: [632, 932, 230, 60], landing: [872, 932, 210, 60],
  earth: [736, 0, 512, 256], block: [736, 268, 300, 160], foil: [1048, 268, 160, 160], cells: [736, 440, 300, 130], white: [1060, 452, 100, 60],
  core: [1260, 0, 256, 700], strap: [1528, 0, 200, 480], tower: [1740, 0, 128, 640],
} satisfies Record<string, Region>

/** Coast lines as longitude, latitude pairs, simplified from the Blue Marble picture: the side of the Earth with India on it. */
const LAND = [
  [157, 71, 60, 70, 40, 68, 17, 69, 6, 59, 13, 56, 18, 60, 24, 66, 22, 58, 11, 54, -4, 49, -1, 44, -9, 43, -9, 37, -6, 35, -17, 22, -17, 12, -8, 5, 9, 5, 10, 4, 9, -2, 13, -9, 12, -18, 18, -34, 28, -32, 35, -24, 35, -19, 41, -15, 39, -5, 41, -1, 51, 11, 44, 10, 43, 13, 51, 15, 59, 22, 56, 25, 51, 26, 48, 30, 53, 27, 59, 26, 67, 26, 70, 21, 73, 20, 73, 16, 75, 12, 77, 8, 80, 10, 80, 15, 84, 19, 87, 22, 92, 22, 94, 17, 98, 16, 99, 11, 104, 1, 103, 6, 100, 9, 100, 13, 105, 9, 109, 12, 106, 18, 110, 21, 118, 24, 122, 30, 119, 38, 125, 39, 126, 35, 129, 36, 128, 40, 135, 44, 141, 52, 136, 55, 143, 60, 157, 61],
  [114, -22, 118, -35, 131, -31, 140, -38, 149, -37, 153, -26, 145, -15, 142, -12, 140, -17, 130, -12, 121, -20], [132, 0, 138, -8, 148, -10, 139, -2], [118, 6, 109, 1, 110, -3, 116, -4],
  [49, -13, 44, -17, 43, -23, 46, -25], [97, 5, 101, -2, 105, -5, 103, 0], [141, 41, 140, 36, 131, 32, 137, 37], [80, 9, 80, 6, 82, 7], [106, -6, 114, -8, 113, -6], [120, 18, 121, 13, 125, 7, 122, 14],
]
const SEA = [[-5, 36, 10, 38, 20, 37, 34, 35, 33, 31, 20, 31, 11, 34], [33, 28, 38, 21, 43, 13, 40, 15, 35, 23], [28, 42, 34, 45, 41, 42], [48, 45, 54, 45, 54, 37, 49, 38]]

/** Four orbits round the Earth, each one longer: left edge, right edge and half height, seen from the Earth. The board, the wire and the chart paper share it. */
const ORBITS = [0, 1, 2, 3].map((i) => [-2.5 - i * 0.4, 3.4 + i * 1.15, 2.35 + i * 0.5])

const brush = (c: CanvasRenderingContext2D, w: number, h: number, seed: number, dark = 0.05, across = false) => {
  const r = seeded(seed)
  for (let i = 0; i < 70; i++) {
    c.fillStyle = r() < 0.5 ? `rgba(70,60,45,${dark * r()})` : `rgba(255,255,255,${dark * 1.6 * r()})`
    if (across) c.fillRect(r() * w - w * 0.2, r() * h, w * (0.2 + r() * 0.7), 1 + r() * 5)
    else c.fillRect(r() * w, r() * h - h * 0.2, 1 + r() * 5, h * (0.2 + r() * 0.7))
  }
}
/** Masking tape round a tube, torn a little unevenly. */
const band = (c: CanvasRenderingContext2D, w: number, y: number, h: number) => {
  c.fillStyle = '#d8c48f'; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * 0.05) * 1.6 + ((x / 16) % 2)); c.lineTo(w, y + h); c.lineTo(0, y + h + 1); c.fill()
  c.fillStyle = 'rgba(110,84,40,.35)'; c.fillRect(0, y + h - 1, w, 2); c.fillRect(w * 0.62, y, 2, h)
}
const flag = (c: CanvasRenderingContext2D, x: number, y: number, w: number) => {
  const h = w * 0.62
  c.fillStyle = '#e88a2c'; c.fillRect(x, y, w, h / 3)
  c.fillStyle = '#fbfaf4'; c.fillRect(x, y + h / 3, w, h / 3)
  c.fillStyle = '#2f7d4a'; c.fillRect(x, y + (h * 2) / 3, w, h / 3)
  c.strokeStyle = '#2a3f86'; c.lineWidth = Math.max(1.5, w * 0.03); c.beginPath(); c.arc(x + w / 2, y + h / 2, h * 0.12, 0, 7); c.stroke()
}

const pictures: Record<keyof typeof SHEET, (c: CanvasRenderingContext2D, w: number, h: number) => void> = {
  // Chart paper and sketch pens. Same orbits as the wire in front of the board.
  chart(c, w, h) {
    c.fillStyle = '#f2e7c9'; c.fillRect(0, 0, w, h)
    brush(c, w, h, 3, 0.035, true)
    c.strokeStyle = PEN; c.lineWidth = 6; c.strokeRect(20, 20, w - 40, h - 40)
    c.fillStyle = INKY; c.textAlign = 'left'; c.font = `750 58px ${LATIN}`; c.fillText('Orbit, transfer, landing', 50, 100)
    const s = 25, ex = 156, ey = 318, mx = 556, my = 334, mr = 84
    c.lineCap = 'round'; c.strokeStyle = INKY; c.lineWidth = 5
    for (const [a, b, q] of ORBITS) { c.beginPath(); c.ellipse(ex + ((a + b) / 2) * s, ey, ((b - a) / 2) * s, q * s, 0, 0, 7); c.stroke() }
    c.fillStyle = '#3f86b4'; c.beginPath(); c.arc(ex, ey, 40, 0, 7); c.fill()
    c.fillStyle = '#5f9a4c'; c.beginPath(); c.ellipse(ex - 6, ey - 14, 20, 13, 0.5, 0, 7); c.fill(); c.beginPath(); c.moveTo(ex - 6, ey - 8); c.lineTo(ex + 16, ey - 6); c.lineTo(ex + 4, ey + 20); c.fill()
    c.fillStyle = '#b9b2a2'; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill()
    c.fillStyle = '#9c9484'; for (const [x, y, r] of [[-30, 20, 17], [26, 34, 11], [34, -22, 14], [-8, -14, 8], [-46, -20, 9]]) { c.beginPath(); c.arc(mx + x, my + y, r, 0, 7); c.fill() }
    c.strokeStyle = PEN; c.lineWidth = 7; c.setLineDash([20, 15])
    c.beginPath(); c.moveTo(ex + ORBITS[3][1] * s, ey); c.bezierCurveTo(ex + 180, ey - 120, mx - 130, my - 148, mx, my - 122); c.bezierCurveTo(mx + 150, my - 112, mx + 152, my + 96, mx + 40, my + 116); c.stroke(); c.setLineDash([])
    // The lander on top, with its legs out.
    c.fillStyle = '#d99a2b'; c.fillRect(mx - 15, my - mr - 27, 30, 18); c.strokeStyle = INKY; c.lineWidth = 5; for (const q of [-1, 1]) { c.beginPath(); c.moveTo(mx + q * 12, my - mr - 10); c.lineTo(mx + q * 24, my - mr + 6); c.stroke() }
    c.fillStyle = INKY; c.font = `600 46px ${LATIN}`; c.textAlign = 'center'; c.fillText('Earth', ex + 52, 512); c.fillText('Moon', mx, 512)
  },
  // Poster paint on plywood: land, sea, sand, the road from the assembly building.
  ground(c, w, h) {
    c.fillStyle = '#8fa35c'; c.fillRect(0, 0, w, h)
    const r = seeded(21)
    for (let i = 0; i < 500; i++) { c.fillStyle = ['#7d9450', '#9bae68', '#a89f63', '#73894a'][i % 4]; c.globalAlpha = 0.35; c.beginPath(); c.ellipse(r() * w, r() * h, 4 + r() * 16, 3 + r() * 7, r() * 3, 0, 7); c.fill() }
    c.globalAlpha = 1
    c.fillStyle = '#d8c48e'; c.beginPath(); c.moveTo(w, 0); c.lineTo(w * 0.86, 0); c.bezierCurveTo(w * 0.8, h * 0.3, w * 0.9, h * 0.6, w * 0.78, h); c.lineTo(w, h); c.fill()
    c.fillStyle = '#4d93ad'; c.beginPath(); c.moveTo(w, 0); c.lineTo(w * 0.9, 0); c.bezierCurveTo(w * 0.85, h * 0.3, w * 0.95, h * 0.6, w * 0.84, h); c.lineTo(w, h); c.fill()
    c.strokeStyle = '#e9efe6'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.9, 0); c.bezierCurveTo(w * 0.85, h * 0.3, w * 0.95, h * 0.6, w * 0.84, h); c.stroke()
    c.strokeStyle = '#8b8a86'; c.lineWidth = 46; c.beginPath(); c.moveTo(-10, h * 0.92); c.bezierCurveTo(w * 0.2, h * 0.9, w * 0.3, h * 0.7, w * 0.55, h * 0.6); c.stroke()
    c.fillStyle = '#a3a19a'; c.fillRect(w * 0.3, h * 0.22, w * 0.46, h * 0.5)
    c.strokeStyle = '#f2ede0'; c.lineWidth = 4; c.setLineDash([16, 12]); c.beginPath(); c.moveTo(-10, h * 0.92); c.bezierCurveTo(w * 0.2, h * 0.9, w * 0.3, h * 0.7, w * 0.55, h * 0.6); c.stroke(); c.setLineDash([])
    c.strokeRect(w * 0.315, h * 0.235, w * 0.43, h * 0.47)
  },
  keys(c, w, h) {
    c.fillStyle = '#8f9396'; c.fillRect(0, 0, w, h)
    c.fillStyle = '#33373b'; c.fillRect(24, 16, w - 48, 132)
    for (let j = 0; j < 5; j++) for (let i = 0; i < 15; i++) { if (j === 4 && i > 3 && i < 10) continue; c.fillStyle = i % 7 === 3 ? '#575c61' : '#4c5156'; c.fillRect(29 + i * 24.4, 21 + j * 25, 20.5, 20.5) }
    c.fillStyle = '#4c5156'; c.fillRect(29 + 4 * 24.4, 121, 24.4 * 6 - 4, 20.5)
    c.fillStyle = '#7b7f83'; c.fillRect(146, 164, 128, 62); c.strokeStyle = '#686c70'; c.lineWidth = 2; c.strokeRect(146, 164, 128, 62)
    c.fillStyle = '#696d71'; c.fillRect(146, 229, 62, 12); c.fillRect(212, 229, 62, 12)
  },
  name(c, w, h) {
    c.fillStyle = CREAM; c.fillRect(0, 0, w, h)
    c.fillStyle = INKY; c.textAlign = 'center'; c.font = `750 48px ${LATIN}`; c.fillText('GSLV Mk III-M1', w / 2, 50)
  },
  orbit: tag('Orbit'), transfer: tag('Transfer'), landing: tag('Landing'),
  earth(c, w, h) {
    c.fillStyle = '#2f79a8'; c.fillRect(0, 0, w, h)
    brush(c, w, h, 8, 0.09, true)
    const shape = (q: number[], grow: number, colour: string) => {
      c.beginPath(); for (let i = 0; i < q.length; i += 2) c.lineTo(((q[i] + 180) / 360) * w, ((90 - q[i + 1]) / 180) * h); c.closePath()
      c.fillStyle = colour; c.fill(); if (grow) { c.strokeStyle = colour; c.lineWidth = grow; c.lineJoin = 'round'; c.stroke() }
    }
    for (const q of LAND) shape(q, 5, '#7fb6c9')
    for (const q of LAND) shape(q, 1.5, '#6f9a48')
    for (const q of SEA) shape(q, 0, '#2f79a8')
    c.globalAlpha = 0.55; shape([-10, 30, 30, 30, 34, 20, 15, 15, -14, 16], 6, '#d6b875'); shape([38, 30, 56, 24, 50, 17, 44, 16], 4, '#d6b875'); shape([60, 48, 105, 46, 100, 36, 78, 34, 62, 36], 8, '#b9a46a'); shape([118, -22, 128, -30, 140, -30, 142, -20], 6, '#c98a4e'); c.globalAlpha = 1
    c.fillStyle = '#f4f3ea'; c.fillRect(0, 0, w, h * 0.09); c.fillRect(0, h * 0.86, w, h)
  },
  // The launch pedestal: a painted carton, brown where the paint stops.
  block(c, w, h) {
    c.fillStyle = '#efece2'; c.fillRect(0, 0, w, h)
    brush(c, w, h, 5, 0.09)
    c.fillStyle = '#b4452f'; c.fillRect(0, 0, w, 13)
    c.strokeStyle = 'rgba(60,64,70,.55)'; c.lineWidth = 3
    for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo((i * w) / 6, 18); c.lineTo((i * w) / 6, h - 14); c.stroke() }
    c.beginPath(); c.moveTo(0, h * 0.45); c.lineTo(w, h * 0.45); c.stroke()
    c.fillStyle = '#5c6268'; for (let i = 0; i < 6; i++) c.fillRect((i * w) / 6 + 15, h * 0.55, 22, 30)
    c.fillStyle = '#ab8354'; c.fillRect(0, h - 10, w, 10); c.fillRect(0, 0, 4, h); c.fillRect(w - 4, 0, 4, h)
  },
  // Gold sweet-box foil, crumpled and smoothed out again.
  foil(c, w, h) {
    c.fillStyle = '#d9a032'; c.fillRect(0, 0, w, h)
    const r = seeded(14)
    for (let i = 0; i < 230; i++) {
      const x = r() * w, y = r() * h, a = r() * 7, q = 6 + r() * 20
      c.fillStyle = ['rgba(255,232,150,.5)', 'rgba(140,84,16,.42)', 'rgba(255,205,92,.45)', 'rgba(110,66,14,.3)'][i % 4]
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); c.lineTo(x + Math.cos(a + 0.7) * q * 0.7, y + Math.sin(a + 0.7) * q * 0.7); c.fill()
    }
  },
  cells(c, w, h) {
    c.fillStyle = '#d9d3c2'; c.fillRect(0, 0, w, h)
    c.fillStyle = '#20377a'; c.fillRect(6, 6, w - 12, h - 12)
    brush(c, w, h, 6, 0.1)
    c.strokeStyle = '#b8c4e4'; c.lineWidth = 2.5
    for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo((i * w) / 12, 6); c.lineTo((i * w) / 12, h - 6); c.stroke() }
    for (let j = 1; j < 5; j++) { c.beginPath(); c.moveTo(6, (j * h) / 5); c.lineTo(w - 6, (j * h) / 5); c.stroke() }
    c.fillStyle = '#d9d3c2'; for (let i = 1; i < 3; i++) c.fillRect((i * w) / 3 - 4, 0, 8, h)
  },
  white(c, w, h) { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h) },
  // Core, black cryogenic stage and fairing, unrolled. The front is in the middle, the glued seam at both ends. 13 lengths tall.
  core(c, w, h) {
    const y = (v: number) => h * (1 - v / 13)
    c.fillStyle = '#efebdf'; c.fillRect(0, 0, w, h)
    brush(c, w, h, 11, 0.15)
    c.fillStyle = '#23252a'; c.fillRect(0, y(9.62), w, y(6.95) - y(9.62))
    c.fillStyle = 'rgba(255,255,255,.13)'; for (let i = 0; i < 26; i++) c.fillRect(i * 10 + 3, y(9.55), 2, y(7.0) - y(9.55))
    c.fillStyle = '#efebdf'; c.fillRect(0, y(8.34), w, 4)
    c.fillStyle = '#a9aaa6'; c.fillRect(0, y(9.98), w, y(9.62) - y(9.98))
    c.fillStyle = 'rgba(70,74,80,.55)'; for (const q of [11.2, 6.55, 4.6, 4.35, 2.2, 1.0]) c.fillRect(0, y(q), w, 3)
    c.fillStyle = '#6c6f73'; c.fillRect(0, y(0.75), w, h)
    c.strokeStyle = 'rgba(70,74,80,.6)'; c.lineWidth = 2; for (const x of [w * 0.25, w * 0.75]) { c.beginPath(); c.moveTo(x, y(13)); c.lineTo(x, y(9.98)); c.stroke() }
    flag(c, w / 2 - 36, y(11.02), 72)
    c.fillStyle = INKY; c.textAlign = 'center'; c.font = `750 27px ${LATIN}`; c.fillText('GSLV', w / 2, y(6.0)); c.fillText('Mk III', w / 2, y(5.5))
    c.fillStyle = 'rgba(150,112,60,.6)'; c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h)
    // The black was put on with a brush, by hand; masking tape holds the tubes together.
    const r = seeded(4)
    c.fillStyle = '#23252a'; for (let i = 0; i < 34; i++) c.fillRect(i * 8, y(6.95) - 2, 4 + r() * 6, r() * 9)
    band(c, w, y(9.7), 15); band(c, w, y(4.52), 13)
  },
  // A strap-on. One side reads ISRO, the other INDIA, as on the real pair; the second one is turned round.
  strap(c, w, h) {
    const y = (v: number) => h * (1 - v / 7.7)
    c.fillStyle = '#f1ede2'; c.fillRect(0, 0, w, h)
    brush(c, w, h, 12, 0.15)
    c.fillStyle = 'rgba(70,74,80,.5)'; for (const q of [6.35, 4.75, 3.1, 1.45]) c.fillRect(0, y(q), w, 3)
    c.fillStyle = '#54585d'; c.fillRect(0, y(0.62), w, h)
    c.fillStyle = INKY; c.textAlign = 'center'; c.font = `800 37px ${LATIN}`
    band(c, w, y(3.2), 14); band(c, w, y(6.42), 11); c.fillStyle = INKY
    ;[...'ISRO'].forEach((l, i) => c.fillText(l, w / 2, y(5.5) + i * 40))
    for (const x of [0, w]) [...'INDIA'].forEach((l, i) => c.fillText(l, x, y(5.6) + i * 40))
  },
  // The umbilical tower: grey-green card with the lift shaft down the middle and a door on every floor.
  tower(c, w, h) {
    c.fillStyle = '#8b9384'; c.fillRect(0, 0, w, h)
    brush(c, w, h, 16, 0.12)
    c.fillStyle = '#4d534c'; c.fillRect(w * 0.36, 14, w * 0.28, h - 20)
    c.fillStyle = '#a5ab9b'; for (let i = 0; i < 18; i++) c.fillRect(w * 0.36, 20 + i * 35, w * 0.28, 5)
    c.fillStyle = 'rgba(40,46,42,.5)'; for (let i = 0; i < 18; i++) { c.fillRect(8, 26 + i * 35, 20, 14); c.fillRect(w - 28, 26 + i * 35, 20, 14) }
    c.fillStyle = '#ab8354'; c.fillRect(0, h - 7, w, 7); c.fillRect(0, 0, 3, h); c.fillRect(w - 3, 0, 3, h)
  },
}
function tag(text: string) {
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = CREAM; c.fillRect(0, 0, w, h)
    c.fillStyle = PEN; c.fillRect(0, h - 7, w, 7)
    c.fillStyle = INKY; c.textAlign = 'center'; c.font = `700 46px ${LATIN}`; c.fillText(text, w / 2, 43)
  }
}
function sheet() {
  const t = paint(W, H, (c) => {
    c.fillStyle = '#cfc8b6'; c.fillRect(0, 0, W, H)
    for (const [name, [x, y, w, h]] of Object.entries(SHEET) as [keyof typeof SHEET, Region][]) {
      c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); pictures[name](c, w, h); c.restore()
    }
  })
  return t
}

/** Collects painted parts: like Kit, but each part is cut from a region of the sheet. No region means plain poster colour. */
class Paper {
  private parts: BufferGeometry[] = []
  add(geometry: BufferGeometry, region: keyof typeof SHEET | null, color: number | string = 0xffffff, at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0], scale: P3 | number = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    const [x, y, w, h] = region ? SHEET[region] : [SHEET.white[0] + 30, SHEET.white[1] + 20, 20, 20]
    const uv = g.attributes.uv, n = uv.count, c = new Color(color), rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      uv.setXY(i, (x + 1 + uv.getX(i) * (w - 2)) / W, 1 - (y + 1 + (1 - uv.getY(i)) * (h - 2)) / H)
      rgb.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new BufferAttribute(rgb, 3))
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale)
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), s))
    this.parts.push(g)
    return this
  }
  box(size: P3, region: keyof typeof SHEET | null, color?: number | string, at?: P3, turn?: P3) { return this.add(new BoxGeometry(...size), region, color, at, turn) }
  sheet(w: number, h: number, region: keyof typeof SHEET, at?: P3, turn?: P3) { return this.add(new PlaneGeometry(w, h), region, 0xffffff, at, turn) }
  rod(a: P3, b: P3, r: number, color: number | string, sides = 5) {
    const from = new Vector3(...a), dir = new Vector3(...b).sub(from)
    const g = new CylinderGeometry(r, r, dir.length(), sides, 1, true).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize()))
    from.addScaledVector(dir, 0.5)
    return this.add(g, null, color, [from.x, from.y, from.z])
  }
  geometry() { return mergeGeometries(this.parts)! }
}

/** A turned shape whose picture is unrolled round it: height in the sheet follows height on the model. */
function turned(profile: [number, number][], tall: number, sides = 22) {
  const g = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides, Math.PI)
  const at = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < at.count; i++) uv.setY(i, at.getY(i) / tall)
  return g
}

// ---------------------------------------------------------------- The parts

/** Where the pad stands on the table, how it is turned, and where the rocket stands on it. */
const PAD = { x: -22.4, z: -3.6, turn: 0.27, rocket: [0.9, 3.05, 0.3] as P3, rise: 7 }
const EARTH: P3 = [-15.6, 15.9, -17.6]

function rocket() {
  const k = new Paper()
  k.add(turned([[0.5, 0.42], [0.6, 0.6], [0.6, 9.6], [0.66, 9.72], [0.75, 9.98], [0.75, 11.2], [0.73, 11.6], [0.66, 12.05], [0.52, 12.5], [0.33, 12.82], [0.14, 12.97], [0, 13]], 13), 'core')
  // Two bottle caps for the engines, and the wire tunnel down the side.
  for (const x of [-0.27, 0.27]) k.add(new CylinderGeometry(0.1, 0.24, 0.5, 12, 1, true), null, 0x4c4f54, [x, 0.22, 0])
  k.box([0.12, 5.6, 0.12], null, 0xe4dfd2, [-0.5, 3.7, 0.36], [0, -0.9, 0])
  // The rod that pushes it up, through a hole in the pad and the table.
  k.rod([0, 0.4, 0], [0, -8.4, 0], 0.07, 0xb9bcc0, 6)
  return k.geometry()
}
function strapOn() {
  const g = turned([[0.33, 0], [0.24, 0.3], [0.5, 0.42], [0.53, 0.7], [0.48, 0.95], [0.48, 6.3], [0.45, 6.7], [0.35, 7.15], [0.2, 7.52], [0.07, 7.68], [0, 7.7]], 7.7, 18)
  // The nose leans in towards the core.
  const at = g.attributes.position
  for (let i = 0; i < at.count; i++) { const t = clamp((at.getY(i) - 6.2) / 1.5); at.setX(i, at.getX(i) + 0.3 * t * t) }
  g.computeVertexNormals()
  const k = new Paper().add(g, 'strap')
  for (const y of [1.1, 6.0]) k.box([0.34, 0.12, 0.16], null, 0x55595e, [0.55, y, 0])
  k.rod([0, 0.3, 0], [0, -8.4, 0], 0.045, 0xb9bcc0, 5)
  return k.geometry()
}

/** The things that never move: pad, tower, masts, wire, laptop, chart. Wood and sticks go into one mesh, paper and card into another. */
function still() {
  const wood = new Kit(), card = new Paper()
  const pad = new Matrix4().compose(new Vector3(PAD.x, 0, PAD.z), new Quaternion().setFromEuler(new Euler(0, PAD.turn, 0)), new Vector3(1, 1, 1))
  const place = (x: number, y: number, z: number): P3 => { const v = new Vector3(x, y, z).applyMatrix4(pad); return [v.x, v.y, v.z] }
  const T: P3 = [0, PAD.turn, 0]
  const [rx, ry, rz] = PAD.rocket
  // Plywood base with the painted ground on it.
  wood.of('wood', 0.2).box([13.4, 0.55, 12.4], 0xc79a63, place(0, 0.28, 0), T)
  card.add(new PlaneGeometry(13.1, 12.1).rotateX(-Math.PI / 2), 'ground', 0xffffff, place(0, 0.57, 0), T)
  // Pedestal with a hole through it, and the trench that leads the smoke out to the side.
  for (const s of [-1, 1]) card.box([5.2, 2.35, 1.15], 'block', 0xffffff, place(rx, 1.75, rz + s * 1.75), T).box([1.0, 2.35, 2.4], 'block', 0xffffff, place(rx + s * 2.1, 1.75, rz), T)
  card.box([5.5, 0.16, 4.9], null, 0xe9e5d9, place(rx, 2.98, rz), T).box([3.7, 0.05, 1.5], null, 0x26282b, place(rx, 3.07, rz), T)
  for (const s of [-1, 1]) card.box([3.3, 0.75, 0.3], null, 0xb5b0a4, place(rx + 4.1, 0.9, rz + s * 1.25), T)
  card.box([3.3, 0.06, 2.3], null, 0x3a3835, place(rx + 4.1, 0.62, rz), T)
  // Its red rail, from matchsticks.
  wood.of()
  for (const s of [-1, 1]) {
    wood.rod(place(rx - 2.7, 3.55, rz + s * 2.4), place(rx + 2.7, 3.55, rz + s * 2.4), 0.05, 0xb23a26, 4).rod(place(rx + s * 2.7, 3.55, rz - 2.4), place(rx + s * 2.7, 3.55, rz + 2.4), 0.05, 0xb23a26, 4)
    for (let i = 0; i <= 5; i++) wood.rod(place(rx - 2.7 + i * 1.08, 3, rz + s * 2.4), place(rx - 2.7 + i * 1.08, 3.62, rz + s * 2.4), 0.05, 0xb23a26, 4)
  }
  /** A flat girder of sticks between two points, `h` deep, with crossed struts. */
  const girder = (a: P3, b: P3, h: number, n: number, color: number, r = 0.055) => {
    const at = (t: number, y: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + y, lerp(a[2], b[2], t)]
    wood.rod(at(0, 0), at(1, 0), r, color, 4).rod(at(0, h), at(1, h), r, color, 4)
    for (let i = 0; i < n; i++) wood.rod(at(i / n, i % 2 ? h : 0), at((i + 1) / n, i % 2 ? 0 : h), r * 0.8, color, 4)
  }
  // Umbilical tower: a tall carton, its folding platforms swung open, the yellow crane on top.
  const tx = -3.4, tz = -2.6, TALL = 17
  card.box([3.1, TALL, 2.7], 'tower', 0xffffff, place(tx, 0.55 + TALL / 2, tz), T)
  card.box([3.5, 0.25, 3.1], null, 0xb8a273, place(tx, TALL + 0.65, tz), T)
  wood.of('wood', 0.5)
  for (const [y, long] of [[7.6, 3.3], [10.4, 3.6], [12.6, 3.6]]) for (const s of [-1, 1]) {
    const x0 = tx + s * 1.5, x1 = tx + s * (1.5 + long), z = tz + 0.7
    if (s > 0) { girder(place(x0, y, z - 0.9), place(x1, y, z - 0.9), 0.6, 5, 0xb9502c); wood.box([long, 0.09, 0.8], 0xcaa36c, place((x0 + x1) / 2, y, z - 1.25), T) }
    else { girder(place(x0, y, z + 0.3), place(x1, y, z + 0.3), 0.6, 5, 0xb9502c); wood.box([long, 0.09, 1.1], 0xcaa36c, place((x0 + x1) / 2, y, z - 0.3), T) }
  }
  girder(place(tx - 2.2, TALL + 1.0, tz + 0.5), place(tx + 5.2, TALL + 1.0, tz + 0.5), 0.7, 9, 0xd8a126, 0.08)
  girder(place(tx - 2.2, TALL + 1.0, tz - 0.5), place(tx + 5.2, TALL + 1.0, tz - 0.5), 0.7, 9, 0xd8a126, 0.08)
  // Four lightning masts, red and white, with thread from tip to tip.
  wood.of()
  const tips: P3[] = []
  for (const [x, z] of [[-5.95, 5.4], [5.95, 5.4], [5.95, -5.4], [-5.95, -5.4]]) {
    const top = 19.4, foot = 0.85, RED = 0xb23a26, WHITE = 0xece6d8, n = 8
    const leg = (q: number, t: number): P3 => { const a = (q / 3) * TAU + 0.5, r = foot * (1 - t) + 0.07; return place(x + Math.cos(a) * r, lerp(0.55, top, t), z + Math.sin(a) * r) }
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) {
      const color = i % 2 ? WHITE : RED
      wood.rod(leg(q, i / n), leg(q, (i + 1) / n), 0.055, color, 4).rod(leg(q, i / n), leg((q + 1) % 3, (i + 1) / n), 0.035, color, 3)
    }
    wood.rod(place(x, top - 0.2, z), place(x, top + 1.4, z), 0.04, 0x4c4f54, 4)
    tips.push(place(x, top + 0.9, z))
  }
  tips.forEach((a, i) => { const b = tips[(i + 1) % 4]; wood.tube([a, [(a[0] + b[0]) / 2, a[1] - 0.7, (a[2] + b[2]) / 2], b], 0.022, 0xd8d2c2, 10, 3) })
  // Bushes cut from a green sponge.
  const r = seeded(33)
  wood.of('grass', 0.5)
  for (const [x, z] of [[-5.6, 2.4], [-4.7, 3.9], [-3.4, 4.9], [-1.4, 5.3], [0.6, 5.0], [-5.8, 0.4], [-5.7, -1.4], [2.6, -5.0], [0.8, -5.4], [4.2, -4.9]]) wood.ball(0.5 + r() * 0.35, [0x5e7f3a, 0x6d8c42, 0x4f7036][Math.floor(r() * 3)], place(x, 0.85, z), [1.25, 0.9 + r() * 0.3, 1], 1)
  wood.of()
  // The name, on a folded strip of card in front.
  card.sheet(7.3, 1.15, 'name', place(-3.45, 0.7, 6.95), [-0.32, PAD.turn, 0]).box([7.3, 0.05, 0.7], null, 0xd9ceb2, place(-3.45, 0.04, 6.7), T)

  // Half a thermocol ball for the Earth, painted, and the orbits of thick wire in front of the board.
  card.add(new SphereGeometry(1.95, 30, 18), 'earth', 0xffffff, EARTH, [0.32, -2.97, 0.06])
  const WIRE = 0xe7c993
  wood.of()
  for (const [a, b, q] of ORBITS) {
    const ring: P3[] = []
    for (let i = 0; i <= 40; i++) { const t = (i / 40) * TAU; ring.push([EARTH[0] + (a + b) / 2 + Math.cos(t) * (b - a) / 2, EARTH[1] + Math.sin(t) * q, -15.2]) }
    wood.tube(ring, 0.075, WIRE, 64, 5)
  }
  wood.add(new TubeGeometry(route, 110, 0.09, 5), WIRE)
  // What holds the wire: a drilled block on the table and two nails in the board.
  wood.of('wood', 0.3).box([1.8, 0.8, 1.8], 0x9a6c42, [12.4, 0.4, -10]).of()
  for (const [x, y, z] of [[-7.9, 19.8, -14.1], [0.2, 22.95, -10.4]]) wood.rod([x, y, z], [x, y + 0.2, -17.7], 0.06, 0xb9bcc0, 5)
  // Paper labels pinned to the board.
  for (const [name, w, x, y, turn] of [['orbit', 4.3, -14, 10.3, 0.03], ['transfer', 5.2, -11.4, 22.3, -0.03], ['landing', 4.1, 10.35, 14.0, 0.04]] as const) {
    card.sheet(w, name === 'landing' ? 1.2 : 1.36, name, [x, y, -17.5], [0, 0, turn])
    wood.ball(0.16, 0xb23a26, [x, y + 0.5, -17.4])
  }

  // Left lying about: a reel of thread with its end loose, a small bottle of glue.
  wood.of('wood', 0.4)
  for (const y of [0.12, 1.75]) wood.drum(0.85, 0.85, 0.22, 0xc39a63, [5.4, y, 13.2], [0, 0, 0], 18)
  wood.of().drum(0.62, 0.62, 1.45, 0xe6dfcd, [5.4, 0.93, 13.2], [0, 0, 0], 18)
  for (let i = 0; i < 6; i++) wood.drum(0.65, 0.65, 0.07, 0xcfc7b2, [5.4, 0.4 + i * 0.22, 13.2], [0.03, 0, 0.05], 18)
  wood.tube([[5.9, 0.5, 13.7], [6.9, 0.05, 14.6], [8.6, 0.05, 14.1], [9.3, 0.05, 12.8], [8.2, 0.05, 12.1], [7.6, 0.05, 13.2], [9.2, 0.05, 14.6], [11.2, 0.05, 14.2]], 0.045, 0xe6dfcd, 48, 3)
  wood.rod([1.6, 0.52, 11.6], [3.2, 0.52, 13.2], 0.52, 0xf1eee6, 14).rod([1.95, 0.52, 11.95], [2.9, 0.52, 12.9], 0.535, 0x2f6f9f, 14).drum(0.13, 0.36, 0.7, 0xd9742c, [1.36, 0.52, 11.36], [0, -Math.PI / 4, Math.PI / 2], 12)

  // Chart paper, held by tape at the corners.
  card.sheet(18.8, 15.14, 'chart', [21.2, 23.7, -17.45], [0, 0, -0.012])
  for (const [x, y, a] of [[11.9, 31.1, 0.8], [30.5, 30.9, -0.7], [11.8, 16.4, -0.75], [30.3, 16.2, 0.8]]) card.add(new PlaneGeometry(2.3, 0.9), null, 0xd9c48c, [x, y, -17.36], [0, 0, a])

  // An old laptop with a thick frame. The screen itself is a separate mesh.
  const lap = (x: number, y: number, z: number): P3 => { const v = new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), LAPTOP.turn); return [v.x + LAPTOP.x, v.y, v.z + LAPTOP.z] }
  const L: P3 = [0, LAPTOP.turn, 0]
  card.box([LAPTOP.w, 0.9, 11], null, 0x5b5f63, lap(0, 0.55, 5.6), L)
  card.add(new PlaneGeometry(LAPTOP.w - 0.3, 10.7).rotateX(-Math.PI / 2), 'keys', 0xffffff, lap(0, 1.02, 5.6), L)
  card.add(new BoxGeometry(LAPTOP.w, LAPTOP.h + 1.7, 0.55).translate(0, LAPTOP.h / 2 + 0.85, -0.28).rotateX(LAPTOP.lean), null, 0x4a4e52, lap(0, 1.0, 0.1), L)
  card.add(new PlaneGeometry(LAPTOP.w - 0.5, LAPTOP.h + 1.25).translate(0, LAPTOP.h / 2 + 0.88, 0.012).rotateX(LAPTOP.lean), null, 0x15171a, lap(0, 1.0, 0.1), L)
  card.add(new CylinderGeometry(0.32, 0.32, LAPTOP.w - 5, 8).rotateZ(Math.PI / 2), null, 0x3a3e42, lap(0, 1.0, 0), L)
  wood.tube([lap(-9, 0.5, 3), lap(-11.2, 0.2, 1), lap(-10.6, 0.15, -4), lap(-7, 0.15, -9)], 0.14, 0x24262b, 20, 5)

  const a = new Mesh(wood.geometry(), solid), b = new Mesh(card.geometry(), painted())
  return [a, b]
}
const LAPTOP = { x: 20.6, z: -4.4, turn: -0.2, lean: -0.2, w: 19.4, h: 11 }

/** The wire the orbiter hangs from: it leaves the longest orbit, crosses over, and goes round the Moon behind him. */
const route = new CatmullRomCurve3([
  [-20.8, 22.6, -4.2], [-20, 21.2, -9], [-19.5, 17.9, -13.6], [-18.9, 14.6, -15.1], [-16.4, 12.3, -15.2], [-12.6, 12.4, -15.2], [-9.6, 14.2, -15.2], [-8.6, 17.2, -14.8], [-7.4, 20.3, -13.8], [-4.4, 22.4, -12.2], [0, 23, -10.5], [4.6, 22.2, -10], [8.4, 19.4, -10], [11, 15, -10], [12.3, 9, -10], [12.4, 0.6, -10],
].map((q) => new Vector3(...(q as P3))), false, 'catmullrom', 0.5)

/**
 * What stands behind the models, drawn into the board's own picture, 24 dots to a length: a round of yellow chart paper,
 * so that he and the lander stand out on top of the Moon, and the shade of the wire and the Earth.
 */
export function backdrop(c: CanvasRenderingContext2D) {
  const X = (x: number) => (x + 32.55) * 24, Y = (y: number) => (36.3 - y) * 24
  c.save()
  const round = (dx: number, dy: number, fill: string) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i <= 240; i++) { const a = (i / 240) * TAU, q = 11.5 + 0.05 * Math.sin(a * 11) + 0.03 * Math.sin(a * 29); c.lineTo((0.4 + Math.cos(a) * q + 32) * 24 + dx, (37 - 10 - Math.sin(a) * q) * 24 + dy) } c.fill() }
  round(8, 10, 'rgba(8,18,34,.35)'); round(0, 0, '#efcf86')
  c.strokeStyle = 'rgba(8,18,34,.34)'; c.lineWidth = 5; c.lineCap = 'round'
  for (const [a, b, q] of ORBITS) { c.beginPath(); c.ellipse(X(EARTH[0] + (a + b) / 2), Y(EARTH[1]), ((b - a) / 2) * 24, q * 24, 0, 0, 7); c.stroke() }
  c.beginPath(); for (const v of route.getSpacedPoints(80)) if (v.z < -14.6) c.lineTo(X(v.x + (v.z + 15.2) * 0.3), Y(v.y - (v.z + 15.2) * 0.4)); c.stroke()
  c.fillStyle = 'rgba(8,18,34,.4)'; c.beginPath(); c.arc(X(EARTH[0]), Y(EARTH[1]), 50, 0, 7); c.fill()
  c.restore()
}

function orbiter() {
  const k = new Paper()
  k.box([1.5, 1.7, 1.4], 'foil', 0xffffff, [0, 0, 0]).add(new CylinderGeometry(0.52, 0.56, 0.75, 14), 'foil', 0xffe9bd, [0, 1.2, 0])
  k.box([0.62, 1.1, 0.06], null, 0xf3f0e6, [-0.3, -0.1, 0.72]).box([0.4, 0.36, 0.3], 'foil', 0xd8b070, [0.42, 0.42, 0.8])
  // One wing only, as on the real orbiter: three sheets of cells on an ice-cream stick.
  k.box([3.9, 1.35, 0.08], 'cells', 0xffffff, [3.1, -0.05, 0], [0.35, 0, 0]).box([4.5, 0.16, 0.06], null, 0xcaa36c, [2.9, -0.05, -0.1], [0.35, 0, 0])
  // A dish from a bottle cap, on the other side.
  k.rod([-0.7, 0.1, 0.2], [-1.35, 0.35, 0.5], 0.05, 0xd8d2c2).add(new ConeGeometry(0.55, 0.3, 14, 1, true), null, 0xf3f0e6, [-1.5, 0.42, 0.62], [Math.PI / 2 - 0.4, 0, 0.5])
  // Two threads to a paper clip on the wire.
  k.rod([-0.5, 1.5, 0], [0, 2.25, 0], 0.028, 0xe9e2cf, 3).rod([1.2, 0.55, 0], [0, 2.25, 0], 0.028, 0xe9e2cf, 3).add(new CylinderGeometry(0.17, 0.17, 0.3, 8, 1, true), null, 0xb9bcc0, [0, 2.3, 0], [0, 0, Math.PI / 2])
  return k.geometry()
}

let paperwork: MeshLambertMaterial
const painted = () => (paperwork ??= new MeshLambertMaterial({ map: sheet(), vertexColors: true }))

/** Cotton wool: lumpy balls whose edge frays into fibres. */
let wool: { geometry: BufferGeometry; material: MeshLambertMaterial }
function cotton(count: number) {
  if (!wool) {
    const raw = new IcosahedronGeometry(1, 3)
    raw.deleteAttribute('uv'); raw.deleteAttribute('normal')
    const geometry = mergeVertices(raw)
    const at = geometry.attributes.position, v = new Vector3()
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i)
      const lump = 0.16 * Math.sin(v.x * 4.1 + 1) * Math.sin(v.y * 4.7 + 2) * Math.sin(v.z * 4.3) + 0.09 * Math.sin(v.x * 9 + v.z * 7) * Math.sin(v.y * 10 + 1)
      v.multiplyScalar(1 + 1.3 * lump)
      at.setXYZ(i, v.x, v.y, v.z)
    }
    geometry.computeVertexNormals()
    const material = new MeshLambertMaterial({ color: 0xece8df, emissive: 0x2c2a28 })
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFluff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFluff = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vFluff;
        float fibre(vec3 q){ vec3 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); vec4 a = vec4(0., 57., 21., 78.) + i.x + i.y * 57. + i.z * 21.;
          vec4 lo = fract(sin(a) * 43758.5453), hi = fract(sin(a + 1.) * 43758.5453); vec4 m = mix(lo, hi, f.x); return mix(mix(m.x, m.y, f.y), mix(m.z, m.w, f.y), f.z); }`)
        .replace('#include <normal_fragment_maps>', `
        float strand = .6 * fibre(vFluff * vec3(9., 15., 9.)) + .4 * fibre(vFluff.zxy * vec3(26., 13., 21.));
        if (abs(dot(normal, normalize(vViewPosition))) < .62 * strand) discard;
        diffuseColor.rgb *= .8 + .32 * strand;`)
    }
    wool = { geometry, material }
  }
  const mesh = new InstancedMesh(wool.geometry, wool.material, count)
  mesh.frustumCulled = false
  for (let i = 0; i < count; i++) mesh.setColorAt(i, new Color(0xffffff))
  return mesh
}

/** Soft dark patches under things, since the sun's shadow map only covers the Moon. */
function patchesUnder() {
  const parts: BufferGeometry[] = []
  const under = (x: number, z: number, w: number, d: number, turn: number, soft: number, dark: number, y = 0.03) => {
    const g = new PlaneGeometry(1, 1, 3, 3).toNonIndexed()
    const at = g.attributes.position, rgba = new Float32Array(at.count * 4)
    for (let i = 0; i < at.count; i++) {
      const u = Math.round((at.getX(i) + 0.5) * 3), v = Math.round((at.getY(i) + 0.5) * 3)
      const edge = u % 3 === 0 || v % 3 === 0
      at.setXYZ(i, [-w / 2 - soft, -w / 2 + soft * 0.3, w / 2 - soft * 0.3, w / 2 + soft][u], [-d / 2 - soft, -d / 2 + soft * 0.3, d / 2 - soft * 0.3, d / 2 + soft][v], 0)
      rgba.set([0.1, 0.05, 0.02, edge ? 0 : dark], i * 4)
    }
    g.setAttribute('color', new BufferAttribute(rgba, 4))
    g.deleteAttribute('uv'); g.deleteAttribute('normal')
    g.rotateX(-Math.PI / 2).rotateY(turn).translate(x, y, z)
    parts.push(g)
  }
  under(PAD.x, PAD.z, 13.4, 12.4, PAD.turn, 1.6, 0.5)
  under(LAPTOP.x - 1.1, LAPTOP.z + 5.5, LAPTOP.w, 11, LAPTOP.turn, 1.5, 0.55)
  under(PAD.x + 0.9, PAD.z, 5.4, 4.8, PAD.turn, 1.1, 0.42, 0.6)
  under(PAD.x - 3.95, PAD.z - 1.6, 3.2, 2.8, PAD.turn, 1.2, 0.42, 0.6)
  under(12.4, -10, 1.8, 1.8, 0, 0.7, 0.45)
  const m = new Mesh(mergeGeometries(parts)!, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
  return m
}

/** The slide on the laptop while there is no video: the launcher and its stages. */
const slide = () => paint(768, 436, (c) => {
  c.fillStyle = '#f7f4ea'; c.fillRect(0, 0, 768, 436)
  c.fillStyle = INKY; c.fillRect(0, 0, 768, 84)
  c.fillStyle = '#fbf6e8'; c.textAlign = 'left'; c.font = `750 56px ${LATIN}`; c.fillText('GSLV Mk III-M1', 34, 61)
  // Lying on its side: the slide is wide and the rocket is long.
  const s = 46, x0 = 84, y0 = 236, X = (v: number) => x0 + v * s
  const part = (a: number, b: number, r: number, fill: string) => { c.fillStyle = fill; c.fillRect(X(a), y0 - r * s, (b - a) * s, r * s * 2); c.strokeRect(X(a), y0 - r * s, (b - a) * s, r * s * 2) }
  c.strokeStyle = INKY; c.lineWidth = 4
  part(0.5, 7, 0.62, '#ffffff'); part(7, 9.65, 0.62, '#2b2d32')
  c.fillStyle = '#ffffff'
  c.beginPath(); c.moveTo(X(9.65), y0 - 0.62 * s); c.lineTo(X(10), y0 - 0.78 * s); c.lineTo(X(11.3), y0 - 0.78 * s); c.quadraticCurveTo(X(12.7), y0 - 0.66 * s, X(13.1), y0); c.quadraticCurveTo(X(12.7), y0 + 0.66 * s, X(11.3), y0 + 0.78 * s); c.lineTo(X(10), y0 + 0.78 * s); c.lineTo(X(9.65), y0 + 0.62 * s); c.closePath(); c.fill(); c.stroke()
  for (const q of [-1, 1]) { c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(X(0.1), y0 + q * 0.68 * s); c.lineTo(X(7.7), y0 + q * 0.68 * s); c.quadraticCurveTo(X(7.3), y0 + q * 1.62 * s, X(6.3), y0 + q * 1.66 * s); c.lineTo(X(0.1), y0 + q * 1.66 * s); c.closePath(); c.fill(); c.stroke() }
  flag(c, X(10.3), y0 - 16, 52)
  c.fillStyle = INKY; c.font = `650 38px ${LATIN}`; c.textAlign = 'center'
  c.fillText('S200', X(3.4), y0 - 0.9 * s); c.fillText('L110', X(3.4), y0 + 13); c.fillText('S200', X(3.4), y0 + 1.42 * s)
  c.fillStyle = '#ffffff'; c.fillText('C25', X(8.35), y0 + 13); c.fillStyle = INKY
  c.fillText('Fairing', X(11.2), y0 + 1.75 * s)
  c.fillStyle = PEN; c.textAlign = 'left'; c.font = `650 44px ${LATIN}`; c.fillText('Sriharikota, 22 July 2019', 34, 404)
})

/** Loads the video shortly before the scene, runs it only while the table is in view, and fits it into the screen, wide or tall. */
function player(screen: Mesh<PlaneGeometry, MeshBasicMaterial>) {
  const slideshow = screen.material.map
  let film: HTMLVideoElement | null = null, seen = 0, broken = false
  const start = () => {
    const v = film = document.createElement('video')
    v.muted = v.loop = v.playsInline = true
    v.preload = 'auto'
    const show = () => {
      if (broken || !v.videoWidth || screen.material.map instanceof VideoTexture) return
      const map: Texture = new VideoTexture(v)
      map.colorSpace = SRGBColorSpace
      const k = v.videoWidth / v.videoHeight / (SCREEN.w / SCREEN.h)
      screen.scale.set(Math.min(1, k), Math.min(1, 1 / k), 1)
      screen.material.map = map
      screen.material.needsUpdate = true
    }
    // The slide stays until there is a picture to show, and for good if the file cannot be played.
    v.addEventListener('playing', show)
    // When the ride stops drawing (another tab, motion off), the video stops too.
    v.addEventListener('timeupdate', () => { if (performance.now() - seen > 1200) v.pause() })
    // Decoding video can bring some graphics drivers down. After that, do not try again: the slide stays.
    document.getElementById('scene')?.addEventListener('webglcontextlost', () => {
      broken = true
      v.pause()
      v.removeAttribute('src')
      screen.scale.set(1, 1, 1)
      screen.material.map = slideshow
      screen.material.needsUpdate = true
    }, { once: true })
    v.src = `${document.body.dataset.base ?? '/'}ride/${EXHIBITION_VIDEO}`
  }
  return (p: number, time: number) => {
    // Time stands at zero while the page draws its places once at the start: no download then.
    if (!EXHIBITION_VIDEO || !time || broken) return
    if (!film && p > 0.375 && p < 0.53) start()
    if (!film) return
    seen = performance.now()
    const on = p > 0.443 && p < 0.492
    if (on && film.paused) film.play().catch(() => {})
    else if (!on && !film.paused) film.pause()
  }
}
const SCREEN = { w: 18.2, h: 10.33 }

export function createLaunch() {
  const group = new Group()
  group.add(...still(), patchesUnder())
  const picture = new Mesh(new PlaneGeometry(SCREEN.w, SCREEN.h), new MeshBasicMaterial({ map: slide() }))
  const tilt = new Group()
  picture.position.set(0, LAPTOP.h / 2 + 0.92, 0.04)
  tilt.rotation.set(LAPTOP.lean, LAPTOP.turn, 0, 'YXZ')
  tilt.position.set(LAPTOP.x + 0.1 * Math.sin(LAPTOP.turn), 1.0, LAPTOP.z + 0.1 * Math.cos(LAPTOP.turn))
  tilt.add(picture)
  group.add(tilt)
  const play = player(picture)

  const pad = new Group()
  pad.position.set(PAD.x, 0, PAD.z)
  pad.rotation.y = PAD.turn
  group.add(pad)
  const core = new Mesh(rocket(), painted())
  const straps = new InstancedMesh(strapOn(), painted(), 2)
  straps.frustumCulled = false
  // Crepe paper flames, brighter towards the nozzle.
  const tongue = new ConeGeometry(0.42, 1, 9, 4, true).rotateX(Math.PI).translate(0, -0.5, 0)
  const ta = tongue.attributes.position, tc = new Float32Array(ta.count * 3), hot = new Color(0xffe9a6), cool = new Color(0xe5561c), mixed = new Color()
  for (let i = 0; i < ta.count; i++) { mixed.copy(hot).lerp(cool, clamp(-ta.getY(i) * 1.25)); tc.set([mixed.r, mixed.g, mixed.b], i * 3) }
  tongue.setAttribute('color', new BufferAttribute(tc, 3))
  const flames = new InstancedMesh(tongue, new MeshBasicMaterial({ vertexColors: true, side: 2 }), 3)
  flames.frustumCulled = false
  pad.add(core, straps, flames)

  // Smoke: the first ones climb the rod behind the rocket, the others roll out of the trench and round the pedestal.
  const r = seeded(77), COLUMN = 13, puffs = Array.from({ length: 40 }, (_, i) => {
    if (i < COLUMN) { const u = i / (COLUMN - 1); return { u, x: (r() - 0.5) * lerp(2.6, 0.7, u), y: 0, z: (r() - 0.5) * lerp(2, 0.6, u), s: lerp(1.35, 0.62, u) * (0.85 + r() * 0.3), late: u * 0.55, turn: r() * 6 } }
    const out = i < COLUMN + 12
    const a = r() * TAU, x = out ? 3.0 + r() * 3.6 : Math.cos(a) * (2.9 + r() * 1.0), z = out ? (r() - 0.5) * (1.4 + (x - 3.0) * 0.7) : Math.sin(a) * (2.6 + r() * 0.9)
    return { u: -1, x, y: 1.0 + r() * (out ? 1.1 : 0.9), z, s: 0.75 + r() * 0.75, late: out ? (x - 3.0) * 0.1 : 0.15 + r() * 0.4, turn: r() * 6 }
  })
  const smoke = cotton(puffs.length)
  pad.add(smoke)
  const craft = new Mesh(orbiter(), painted())
  group.add(craft)

  const o = new Object3D(), white = new Color(0xffffff), glow = new Color(0xffa24a), tint = new Color(), at = new Vector3(), base = new Vector3(...PAD.rocket)
  o.rotation.order = 'YXZ'
  // Drawn before the table and the board, which then skip what is hidden behind.
  group.traverse((m) => { if (m instanceof Mesh && !(m.material as MeshBasicMaterial).transparent) m.renderOrder = -0.5 })
  return {
    group,
    update(p: number, time: number) {
      play(p, time)
      if (!group.parent?.visible) return
      const lit = ease(during(WHEN.light, p)), up = during(WHEN.lift, p), part = ease(during(WHEN.part, p)), fly = ease(during(WHEN.fly, p))
      const climb = PAD.rise * up * up * (3 - 2 * up)
      const shake = Math.sin(time * 23) * 0.012 * lit * (1 - 0.7 * smooth(0.9, 1, up))
      core.position.set(base.x + shake, base.y + climb, base.z)
      core.rotation.z = Math.sin(time * 1.3) * 0.006 * up
      // The strap-ons burn out, lean away on their own rods and drop behind.
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1
        o.position.set(base.x + shake + s * (1.12 + 0.55 * part), base.y + climb - 1.7 * part, base.z)
        o.rotation.set(0, i ? Math.PI : 0, 0.2 * part)
        o.scale.setScalar(1)
        o.updateMatrix()
        straps.setMatrixAt(i, o.matrix)
      }
      straps.instanceMatrix.needsUpdate = true
      // The strap-ons lift it; the core lights as they part.
      for (let i = 0; i < 3; i++) {
        const s = i - 1, power = i === 1 ? part : lit * (1 - smooth(0.1, 0.6, part))
        const flick = 1 + 0.16 * Math.sin(time * 17 + i * 2) + 0.1 * Math.sin(time * 29 + i)
        o.position.set(base.x + shake + s * 1.12, base.y + climb + (i === 1 ? 0.1 : 0.15), base.z)
        o.rotation.set(0, time * 0.7 + i, 0)
        o.scale.set(Math.max(1e-3, power * (i === 1 ? 1.05 : 0.95)), Math.max(1e-3, power * flick * lerp(0.7, i === 1 ? 1.9 : 2.3, smooth(0, 0.4, up))), Math.max(1e-3, power))
        o.updateMatrix()
        flames.setMatrixAt(i, o.matrix)
      }
      flames.visible = lit > 0.01
      flames.instanceMatrix.needsUpdate = true
      smoke.visible = lit > 0.01
      if (smoke.visible) {
        const heat = lit * (0.75 + 0.14 * Math.sin(time * 11) + 0.11 * Math.sin(time * 19))
        puffs.forEach((q, i) => {
          const tall = q.u < 0 ? smooth(q.late, q.late + 0.45, lit) : smooth(q.u * 0.75, q.u * 0.75 + 0.25, up + 0.12 * lit)
          const y = q.u < 0 ? 0.2 + q.y : base.y + 0.1 + q.u * Math.max(0, climb - 1.5)
          o.position.set(q.u < 0 ? lerp(base.x, q.x + 1.2, 0.35 + 0.65 * tall) : base.x + q.x * (0.6 + 0.4 * up), y + 0.05 * Math.sin(time * 0.9 + i), base.z + q.z)
          o.rotation.set(q.turn, q.turn * 2 + 0.06 * Math.sin(time * 0.5 + i), 0)
          const s = Math.max(1e-3, q.s * tall * (1 + 0.025 * Math.sin(time * 1.1 + i * 1.7)))
          o.scale.set(s, s * 0.88, s)
          o.updateMatrix()
          smoke.setMatrixAt(i, o.matrix)
          // The lamp under the rocket warms the wool next to it.
          at.set(base.x, base.y + climb - 1, base.z)
          const near = clamp(1.25 - o.position.distanceTo(at) / 3.4)
          smoke.setColorAt(i, tint.copy(white).lerp(glow, near * heat))
        })
        smoke.instanceMatrix.needsUpdate = true
        smoke.instanceColor!.needsUpdate = true
      }
      // Out of the fairing, once under the Earth, across, and over his head.
      const size = smooth(0, 0.07, fly)
      craft.visible = size > 0.01
      if (craft.visible) {
        route.getPointAt(lerp(0.004, 0.675, fly), craft.position)
        craft.scale.setScalar(0.92 * size)
        craft.rotation.set(0.05 * Math.sin(time * 1.1), -0.12 + 0.16 * Math.sin(time * 0.6), 0.06 * Math.sin(time * 0.9 + 1) + 0.1 * Math.sin(fly * Math.PI * 3) * (1 - fly))
        craft.translateY(-2.3 * 0.92 * size)
      }
    },
  }
}

/** On narrow screens the camera steps back a little and walks along the table: the pad first, then the laptop. */
export function stroll(p: number, eye: Vector3, aim: Vector3) {
  const k = window4(p, 0.44, 0.45, 0.483, 0.494), along = k * lerp(-5.6, 18.6, smooth(0.46, 0.474, p))
  eye.sub(aim).multiplyScalar(1 + 0.12 * k).add(aim)
  eye.x += along
  aim.x += along
}

// ---------------------------------------------------------------- On the Moon, while he rides past

/** The lander comes down on four threads into a tuft of cotton wool; then the threads are taken away. */
export function landing(model: Object3D) {
  const object = new Group(), hung = new Group()
  const k = new Kit(), KNOT = 3.4
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) k.rod([x, 1.46, z], [0, KNOT, 0], 0.009, 0xe9e2cf, 3)
  k.rod([0, KNOT, 0], [0, 20, 0], 0.012, 0xe9e2cf, 3)
  const threads = new Mesh(k.geometry(), solid)
  hung.add(model, threads)
  const r = seeded(5), tufts = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + r() * 0.4, d: 0.75 + r() * 0.7, s: 0.34 + r() * 0.26 }))
  const wisps = cotton(tufts.length)
  object.add(hung, wisps)
  const o = new Object3D()
  return {
    object,
    act(p: number, time: number) {
      const high = drop(p), swing = Math.min(1, high / 2)
      hung.position.y = high / object.scale.y
      hung.rotation.set(0.03 * Math.sin(time * 1.2) * swing, 0, 0.035 * Math.sin(time * 0.9) * swing)
      const away = smooth(0.4255, 0.434, p)
      threads.visible = away < 1
      threads.position.y = away * 12
      const puff = smooth(0.4175, 0.4235, p) * (1 - 0.6 * smooth(0.4245, 0.434, p))
      wisps.visible = puff > 0.01
      if (!wisps.visible) return
      tufts.forEach((q, i) => {
        const d = q.d * (0.55 + 0.75 * puff), s = q.s * puff * (1 + 0.04 * Math.sin(time * 1.3 + i))
        o.position.set(Math.cos(q.a) * d, s * 0.55, Math.sin(q.a) * d)
        o.rotation.set(i, i * 2, 0)
        o.scale.set(s * 1.25, s * 0.8, s * 1.25)
        o.updateMatrix()
        wisps.setMatrixAt(i, o.matrix)
      })
      wisps.instanceMatrix.needsUpdate = true
    },
  }
}
/** Height of the lander over its landing place: quick at first, slow at the end. */
const drop = (p: number) => 12 * (1 - during(WHEN.land, p)) ** 1.8

/** Where the lander stands: angle, metres from the road, and the way its ramp points. */
export const SPOT = { T: LAP2 + 4.13, off: -2.7, yaw: -0.78 }
/** The rover comes down on the lander's ramp, rolls off, crosses the road in front of him and runs on at his right hand. */
export function rolling(model: Object3D) {
  const object = new Group(), n = new Vector3(), up = new Vector3(), turn = new Quaternion(), twist = new Euler()
  object.add(model)
  return {
    object,
    act(p: number) {
      const t = ease(during(WHEN.roll, p)), R = radius(p)
      // Along the ramp, then over the road, then level with him.
      const a = smooth(0, 0.42, t), over = smooth(0.3, 1, t), d = 1.05 + 1.2 * a, way = -SPOT.yaw
      const ahead = theta(p) + 0.15 - (SPOT.T + 0.18)
      const T = lerp(SPOT.T + (d * Math.cos(way)) / R, SPOT.T + 0.18, over) + 0.03 * Math.log(1 + Math.exp(ahead / 0.03))
      const off = lerp(SPOT.off + d * Math.sin(way), 1.15, over)
      const f = frame(T, off / R), lift = Math.max(0, 0.42 + (1.24 - d) * 0.546)
      object.position.copy(f.up).multiplyScalar(R * (1 + heightAt(normalAt(T, off / R, n))) + lift)
      const high = drop(p)
      if (high > 0) object.position.addScaledVector(normalAt(SPOT.T, SPOT.off / R, up), high)
      twist.set(-0.5 * (1 - smooth(0.6, 0.95, a)), SPOT.yaw - 0.45 * window4(t, 0.3, 0.5, 0.6, 0.85) - SPOT.yaw * smooth(0.62, 1, t), 0, 'YXZ')
      object.quaternion.copy(f.quaternion).multiply(turn.setFromEuler(twist))
      object.scale.setScalar(1 - 0.8 * smooth(0.486, 0.493, p))
    },
  }
}
