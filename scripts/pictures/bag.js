// Runs in the page. A canvas bag with the same painting as the one in the ride, at four moments of its making:
// 0 bare cloth, 1 pencil sketch, 2 first colours, 3 finished.
window.paintBag = (stage, S = 1024) => {
  const { kit: k } = kit
  const c0 = Object.assign(document.createElement('canvas'), { width: S, height: S }), c = c0.getContext('2d')
  c.scale(S / 1024, S / 1024)
  c.fillStyle = '#eadfc6'
  c.fillRect(0, 0, 1024, 1024)
  const grain = k.seeded(7)
  for (let i = 0; i < 1024; i += 4) {
    c.fillStyle = `rgba(120,95,55,${0.03 + grain() * 0.05})`
    c.fillRect(i, 0, 1.5, 1024)
    c.fillRect(0, i, 1024, 1.5)
  }
  const wave = (y, amp, f, o, r) => { const q = []; for (let x = 176; x <= 848; x += 8) q.push([x, y + Math.sin(x * f + o) * amp + (r() - 0.5) * 6]); return q }
  const hills = [['#8f98cf', 585, 20, 0.013, 0], ['#4c5bb0', 655, 24, 0.011, 2], ['#28307a', 735, 18, 0.014, 4]]
  const frame = () => {
    const r = k.seeded(3)
    c.beginPath()
    for (let i = 0; i <= 160; i++) {
      const t = i / 40, s = Math.floor(t) % 4, f = t - Math.floor(t), j = (r() - 0.5) * 9
      c.lineTo(...[[180 + f * 664, 250 + j], [844 + j, 250 + f * 580], [844 - f * 664, 830 + j], [180 + j, 830 - f * 580]][s])
    }
  }
  if (stage >= 2) {
    c.save(); frame(); c.clip()
    const r = k.seeded(11)
    c.fillStyle = '#f4d99a'; c.fillRect(150, 220, 730, 640)
    for (let i = 0; i < 110; i++) {
      c.strokeStyle = `rgba(${230 + r() * 20},${165 + r() * 40},90,.16)`; c.lineWidth = 8 + r() * 16; c.lineCap = 'round'
      const y = 250 + r() * 340
      c.beginPath(); c.moveTo(170 + r() * 300, y); c.lineTo(500 + r() * 360, y + (r() - 0.5) * 24); c.stroke()
    }
    hills.forEach(([color, y, a, f, o], i) => {
      if (stage === 2 && i > 0) return
      const q = wave(y, a, f, o, r)
      c.fillStyle = color; c.beginPath(); c.moveTo(176, 850); q.forEach((p) => c.lineTo(...p)); c.lineTo(848, 850); c.fill()
      // Dry brush along each hill.
      for (let n = 0; n < 26; n++) { const p = q[Math.floor(r() * (q.length - 14))]; c.strokeStyle = `rgba(255,255,255,${0.04 + r() * 0.08})`; c.lineWidth = 3 + r() * 7; c.beginPath(); c.moveTo(p[0], p[1] + 14 + r() * 60); c.quadraticCurveTo(p[0] + 50, p[1] + 4 + r() * 60, p[0] + 60 + r() * 90, p[1] + 16 + r() * 60); c.stroke() }
    })
    if (stage === 3) {
      c.fillStyle = '#d8902a'; c.beginPath(); c.arc(520, 455, 84, 0, 7); c.fill()
      c.strokeStyle = '#d8902a'; c.lineWidth = 11; c.lineCap = 'round'
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, l = 140 + r() * 22; c.beginPath(); c.moveTo(520 + Math.cos(a) * 112, 455 + Math.sin(a) * 112); c.lineTo(520 + Math.cos(a) * l, 455 + Math.sin(a) * l); c.stroke() }
    }
    c.restore()
  }
  if (stage === 1 || stage === 2) {
    // Pencil. On the half painted bag it still shows where colour has not reached.
    const r = k.seeded(5)
    c.strokeStyle = `rgba(62,58,60,${stage === 1 ? 0.78 : 0.5})`; c.lineCap = 'round'
    for (let pass = 0; pass < 2; pass++) {
      c.lineWidth = pass ? 2.4 : 4
      if (stage === 1) { c.save(); c.translate(pass * 3, pass * -2); frame(); c.stroke(); c.restore() }
      c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * 6.5; c.lineTo(520 + Math.cos(a) * (84 + (r() - 0.5) * 3 + pass * 3), 455 + Math.sin(a) * (84 + (r() - 0.5) * 3)) } c.stroke()
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + (r() - 0.5) * 0.04, l = 142 + r() * 20; c.beginPath(); c.moveTo(520 + Math.cos(a) * 112, 455 + Math.sin(a) * 112); c.lineTo(520 + Math.cos(a) * l, 455 + Math.sin(a) * l); c.stroke() }
      hills.forEach(([, y, a, f, o], i) => { if (stage === 2 && i === 0) return; c.beginPath(); wave(y + pass * 3, a, f, o, r).forEach((p) => c.lineTo(...p)); c.stroke() })
    }
    if (stage === 1) { c.lineWidth = 2; for (let i = 0; i < 42; i++) { const x = 200 + i * 15, y = 770 + (r() - 0.5) * 8; c.beginPath(); c.moveTo(x, y + 40); c.lineTo(x + 26, y); c.stroke() } }
  }
  c.setLineDash([16, 11]); c.strokeStyle = '#a98c55'; c.lineWidth = 4.5
  c.strokeRect(30, 30, 964, 964)
  c.beginPath(); c.moveTo(30, 100); c.lineTo(994, 100); c.stroke()
  return c0
}

