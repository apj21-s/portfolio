/**
 * Draws the picture that stands on the home page until the ride is live: its first frame, very wide, and one for phones.
 * node scripts/first-picture.mjs [address of a served build]
 */
import { writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const at = process.argv[2] ?? 'http://localhost:4321/portfolio/'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl'] })
const page = await browser.newPage()
await page.goto(`${at}?stills`)
await page.waitForFunction('window.ride?.draw', { timeout: 40000 })
for (const [name, w, h] of [['first', 2400, 1000], ['first-tall', 780, 1688]]) {
  const url = await page.evaluate(async (w, h) => {
    ride.resize(w, h, 1)
    await ride.open(0)
    ride.draw(0, 2)
    ride.draw(0, 2)
    return document.querySelector('#scene').toDataURL('image/webp', 0.86)
  }, w, h)
  writeFileSync(new URL(`../public/ride/${name}.webp`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'))
}
await browser.close()
