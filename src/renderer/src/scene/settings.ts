import type { Version } from './versions'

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

/** Objects that are shown or hidden together. */
export interface LayerSet {
  readonly id: string
  readonly name: string
  readonly hidden: boolean
}

export interface Settings {
  /** Oldest first. */
  readonly versions: readonly Version[]
  /** The name of the template this is. Null for an ordinary drawing. */
  readonly template: string | null
  readonly layerSets: readonly LayerSet[]
  /** Turns lengths on the canvas into real distances. */
  readonly scale: MapScale | null
  /** The classification shown at the top and bottom of every page, export and printout. Only missing from drawings made before every one had to have it. */
  readonly marking: Marking | null
}

/** The usual markings and their standard colours. */
export const markings: readonly Marking[] = [
  { text: 'UNCLASSIFIED', colour: '#007A33' },
  { text: 'CUI', colour: '#502B85' },
  { text: 'SECRET', colour: '#C8102E' },
  { text: 'TOP SECRET', colour: '#FF8C00' }
]

/** Shown among the others, but it can't be chosen. */
export const isUnavailable = (marking: Marking) => marking.text === 'TOP SECRET'

export const defaultSettings: Settings = { marking: markings[0]!, scale: null, layerSets: [], template: null, versions: [] }

export const isColour = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

const longestMarking = 200

const maximumSets = 200

function parseLayerSets(input: unknown): LayerSet[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  return input.slice(0, maximumSets).flatMap((raw: unknown): LayerSet[] => {
    const { id, name, hidden } = (raw ?? {}) as Record<string, unknown>
    if (typeof id !== 'string' || typeof name !== 'string' || seen.has(id)) return []
    seen.add(id)
    return [{ id, name, hidden: hidden === true }]
  })
}

/** Checks a classification from a file. Never guesses one. */
export function parseMarking(input: unknown): Marking | null {
  const { text, colour } = (input ?? {}) as Record<string, unknown>
  const isMarked = typeof text === 'string' && text.trim() !== '' && isColour(colour)
  return isMarked ? { text: text.slice(0, longestMarking), colour } : null
}

/** Rebuilds settings from a file, dropping anything that makes no sense. */
export function parseSettings(input: unknown): Settings {
  const { marking, scale, layerSets, template } = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const { perPixel, unit } = (scale ?? {}) as Record<string, unknown>
  const isScaled = typeof perPixel === 'number' && Number.isFinite(perPixel) && perPixel > 0 && typeof unit === 'string' && Object.hasOwn(distanceUnits, unit)
  return {
    // Read separately, because each one holds a drawing of its own.
    versions: [],
    // A drawing without one stays unmarked until someone chooses.
    marking: parseMarking(marking),
    scale: isScaled ? { perPixel, unit: unit as DistanceUnit } : null,
    layerSets: parseLayerSets(layerSets),
    template: typeof template === 'string' && template.trim() ? template.slice(0, 100) : null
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