/** The bag itself: a soft front and back, open at the top, two handles. About 4 wide and 4 tall, handles above. */
window.makeBag = (stage, sag = 1) => {
  const { THREE, kit: k, track } = kit, { lerp } = track
  const w = 2, h = 4.1, d = 0.5, g = new THREE.Group()
  const side = (s) => {
    const p = new THREE.PlaneGeometry(w * 2, h, 40, 40), a = p.attributes.position
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i) / w, v = a.getY(i) / h + 0.5
      const belly = (1 - u * u) * (0.3 + 0.7 * (1 - v)) * 0.4 * sag
      const fold = 0.05 * Math.sin(u * 7 + v * 3) * v ** 2 + 0.035 * Math.sin(u * 13 - v * 6) + 0.05 * Math.sin((u + v) * 5.2) * (1 - v)
      a.setXYZ(i, u * w * lerp(1, 0.95, v) + Math.sin(v * 7) * 0.02, v * h - 0.1 * (1 - Math.abs(u)) * v, s * (d * lerp(1, 0.3, v) * (1 - u ** 8) + belly + fold * (1 - u ** 6)))
    }
    p.computeVertexNormals()
    return p
  }
  const map = new THREE.CanvasTexture(paintBag(stage)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const plain = new THREE.CanvasTexture(paintBag(0)); plain.colorSpace = THREE.SRGBColorSpace
  g.add(k.shadowed(new THREE.Mesh(side(1), new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }))), k.shadowed(new THREE.Mesh(side(-1), new THREE.MeshLambertMaterial({ map: plain, side: THREE.DoubleSide, color: 0xcbbf9f }))))
  const kt = new k.Kit().of('cloth', 1.5)
  for (const z of [0.2, -0.2]) for (const o of [-0.06, 0.06]) kt.tube([[-0.86 + o, 3.3, z * 1.5], [-0.86 + o, 4.2, z], [-0.62 + o * 0.7, 5.2, z * 0.6], [0, 5.85 - o, z * 0.2], [0.62 - o * 0.7, 5.2, z * 0.6], [0.86 - o, 4.2, z], [0.86 - o, 3.3, z * 1.5]], 0.075, 0xe6dabd, 40, 7)
  g.add(kt.mesh(k.solid))
  return g
}

