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

const goal = () => {
  const box = track.getBoundingClientRect()
  return Math.max(0, Math.min(1, -box.top / (box.height - innerHeight)))
}
const size = () => ride?.resize(canvas.clientWidth, canvas.clientHeight, ratio)

/**
 * Sharpness first: the picture never goes below one full pixel per screen pixel on ordinary displays.
 * It starts sharper than that, steps down only when many frames in a row are late, and climbs back when they are not.
 */
const pixels = () => innerWidth * innerHeight
const floor = () => Math.min(1, Math.sqrt(2_200_000 / pixels()))
const top = () => Math.max(floor(), Math.min(Math.max(devicePixelRatio, 1.5), 2, Math.sqrt(2_600_000 / pixels())))
let ceiling = 9
let refresh = 1000 / 60
let warm = 0
let late = 0
let frames = 0
let bad = 0
let good = 0
function watch(ms: number) {
  // Loading and returning to the tab cause short stalls that say nothing about the machine.
  if (++warm < 90 || ms > 200) return
  refresh = Math.min(refresh, Math.max(ms, 1000 / 144))
  frames++
  if (ms > Math.max(refresh, 1000 / 60) * 1.45) late++
  if (frames < 60) return
  const share = late / frames
  frames = late = 0
  if (share > 0.3) {
    good = 0
    if (++bad >= 2 && ratio > floor()) {
      bad = 0
      ceiling = ratio * 0.95
      ratio = Math.max(floor(), ratio * 0.85)
      size()
    }
  } else {
    bad = 0
    const best = Math.min(top(), ceiling)
    if (share < 0.05 && ++good >= 4 && ratio < best && Math.abs(speed) < 0.002) {
      good = 0
      ratio = Math.min(best, ratio * 1.15)
      size()
    }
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
// Draw a few places once, very small, so every material is ready before the first scroll.
  ride.resize(96, 60, 1)
  for (const p of [0.14, 0.33, 0.45, 0.56, 0.66, 0.83, 1]) {
    ride.draw(p, 0)
    await new Promise(requestAnimationFrame)
  }
  ratio = top()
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
addEventListener('resize', () => {
  ratio = Math.min(top(), Math.max(floor(), ratio))
  size()
})
apply()
