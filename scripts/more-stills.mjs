/**
 * Pictures for the plain version of the page that are not in export-stills.mjs.
 * node scripts/more-stills.mjs [address of a served build]
 */
import { writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const at = process.argv[2] ?? 'http://localhost:4321/portfolio/'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl'] })
const page = await browser.newPage()
await page.goto(`${at}?stills`)
await page.waitForFunction('window.ride?.draw', { timeout: 40000 })
for (const [name, p] of [['scholar', 0.4215]]) {
  const url = await page.evaluate(async (p) => {
    ride.resize(1280, 800, 1)
    await ride.open(p)
    ride.draw(p, 2)
    ride.draw(p, 2)
    return document.querySelector('#scene').toDataURL('image/jpeg', 0.86)
  }, p)
  writeFileSync(new URL(`../public/stills/${name}.jpg`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'))
}
await browser.close()
