// Regenerates public/stills and the share image from the ride. Needs `npm run preview` running.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
const at = { hero: 0, start: 0.07, 'mock-portal': 0.21, artora: 0.31, ayojon: 0.44, october: 0.54, stride: 0.655, jump: 0.83, finish: 1 }
const file = (p) => `.shots/export/p${String(Math.round(p * 1000)).padStart(4, '0')}.jpg`
mkdirSync('public/stills', { recursive: true })
execFileSync('node', ['scripts/stills.mjs', '.shots/export', '1280x800', Object.values(at).join(',')], { stdio: 'inherit' })
for (const [name, p] of Object.entries(at)) copyFileSync(file(p), `public/stills/${name}.jpg`)
execFileSync('node', ['scripts/stills.mjs', '.shots/export', '1200x630', '1'], { stdio: 'inherit' })
copyFileSync(file(1), 'public/share.jpg')
