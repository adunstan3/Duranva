/** Settings that belong to the drawing as a whole, and are saved and undone with it. */
export interface Marking {
  readonly text: string
  /** A hex colour for the bands. */
  readonly colour: string
}

export const distanceUnits = {
  m: 'metres',
  km: 'kilometres',
  ft: 'feet',
  mi: 'miles',
  nmi: 'nautical miles'
} as const
export type DistanceUnit = keyof typeof distanceUnits

export interface MapScale {
  /** The real distance that one pixel stands for. */
  readonly perPixel: number
  readonly unit: DistanceUnit
}

export interface Settings {
  /** Turns lengths on the canvas into real distances. */
  readonly scale: MapScale | null
  /** The classification shown at the top and bottom of every page, export and printout. */
  readonly marking: Marking | null
}

export const defaultSettings: Settings = { marking: null, scale: null }

/** The usual markings and their standard colours. */
export const markings: readonly Marking[] = [
  { text: 'UNCLASSIFIED', colour: '#007A33' },
  { text: 'CUI', colour: '#502B85' },
  { text: 'CONFIDENTIAL', colour: '#0033A0' },
  { text: 'SECRET', colour: '#C8102E' },
  { text: 'TOP SECRET', colour: '#FF8C00' }
]

export const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

const longestMarking = 200

/** Rebuilds settings from a file, dropping anything that makes no sense. */
export function parseSettings(input: unknown): Settings {
  const { marking, scale } = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const { perPixel, unit } = (scale ?? {}) as Record<string, unknown>
  const isScaled = typeof perPixel === 'number' && Number.isFinite(perPixel) && perPixel > 0 && typeof unit === 'string' && Object.hasOwn(distanceUnits, unit)
  const { text, colour } = (marking ?? {}) as Record<string, unknown>
  const isMarked = typeof text === 'string' && text.trim() !== '' && isColour(colour)
  return {
    marking: isMarked ? { text: text.slice(0, longestMarking), colour } : null,
    scale: isScaled ? { perPixel, unit: unit as DistanceUnit } : null
  }
}

/** How tall a band is on something of this size. */
export const bandHeight = ({ width, height }: { width: number; height: number }) =>
  Math.max(14, Math.min(width, height) * 0.04)

/** Black or white, whichever is easier to read on a colour. */
export function readableOn(colour: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as [number, number, number]
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#000000' : '#FFFFFF'
}
