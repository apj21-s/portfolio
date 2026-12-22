import type { Ride } from './index'

const root = document.documentElement
const track = document.getElementById('ride')!
const canvas = document.getElementById('scene') as HTMLCanvasElement
const play = document.getElementById('play') as HTMLButtonElement
const motion = document.getElementById('motion') as HTMLButtonElement
const tags = [...document.querySelectorAll<HTMLAnchorElement>('#labels a')]
const stills = new URLSearchParams(location.search).has('stills')

let ride: Ride | null = null
let shown = -1
let speed = 0
let ratio = 1
let playing = false
let last = 0
const slow: number[] = []

const goal = () => {
  const box = track.getBoundingClientRect()
  return Math.max(0, Math.min(1, -box.top / (box.height - innerHeight)))
}
const size = () => ride?.resize(canvas.clientWidth, canvas.clientHeight, ratio)

/** Lowers the resolution when frames run long. It never raises it again, so the picture does not flicker. */
function watch(ms: number) {
  if (ms > 200) return // tab switch or a one-off stall
  slow.push(ms)
  if (slow.length < 30) return
  // The average counts missed frames, which the eye notices more than a small loss of sharpness.
  const mean = slow.reduce((a, b) => a + b) / slow.length
  slow.length = 0
  if (mean > 18.6 && ratio > 0.5) {
    ratio = Math.max(0.5, ratio * (mean > 26 ? 0.8 : 0.9))
    size()
  }
}

function tick(now: number) {
  requestAnimationFrame(tick)
  const dt = Math.min(100, now - last)
  last = now
  if (!ride || root.dataset.ride !== 'on') return
  if (playing) {
    scrollBy({ top: (dt / 1000) * innerHeight * 0.17, behavior: 'instant' })
    if (goal() >= 1) setPlaying(false)
  }
  const visible = track.getBoundingClientRect().bottom > 0
  if (!visible) {
    for (const a of tags) a.hidden = true
    return
  }
  watch(now - before)
  before = now
  const p = goal()
  // A critically damped spring follows the page, so each flick of the wheel starts and stops softly.
  if (shown < 0 || Math.abs(p - shown) > 0.2) {
    shown = p
    speed = 0
  } else {
    const w = 11
    const s = dt / 1000
    const e = Math.exp(-w * s)
    const x = shown - p
    const y = (speed + w * x) * s
    shown = p + (x + y) * e
    speed = (speed - w * y) * e
  }
  ride.draw(shown, now / 1000)
  root.classList.add('ready')
  const at = shown > 0.985 ? ride.labels() : null
  for (const a of tags) {
    const spot = at?.[a.dataset.spot!]
    a.hidden = !spot
    if (spot) a.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px) translate(-50%, -100%)`
  }
}
let before = 0

function setPlaying(on: boolean) {
  playing = on
  play.textContent = on ? 'Pause' : 'Play'
}
async function start() {
  if (ride) return
  try {
    const [{ createRide, loadRide }] = await Promise.all([import('./index'), document.fonts.load('800 100px "Anek Latin Variable"', '09%')])
    await loadRide(document.body.dataset.base ?? '/')
    ride = createRide(canvas)
  } catch {
    // No WebGL: keep the illustrated version and remove the controls that need it.
    root.dataset.ride = 'off'
    play.hidden = motion.hidden = true
    return
  }
  if (stills) return void Object.assign(window, { ride })
  ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(1_500_000 / (innerWidth * innerHeight)))
  size()
  requestAnimationFrame((t) => {
    last = before = t
    tick(t)
  })
}
function apply() {
  const on = root.dataset.ride === 'on'
  motion.textContent = on ? 'Motion off' : 'Motion on'
  play.hidden = !on
  if (on) void start()
  else setPlaying(false)
}
motion.hidden = false
motion.addEventListener('click', () => {
  root.dataset.ride = root.dataset.ride === 'on' ? 'off' : 'on'
  try { localStorage.setItem('ride', root.dataset.ride) } catch {}
  scrollTo({ top: 0, behavior: 'instant' })
  shown = -1
  apply()
  size()
})
play.addEventListener('click', () => {
  if (!playing && goal() >= 0.999) scrollTo({ top: 0, behavior: 'instant' })
  setPlaying(!playing)
})
// Any deliberate scroll hands control back to the reader.
for (const e of ['wheel', 'touchmove'] as const) addEventListener(e, () => playing && setPlaying(false), { passive: true })
addEventListener('keydown', (e) => playing && /^(Arrow|Page|Home|End| $)/.test(e.key) && e.target !== play && setPlaying(false))
addEventListener('resize', size)
apply()
