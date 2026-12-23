import { setPatches, shapeGround, type Patch } from './ground'

/** Works out the ground on a second thread, so the page can load everything else meanwhile. */
self.onmessage = ({ data }: MessageEvent<Patch[]>) => {
  setPatches(data)
  const ground = shapeGround()
  ;(self as unknown as Worker).postMessage(ground, Object.values(ground).map((a) => a.buffer as ArrayBuffer))
}