/** The cloth of the bag from very near: bare canvas for the words, the painting along the bottom, two straps sewn on. */
window.paintCloth = (W, H, { sun, straps, land, unit = 1 }) => {
  const { kit: k } = kit
  const el = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = el.getContext('2d')
  const r = k.seeded(17), U = unit
  c.fillStyle = '#ecdfc4'; c.fillRect(0, 0, W, H)
  for (let i = 0; i < W; i += 3) { c.fillStyle = `rgba(120,95,55,${0.02 + r() * 0.05})`; c.fillRect(i, 0, 1.4, H) }
  for (let i = 0; i < H; i += 3) { c.fillStyle = `rgba(120,95,55,${0.02 + r() * 0.05})`; c.fillRect(0, i, W, 1.4) }
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(110,80,40,${0.06 + r() * 0.1})`; c.fillRect(r() * W, r() * H, 4 + r() * 26, 1.5) }
  const stroke = (color, w, q) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); q.forEach((p) => c.lineTo(...p)); c.stroke() }
  /** Paint pulled along by a flat brush: many thin hairs that run dry. */
  const brush = (color, w, q, dry = 0.35) => {
    for (let h = -w / 2; h < w / 2; h += 2.2 * U) {
      if (r() < dry * 0.35) continue
      const a = Math.floor(r() * 3), b = q.length - Math.floor(r() * r() * q.length * dry)
      c.globalAlpha = 0.55 + r() * 0.45
      stroke(color, 1.6 * U + r() * 2.2 * U, q.slice(a, b).map(([x, y]) => [x, y + h + (r() - 0.5) * U]))
    }
    c.globalAlpha = 1
  }
  // The wash of evening sky behind the hills, stopped short of the words.
  const top = (x) => H * (land - 0.17) - H * 0.12 * Math.exp(-(((x / W - sun[0]) / 0.22) ** 2)) + Math.sin(x * 0.006 / U) * 14 * U
  for (let i = 0; i < 150; i++) {
    const y0 = r(), x0 = r() * W * 1.1 - W * 0.1, l = (0.12 + r() * 0.3) * W, q = []
    for (let x = x0; x < x0 + l; x += 16 * U) q.push([x, top(x) + y0 * (H * (land + 0.12) - top(x)) + Math.sin(x * 0.01 + i) * 4 * U])
    if (q.length > 4) brush(['#f3d695', '#f0c987', '#efbf7c', '#f6dfae'][i % 4], (16 + r() * 26) * U, q, 0.7)
  }
  const [sx, sy] = [sun[0] * W, sun[1] * H], R = sun[2] * U
  c.fillStyle = '#db8f2b'; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2; c.lineTo(sx + Math.cos(a) * (R + (r() - 0.5) * 5 * U), sy + Math.sin(a) * (R + (r() - 0.5) * 5 * U)) } c.fill()
  for (let n = 0; n < 5; n++) { const q = []; for (let i = 0; i <= 50; i++) { const a = (i / 50) * 6.6 + n; q.push([sx + Math.cos(a) * R * (0.2 + n * 0.17), sy + Math.sin(a) * R * (0.2 + n * 0.17)]) } brush(n % 2 ? '#d88826' : '#dd932f', R * 0.16, q, 0.8) }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.05, l = R * (1.62 + 0.3 * r()), q = []; for (let t = 0; t <= 8; t++) { const d = R * 1.32 + (l - R * 1.32) * (t / 8); q.push([sx + Math.cos(a) * d, sy + Math.sin(a) * d]) } stroke('#d98a26', 13 * U, q); stroke('#e6a548', 4 * U, q) }
  ;[['#8f98cf', '#a3abd9', 0, 22, 0.0052, 0], ['#4c5bb0', '#6170c0', 0.06, 26, 0.0044, 2], ['#28307a', '#3a4492', 0.13, 20, 0.0056, 4]].forEach(([color, light, down, amp, f, o]) => {
    const y = (x) => H * (land + down) + (Math.sin((x * f) / U + o) * amp + Math.sin((x * f * 2.7) / U + o * 2) * amp * 0.25) * U
    c.fillStyle = color; c.beginPath(); c.moveTo(-10, H + 10); for (let x = -10; x <= W + 10; x += 7 * U) c.lineTo(x, y(x) + (r() - 0.5) * 2.2 * U); c.lineTo(W + 10, H + 10); c.fill()
    for (let i = 0; i < 90; i++) { const x0 = r() * W, l = (60 + r() * 240) * U, d = (8 + r() * r() * 110) * U, q = []; for (let x = x0; x < x0 + l; x += 14 * U) q.push([x, y(x) + d]); c.globalAlpha = 0.5; stroke(r() < 0.5 ? light : color, (2 + r() * 5) * U, q) }
    c.globalAlpha = 1
  })
  // Straps, folded webbing with a boxed cross of thread.
  for (const x of straps) {
    const w = 74 * U, h = 190 * U, X = x * W
    c.fillStyle = 'rgba(70,45,15,.28)'; c.fillRect(X + 5 * U, -5, w + 3 * U, h + 9 * U)
    c.fillStyle = '#ddcba2'; c.fillRect(X, -5, w, h)
    for (let i = 0; i < w; i += 5 * U) { c.fillStyle = `rgba(110,80,40,${0.1 + r() * 0.12})`; c.fillRect(X + i, -5, 1.8 * U, h) }
    c.setLineDash([13 * U, 8 * U]); c.strokeStyle = '#8d6d36'; c.lineWidth = 3.6 * U
    c.strokeRect(X + 9 * U, h - 84 * U, w - 18 * U, 72 * U)
    c.beginPath(); c.moveTo(X + 9 * U, h - 84 * U); c.lineTo(X + w - 9 * U, h - 12 * U); c.moveTo(X + w - 9 * U, h - 84 * U); c.lineTo(X + 9 * U, h - 12 * U); c.stroke()
    c.setLineDash([])
  }
  return el
}
/** Hangs a painted cloth in evening light so that its folds and weave show. */
window.hangCloth = (o, art, w, h) => {
  const { THREE } = kit
  const map = new THREE.CanvasTexture(art); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const A = w / h, g = new THREE.PlaneGeometry(2 * A * 1.02, 2.04, 220, 110), a = g.attributes.position
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i)
    a.setZ(i, 0.05 * Math.sin(x * 1.7 + y * 0.5) + 0.014 * Math.sin(x * 4.3 - y * 0.8 + 1) + 0.004 * Math.sin(x * 11 + y * 2))
  }
  g.computeVertexNormals()
  const cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 1 }))
  const scene = new THREE.Scene()
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.1); sun.position.set(-3.4, 2.2, 2.6)
  scene.add(cloth, sun, new THREE.HemisphereLight(0xfbf6f2, 0xf0dfc4, 2.0))
  return photo(o, { p: 0.75, eye: [0, 0, 5], to: [0, 0, 0], fov: 2 * Math.atan(1 / 5) * 180 / Math.PI, w, h, sky: false, change: (s, cam) => {
    const tone = s.renderer.toneMapping
    s.renderer.toneMapping = THREE.NoToneMapping
    s.renderer.render(scene, cam)
    s.renderer.toneMapping = tone
    s.done = true
  } })
}
