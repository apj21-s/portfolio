// Renders the ride at chosen scroll positions using the locally installed Chrome.
// node scripts/stills.mjs <outDir> <width>x<height> <p,p,p...> [url]
import puppeteer from 'puppeteer-core'
import { mkdirSync, writeFileSync } from 'node:fs'
const [out = '.shots', size = '1200x750', list = '0,.09,.2,.31,.44,.54,.7,.83,1', url = 'http://localhost:4321/portfolio/'] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl'] })
try {
  const page = await browser.newPage()
  page.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 600)))
  page.on('pageerror', (e) => console.log('pageerror', e.message))
  await page.setViewport({ width, height })
  await page.goto(url + '?stills')
  await page.waitForFunction('window.ride?.draw', { timeout: 40000 })
  for (const p of list.split(',')) {
    const r = await page.evaluate((p, w, h) => {
      const canvas = document.querySelector('canvas')
      ride.resize(w, h, 1)
      ride.draw(p, 3)
      return { data: canvas.toDataURL('image/jpeg', 0.86), ...ride.info() }
    }, +p, width, height)
    const name = `${out}/p${String(Math.round(p * 1000)).padStart(4, '0')}.jpg`
    writeFileSync(name, Buffer.from(r.data.split(',')[1], 'base64'))
    console.log(name, r.calls, 'calls', r.triangles, 'triangles')
  }
} finally {
  await browser.close()
}
