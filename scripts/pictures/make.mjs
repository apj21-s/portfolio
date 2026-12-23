// Makes the pictures of the inner pages from the ride's own source. Run it after changing the ride or the rider.
//   node scripts/pictures/make.mjs            everything (about two minutes, needs Chrome)
//   node scripts/pictures/make.mjs home rider only these
// Writes public/places/*.avif, with a .webp beside each for older browsers.
import { studio, bytes } from './stage.mjs'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (f) => fileURLToPath(new URL(f, import.meta.url))
const out = file('../../public/places/')
const want = process.argv.slice(2)
const quality = { road: [50, 72], pocket: [46, 68], cloth: [50, 72], 'cloth-tall': [48, 70], rider: [52, 76], 'out-hole': [44, 66], 'out-land': [36, 58], signpost: [44, 66], 'signpost-tall': [44, 66] }
mkdirSync(out, { recursive: true })

async function save(name, png) {
  if (name === 'card') {
    const { size } = await sharp(png).flatten().jpeg({ quality: 86, mozjpeg: true }).toFile(`${out}share-home.jpg`)
    return console.log('share-home'.padEnd(14), `${Math.round(size / 1024)}K`)
  }
  const [a, w] = quality[name] ?? [52, 74]
  const sizes = []
  for (const [ext, run] of [['avif', (s) => s.avif({ quality: a, effort: 6 })], ['webp', (s) => s.webp({ quality: w, effort: 6 })]]) {
    const { width, height, size } = await run(sharp(png)).toFile(`${out}${name}.${ext}`)
    sizes.push(`${ext} ${Math.round(size / 1024)}K`)
    if (ext === 'avif') sizes.unshift(`${width}x${height}`)
  }
  console.log(name.padEnd(14), sizes.join('  '))
}
/** Cloth and earth for the page backgrounds: one layer of the ride's own photographs, darkened to one colour. */
async function tile(name, layer, [r, g, b], punch, quality, mirror) {
  const S = 512, { data } = await sharp(file('../../public/ride/surface.webp')).extract({ left: 0, top: layer * S, width: S, height: S }).greyscale().raw().toBuffer({ resolveWithObject: true })
  const n = data.length / (S * S), out3 = Buffer.alloc(S * S * 3)
  let mean = 0
  for (let i = 0; i < S * S; i++) mean += data[i * n] / (S * S)
  for (let i = 0; i < S * S; i++) { const k = (data[i * n] / mean) ** punch; out3.set([r, g, b].map((c) => Math.min(255, c * k)), i * 3) }
  let picture = sharp(out3, { raw: { width: S, height: S, channels: 3 } })
  // Denim: only the stretch between two seams, joined to its own mirror image so that it repeats.
  if (mirror) {
    const half = await picture.extract({ left: mirror[0], top: 0, width: mirror[1], height: S }).png().toBuffer()
    picture = sharp(half).extend({ right: mirror[1], background: '#000' }).composite([{ input: await sharp(half).flop().toBuffer(), left: mirror[1], top: 0 }])
  }
  const { size } = await picture.webp({ quality }).toFile(`${out}${name}.webp`)
  console.log(name.padEnd(14), `${Math.round(size / 1024)}K`)
}
/** The picture a link shows when somebody shares the page. */
async function share(name, from, left, behind = '#a9c9de') {
  const { size } = await sharp(`${out}${from}.webp`).flatten({ background: behind }).resize({ height: 630 }).extract({ left, top: 0, width: 1200, height: 630 }).jpeg({ quality: 80, mozjpeg: true }).toFile(`${out}share-${name}.jpg`)
  console.log(`share-${name}`.padEnd(14), `${Math.round(size / 1024)}K`)
}
const load = async (page, ...files) => { for (const f of files) await page.addScriptTag({ path: file(f) }) }

const names = []
const shoot = want.filter((n) => !['road', 'tiles', 'share'].includes(n))
if (!want.length || shoot.length) await studio(async (page) => {
  await load(page, 'bag.js', 'place.js', 'places.js')
  names.push(...(await page.evaluate(async () => Object.keys((window.all = await places((window.o = await openRide())))))))
  for (const name of names) {
    if (want.length && !want.includes(name)) continue
    await save(name, bytes(await page.evaluate(async (n) => { const u = all[n]().toDataURL('image/png'); await new Promise((r) => setTimeout(r, 20)); return u }, name)))
  }
})
if (!want.length || want.includes('tiles')) {
  await tile('denim', 8, [14, 34, 60], 1.5, 48, [226, 240])
  await tile('soil', 1, [60, 32, 20], 0.55, 40)
  await tile('plaster', 5, [233, 229, 218], 0.32, 40)
  await tile('wood', 6, [168, 116, 70], 1.1, 52)
}
if (!want.length || want.includes('share')) {
  await share('mock-portal', 'desks', 144)
  await share('artora', 'cloth', 144)
  await share('stride', 'pocket', 144)
  await share('about', 'home', 144)
}
if (!want.length || want.includes('road')) await studio(async (page) => {
  await load(page, 'bag.js', 'road.js')
  const { url, ...about } = await page.evaluate((o) => road(o), { perMetre: 40 })
  await save('road', bytes(url))
  console.log(JSON.stringify(about))
})
