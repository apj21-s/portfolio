import { work, type Work } from './work'

/** Runs beside the page: one piece of work in, its result out, without copying the arrays. */
const buffers = (o: unknown, found = new Set<ArrayBuffer>()): Set<ArrayBuffer> => {
  if (ArrayBuffer.isView(o)) found.add(o.buffer as ArrayBuffer)
  else if (o && typeof o === 'object') for (const v of Object.values(o)) buffers(v, found)
  return found
}
addEventListener('message', ({ data: { id, job, args } }: MessageEvent<{ id: number; job: keyof Work; args: unknown[] }>) => {
  const out = (work[job] as (...a: unknown[]) => unknown)(...args)
  ;(postMessage as (m: unknown, t: Transferable[]) => void)({ id, out }, [...buffers(out)])
})
