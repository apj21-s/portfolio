import type { motifs } from './motifs'
/**
 * The long picture of the whole ride, public/places/road.avif, made by scripts/pictures/road.js.
 * `x` is where a place stands in it, from 0 (left edge) to 1. `p` is the moment of the ride a reader goes back to.
 */
export const ROAD = { width: 4780, height: 470, metres: 119.49 }
export interface Stop { x: number; p: number; motif: keyof typeof motifs }
export const stops = {
  childhood: { x: 0.1033, p: 0.11, motif: 'kite' },
  school: { x: 0.2626, p: 0.265, motif: 'gate' },
  moon: { x: 0.3842, p: 0.44, motif: 'moon' },
  'mock-portal': { x: 0.5863, p: 0.75, motif: 'campus' },
  artora: { x: 0.6708, p: 0.79, motif: 'bag' },
  ayojon: { x: 0.766, p: 0.85, motif: 'lamp' },
  stride: { x: 0.8569, p: 0.915, motif: 'cycle' },
  home: { x: 0.9228, p: 0.985, motif: 'hut' },
} satisfies Record<string, Stop>
export type Place = keyof typeof stops
/** The order in which the case studies stand along the road. */
export const along: Place[] = ['mock-portal', 'artora', 'ayojon', 'stride']
