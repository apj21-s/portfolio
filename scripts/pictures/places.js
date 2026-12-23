// Runs in the page. Every picture on the inner pages except the long road, one function each.
// Sizes are the sizes of the files; `alpha` pictures are cut out so that the page shows behind them.
const WHEEL = 0.357 // as in src/ride/rider.ts
window.places = async (o) => {
  const { THREE, track, kit: k } = kit
  const hello = { idle: 1, wave: 1 }
  const G = {}
  const near = (s, a, off, d = 0.05) => { const n = track.normalAt(a, off / s.R, new THREE.Vector3()); return s.planet.children.filter((c) => c.position.lengthSq() && c.position.clone().normalize().angleTo(n) < d) }
  const empty = (s) => { for (const c of s.planet.children) c.visible = false }
  const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
  const strip = (list) => { const c = sheet(list[0].width * list.length, list[0].height), g = c.getContext('2d'); list.forEach((x, i) => g.drawImage(x, i * x.width, 0)); return c }
  const crop = (c, x, y, w, h) => { const d = sheet(w, h); d.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h); return d }

  // AceIIIT: the desks outside the campus, from as low as a chair. The gate is behind us, so it is left out.
  G.desks = () => photo(o, { p: 0.742, eye: [-0.2, 1.2, 1.7], to: [-5.35, 2.16, -0.95], fov: 54, w: 1920, h: 900, change: (s) => near(s, track.LAP3 + 0.92, 0).forEach((c) => (c.visible = false)) })

  // Artora: the cloth from very near, once wide and once for a phone.
  G.cloth = () => hangCloth(o, paintCloth(2300, 1078, { sun: [0.795, 0.37, 104], straps: [0.625, 0.915], land: 0.7, unit: 1.12 }), 1920, 900)
  G['cloth-tall'] = () => hangCloth(o, paintCloth(1080, 1800, { sun: [0.73, 0.485, 92], straps: [], land: 0.6, unit: 1.25 }), 900, 1500)
  // The bag at four moments, hanging. One picture each.
  for (const i of [0, 1, 2, 3]) G[`bag-${i}`] = () => {
    const b = makeBag(i)
    b.rotation.y = [0.13, -0.12, 0.1, -0.14][i]
    return photo(o, { p: 0.752, eye: [0, 3, 18], to: [0, 2.95, 0], fov: 21.4, w: 440, h: 620, sky: false, change: (s, cam) => { empty(s); cam.setViewOffset(620, 620, 90, 0, 440, 620); s.scene.add(b); setTimeout(() => s.scene.remove(b)) } })
  }

  // Stride: inside the pocket with the way out cut open, and the moment he rides out.
  const inside = (s) => { for (const c of s.planet.children) c.visible = c.isGroup && c.children.some((m) => m.material?.uniforms?.lampAt) }
  G.pocket = () => photo(o, { p: 0.918, eye: [-0.7, 1.5, 2.6], to: [-1.75, 1.62, -3], fov: 60, w: 1920, h: 900, sky: false, change: inside })
  // The mouth of the pocket, the road outside, and him: three pictures from one camera, laid over each other on the page.
  const out = { eye: [-0.2, 1.45, 2.1], to: [0.75, 1.3, -3], fov: 60, w: 1600, h: 900 }
  const outside = (s) => { for (const c of s.planet.children) if (c.isGroup && c.children.some((m) => m.material?.uniforms?.lampAt)) c.visible = false }
  G['out-hole'] = () => photo(o, { ...out, p: 0.935, sky: false, change: inside })
  G['out-land'] = () => photo(o, { ...out, p: 0.962, change: outside })
  // At this time the scarf flies clear of his head.
  G['out-rider'] = () => crop(photo(o, { ...out, p: 0.962, sky: false, rider: true, time: 2, change: empty }), 400, 0, 800, 900)

  // About: at home. The waving hand goes from side to side in five small pictures laid over the still one.
  // The fifth swing, because his eyes are open all through it: `blinkAt` in rider.ts decides when he blinks.
  const WAVE = [1205, 250, 190, 230]
  const home = (i) => photo(o, { p: 0.97, eye: [2.9, 1.35, 1.5], to: [-2.6, 1.72, 1.3], fov: 40, w: 1920, h: 900, rider: true, greeting: hello, change: (s) => { for (const c of s.planet.children) if (c.isGroup && c.children.some((m) => m.material?.uniforms?.lampAt)) c.visible = false }, time: (10 * Math.PI - Math.PI / 2 + (Math.PI / 4) * i) / 7.5 })
  G.home = () => home(0)
  G['home-wave'] = () => strip([0, 1, 2, 3, 4].map((i) => crop(home(i), ...WAVE)))
  // Four ages, the same distance from the camera, on a common ground line.
  // He is half turned, so he is asked to look twice as far round as the camera stands.
  const LOOK = 2 * Math.atan2(-4.2, 3)
  ;[[0.1, 0.5], [0.262, 0.5], [0.43, 0.5], [0.985, 0.5]].forEach(([p, idle], i) => (G[`age-${i}`] = () => photo(o, { look: LOOK, p, eye: [4.2, 1.25, -3], to: [0, 1.02, 0], fov: 26.5, w: 480, h: 560, sky: false, rider: true, greeting: { idle, wave: 0 }, time: 2, change: empty })))

  // The card a link to the home page shows. His face and the raised hand stay inside the middle square,
  // because some apps crop the card to one. The kite comes a little nearer than in the ride, and its string
  // is drawn again: the ride's own faces the ride's camera.
  G.card = () => photo(o, { p: 0.9705, time: 2, eye: [1.55, 1.35, 0.8], to: [-0.14, 1.76, -0.18], fov: 45, w: 1200, h: 630, rider: true, story: true, greeting: hello, change: (s, cam) => {
    for (const c of s.planet.children) if (c.isInstancedMesh && c.geometry.attributes.fly) c.visible = false
    const flying = s.scene.children.find((c) => c.isGroup && c.visible && c.position.z < -8 && c.position.y > 4)
    flying.position.add(new THREE.Vector3(-1.2, -1.3, 0.6))
    const line = kit.props.cord(0xb3122b, 0.0075)
    line.set(new THREE.Vector3(0.1, s.mount.position.y + 1.24, -0.42), flying.position, 0.5, cam.position)
    s.scene.add(line.mesh)
    setTimeout(() => s.scene.remove(line.mesh))
  } })

  // Behind the third age: the lander, which the long road passes too fast to show.
  G.moon = () => photo(o, { p: 0.435, eye: [0, 1.4, 5], to: [-0.75, 1.65, 0], fov: 40, w: 900, h: 634 })

  // Not found: the signpost in the storm, with three boards to write on.
  const post = () => {
    const g = new THREE.Group(), t = new k.Kit().of('wood', 0.7, true)
    t.rod([0, -0.8, 0], [0, 3.3, 0], 0.075, 0x6d655a, 10)
    for (const [y, x, a, l] of [[2.88, 0.62, 0.03, 2.5], [2.24, -0.42, -0.035, 2.35], [1.6, 0.5, 0.02, 2.4]]) t.box([l, 0.48, 0.07], 0xc4b495, [x, y, 0.1], [0, 0, a])
    g.add(t.mesh(k.solid))
    return g
  }
  const storm = (view) => photo(o, { p: 0.53, fov: 38, story: true, ...view, change: (s) => {
    for (const c of s.planet.children) if (c.position.lengthSq() && c.isMesh && !c.isInstancedMesh) c.visible = false
    near(s, track.LAP2 + 4.95, 4.3, 0.12).forEach((c) => (c.visible = false))
    const g = post(), l = new THREE.PointLight(0xffd9a0, 24, 9, 1.6)
    g.position.set(1.4, -0.1, -0.6); l.position.set(1.2, 2.7, 2.4)
    s.scene.add(g, l)
    setTimeout(() => s.scene.remove(g, l))
  } })
  G.signpost = () => storm({ eye: [1.0, 1.75, 5.6], to: [-0.3, 1.95, 0], w: 1920, h: 900 })
  G['signpost-tall'] = () => storm({ eye: [1.05, 1.75, 6.0], to: [1.42, 2.3, 0], fov: 46, w: 900, h: 1200 })

  // Him from the side, riding: one turn of the pedals in eight pictures, for the road at the end of each page.
  const turnOf = 2 * Math.PI * 1.1 * WHEEL * 2.6
  const side = (i) => {
    let a = 0.7, b = 0.76
    const want = track.metres(0.7) + (i / 8) * turnOf
    for (let n = 0; n < 30; n++) { const m = (a + b) / 2; if (track.metres(m) < want) a = m; else b = m }
    return photo(o, { p: a, eye: [30, 3.4, 0], to: [0, 1.06, 0], fov: 4.7, w: 200, h: 180, ratio: 3, sky: false, rider: true, time: 3 + i * 0.02, change: empty })
  }
  G.rider = () => strip([0, 1, 2, 3, 4, 5, 6, 7].map(side))
  return G
}
