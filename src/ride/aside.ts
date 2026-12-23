import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'
import type { Woven } from './cloth'
import type { Arrays, Row } from './strands'
import type { Work } from './work'

/** Long sums are done by a worker, so the page never waits for them. Without one they are done here. */
type Waiting = { job: keyof Work; args: unknown[]; done: (out: unknown) => void; fail: (e: unknown) => void }
const waiting = new Map<number, Waiting>()
let worker: Worker | null | undefined, last = 0

const here = async ({ job, args, done, fail }: Waiting) => {
  try { done(((await import('./work')).work[job] as (...a: unknown[]) => unknown)(...args)) } catch (e) { fail(e) }
}
function hire() {
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: { id, out } }) => { waiting.get(id)?.done(out); waiting.delete(id) }
    worker.onerror = () => { worker = null; for (const w of waiting.values()) void here(w); waiting.clear() }
  } catch { worker = null }
}
export function aside<K extends keyof Work>(job: K, ...args: Parameters<Work[K]>): Promise<ReturnType<Work[K]>> {
  if (worker === undefined) hire()
  return new Promise((done, fail) => {
    const w: Waiting = { job, args, done: done as Waiting['done'], fail }
    if (!worker) return void here(w)
    waiting.set(++last, w)
    worker.postMessage({ id: last, job, args })
  })
}

export function geometry({ index, attributes, morphs }: Arrays) {
  const g = new BufferGeometry(), row = ([array, size, normalized]: Row) => new BufferAttribute(array, size, normalized)
  g.setIndex(new BufferAttribute(index, 1))
  for (const [name, r] of Object.entries(attributes)) g.setAttribute(name, row(r))
  if (morphs) {
    g.morphTargetsRelative = true
    for (const [name, rows] of Object.entries(morphs)) g.morphAttributes[name as 'position'] = rows.map(row)
  }
  return g
}

/** The pages of a cloth as repeating pictures. The first of two is its colour. */
export const pictures = ({ size, pages }: Woven) => pages.map((page, i) => {
  const t = new DataTexture(page, size, size)
  if (!i && pages.length > 1) t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
})
