import { check, cord } from './cloth'
import { crop, mane, tufts } from './strands'

/** Everything that is only sums, and long ones. */
export const work = { tufts, crop, mane, check, cord }
export type Work = typeof work
