import { antennaItems } from './antennas'
import { fillColour, strokeColour, type SymbolItem } from './drawing'
import { drawnItems } from './drawings'
import { iconItems } from './icons'
import { presetItems } from './presets'
import { isMilitary, militaryArt, militaryName, type Art } from './military'

export const libraryItems: readonly SymbolItem[] = [...presetItems, ...antennaItems, ...drawnItems, ...iconItems]

const byId = new Map(libraryItems.map((item) => [item.id, item]))
const cache = new Map<string, Art | null>()

/** Room for lines that run along the edge. */
const margin = 3

export function symbolArt(id: string): Art | null {
  if (!cache.has(id)) {
    const item = byId.get(id)
    const [start, size] = item?.size === 100 ? [-margin, 100 + margin * 2] : [0, item?.size ?? 0]
    cache.set(id, item ? { viewBox: [start, start, size, size], body: item.art } : militaryArt(id))
  }
  return cache.get(id)!
}

export const symbolName = (id: string) => byId.get(id)?.name ?? (isMilitary(id) ? militaryName(id) : 'Symbol')

/** Military symbols have official colours, so only the others can be recoloured. */
export const canRecolour = (id: string) => !isMilitary(id)

export const colourArt = (body: string, stroke: string, fill: string) =>
  body.replaceAll(strokeColour, stroke).replaceAll(fillColour, fill === 'transparent' ? 'none' : fill)

export function searchLibrary(query: string): SymbolItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return libraryItems.filter((item) => {
    const text = `${item.name} ${item.category} ${item.keywords ?? ''}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
