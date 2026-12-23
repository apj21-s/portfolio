import type { Ride } from './index'

const root = document.documentElement
const track = document.getElementById('ride')!
const canvas = document.getElementById('scene') as HTMLCanvasElement
const play = document.getElementById('play') as HTMLButtonElement
const motion = document.getElementById('motion') as HTMLButtonElement
const film = document.getElementById('film')!
const lines = [...film.querySelectorAll<HTMLElement>('[data-from]')].map((el) => ({ el, from: +el.dataset.from!, to: +el.dataset.to!, seen: -1 }))
const hint = document.getElementById('hint')
const stills = new URLSearchParams(location.search).has('stills')

let ride: Ride | null = null
let shown = -1
let speed = 0
let ratio = 1
let playing = false
let last = 0
/** Seconds since the reader last scrolled, and how far he has turned round to them. */
let rest = 0
let turned = 0
let stopped = 0

const goal = () => {
  const box = track.getBoundingClientRect()
  return Math.max(0, Math.min(1, -box.top / (box.height - innerHeight)))
}
const size = () => ride?.resize(canvas.clientWidth, canvas.clientHeight, ratio)

/**
 * Sharpness first: the picture never goes below one full pixel per screen pixel on ordinary displays.
 * It starts sharper than that, goes straight to the size the machine can keep up with, and climbs back when there is room.
 */
const pixels = () => innerWidth * innerHeight
const floor = () => Math.min(1, Math.sqrt(2_200_000 / pixels()))
const top = () => Math.max(floor(), Math.min(Math.max(devicePixelRatio, 1.5), 2, Math.sqrt(2_600_000 / pixels())))
let ceiling = 9
let refresh = 1000 / 60
let warm = 0
let late = 0
let frames = 0
let good = 0
let sum = 0
/** The last frame also made something ready for a later scene. */
let busy = false
function watch(ms: number) {
  // Loading, preparing and returning to the tab cause short stalls that say nothing about the machine.
  if (++warm < 45 || ms > 200 || busy) return
  refresh = Math.min(refresh, Math.max(ms, 1000 / 144))
  frames++
  sum += ms
  if (ms > Math.max(refresh, 1000 / 60) * 1.45) late++
  if (frames < 40) return
  const share = late / frames, mean = sum / frames, was = ratio
  frames = late = sum = 0
  if (share > 0.3) {
    good = 0
    if (ratio > floor()) {
      ceiling = ratio * 0.95
      ratio = Math.max(floor(), ratio * Math.max(0.72, Math.min(0.93, Math.sqrt(18 / mean))))
      size()
    }
  } else {
    const best = Math.min(top(), ceiling)
    if (share < 0.05 && ++good >= 4 && ratio < best && Math.abs(speed) < 0.002) {
      good = 0
      ratio = Math.min(best, ratio * 1.15)
      size()
    }
  }
  if (ratio !== was) try { localStorage.setItem('sharp', String(ratio)) } catch {}
}

