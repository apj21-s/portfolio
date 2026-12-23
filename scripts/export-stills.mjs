// Regenerates public/stills and the share image from the ride. Needs `npm run preview` running.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
const at = { hero: 0, world: 0.11, gate: 0.17, pillars: 0.255, ninth: 0.385, moon: 0.468, rain: 0.52, leap: 0.637, campus: 0.735, street: 0.79, puja: 0.845, pocket: 0.92, on: 0.98, 'mock-portal': 0.742, artora: 0.756, ayojon: 0.84, stride: 0.93 }
const file = (p) => `.shots/export/p${String(Math.round(p * 1000)).padStart(4, '0')}.jpg`
mkdirSync('public/stills', { recursive: true })
execFileSync('node', ['scripts/stills.mjs', '.shots/export', '1280x800', Object.values(at).join(',')], { stdio: 'inherit' })
for (const [name, p] of Object.entries(at)) copyFileSync(file(p), `public/stills/${name}.jpg`)
execFileSync('node', ['scripts/stills.mjs', '.shots/export', '1200x630', '0.64'], { stdio: 'inherit' })
copyFileSync(file(0.64), 'public/share.jpg')
