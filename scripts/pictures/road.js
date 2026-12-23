// Runs in the page. The whole ride unrolled into one long picture: he is taken out, the planet turns under a
// camera that looks across the road, and each column of the picture is one moment of the ride in its own light.
// Written for road.mjs; see there for how to run it.
window.road = async ({ perMetre, slice = 2, only = null }) => {
  const { THREE, createRide, loadRide, track, props, kit: k } = kit
  const { LAP2, LAP3, pAt, theta, radius, frame, normalAt, smooth, clamp, lerp } = track
  await document.fonts.load('800 100px "Anek Latin Variable"', '09%')
  await loadRide('/')
  const canvas = document.getElementById('c')
  const ride = await createRide(canvas)
  const TOP = 10.4, LOW = -1.35, SS = 2
  const H = Math.round((TOP - LOW) * perMetre)

  // The road in stretches. `p` picks the light and what stands there; `gone` and `turn` are the liberties taken so
  // that every place faces the reader: gates are seen from the front, and nothing stands between us and the bag.
  const same = (a) => clamp(pAt(a), 0.074, 1)
  const L3 = LAP3
  const stretch = [
    { from: -0.95, to: 0.5, p: () => 0.045, keep: 'night' },
    { from: 0.72, to: 4.3, p: (a) => clamp(pAt(a) + 0.02, 0.085, 0.145) },
    { from: LAP2 + 0.2, to: LAP2 + 2.3, p: () => 0.164, keep: 'gate' },
    { from: LAP2 + 1.1, to: LAP2 + 2.84, p: (a) => lerp(0.262, 0.267, (a - LAP2 - 1.1) / 1.74), keep: 'school' },
    { from: LAP2 + 2.92, to: LAP2 + 3.78, p: same },
    { from: LAP2 + 3.62, to: LAP2 + 4.42, p: () => 0.432 },
    { from: LAP2 + 4.5, to: LAP2 + 5.35, p: () => 0.506, keep: 'rain' },
    { from: L3 + 0.42, to: L3 + 2.3, p: (a) => clamp(pAt(a), 0.68, 0.752), keep: 'campus' },
    { from: L3 + 1.42, to: L3 + 2.42, p: (a) => lerp(0.757, 0.776, smooth(0.25, 0.9, a - L3 - 1.42)), keep: 'street' },
    { from: L3 + 2.5, to: L3 + 3.52, p: () => 0.836, keep: 'puja' },
    { from: L3 + 3.86, to: L3 + 4.86, p: () => 0.962, keep: 'pocket' },
    { from: L3 + 4.95, to: L3 + 5.95, p: (a) => clamp(pAt(a), 0.962, 1) },
  ]
  const FADE = 2.4 // metres over which one stretch becomes the next
  let x = 0
  for (const s of stretch) {
    s.R = radius(s.p((s.from + s.to) / 2))
    s.length = (s.to - s.from) * s.R
    s.x = x
    x += s.length - FADE
  }
  const metres = x + FADE
  const W = Math.round(metres * perMetre)
  const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
  const out = sheet(W, H), g = out.getContext('2d')

  const SW = 120
  ride.resize(SW * SS, H * SS, 1)
  const cam = new THREE.OrthographicCamera(-SW / 2 / perMetre, SW / 2 / perMetre, TOP, LOW, 1, 400)
  const PITCH = 0.17
  cam.position.set(80 * Math.cos(PITCH), 80 * Math.sin(PITCH), 0)
  cam.lookAt(0, 0, 0)
  let now = null, sky = null
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), box = new THREE.Box3()
  /** What stands at this angle and this far to the side, if it is there at the moment. */
  const find = (planet, R, a, off) => {
    let best = null, d = 0.05
    for (const c of planet.children) {
      if (!c.visible || !c.position.lengthSq()) continue
      const e = v.copy(c.position).normalize().angleTo(normalAt(a, off / R, new THREE.Vector3()))
      if (e < d) { d = e; best = c }
    }
    return best
  }
  /** Moves a thing to the far side of the road and turns it to us. */
  const face = (o, R, a, off, yaw, size) => {
    if (!o) return
    const f = frame(a, off / R)
    o.position.copy(f.up).multiplyScalar(R)
    o.quaternion.copy(frame(a).quaternion).multiply(q.setFromAxisAngle(Y, yaw))
    if (size) o.scale.setScalar(size)
  }
  const tote = makeBag(3)
  let moon = null
  const extras = []
  const hang = (o, a, up, off, size, tilt = 0) => extras.push({ o, a, up, off, size, tilt })
  hang(props.kite(props.his).group, 3.3, 5.0, -1, 1.5, 0.12)
  const mine = props.kite(props.his).group
  hang(mine, LAP2 + 3.42, 4.6, -1, 1.7, -0.1)
  ;[[3.02, 4.3], [3.14, 5.9], [3.27, 5.1], [3.58, 5.7], [3.66, 4.4]].forEach(([a, u], i) => hang(props.plainKite(i).group, LAP2 + a, u, -1.6, 1.2, (i % 3) * 0.25 - 0.2))
  hang(props.kite(props.his).group, L3 + 5.7, 5.2, -1, 1.5, 0.2)

  // The phone in the pocket, as large as the bag down the road: a jeans pocket with its double seam, rivets and a phone.
  const jeans = (() => {
    const o = new THREE.Group(), kt = new k.Kit().of('denim', 0.5)
    const w = 1.95, h = 3.9, edge = (d) => { const s = new THREE.Shape(); s.moveTo(-w + d, h - d); s.lineTo(-w * 0.9 + d, 1.05 + d * 0.4); s.quadraticCurveTo(-w * 0.86, 0.72 + d * 0.6, -w * 0.6, 0.55 + d * 0.8); s.lineTo(0, 0.08 + d); s.lineTo(w * 0.6, 0.55 + d * 0.8); s.quadraticCurveTo(w * 0.86, 0.72 + d * 0.6, w * 0.9 - d, 1.05 + d * 0.4); s.lineTo(w - d, h - d); s.closePath(); return s }
    kt.add(new THREE.ExtrudeGeometry(edge(0), { depth: 0.36, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 10 }), 0x4f7bb0, [0, 0, -0.18])
    kt.box([w * 2 + 0.2, 0.42, 0.5], 0x4a74a8, [0, h - 0.2, 0.03])
    kt.of()
    for (const d of [0.13, 0.27]) {
      const line = edge(d).getSpacedPoints(76)
      for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1]; if (a.y < h - 0.5 || b.y < h - 0.5) kt.rod([a.x, a.y, 0.31], [lerp(a.x, b.x, 0.66), lerp(a.y, b.y, 0.66), 0.31], 0.026, 0xe0962e, 5) }
    }
    for (const y of [h - 0.09, h - 0.33]) for (let i = 0; i < 25; i++) kt.rod([-w + 0.05 + i * 0.157, y, 0.31], [-w + 0.15 + i * 0.157, y, 0.31], 0.026, 0xe0962e, 5)
    for (const x of [-1, 1]) kt.ball(0.11, 0xc47a49, [x * (w - 0.08), h - 0.21, 0.3], [1, 1, 0.5], 2)
    // The phone, showing the step count as marks and not as a number.
    kt.box([1.36, 2.7, 0.16], 0x15181d, [0.25, h + 0.25, -0.02], [0, 0, -0.1]).box([1.2, 2.46, 0.02], 0xf3e8cf, [0.255, h + 0.25, 0.075], [0, 0, -0.1])
    for (let i = 0; i < 13; i++) { const x = -0.45 + i * 0.075, y = 0.42 + 0.3 * Math.sin(i * 1.05) ** 2 * (i % 2 ? 1 : 0.55); kt.rod([0.3 + x + 0.11, h + y - x * 0.1, 0.095], [0.3 + x + 0.11, h + 0.36 - x * 0.1, 0.095], 0.022, 0xc3142d, 4) }
    o.add(kt.mesh(k.solid, 0.9))
    return o
  })()

  window.lens = ({ renderer, scene, planet, mount, sky: s, R }) => {
    moon ??= s.children[3]
    for (const c of scene.children) if (c !== planet && !c.isLight) c.visible = false
    planet.quaternion.copy(frame(now.a).quaternion).invert()
    if (now.fixed) planet.position.y = -R * (1 + kit.terrain.heightAt(normalAt(now.a, 0, v)))
    const at = (a, off) => find(planet, R, a, off)
    const arch = at(LAP2 + 1.25, 0), hall = at(LAP2 + 1.98, -6.2), folk = at(LAP2 + 0.9, 0), wall = at(L3 + 0.92, 0), block = at(L3 + 1.4, -5.9), bag = at(L3 + 1.84, -3.5), cane = at(L3 + 3, 0)
    const hide = (...list) => { for (const o of list) if (o) o.visible = false }
    // Our side of the road stays low, and each stretch shows only its own place.
    for (const c of planet.children) {
      if (!c.visible || !c.position.lengthSq() || c === arch || c === wall || c === cane) continue
      const n = v.copy(c.position).normalize(), side = track.roadDistance(n)
      box.setFromObject(c); const tall = box.getSize(v).y
      if (side > 0.07 && tall > 0.9) c.visible = false
      if (now.keep === 'campus' && side < -0.1 && tall > 1.6 && c !== block) c.visible = false
      if (now.keep === 'pocket' && c.children.length > 5) c.visible = false
    }
    if (now.keep === 'gate') hide(hall, folk)
    if (now.keep === 'school') hide(arch, folk)
    if (now.keep === 'street') hide(block)
    if (now.keep === 'pocket') for (const c of planet.children) if (!c.position.lengthSq() && c.isGroup) for (const m of c.children) if (m.material?.uniforms?.lampAt) c.visible = false
    face(arch, R, LAP2 + 1.25, -2.6, Math.PI / 2)
    face(hall, R, LAP2 + 1.98, -3.4, Math.PI / 2, 0.86)
    face(wall, R, L3 + 0.86, -2.4, Math.PI / 2)
    let desks = []
    if (now.keep === 'campus') {
      const all = [0, 1].flatMap((r) => [0, 1, 2, 3].map((j) => [at(L3 + 1.16 + j * 0.12, -2.1 - r * 1.15), r, j]))
      desks = all.filter((d) => !d[1]).map((d) => d[0])
      all.forEach(([o, r, j]) => o && (r ? (o.visible = false) : face(o, R, L3 + 1.5 + j * 0.165, -1.7, Math.PI / 2, 1.75)))
      face(block, R, L3 + 1.78, -5.4, Math.PI / 2)
    }
    face(cane, R, L3 + 3, -2.2, Math.PI / 2)
    hide(bag)
    if (now.keep === 'rain') [[4.62, 1.75], [4.92, -1.8], [5.2, 1.9]].forEach(([a, off]) => { const o = at(LAP2 + a, off); if (o) { o.visible = true; face(o, R, LAP2 + a, -1.5, Math.PI / 2) } })
    planet.add(jeans, tote, moon)
    tote.visible = now.keep === 'street'
    if (tote.visible) face(tote, R, L3 + 1.86, -3, Math.PI / 2 - 0.1, 0.98)
    moon.visible = now.i === 0
    if (moon.visible) { const f = frame(-0.42); moon.position.copy(f.up).multiplyScalar(R + 8).addScaledVector(f.right, -9); moon.scale.setScalar(1.05) }
    jeans.visible = now.keep === 'pocket'
    if (jeans.visible) face(jeans, R, L3 + 4.36, -2.6, Math.PI / 2 - 0.12, 1.12)
    for (const e of extras) {
      planet.add(e.o)
      const f = frame(e.a, e.off / R)
      e.o.position.copy(f.up).multiplyScalar(R + e.up)
      e.o.quaternion.copy(frame(e.a).quaternion).multiply(q.setFromAxisAngle(Y, Math.PI / 2))
      e.o.rotateZ(e.tilt)
      // High things turn on a wider circle than the ground, so the camera would squeeze them. Widen them first.
      e.o.scale.set((e.size * (R + e.up)) / R, e.size, e.size)
      e.o.visible = Math.abs(e.a - now.a) < 0.7
    }
    const u = s.children[0].material.uniforms, c = s.children[2].material.uniforms
    sky = { top: u.top.value.getStyle(), low: u.low.value.getStyle(), bright: c.bright.value.getStyle(), shade: c.shade.value.getStyle(), cloud: c.alpha.value, stars: s.children[1].visible ? s.children[1].material.uniforms.alpha.value : 0 }
    renderer.setClearColor(0, 0)
    const hut = at(0.12, -2.55)
    const whole = { hut, moon, arch, hall, cane, tote, jeans, block: now.keep === 'campus' ? block : null }
    if (now.only !== undefined) {
      const were = planet.children.map((c) => c.visible)
      for (const c of planet.children) c.visible = !!now.only && c === whole[now.only]
      for (const c of scene.children) if (now.only === 'rider' && c === mount) c.visible = true
      renderer.render(scene, cam)
      planet.children.forEach((c, n) => (c.visible = were[n]))
      return
    }
    hide(...Object.values(whole))
    if (now.desks) {
      const were = planet.children.map((c) => c.visible)
      for (const c of planet.children) c.visible = desks.includes(c)
      renderer.render(scene, cam)
      planet.children.forEach((c, n) => (c.visible = were[n]))
      return
    }
    // Plants last, and only those beyond the near edge of the road, so that no bush stands in front.
    const plants = []
    planet.traverse((o) => o.isInstancedMesh && o.visible && plants.push(o))
    for (const o of plants) o.visible = false
    renderer.render(scene, cam)
    planet.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.layers.set(1) })
    for (const o of plants) o.visible = true
    renderer.autoClear = false
    renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1.7)]
    renderer.render(scene, cam)
    renderer.clippingPlanes = []
    renderer.autoClear = true
    planet.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.layers.set(0) })
  }

  const clouds = await createImageBitmap(await (await fetch('/ride/clouds.webp')).blob())
  /** One of the three clouds, coloured for the hour as the ride does it. */
  const cloud = (i, bright, shade) => {
    const c = sheet(768, 448), t = c.getContext('2d')
    t.drawImage(clouds, 0, 448 * i, 768, 448, 0, 0, 768, 448)
    const d = t.getImageData(0, 0, 768, 448), rgb = (s) => s.match(/\d+/g).map(Number), A = rgb(shade), B = rgb(bright)
    for (let j = 0; j < d.data.length; j += 4) {
      const l = smooth(0.38, 0.98, (d.data[j] + d.data[j + 1] + d.data[j + 2]) / 765)
      for (let n = 0; n < 3; n++) d.data[j + n] = lerp(A[n], B[n], l)
    }
    t.putImageData(d, 0, 0)
    return c
  }
  /** One thing photographed whole and straight on: a building that must not bend, or the rider himself. */
  const WIDE = 24
  const shot = (p, a, i, only, time = 3) => {
    ride.resize(WIDE * perMetre * SS, H * SS, 1)
    cam.left = -WIDE / 2; cam.right = WIDE / 2; cam.updateProjectionMatrix()
    now = { a, i, keep: stretch[i].keep, fixed: false, only }
    ride.draw(p, time)
    const c = sheet(WIDE * perMetre, H), t = c.getContext('2d')
    t.imageSmoothingQuality = 'high'
    t.drawImage(canvas, 0, 0, WIDE * perMetre, H)
    ride.resize(SW * SS, H * SS, 1)
    cam.left = -SW / 2 / perMetre; cam.right = -cam.left; cam.updateProjectionMatrix()
    return c
  }
  const random = k.seeded(21)
  const horizon = H * (TOP / (TOP - LOW)) * 0.98
  for (const [i, s] of stretch.entries()) {
    const w = Math.round(s.length * perMetre), X = Math.round(s.x * perMetre)
    if (only && !only.includes(i)) continue
    const desksOnly = sheet(w, H), gd = desksOnly.getContext('2d')
    const ground = sheet(w, H), gg = ground.getContext('2d'), air = sheet(w, H), ga = air.getContext('2d'), hours = []
    for (let c = 0; c < w; c += slice) {
      const a = s.from + ((c + slice / 2) / w) * (s.to - s.from), p = s.p(a)
      now = { a, i, keep: s.keep, fixed: Math.abs(theta(p) - a) > 1e-3 }
      ride.draw(p, 3)
      gg.drawImage(canvas, (SW / 2 - slice / 2) * SS, 0, slice * SS, H * SS, c, 0, slice, H)
      if (s.keep === 'campus' && a > L3 + 1.35) {
        now = { ...now, desks: true }
        ride.draw(p, 3)
        gd.drawImage(canvas, (SW / 2 - slice / 2) * SS, 0, slice * SS, H * SS, c, 0, slice, H)
      }
      const f = ga.createLinearGradient(0, 0, 0, horizon)
      f.addColorStop(0, sky.top); f.addColorStop(1, sky.low)
      ga.fillStyle = sky.low; ga.fillRect(c, 0, slice, H)
      ga.globalAlpha = 0.8; ga.fillStyle = f; ga.fillRect(c, 0, slice, H); ga.globalAlpha = 1
      hours.push(sky)
    }
    const hour = (c) => hours[clamp(Math.floor(c / slice), 0, hours.length - 1)]
    for (let n = 0; n < s.length * 3.2; n++) {
      const c = random() * w, y = random() * horizon * 0.86, b = hour(c).stars * (0.25 + 0.6 * random()), r = (0.5 + 1.1 * random() ** 4) * perMetre / 30
      if (b > 0.05) { ga.fillStyle = `rgba(255,247,230,${b})`; ga.fillRect(c, y, r, r) }
    }
    for (let c = (2 + random() * 4) * perMetre; c < w; c += (6 + random() * 5) * perMetre) {
      const h = hour(c), cw = (3.4 + random() * 3.2) * perMetre, y = (0.06 + 0.34 * random()) * H
      if (h.cloud < 0.05) continue
      ga.globalAlpha = Math.min(1, h.cloud) * 0.95
      ga.drawImage(cloud(Math.floor(random() * 3), h.bright, h.shade), c - cw / 2, y - cw * 0.29, cw, cw * 0.583)
      ga.globalAlpha = 1
    }
    ga.drawImage(ground, 0, 0)
    const place = (a) => ((a - s.from) / (s.to - s.from)) * w
    // Buildings go a little way into the ground: cut them where the verge of the road hides them.
    const put = (a, only, p = s.p(a)) => {
      const cut = only === 'rider' ? H : Math.round((TOP - 0.12) * perMetre)
      ga.drawImage(shot(p, a, i, only), 0, 0, WIDE * perMetre, cut, Math.round(place(a) - (WIDE / 2) * perMetre), 0, WIDE * perMetre, cut)
    }
    ;({ night: [['moon', -0.42], ['hut', 0.1]], gate: [['arch', LAP2 + 1.25]], school: [['hall', LAP2 + 1.98]], campus: [['block', L3 + 1.78]], street: [['tote', L3 + 1.86, 0.752]], puja: [['cane', L3 + 3]], pocket: [['jeans', L3 + 4.36]] })[s.keep]?.forEach(([name, a, p]) => put(a, name, p))
    // The desks stand in front of the campus.
    if (s.keep === 'campus') { const f = place(L3 + 1.4), t = place(L3 + 2.16); ga.save(); ga.beginPath(); ga.rect(f, H * (TOP - 2.6) / (TOP - LOW), t - f, H); ga.clip(); ga.drawImage(desksOnly, 0, 0); ga.restore() }
    // Himself, younger: more than once in the same picture, as scroll painters do it.
    for (const [n, a, kiteAt] of [[1, 2.62, [3.3, 5.0]], [3, LAP2 + 1.62], [4, LAP2 + 3.16, [LAP2 + 3.42, 4.6]], [5, LAP2 + 3.86]]) if (n === i) {
      const p = n === 5 ? 0.43 : n === 3 ? 0.262 : n === 4 ? 0.36 : 0.115
      put(a, 'rider', p)
      if (kiteAt) {
        const X0 = place(a) + 0.3 * perMetre, Y0 = (TOP - (n === 1 ? 0.85 : 1.25)) * perMetre, X1 = place(kiteAt[0]), Y1 = (TOP - kiteAt[1] + 0.35) * perMetre
        ga.strokeStyle = '#b3122b'; ga.lineWidth = perMetre * 0.035
        ga.beginPath(); ga.moveTo(X0, Y0); ga.quadraticCurveTo(X0 + (X1 - X0) * 0.62, Y0 - (Y0 - Y1) * 0.18, X1, Y1); ga.stroke()
      }
    }
    if (s.keep === 'rain') for (let n = 0; n < s.length * 34; n++) {
      const c = random() * w, y = random() * H * 0.92, l = (0.25 + 0.5 * random()) * perMetre
      ga.strokeStyle = `rgba(205,218,236,${0.12 + 0.3 * random()})`; ga.lineWidth = perMetre / 32
      ga.beginPath(); ga.moveTo(c, y); ga.lineTo(c - l * 0.16, y + l); ga.stroke()
    }
    // Blend the start of this stretch over the end of the last one.
    if (i && !only) {
      const f = ga.createLinearGradient(0, 0, FADE * perMetre, 0)
      f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000')
      ga.globalCompositeOperation = 'destination-in'
      ga.fillStyle = f; ga.fillRect(0, 0, w, H)
    }
    g.drawImage(air, X, 0)
  }
  return { url: out.toDataURL('image/png'), W, H, metres, starts: stretch.map((s) => +(s.x / metres).toFixed(4)), lengths: stretch.map((s) => +(s.length / metres).toFixed(4)) }
}
