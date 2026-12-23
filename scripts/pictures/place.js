// Runs in the page. One photograph of the ride from a camera of our own.
window.openRide = async () => {
  const { createRide, loadRide } = kit
  await document.fonts.load('800 100px "Anek Latin Variable"', '09%')
  await loadRide('/')
  const canvas = document.getElementById('c')
  return { ride: await createRide(canvas), canvas }
}
/** `eye` and `to` are metres in the rider's frame: x right, y up, z behind him. `only` keeps some things and hides the rest. */
window.photo = (o, { p, eye, to, fov = 35, w, h, rider = false, sky = true, ratio = 2, time = 3, greeting, change, far = 420, story = false, look }) => {
  window.look = look
  const { THREE } = kit
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.05, far)
  cam.position.set(...eye)
  cam.lookAt(...to)
  window.lens = (s) => {
    for (const c of s.scene.children) if (c !== s.planet && !c.isLight && c !== s.sky && c !== s.mount && !story) c.visible = false
    s.mount.visible = rider
    if (!sky) s.sky.visible = false
    const were = s.planet.children.map((c) => c.visible)
    s.renderer.setClearColor(0, 0)
    change?.(s, cam)
    if (!s.done) s.renderer.render(s.scene, cam)
    s.sky.visible = true
    s.planet.children.forEach((c, i) => (c.visible = were[i] ?? true))
  }
  o.ride.resize(w, h, ratio)
  o.ride.draw(p, time, greeting)
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(o.canvas, 0, 0, w, h)
  window.lens = null
  window.look = undefined
  return c
}
