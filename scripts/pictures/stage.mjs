// A small photo studio for the pictures on the inner pages. It opens the ride's own source in Chrome with one
// change: a `lens` hook gets the scene just before each frame is drawn, so a script can choose its own camera
// and what is in the picture. Nothing in src/ride has to know about it.
import { createServer } from 'vite'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const swap = (code, from, to) => {
  if (!(from instanceof RegExp || code.includes(from))) throw new Error(`src/ride has changed: "${from}" is no longer there. Update scripts/pictures/stage.mjs.`)
  return code.replace(from, to)
}
const hook = {
  name: 'lens',
  transform(code, id) {
    // He blinks half way through a turn, which is where the pictures of his four ages catch him.
    if (id.endsWith('/src/ride/rider.ts')) return swap(code, 'const turning = ', 'const turning = 0 * ')
    if (!id.endsWith('/src/ride/index.ts')) return
    // In a photograph he looks at the photographer, not at the camera of the ride.
    code = swap(code, 'yaw: clamp(yaw, -3.2, 3.2)', 'yaw: window.look ?? clamp(yaw, -3.2, 3.2)')
    code = swap(code, 'antialias: true,', 'antialias: true, alpha: true, preserveDrawingBuffer: true,')
    // The one that draws the frame, not the one that warms up a material in a corner.
    const frame = /renderer\.render\(scene, camera\)(?=;?\s*for \(const o of held\) o\.visible = true)/
    return swap(code, code.match(frame) ? frame : 'the frame in draw()', 'window.lens ? (terrain.mesh.children.forEach((c) => (c.visible = true)), window.lens({ renderer, scene, camera, planet, mount, sky: sky.group, landmarks, terrain, light, sun, hemi, p, time, R })) : renderer.render(scene, camera)')
  },
  resolveId: (id) => (id === '/studio.js' ? id : null),
  load: (id) => id === '/studio.js' ? `
    import '@fontsource-variable/anek-latin/standard.css'
    import * as THREE from 'three'
    import { createRide, loadRide } from '/src/ride/index.ts'
    import * as track from '/src/ride/track.ts'
    import * as props from '/src/ride/props.ts'
    import * as kit from '/src/ride/kit.ts'
    import * as terrain from '/src/ride/terrain.ts'
    import { createStudio } from '/src/ride/studio.ts'
    window.kit = { THREE, createRide, loadRide, track, props, kit, terrain, createStudio }` : null,
  configureServer(s) {
    s.middlewares.use((q, r, next) => q.url === '/studio' ? (r.setHeader('content-type', 'text/html'), r.end('<!doctype html><canvas id="c"></canvas><script type="module" src="/studio.js"></script>')) : next())
  },
}

/** Opens the studio, runs `work(page)` and closes everything again. */
export async function studio(work) {
  const server = await createServer({
    root, configFile: false, logLevel: 'error', cacheDir: join(tmpdir(), 'pictures-vite'), plugins: [hook], appType: 'custom',
    server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } }, optimizeDeps: { noDiscovery: true, include: [] },
  })
  await server.listen()
  const { port } = server.httpServer.address()
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=gl-egl'] })
  try {
    const page = await browser.newPage()
    page.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log(m.text().slice(0, 500)))
    page.on('pageerror', (e) => console.log('pageerror', e.message))
    await page.goto(`http://127.0.0.1:${port}/studio`)
    await page.waitForFunction('window.kit', { timeout: 40000 })
    return await work(page)
  } finally {
    await browser.close()
    await server.close()
  }
}
export const bytes = (url) => Buffer.from(url.split(',')[1], 'base64')
