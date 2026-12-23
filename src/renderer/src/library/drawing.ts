/**
 * Symbols are pieces of SVG with two placeholder colours, swapped for the element's own when it's
 * drawn. Line widths are left out, because they follow the element's border width at any size.
 */
export const strokeColour = '%STROKE%'
export const fillColour = '%FILL%'

export interface SymbolItem {
  /** Saved in drawings, so it must never change. */
  readonly id: string
  readonly name: string
  readonly category: Category
  /** Extra words that find this in a search. */
  readonly keywords?: string
  readonly size: number
  readonly art: string
}

export const categories = ['Coverage and links', 'Antennas', 'Radio and radar', 'Vehicles and aircraft', 'People', 'Terrain', 'Buildings', 'General'] as const
export type Category = (typeof categories)[number]

/** Lines only. */
export const line = (d: string) => `<path d="${d}"/>`
/** A closed shape, with the element's fill. */
export const shape = (d: string) => `<path d="${d}" fill="${fillColour}"/>`
/** A solid shape, in the line colour. */
export const solid = (d: string) => `<path d="${d}" fill="${strokeColour}"/>`
export const thin = (d: string) => `<path d="${d}" stroke-dasharray="3 4"/>`
export const box = (x: number, y: number, w: number, h: number, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fillColour}"/>`
export const circle = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fillColour}"/>`
export const dot = (x: number, y: number, r = 2.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${strokeColour}"/>`

const round = (n: number) => Math.round(n * 10) / 10

/** A smooth line through computed points. */
export function plot(steps: number, at: (t: number) => readonly [number, number]): string {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [x, y] = at(i / steps)
    return `${i ? 'L' : 'M'}${round(x)} ${round(y)}`
  }).join('')
}

/** Curved waves spreading from a point. The direction is in degrees, clockwise from the right. */
export function waves(x: number, y: number, radii: readonly number[], direction = 0, spread = 40): string {
  const point = (r: number, degrees: number) => {
    const angle = (degrees * Math.PI) / 180
    return `${round(x + r * Math.cos(angle))} ${round(y + r * Math.sin(angle))}`
  }
  return radii.map((r) => `M${point(r, direction - spread)}A${r} ${r} 0 0 1 ${point(r, direction + spread)}`).join('')
}
