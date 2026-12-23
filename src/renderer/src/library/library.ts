import { antennaItems } from './antennas'
import { boxes } from './boxes'
import { fillColour, strokeColour, type SymbolItem } from './drawing'
import { drawnItems } from './drawings'
import { iconItems } from './icons'
import { presetItems } from './presets'
import { centreOf, placeRotated, type Bounds } from '../scene/geometry'
import { isMilitary, militaryArt, militaryName, type Art } from './military'

export const libraryItems: readonly SymbolItem[] = [...presetItems, ...antennaItems, ...drawnItems, ...iconItems]

const byId = new Map(libraryItems.map((item) => [item.id, item]))
const cache = new Map<string, Art | null>()

/** The square that a symbol of the library is drawn in. Older drawings have symbols with a box like this. */
function squareOf({ size }: SymbolItem): Art['viewBox'] {
  // Room for lines that run along the edge.
  const margin = size === 100 ? 3 : 0
  return [-margin, -margin, size + margin * 2, size + margin * 2]
}

/** The box that fits the drawing, for a symbol whose box still has empty space around it. The drawing stays where it is. */
export function tightBox(id: string, box: Bounds, rotation: number): Bounds {
  const item = byId.get(id)
  const tight = boxes[id]
  if (!item || !tight) return box
  const [left, top, size] = squareOf(item)
  const scale = Math.min(box.width, box.height) / size
  const middle = centreOf(box)
  const [x, y, width, height] = tight
  const next = {
    x: middle.x + (x - left - size / 2) * scale,
    y: middle.y + (y - top - size / 2) * scale,
    width: width * scale,
    height: height * scale
  }
  return placeRotated(box, next, rotation)
}

export function symbolArt(id: string): Art | null {
  if (!cache.has(id)) {
    const item = byId.get(id)
    cache.set(id, item ? { viewBox: boxes[id] ?? squareOf(item), body: item.art } : militaryArt(id))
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