function tick(now: number) {
  requestAnimationFrame(tick)
  const dt = Math.min(100, now - last)
  last = now
  if (root.dataset.ride !== 'on') return
  if (playing) {
    scrollBy({ top: (dt / 1000) * innerHeight * 0.24, behavior: 'instant' })
    if (goal() >= 1) setPlaying(false)
  }
  const visible = track.getBoundingClientRect().bottom > 0
  if (!visible) {
    film.style.visibility = 'hidden'
    return
  }
  film.style.visibility = ''
  watch(now - before)
  // Making things ready may take a small share of the time while somebody scrolls: the longer the last step held the picture up, the longer the next one waits.
  if (busy) next = now + Math.max(0, now - before - 1.5 * refresh) * (lacking ? 1 : 5)
  before = now
  const p = goal()
  // A critically damped spring follows the page, so each flick of the wheel starts and stops softly.
  if (shown < 0 || far || Math.abs(p - shown) > 0.2) {
    // The very first picture is drawn as soon as it can be.
    far = more && root.classList.contains('ready')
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
  // The words answer the scroll from the first moment, also while the models are still on their way.
  say(shown)
  if (!ride) return
  // After a jump the last picture stays until the new place is built, so the page never stands still for it.
  if (far) {
    busy = true
    const until = performance.now() + 45
    let step
    do step = ride.reach(shown)
    while (step === 'more' && performance.now() < until)
    if (step !== 'there') return
    far = false
  }
  // Nobody scrolling: he puts a foot down, turns round, and waves. Any scroll sends him on his way.
  const moving = playing || Math.abs(p - shown) > 0.0006 || Math.abs(speed) > 0.002
  rest = moving ? 0 : rest + dt / 1000
  // He looks up, waves once, and goes back to what he was doing. Still nobody scrolling: after a while he looks up again.
  const c = rest > 0.7 ? (rest - 0.7) % 11.5 : 99
  const ease = (from: number, to: number, up: number, down: number) => from + (to - from) * (1 - Math.exp((-dt / 1000) * (to > from ? up : down)))
  turned = ease(turned, c < 4.7 ? 1 : 0, 4.2, moving ? 8 : 2.6)
  stopped = ease(stopped, rest > 0.7 ? 1 : 0, 4.2, 8)
  const wave = c < 4.7 ? Math.max(0, Math.min(1, (c - 0.6) / 0.45, (3.9 - c) / 0.5)) : 0
  const soft = (x: number) => x * x * (3 - 2 * x)
  // The scenes further on are made ready in small steps between frames, before this frame is drawn.
  busy = (lacking > 0 || more) && (!moving || now >= next)
  const until = performance.now() + (moving ? 4 : 9)
  if (busy) {
    let step
    do step = ride.prepare(shown, !moving)
    while (step === 'more' && performance.now() < until)
    more = step !== 'there'
  }
  lacking = ride.draw(shown, now / 1000, { idle: turned < 0.004 ? 0 : turned, wave: soft(wave), foot: stopped < 0.004 ? 0 : stopped }, true)
  root.classList.add('ready')
  dispatchEvent(new Event('ride:drawn'))
}
let more = true
/** Things missing from the picture because they are not ready yet. */
let lacking = 0
/** A jump has gone to a place that is not built yet. */
let far = false
/** When the next step may be taken. */
let next = 0
/** Lines rise into place and leave before the next one, tied to the same number as the picture. */
function say(p: number) {
  let most = 0
  for (const l of lines) {
    const edge = 0.007
    const a = Math.max(0, Math.min(1, (p - l.from) / edge + (l.from <= 0 ? 1 : 0), l.to >= 1 ? 1 : (l.to - p) / edge))
    if (l.from > 0) most = Math.max(most, a)
    if (a === l.seen) continue
    l.seen = a
    l.el.style.opacity = a.toFixed(3)
    l.el.style.transform = `translateY(${((1 - a) * (p < l.from + edge ? 14 : -10)).toFixed(1)}px)`
    l.el.style.visibility = a > 0.01 ? 'visible' : 'hidden'
  }
  // The corner is shaded only while words stand in it.
  if (most !== words) film.parentElement!.style.setProperty('--words', String((words = most)))
  hint?.classList.toggle('gone', p > 0.012)
}
let before = 0
let words = -1

function setPlaying(on: boolean) {
  playing = on
  play.textContent = on ? 'Pause' : 'Play'
  play.toggleAttribute('data-on', on)
}
let starting = false
async function start() {
  if (starting) return
  starting = true
  try {
    const [{ createRide, loadRide }] = await Promise.all([import('./index'), document.fonts.load('800 100px "Anek Latin Variable"', '09%')])
    const { later } = await loadRide(document.body.dataset.base ?? '/', stills || goal() > 0.1)
    const next = await createRide(canvas)
    if (stills) return void (await later, Object.assign(window, { ride: next }))
    // On a later visit it starts at the size this machine kept up with last time.
    try { ratio = +localStorage.getItem('sharp')! } catch {}
    ratio = Math.min(top(), Math.max(floor(), ratio || 9))
    next.resize(canvas.clientWidth, canvas.clientHeight, ratio)
    await next.open(goal())
    ride = next
  } catch {
    // No WebGL: keep the illustrated version and remove the controls that need it.
    root.dataset.ride = 'off'
    play.hidden = motion.hidden = true
    return
  }
}
function apply() {
  const on = root.dataset.ride === 'on'
  motion.textContent = on ? 'Motion off' : 'Motion on'
  play.hidden = !on
  if (on) void start()
  else setPlaying(false)
  // As plain pages every line is shown, so nothing the ride hid may stay hidden.
  if (!on) for (const l of [{ el: film, seen: 0 }, ...lines]) l.el.removeAttribute('style')
  for (const l of lines) l.seen = -1
}
// Other pages open the ride at a moment: #at=0.75.
function jump() {
  const p = +(/^#at=([01]?\.?\d+)$/.exec(location.hash)?.[1] ?? NaN)
  if (!(p <= 1)) return
  if (root.dataset.ride === 'on') scrollTo({ top: track.offsetTop + p * (track.offsetHeight - innerHeight), behavior: 'instant' })
  else lines.findLast((l) => l.from <= p)?.el.closest('section')?.scrollIntoView()
  shown = -1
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
// The border cuts to another chapter: do not race there.
addEventListener('ride:cut', () => { shown = -1 })
addEventListener('resize', () => {
  ratio = Math.min(top(), Math.max(floor(), ratio))
  size()
})
apply()
jump()
addEventListener('hashchange', jump)
// The picture on screen when the reader leaves or reloads, kept for the moment before the scene is live again.
addEventListener('pagehide', () => {
  if (!ride || shown < 0 || root.dataset.ride !== 'on') return
  try {
    ride.draw(goal(), performance.now() / 1000, undefined, true)
    sessionStorage.setItem('last', JSON.stringify({ w: innerWidth, h: innerHeight, url: canvas.toDataURL('image/webp', 0.82) }))
  } catch {}
})
requestAnimationFrame((t) => {
  last = before = t
  tick(t)
})
